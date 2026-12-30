import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { parseHistoricalInstant } from '../../common/historical-instant.util';
import { CommunicationRepository } from '../../repositories/communication.repository';
import {
  blockedCommunicationAuditSnapshot,
  communicationAuditSnapshot,
  COMMUNICATION_READ_LIMIT,
  deriveCommunicationView,
  evaluateMarketingConsent,
  resolveChannel,
  resolveLanguage,
  type CommunicationView,
  type MarketingConsentDecision,
} from './communication.config';
import type { CreateCommunicationDto } from './dto/create-communication.dto';
import type { ListCommunicationsQueryDto } from './dto/list-communications-query.dto';
import { refusal } from '../../common/domain-refusal-codes';

export interface MarketingConsentStatusView {
  customerId: string;
  marketing: MarketingConsentDecision;
}

/**
 * Process 44 — Customer Communication (backlog Part C #44, Domain E — Customer
 * Service). Records an outbound customer communication on `CommunicationLog`,
 * respecting the customer's recorded channel and language, and — for a
 * marketing send — only after the customer's MARKETING `ConsentRecord` is
 * granted and not withdrawn (PDPL / `PRIV-SOP-04`; M03 is the source of truth
 * for consent — this only *reads* it).
 *
 * `CommunicationLog` is a factual log: no `WorkflowTransitionService`, no
 * maker/checker (the `Interaction` #10 / RFQ-correspondence #12 shape). A
 * Process-44 row is the `rfqId IS NULL` subset. `communication.send`
 * (`[SALES_RELATIONSHIP_OFFICER, PLACEMENT_TECHNICAL_OFFICER, CLAIMS_OFFICER,
 * FINANCE_COLLECTIONS_OFFICER]`).
 */
@Injectable()
export class CommunicationService {
  private readonly logger = new Logger(CommunicationService.name);

  constructor(
    private readonly repo: CommunicationRepository,
    private readonly audit: AuditService,
  ) {}

  // --- 1. send (log an outbound communication) -----------------------

