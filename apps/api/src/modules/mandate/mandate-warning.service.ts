import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { MandateWarnedOperation } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import {
  canReadAllClaimOwners,
  canReadAllCustomerFileOwners,
  canReadAllEndorsementOwners,
  canReadAllPolicyOwners,
  isCustomerVisibleTo,
} from '../../common/rbac-visibility.util';
import {
  MandateRepository,
  type WarnedSubject,
} from '../../repositories/mandate.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  MANDATE_REASON_MIN,
  WARNED_OPERATIONS,
  mandateGap,
} from './mandate.config';
import { SMS_PROVIDER, type SmsProvider } from './sms-channel';

/**
 * ITEMS 3 AND 5 — an act without a valid mandate for its line is RECORDED with its reason and never
 * held («قرارات ٩ تشرين الأول» ٤٢ والقرار ١٢٦).
 *
 * Every act is recorded whether or not a reason came with it. A screen asks for the reason before the
 * act; a warning that arrived without one stays open on the customer's file until somebody writes it.
 */
@Injectable()
export class MandateWarningService {
  private readonly logger = new Logger(MandateWarningService.name);

  constructor(
    private readonly rows: MandateRepository,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
    @Inject(SMS_PROVIDER) private readonly sms: SmsProvider,
  ) {}

  get smsEnabled(): boolean {
    return this.sms.enabled;
  }

  private async gapFor(
    operation: MandateWarnedOperation,
    subject: WarnedSubject,
  ) {
    const rule = WARNED_OPERATIONS[operation];
    return mandateGap({
      mandates: await this.rows.mandatesForStanding(subject.customerId),
      line: subject.line,
      opportunityId: subject.opportunityId,
      collection: rule.collection,
      withdrawnOnly: rule.withdrawnOnly,
      now: new Date(),
    });
  }

  /** What a screen asks before the act: is there a gap to give a reason for? */
  async standing(
    query: {
      operation: MandateWarnedOperation;
      subjectId: string;
      insuranceLine?: string;
    },
    actor: AuthenticatedUser,
  ) {
    const subject = await this.subjectBefore(query);
    if (subject === null || !this.mayAsk(query.operation, subject, actor)) {
      throw new NotFoundException('Not found');
    }
    return {
      // The reason of an act on this very record is asked for once: a corrected decision of the
      // company is the same claim, and a written reason is never changed.
      gap: (await this.rows.hasWrittenReason(query.operation, query.subjectId))
        ? null
        : await this.gapFor(query.operation, subject),
      lineName: subject.lineName,
    };
  }

  /** Whoever may do the act on this record may ask about it — the act's own reach, not a wider one. */
  private mayAsk(
    operation: MandateWarnedOperation,
    subject: WarnedSubject,
    actor: AuthenticatedUser,
  ): boolean {
    if (
      isCustomerVisibleTo(
        { id: subject.customerId, ownerUserId: subject.ownerUserId },
        actor,
      )
    )
      return true;
    switch (operation) {
      case 'REQUEST_QUOTES':
      case 'RECORD_QUOTATION':
        return canReadAllCustomerFileOwners(actor);
      case 'ISSUE_POLICY':
        return canReadAllPolicyOwners(actor);
      case 'REQUEST_ENDORSEMENT':
        return (
          canReadAllEndorsementOwners(actor) || canReadAllPolicyOwners(actor)
        );
      case 'SEND_CLAIM':
      case 'CLAIM_APPROVED':
        return canReadAllClaimOwners(actor);
    }
  }

  /** Before the act its own record may not exist yet: what it will hang on is asked about. */
  private subjectBefore(query: {
    operation: MandateWarnedOperation;
    subjectId: string;
    insuranceLine?: string;
  }): Promise<WarnedSubject | null> {
    switch (query.operation) {
      case 'REQUEST_QUOTES':
        return this.rows.subjectOfOpportunityLine(
          query.subjectId,
          query.insuranceLine ?? '',
        );
      case 'RECORD_QUOTATION':
        return this.rows.subjectOfRfq(query.subjectId);
      case 'ISSUE_POLICY':
      case 'REQUEST_ENDORSEMENT':
        return this.rows.subjectOfPolicy(query.subjectId);
      case 'SEND_CLAIM':
      case 'CLAIM_APPROVED':
        return this.rows.subjectOfClaim(query.subjectId);
    }
  }

  private subjectAfter(
    operation: MandateWarnedOperation,
    entityId: string,
  ): Promise<WarnedSubject | null> {
    switch (operation) {
      case 'REQUEST_QUOTES':
        return this.rows.subjectOfRfq(entityId);
      case 'RECORD_QUOTATION':
        return this.rows.subjectOfQuotation(entityId);
      case 'ISSUE_POLICY':
        return this.rows.subjectOfPolicy(entityId);
      case 'REQUEST_ENDORSEMENT':
        return this.rows.subjectOfEndorsement(entityId);
      case 'SEND_CLAIM':
      case 'CLAIM_APPROVED':
        return this.rows.subjectOfClaim(entityId);
    }
  }

  /**
   * After the act has been saved. ⛔ It throws nothing: the act stands, so a failure here is logged and
   * never reaches the employee as if his work had been refused.
   */
  async recordAct(
    operation: MandateWarnedOperation,
    entityId: string,
    reason: string | undefined,
    actor: AuthenticatedUser,
  ): Promise<void> {
    try {
      const subject = await this.subjectAfter(operation, entityId);
      if (subject === null) return;
      const gap = await this.gapFor(operation, subject);
      if (gap === null) return;
      const written = (reason ?? '').trim();
      await this.rows.createWarning({
        customerId: subject.customerId,
        operation,
        gap,
        lineNameShown: subject.lineName,
        entityType: WARNED_OPERATIONS[operation].entityType,
        entityId,
        recordedByUserId: actor.id,
        recordedByNameShown: await this.nameOf(actor),
        reason: written.length >= MANDATE_REASON_MIN ? written : null,
      });
    } catch (error) {
      this.logger.error(
        `Mandate warning for ${operation} ${entityId} was not recorded: ${(error as Error).message}`,
      );
    }
  }

  async ofCustomer(customerId: string) {
    const rows = await this.rows.warningsOfCustomer(customerId);
    return rows.map((row) => ({
      id: row.id,
      operation: row.operation,
      gap: row.gap,
      lineName: row.lineNameShown,
      recordedAt: row.recordedAt.toISOString(),
      recordedByName: row.recordedByNameShown,
      reason: row.reason,
      reasonByName: row.reasonByNameShown,
      reasonAt: row.reasonAt?.toISOString() ?? null,
    }));
  }

  async writeReason(
    id: string,
    reason: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const warning = await this.rows.findWarning(id);
    if (
      warning === null ||
      (warning.recordedByUserId !== actor.id &&
        !isCustomerVisibleTo(warning.customer, actor))
    ) {
      throw new NotFoundException('Warning not found');
    }
    const written = await this.rows.writeReason(
      id,
      reason.trim(),
      await this.nameOf(actor),
    );
    if (!written) {
      throw new ConflictException(
        refusal(
          'MANDATE_REASON_ALREADY_WRITTEN',
          'A reason has already been written for this act, and a written reason is not changed.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'MandateWarning',
      entityId: id,
      afterValue: { reasonWritten: true },
    });
  }

  private async nameOf(actor: AuthenticatedUser): Promise<string> {
    const names = await this.users.displayNamesForUserIds([actor.id]);
    return names.get(actor.id) ?? actor.email;
  }
}
