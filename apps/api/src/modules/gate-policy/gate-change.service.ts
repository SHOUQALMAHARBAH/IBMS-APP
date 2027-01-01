import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { Prisma } from '@prisma/client';
import { refusal } from '../../common/domain-refusal-codes';
import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import { addMoney, toMoney } from '../../common/money.util';
import type { TenantTransactionClient } from '../../prisma/tenant-scope.extension';
import { DocumentRepository } from '../../repositories/document.repository';
import { GatePolicyRepository } from '../../repositories/gate-policy.repository';
import { InsurerGateRepository } from '../../repositories/insurer-gate.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { EndorsementService } from '../endorsement/endorsement.service';
import { GateCompanyService } from '../insurer-gate/gate-company.service';
import { GateDocumentService } from '../insurer-gate/gate-document.service';
import { GateLandingService } from '../insurer-gate/gate-landing.service';
import { RfqService } from '../rfq/rfq.service';
import type { AnswerChangeDto } from './dto/gate-policy.dto';

/** What a first person at the company wrote, closed in the very step that sends it. */
export interface PreparedByAnother {
  byUserId: string;
  close: (tx: TenantTransactionClient) => Promise<void>;
}

/** What the papers of a change are called on both sides' lists. The screen words them. */
export const CHANGE_NOTICE_LABEL = 'CHANGE_NOTICE';
export const CHANGE_FILE_LABEL = 'CHANGE_FILE';

/**
 * MODULE 19, PART 2, ITEM 7 — ENDORSEMENTS AND CANCELLATIONS AFTER ISSUE, THROUGH THE SAME PATH.
 *
 * The office asks from the endorsement it already keeps; the company confirms with its own number and its
 * three figures, or refuses with a reason; and the answer lands on the office's endorsement, from where
 * module 7 goes on (the adjustment, the refund, the new version of the terms). The office's own estimate
 * is not sent: the figure is the company's to state.
 */
@Injectable()
export class GateChangeService {
  private readonly logger = new Logger(GateChangeService.name);