  async create(
    dto: CreateCommunicationDto,
    actorUserId: string,
  ): Promise<CommunicationView> {
    const customer = await this.repo.customerForCommunication(dto.customerId);
    if (!customer) {
      throw new NotFoundException(`Customer ${dto.customerId} not found.`);
    }

    // "Respect the customer's recorded channel and language" — both are
    // derived from the customer record; a disagreeing explicit value is a 422
    // (the "computed, not an input, when derivable" rule — #28 / #31 / #38).
    const channelRes = resolveChannel(
      dto.channel,
      customer.preferredContactChannel,
    );
    if (channelRes.error !== null) {
      throw new UnprocessableEntityException(
        dto.channel === undefined
          ? refusal('COMMUNICATION_CHANNEL_MISSING', channelRes.error)
          : refusal('COMMUNICATION_CHANNEL_IS_NOT_HIS', channelRes.error),
      );
    }
    const channel = channelRes.value!;

    const languageRes = resolveLanguage(
      dto.languageUsed,
      customer.languagePreference,
    );
    if (languageRes.error !== null) {
      throw new UnprocessableEntityException(
        refusal('COMMUNICATION_LANGUAGE_IS_NOT_HIS', languageRes.error),
      );
    }
    const languageUsed = languageRes.value!;

    const isMarketing = dto.isMarketing ?? false;
    let consentRecordId: string | null = null;

    if (isMarketing) {
      // The gate is a read-then-write with no DB constraint tying the two: a
      // withdrawal landing between here and the `create()` below would leave a
      // marketing row citing consent that was withdrawn moments earlier. Tolerable
      // while this is a *log*, not a sender (delivery is deferred) — the
      // `consentRecordId` is the forensic trail and the M03 register-reflection
      // SLA is 2 business days. A real email/SMS dispatch MUST re-check consent
      // at send time, inside the same guard.
      const records = await this.repo.marketingConsentRecords(dto.customerId);
      const decision = evaluateMarketingConsent(records);
      if (!decision.allowed) {
        // A blocked marketing send is a compliance-relevant event — record it
        // (best-effort). No `CommunicationLog` row: the send did not happen.
        await this.safeAudit({
          userId: actorUserId,
          action: 'REJECT',
          entityType: 'CommunicationLog',
          entityId: 'blocked',
          afterValue: blockedCommunicationAuditSnapshot({
            customerId: dto.customerId,
            channel,
            reason: decision.reason,
            consentRecordId: decision.consentRecordId,
          }),
        });
        throw new UnprocessableEntityException(
          refusal(
            'MARKETING_CONSENT_NOT_GRANTED',
            `Marketing consent for customer ${dto.customerId} is ${
              decision.reason === 'no_record'
                ? 'not on record'
                : decision.reason.replace('_', ' ')
            } — a marketing communication cannot be sent (PDPL / PRIV-SOP-04). Record a granted MARKETING ConsentRecord first, or send this as a non-marketing (service) message.`,
          ),
        );
      }
      consentRecordId = decision.consentRecordId;
    }

    const sentAt =
      dto.sentAt !== undefined
        ? parseHistoricalInstant(dto.sentAt, 'sentAt')
        : undefined;

    const row = await this.repo.create({
      customerId: dto.customerId,
      /*
       * 🔴 §3 FINDING 5, SECOND HALF — *«لما اروح بدي اسندها عند الفرص ما بلاقيها اصلا»*.
       * The column did not exist, so there was nothing to assign.
       *
       * ⚠️ PASSED THROUGH, and the FOREIGN KEY is what refuses a bad one — not a lookup here.
       * The client is tenant-scoped by `tenantScopeExtension`, so an opportunity belonging to
       * another office is not visible to this write at all and the insert is refused by the key;
       * a service-level `findFirst` would be a SECOND answer to the same question, and the two
       * could disagree the day the scoping changes.
       */
      opportunityId: dto.opportunityId ?? null,
      channel,
      templateId: dto.templateId ?? null,
      languageUsed,
      subject: dto.subject ?? null,
      body: dto.body ?? null,
      isMarketing,
      consentRecordId,
      loggedByUserId: actorUserId,
      sentAt,
    });

    // Structural metadata only — `subject` / `body` are Confidential free text
    // and never enter an audit row (the #12 RfqCommunication / CRM Interaction
    // precedent). Best-effort: the send is committed.
    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'CommunicationLog',
      entityId: row.id,
      afterValue: communicationAuditSnapshot({
        communicationLogId: row.id,
        customerId: row.customerId,
        channel: row.channel,
        templateId: row.templateId,
        languageUsed: row.languageUsed,
        direction: row.direction,
        isMarketing: row.isMarketing,
        respectedConsent: row.respectedConsent,
        consentRecordId: row.consentRecordId,
        sentAt: row.sentAt,
      }),
    });

    return deriveCommunicationView(row, await this.resolveName(row.customerId));
  }

  // --- 2. consent status (a pre-compose check) ----------------------

  async marketingConsentStatus(
    customerId: string,
  ): Promise<MarketingConsentStatusView> {
    if (!(await this.repo.customerForCommunication(customerId))) {
      throw new NotFoundException(`Customer ${customerId} not found.`);
    }
    const records = await this.repo.marketingConsentRecords(customerId);
    return { customerId, marketing: evaluateMarketingConsent(records) };
  }

  // --- 3. reads ----------------------------------------------------

  async get(id: string): Promise<CommunicationView> {
    const row = await this.repo.findProcess44ById(id);
    if (!row) {
      throw new NotFoundException(`Communication ${id} not found.`);
    }
    return deriveCommunicationView(row, await this.resolveName(row.customerId));
  }

  async list(query: ListCommunicationsQueryDto): Promise<CommunicationView[]> {
    const rows = await this.repo.findManyProcess44(
      {
        customerId: query.customerId,
        channel: query.channel,
        isMarketing: query.isMarketing,
        direction: query.direction,
      },
      COMMUNICATION_READ_LIMIT,
    );
    if (rows.length >= COMMUNICATION_READ_LIMIT) {
      this.logger.warn(
        `Communication list truncated at ${COMMUNICATION_READ_LIMIT} rows — narrow with customerId / channel / isMarketing / direction.`,
      );
    }
    /*
     * ONE NAME QUERY FOR THE PAGE, never one per row — `CommunicationLog.customerId` has no
     * relation, so there is no include to ride on, and a per-row lookup would be up to
     * `COMMUNICATION_READ_LIMIT` reads to render one table.
     */
    const names = await this.repo.customerNames(
      rows.map((r) => r.customerId).filter((id): id is string => id !== null),
    );
    return rows.map((r) =>
      deriveCommunicationView(
        r,
        r.customerId === null ? null : (names.get(r.customerId) ?? null),
      ),
    );
  }

  // --- helpers ---------------------------------------------------

  /**
   * The name for ONE log's customer, or null.
   *
   * Null covers both absent cases, and they are not the same fact: the log may carry no customerId
   * at all, or carry one that resolves to nothing — which is representable here and nowhere else in
   * this group, because this column has no foreign key behind it. The single-row paths collapse
   * them because a detail screen showing one log can say no more than *no customer on file*; the
   * LIST keeps them apart by construction, since a missing key and a null id take different
   * branches there.
   */
  private async resolveName(customerId: string | null): Promise<string | null> {
    if (customerId === null) return null;
    const names = await this.repo.customerNames([customerId]);
    return names.get(customerId) ?? null;
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Communication audit (${input.action} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}
