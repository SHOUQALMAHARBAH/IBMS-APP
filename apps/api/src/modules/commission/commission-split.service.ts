import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { isCustomerVisibleTo } from '../../common/rbac-visibility.util';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import {
  PartnerShareRepository,
  type SplitRow,
} from '../../repositories/partner-share.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  isIssued,
  splitIsWhole,
} from '../broker-relations/broker-relations.config';
import { isoDay } from '../finance/money-day';
import { PartnerShareService } from './partner-share.service';

/**
 * MODULE 13 part 2 items 1 and 4 — which policies an agreement shares the commission of. ⛔ One signed split on a
 * policy at a time, and after the policy is issued only a new agreement signed on a later day changes it.
 */
@Injectable()
export class CommissionSplitService {
  constructor(
    private readonly repo: PartnerShareRepository,
    private readonly shares: PartnerShareService,
    private readonly audit: AuditService,
  ) {}

  /** The policies of the agreement's own customer and insurer, each with whether it may be tied now. */
  async policiesToShare(agreementId: string, actor: AuthenticatedUser) {
    const agreement = await this.agreement(agreementId, actor);
    const rows = await this.repo.policiesToShare({
      agreementId,
      customerId: agreement.customerId,
      insurerId: agreement.insurerId,
    });
    return rows.map((p) => ({
      id: p.id,
      policyNumber: p.policyNumber,
      insuranceLine: p.insuranceLine,
      insuranceLineAr: insuranceLineNameAr(p),
      issued: isIssued(p),
      issuedOn: p.issuedOn && isoDay(p.issuedOn),
      /** Another agreement shares it: before it is issued this one takes its place. */
      sharedAlready: p.commissionSplits.length > 0,
    }));
  }

  async tie(agreementId: string, policyId: string, actor: AuthenticatedUser) {
    const agreement = await this.agreement(agreementId, actor);
    if (
      agreement.agreementDocumentId === null ||
      agreement.signedOn === null ||
      !splitIsWhole(
        agreement.ourSharePercent?.toString() ?? null,
        agreement.otherSharePercent?.toString() ?? null,
      )
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CO_BROKERAGE_NEEDS_SIGNED_SPLIT',
          'A commission is shared by a signed agreement: its paper, its day, and two percentages that come to a hundred.',
        ),
      );
    }
    const policy = await this.repo.policy(policyId);
    if (!policy) throw new NotFoundException('Policy not found.');
    if (
      policy.customerId !== agreement.customerId ||
      policy.insurerId !== agreement.insurerId
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CO_BROKERAGE_POLICY_OF_ANOTHER',
          'The agreement is about one customer with one insurer, and this policy is not theirs.',
        ),
      );
    }
    const done = await this.repo.tie({
      policyId,
      agreementId,
      recordedByUserId: actor.id,
    });
    if (done.outcome === 'unknown') {
      throw new NotFoundException('Policy not found.');
    }
    if (done.outcome === 'already') {
      throw new ConflictException(
        refusal(
          'CO_BROKERAGE_POLICY_ALREADY_SHARED',
          'This agreement shares the commission of this policy already.',
        ),
      );
    }
    if (done.outcome === 'needs_a_later_agreement') {
      throw new ConflictException(
        refusal(
          'CO_BROKERAGE_NEEDS_A_LATER_AGREEMENT',
          'The policy is issued under another agreement: only one signed on a later day changes its split.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'CommissionSplit',
      entityId: done.id,
      customerId: agreement.customerId,
      afterValue: {
        policyId,
        agreementId,
        partnerId: agreement.partnerId,
        ourSharePercent: agreement.ourSharePercent?.toString() ?? null,
        otherSharePercent: agreement.otherSharePercent?.toString() ?? null,
        governsFrom: done.governsFrom && isoDay(done.governsFrom),
        replacedSplitIds: done.replaced,
      },
    });
    // What was received of its commission before today is shared at once.
    await this.shares.bringQuietly(policyId, actor.id);
    return this.ofPolicy(policyId, actor);
  }

  async untie(
    agreementId: string,
    splitId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const agreement = await this.agreement(agreementId, actor);
    const done = await this.repo.untie({ id: splitId, agreementId });
    if (done === 'unknown') throw new NotFoundException('Split not found.');
    if (done === 'issued') {
      throw new ConflictException(
        refusal(
          'CO_BROKERAGE_POLICY_IS_ISSUED',
          'The policy is issued, so its split stays until a new signed agreement takes its place.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'CommissionSplit',
      entityId: splitId,
      customerId: agreement.customerId,
      afterValue: { replaced: true },
    });
  }

  /** What a policy's own page says: with whom its commission is shared, since when, and what came of it. */
  async ofPolicy(policyId: string, actor: AuthenticatedUser) {
    const policy = await this.repo.policy(policyId);
    // Whoever reads the partners' accounts reads the policies in them, whosever the customer is.
    const mayReadMoney =
      actor.permissions.has('partner-share.read') ||
      actor.permissions.has('partner-share.pay');
    if (
      !policy ||
      !(mayReadMoney || isCustomerVisibleTo(policy.customer, actor))
    ) {
      throw new NotFoundException('Policy not found.');
    }
    const splits = await this.repo.splitsOfPolicy(policyId);
    return {
      issued: isIssued(policy),
      series: await this.repo.seriesOf(policyId),
      splits: splits.map(splitView),
      money: mayReadMoney ? await this.shares.ofPolicy(policyId) : null,
    };
  }

  private async agreement(id: string, actor: AuthenticatedUser) {
    const row = await this.repo.agreement(id);
    if (!row || !isCustomerVisibleTo(row.customer, actor)) {
      throw new NotFoundException('Co-brokerage agreement not found');
    }
    return row;
  }
}

export function splitView(s: SplitRow) {
  return {
    id: s.id,
    agreementId: s.agreement.id,
    subject: s.agreement.subject,
    partner: { id: s.agreement.partner.id, name: s.agreement.partner.name },
    signedOn: s.agreement.signedOn && isoDay(s.agreement.signedOn),
    ourSharePercent: s.agreement.ourSharePercent?.toString() ?? null,
    otherSharePercent: s.agreement.otherSharePercent?.toString() ?? null,
    /** Null: the whole commission of the policy. Otherwise what is received from that day on. */
    governsFrom: s.governsFrom && isoDay(s.governsFrom),
    replaced: s.replacedAt !== null,
    insurer: resolveInsurerNamePair(s.policy.insurer),
  };
}