  constructor(
    private readonly gate: InsurerGateRepository,
    private readonly policies: GatePolicyRepository,
    private readonly company: GateCompanyService,
    private readonly documents: GateDocumentService,
    private readonly stored: DocumentRepository,
    private readonly landing: GateLandingService,
    private readonly rfqs: RfqService,
    private readonly endorsements: EndorsementService,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  // ── the office asks ──────────────────────────────────────────────────────────────────────

  async send(endorsementId: string, actor: AuthenticatedUser) {
    await this.endorsements.get(endorsementId, actor);
    const asked = await this.policies.endorsementToSend(endorsementId);
    if (asked === null) throw new NotFoundException('Endorsement not found');
    if (asked.status !== 'REQUESTED' || asked.discardedAt !== null) {
      throw this.alreadySent();
    }
    // It left, and only the office's own mark after it did not: that mark is made, and nothing is sent twice.
    if (await this.policies.isWaitingForAnAnswer(endorsementId)) {
      return this.endorsements.advance(endorsementId, {}, actor, true);
    }
    const policy =
      asked.policy.gatePolicyId === null
        ? null
        : await this.policies.policy(asked.policy.gatePolicyId);
    const parties =
      policy === null ? null : await this.gate.parties(policy.gateRequestId);
    if (policy === null || parties === null) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_CHANGE_NOT_FOR_THIS_POLICY',
          'This policy did not come through the portal, so its changes are sent to the company outside it.',
        ),
      );
    }
    const isCancellation = asked.cancellation !== null;
    const paper =
      asked.noticeDocumentId === null
        ? null
        : await this.noticePaper(asked.noticeDocumentId, actor);
    /*
     * What leaves is checked as every other thing that leaves: the customer's consent for this company, and
     * a row that names it. ⚠️ A bare cancellation carries nothing new about him — the policy's own number,
     * a date and a reason — and a withdrawn consent does not keep him in a policy he is ending.
     */
    const carriesHisData =
      asked.targetCoverage !== null ||
      asked.newBeneficiaries !== null ||
      paper !== null;
    const consent = carriesHisData
      ? await this.rfqs.requireDisclosureConsent(parties.rfqInsurerId, actor)
      : null;
    const name =
      (await this.users.displayNameForUserId(actor.id)) ?? actor.email;
    try {
      await this.gate.transaction(async (tx) => {
        const change = await this.policies.createChange(tx, parties, {
          gatePolicyId: policy.id,
          officeEndorsementId: endorsementId,
          isCancellation,
          direction: asked.type,
          changeType: asked.changeType,
          effectiveFrom: asked.effectiveFrom ?? todayInJordan(),
          requestedCoverage: asked.targetCoverage ?? undefined,
          newBeneficiaries: asked.newBeneficiaries ?? undefined,
          reason: asked.cancellation?.reason ?? null,
          sentByUserId: actor.id,
          sentByName: name,
        });
        if (paper !== null) {
          await this.documents.send(
            tx,
            parties,
            paper,
            {
              purpose: 'CHANGE_FILE',
              label: CHANGE_NOTICE_LABEL,
              gateChangeId: change.id,
            },
            { side: 'OFFICE', id: actor.id, name },
          );
        }
        if (consent !== null) {
          await tx.dataTransferRecord.create({
            data: {
              rfqInsurerId: parties.rfqInsurerId,
              insurerId: consent.submission.insurerId,
              customerId: consent.customerId,
              purpose: 'SHARING_WITH_INSURER',
              consentRecordId: consent.consentRecordId,
              kind: 'POLICY_CHANGE',
              dataCategories: ['RISK_DESCRIPTION'],
              sentBoxLabels: [
                ...(asked.targetCoverage === null
                  ? []
                  : ['REQUESTED_COVERAGE']),
                ...(asked.newBeneficiaries === null
                  ? []
                  : ['NEW_BENEFICIARIES']),
                ...(paper === null ? [] : [CHANGE_NOTICE_LABEL]),
              ],
              channel: 'PORTAL',
              sentByUserId: actor.id,
              sentAt: new Date(),
            },
          });
        }
        await this.gate.note(tx, parties, {
          state: parties.state,
          side: 'OFFICE',
          actorUserId: actor.id,
          actorName: name,
          reason: 'CHANGE_ASKED',
        });
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw this.alreadySent();
      }
      throw err;
    }
    return this.endorsements.advance(endorsementId, {}, actor, true);
  }

  private alreadySent(): ConflictException {
    return new ConflictException(
      refusal(
        'GATE_CHANGE_ALREADY_SENT',
        'This change was already sent to the company.',
      ),
    );
  }

  private async noticePaper(documentId: string, actor: AuthenticatedUser) {
    const [document, content] = await Promise.all([
      this.stored.findById(documentId),
      this.stored.findStoredContent(documentId),
    ]);
    if (document === null || content === null) return null;
    return this.documents.asGatePaper(
      documentId,
      { ...content, fileName: document.fileName },
      actor.id,
    );
  }

  // ── the company answers ──────────────────────────────────────────────────────────────────

  /** Everything an answer is refused for, read without writing it: what a second person will confirm. */
  async readAnswer(id: string, dto: AnswerChangeDto, actor: AuthenticatedUser) {
    const change = await this.policies.change(id);
    if (
      change === null ||
      change.companyOrganizationId !== actor.organizationId
    ) {
      throw new NotFoundException('Change not found');
    }
    if (change.state !== 'SENT') throw this.alreadyAnswered();
    return {
      change,
      data:
        dto.answer === 'CONFIRMED' ? this.confirmation(dto) : this.refused(dto),
    };
  }

  /** `prepared` — a second person confirms what another wrote and uploaded (owner decision 247/5). */
  async answer(
    id: string,
    dto: AnswerChangeDto,
    actor: AuthenticatedUser,
    prepared?: PreparedByAnother,
  ) {
    const { change, data } = await this.readAnswer(id, dto, actor);
    const parties = await this.company.mine(change.gateRequestId, actor);
    const uploader = { id: prepared?.byUserId ?? actor.id };
    const paper =
      dto.answer === 'CONFIRMED' && dto.paperId
        ? await this.documents.ready(dto.paperId, uploader)
        : null;
    const name = await this.company.nameOf(actor);
    await this.gate.transaction(async (tx) => {
      const { count } = await this.policies.answerChange(tx, id, {
        ...data,
        state: dto.answer,
        answeredAt: new Date(),
        answeredByUserId: actor.id,
        answeredByName: name,
      });
      if (count === 0) throw this.alreadyAnswered();
      await prepared?.close(tx);
      if (paper !== null) {
        await this.documents.send(
          tx,
          parties,
          paper,
          {
            purpose: 'CHANGE_FILE',
            label: CHANGE_FILE_LABEL,
            gateChangeId: id,
          },
          { side: 'COMPANY', id: actor.id, name },
        );
      }
      await this.gate.note(tx, parties, {
        state: parties.state,
        side: 'COMPANY',
        actorUserId: actor.id,
        actorName: name,
        reason:
          dto.answer === 'CONFIRMED' ? 'CHANGE_CONFIRMED' : 'CHANGE_REFUSED',
      });
    });
    if (paper !== null) await this.documents.letGo([paper.paperId], uploader);
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'GateChange',
      entityId: id,
      afterValue: { state: dto.answer },
    });
    await this.landing.land(parties.officeOrganizationId);
    return this.policies.change(id);
  }

  private alreadyAnswered(): ConflictException {
    return new ConflictException(
      refusal(
        'GATE_CHANGE_ALREADY_ANSWERED',
        'This change was already answered.',
      ),
    );
  }

  private confirmation(dto: AnswerChangeDto) {
    if (!dto.endorsementNumber || !dto.issuedOn) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_CHANGE_NEEDS_ITS_NUMBER',
          'A confirmed change carries the number and the day of its endorsement.',
        ),
      );
    }
    if (dto.premium === undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_CHANGE_AMOUNTS_INVALID',
          'A confirmed change states its premium, its tax and its fees. Nothing changed is zero.',
        ),
      );
    }
    const premium = toMoney(dto.premium);
    const taxes = toMoney(dto.taxes ?? '0');
    const fees = toMoney(dto.fees ?? '0');
    return {
      endorsementNumber: dto.endorsementNumber,
      issuedOn: new Date(`${dto.issuedOn.slice(0, 10)}T00:00:00.000Z`),
      premium,
      taxes,
      fees,
      total: addMoney(premium, taxes, fees),
    };
  }

  private refused(dto: AnswerChangeDto) {
    if ((dto.reason?.length ?? 0) < DECLARATION_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'GATE_CHANGE_REFUSAL_NEEDS_A_REASON',
          `A refusal says why, in at least ${DECLARATION_REASON_MIN_LENGTH} characters.`,
        ),
      );
    }
    return { refusalReason: dto.reason };
  }

  // ── landing in the office ────────────────────────────────────────────────────────────────

  /** Runs in the office's context. A refusal changes nothing by itself: the office reads it and decides. */
  async landAnswers(officeOrganizationId: string): Promise<void> {
    for (const change of await this.policies.unlandedChanges(
      officeOrganizationId,
    )) {
      if (
        change.state === 'CONFIRMED' &&
        change.premium !== null &&
        change.answeredAt !== null
      ) {
        await this.endorsements.landCompanyConfirmation(
          change.officeEndorsementId,
          {
            sentAt: change.sentAt,
            at: change.answeredAt,
            premium: change.premium,
            onBehalfOfUserId: change.sentByUserId,
          },
        );
      }
      await this.policies.stampChangeLanded(change.id);
      this.logger.debug(`Change ${change.id} landed.`);
    }
  }
}
