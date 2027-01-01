import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import {
  ConsentRecordRepository,
  type WithdrawalFacts,
} from '../../repositories/consent-record.repository';
import {
  CONSENT_READ_LIMIT,
  CONSENT_SLA_WORKFLOW,
  consentAuditSnapshot,
  consentWithdrawalAuditSnapshot,
  deriveConsentView,
  hasExactlyOneConsentOwner,
  LONGER_KEEPING,
  NOT_FOR_THE_CONTRACT,
  STATED_PURPOSE_MIN_LENGTH,
  type ConsentRecordRow,
  type ConsentRecordView,
} from './consent.config';
import type { CreateConsentRecordDto } from './dto/create-consent-record.dto';
import type {
  ConfirmConsentWithdrawalDto,
  RecordWithdrawalToldDto,
  WithdrawNotForContractDto,
} from './dto/consent-withdrawal.dto';
import type { ListConsentRecordsQueryDto } from './dto/list-consent-records-query.dto';
import { ConsentTextRepository } from '../../repositories/consent-text.repository';
import type { ConsentChannel } from '@prisma/client';
import { refusal } from '../../common/domain-refusal-codes';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import { registerDay } from '../customer-service/complaint-register.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { PaperService, type OpenedPaper } from '../paper/paper.service';

export interface RequestWithdrawalResult {
  consentRecordId: string;
  requestedAt: string;
  dueAt: string | null;
}

/**
 * M03 — Consent Management (backlog Part D §5.1 / `IMPROVEMENTS.md` §5.1;
 * Process #52 "Data Protection Compliance" bundles all of Part D). Captures
 * a consent decision (grant or explicit decline) at a defined touchpoint and
 * withdraws it through a two-step flow that gives the `consent_withdrawal`
 * SLA timer (`sla-registry.config.ts`, 2 business days, `PRIV-STD-01` §6.3)
 * a real, meaningful window rather than one that is always trivially met:
 *
 *   1. `requestWithdrawal` — logs that a withdrawal was asked for (in person,
 *      by phone, by email, or self-service) and starts the SLA clock. No
 *      `ConsentRecord` field changes yet — the schema's own comment on
 *      `withdrawnAt` ("must reflect in register within 2 business days")
 *      only makes sense if intake and reflection can be genuinely separate
 *      events; if they always collapsed into one atomic call, the SLA would
 *      be vacuous by construction.
 *   2. `confirmWithdrawal` — the register is actually updated (`withdrawnAt`
 *      stamped) and the timer resolves. Callable standalone too (an
 *      immediate self-service withdrawal with no prior "request" step is
 *      legitimate — `SlaTimerService.resolve` is a documented no-op when
 *      nothing is open, so this never errors on a same-day withdrawal).
 *
 * `#44`'s marketing-send gate (`evaluateMarketingConsent`) already reads the
 * live `withdrawnAt` on every send — once `confirmWithdrawal` sets it,
 * "affected communications suppressed immediately" (the backlog's second
 * clause) is enforced for free, by code that shipped before this module did.
 *
 * No maker/checker (`maker-checker-segregation.md` — a single-actor
 * compliance capture, the #41/#44/#45 shape; nothing here approves a refund,
 * closes a DSR, or signs off a disposal). Not a `WorkflowTransitionService`
 * entity (`consent.config.ts`'s header). `consent.manage`
 * (`[SALES_RELATIONSHIP_OFFICER, PLACEMENT_TECHNICAL_OFFICER, CLAIMS_OFFICER,
 * DATA_PROTECTION_OFFICER]`) covers capture, withdrawal, and reads alike —
 * the #41/#44/#45 "one perm for CRUD" shape.
 */
@Injectable()
export class ConsentService {
  private readonly logger = new Logger(ConsentService.name);

  constructor(
    private readonly repo: ConsentRecordRepository,
    private readonly slaTimer: SlaTimerService,
    private readonly audit: AuditService,
    /**
     * 🔴 OWNER DECISION 189 — the office's own consent text. The capture path READS it; it never
     * writes one, which is a different code (`consent-text.publish`) and a different audience.
     */
    private readonly consentTexts: ConsentTextRepository,
    /** Owner decision 242/4 — the papers store, for opening a consent's signed paper. */
    private readonly papers: PaperService,
  ) {}

  // --- 1. capture (grant or explicit decline) -------------------------

  async create(
    dto: CreateConsentRecordDto,
    actorUserId: string,
  ): Promise<ConsentRecordView> {
    if (!hasExactlyOneConsentOwner(dto)) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_SUBJECT_EXACTLY_ONE',
          'Exactly one of customerId / insuredPersonId / leadId must identify the data subject.',
        ),
      );
    }
    if (dto.customerId && !(await this.repo.customerExists(dto.customerId))) {
      throw new NotFoundException(`Customer ${dto.customerId} not found.`);
    }
    if (
      dto.insuredPersonId &&
      !(await this.repo.insuredPersonExists(dto.insuredPersonId))
    ) {
      throw new NotFoundException(
        `Insured person ${dto.insuredPersonId} not found.`,
      );
    }
    if (dto.leadId && !(await this.repo.leadExists(dto.leadId))) {
      throw new NotFoundException(`Lead ${dto.leadId} not found.`);
    }
    /*
     * 🔴 OWNER DECISION 218 RULING 2 — «الموافقة على الإفصاح لكلّ شركة تأمين باسمها».
     * An insurer is named only on a CUSTOMER's disclosure consent. Anywhere else it would be a
     * column that means nothing, and a marketing consent «for a company» is not a thing she ruled.
     */
    if (dto.insurerId) {
      if (dto.purpose !== 'SHARING_WITH_INSURER' || !dto.customerId) {
        throw new UnprocessableEntityException(
          refusal(
            'CONSENT_INSURER_ONLY_ON_DISCLOSURE',
            "An insurer is named only on a customer's consent to share data with an insurer.",
          ),
        );
      }
      if (!(await this.repo.insurerExists(dto.insurerId))) {
        throw new NotFoundException(`Insurer ${dto.insurerId} not found.`);
      }
    }

    const longerKeeping = this.longerKeepingTerms(dto);
    if (dto.customerId && dto.purpose !== LONGER_KEEPING) {
      await this.assertFileIsOpen(dto.customerId);
    }

    /*
     * 🔴 OWNER DECISION 189 — THE VERSION IS RESOLVED HERE, AND A MISSING TEXT REFUSES.
     *
     * Her ruling 3: «كل موافقة تشير إلى الإصدار الذي عُرض فعلاً». Her ruling 1: «لا كتابة يدوية
     * لرقم الإصدار». So the caller supplies no version at all and this read is what decides it.
     *
     * ## AND WITH NO PUBLISHED TEXT, NO CONSENT IS RECORDED — WHICH IS HER OWN DESIGN
     *
     * Decision 173 row 28 words it for the employee: «لا يوجد نصّ موافقة منشور لمكتبك، فلا
     * تُسجَّل الموافقة الآن. أكمل الشغل، وراجع مسؤول النظام في مكتبك.» ⟶ So this is a REFUSAL and
     * not a silent record with an empty version: a consent row that cannot say what the customer
     * was shown is not evidence of anything, and storing one would be worse than storing none
     * because it still reads as evidence.
     *
     * ⚠️ AND IT WILL REFUSE FOR EVERY OFFICE ON DAY ONE, stated rather than discovered.
     * `consent-text.publish` lands with no roles (decision 131 and her ruling 4), so until an
     * administrator grants it and somebody publishes a first version, this path refuses. That is
     * what rows 28 and 29 exist to say, and the «جديدة» mark plus the bell are how the
     * administrator learns the control that ends it is there.
     *
     * ⛔ The 697 active customers with no consent keep their yellow warning throughout — ruling 5,
     * «لا موافقة تُفترَض ولا تُزرَع لعميل حقيقي».
     */
    const textVersion = await this.consentTexts.findInForce();
    if (textVersion === null) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_TEXT_NOT_PUBLISHED',
          'This office has not published a consent text, so there is nothing to show the data ' +
            'subject and no version for this consent to point at. A consent recorded without the ' +
            'text that was displayed is not evidence of consent. Ask whoever administers this ' +
            'office to publish one.',
        ),
      );
    }

    const isMarketing = dto.purpose === 'MARKETING';
    const grantedAt = dto.granted ? new Date() : null;

    const columns = {
      customerId: dto.customerId ?? null,
      insuredPersonId: dto.insuredPersonId ?? null,
      leadId: dto.leadId ?? null,
      insurerId: dto.insurerId ?? null,
      purpose: dto.purpose,
      isMarketing,
      granted: dto.granted,
      /*
       * BOTH, and neither is a caller's. The id is the reference her ruling 3 asks for; the string
       * is the pre-existing NOT NULL column, filled from the version's OWN number so that the two
       * can never disagree and nobody types either.
       *
       * ⚠️ `consentTextVersion` IS KEPT RATHER THAN DROPPED because 82 rows already carry it and
       * narrowing a column is not additive. What changed is where its value comes from.
       */
      consentTextVersionId: textVersion.id,
      consentTextVersion: `v${textVersion.versionNumber}`,
      channel: dto.channel as ConsentChannel,
      capturedByUserId: actorUserId,
      grantedAt,
      ...longerKeeping,
    };
    // OWNER DECISION 242/4 — the signed paper is optional. One that is named is filed with the
    // consent or the consent is not written: the papers store refuses a paper that is not this
    // person's own upload, or that another record already holds.
    const write = () =>
      dto.signedPaperId
        ? this.repo.createWithSignedPaper(columns, {
            paperId: dto.signedPaperId,
            uploadedByUserId: actorUserId,
          })
        : this.repo.create(columns);
    const row = await write().catch(async (err: unknown) => {
      // OWNER DECISION 242/1 — a lead erased between the read above and this write: the database
      // refuses the consent, and the answer is the one for any lead that is not there.
      if (dto.leadId && !(await this.repo.leadExists(dto.leadId))) {
        throw new NotFoundException(`Lead ${dto.leadId} not found.`);
      }
      throw err;
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'ConsentRecord',
      entityId: row.id,
      afterValue: consentAuditSnapshot({
        consentRecordId: row.id,
        customerId: row.customerId,
        insuredPersonId: row.insuredPersonId,
        leadId: row.leadId,
        purpose: row.purpose,
        isMarketing: row.isMarketing,
        granted: row.granted,
        consentTextVersion: row.consentTextVersion,
      }),
    });

    return deriveConsentView(row);
  }

  // --- 2. request-withdrawal (logs intake, starts the SLA clock) -----

  async requestWithdrawal(
    id: string,
    actorUserId: string,
  ): Promise<RequestWithdrawalResult> {
    const record = await this.load(id);
    this.assertWithdrawable(record);

    const requestedAt = new Date();
    let dueAt: Date | null = null;
    try {
      const dueAtComputed = await this.slaTimer.computeDueAt(
        CONSENT_SLA_WORKFLOW,
        requestedAt,
      );
      const [timer] = await this.slaTimer.startTimer({
        entityType: 'ConsentRecord',
        entityId: id,
        workflowName: CONSENT_SLA_WORKFLOW,
        dueAt: dueAtComputed,
        baseDate: requestedAt,
        actorUserId,
      });
      dueAt = timer?.dueAt ?? null;
    } catch (err) {
      // Best-effort, the A.8 / #41 precedent — the intake itself (this call
      // returning 200) is what tells staff the clock has started; a timer
      // bookkeeping failure must not block that from being logged.
      this.logger.warn(
        `ConsentRecord ${id}: failed to start its withdrawal SLA timer: ${(err as Error).message}`,
      );
    }

    return {
      consentRecordId: id,
      requestedAt: requestedAt.toISOString(),
      dueAt: dueAt ? dueAt.toISOString() : null,
    };
  }

  // --- 3. confirm-withdrawal (reflects it, resolves the SLA) ---------

  async confirmWithdrawal(
    id: string,
    dto: ConfirmConsentWithdrawalDto,
    actorUserId: string,
  ): Promise<ConsentRecordView> {
    const record = await this.load(id);

    if (!record.granted) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_WAS_NEVER_GRANTED',
          `Consent record ${id} was never granted — there is nothing to withdraw.`,
        ),
      );
    }
    if (record.withdrawnAt !== null) {
      return deriveConsentView(record); // idempotent
    }

    const withdrawnAt = new Date();
    const res = await this.repo.recordWithdrawal(
      id,
      withdrawalFacts(dto, withdrawnAt, actorUserId),
    );
    if (res.count === 0) {
      const now = await this.load(id);
      if (now.withdrawnAt !== null) {
        return deriveConsentView(now); // concurrent confirm landed first
      }
      throw new ConflictException(
        `Consent record ${id} changed concurrently — reload and retry.`,
      );
    }

    return this.carriedOut(id, withdrawnAt, actorUserId);
  }

  /**
   * PRIV-SOP-04 exception 1: he did not say which, so every consent the contract does not rest on goes.
   * The employee names the ones he was shown, and a list that changed meanwhile is shown to him again.
   */
  async withdrawNotForContract(
    dto: WithdrawNotForContractDto,
    actorUserId: string,
  ): Promise<ConsentRecordView[]> {
    const standing = (
      await this.repo.findMany(
        { customerId: dto.customerId, granted: true },
        CONSENT_READ_LIMIT,
      )
    )
      .filter(
        (row) =>
          row.withdrawnAt === null &&
          NOT_FOR_THE_CONTRACT.includes(row.purpose),
      )
      .map((row) => row.id);
    const named = new Set(dto.consentIds);
    const withdrawnAt = new Date();
    if (
      standing.length !== named.size ||
      !standing.every((id) => named.has(id)) ||
      !(await this.repo.withdrawTogether(
        standing,
        withdrawalFacts(dto, withdrawnAt, actorUserId),
      ))
    ) {
      throw new ConflictException(
        refusal(
          'CONSENT_LIST_CHANGED_MEANWHILE',
          `The consents of customer ${dto.customerId} are not the ones that were shown.`,
        ),
      );
    }
    const views: ConsentRecordView[] = [];
    for (const id of standing)
      views.push(await this.carriedOut(id, withdrawnAt, actorUserId));
    return views;
  }

  /** PRIV-SOP-04 step 10 — the day he was told that it was carried out, and the way. */
  async recordWithdrawalTold(
    id: string,
    dto: RecordWithdrawalToldDto,
    actorUserId: string,
  ): Promise<ConsentRecordView> {
    const record = await this.load(id);
    if (record.withdrawnAt === null) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_TOLD_BEFORE_WITHDRAWN',
          `Consent record ${id} is not withdrawn, so there is nothing to tell him yet.`,
        ),
      );
    }
    const toldOn = dayFromIso(dto.toldOn.slice(0, 10));
    if (
      !(toldOn >= registerDay(record.withdrawnAt)) ||
      toldOn > todayInJordan()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_TOLD_DAY_OUT_OF_RANGE',
          'He is told on the day of the withdrawal or after it, and not after today.',
        ),
      );
    }
    const written = await this.repo.recordWithdrawalTold(id, {
      withdrawalToldOn: toldOn,
      withdrawalToldChannel: dto.toldChannel,
      withdrawalToldByUserId: actorUserId,
    });
    if (!written) {
      throw new ConflictException(
        refusal(
          'CONSENT_TOLD_ALREADY_RECORDED',
          `That consent record ${id}'s subject was told is recorded already.`,
        ),
      );
    }
    return this.withdrawalOnRecord(id, actorUserId);
  }

  /** What follows a withdrawal that stands: its clock stops, and the trail has it. */
  private async carriedOut(
    id: string,
    withdrawnAt: Date,
    actorUserId: string,
  ): Promise<ConsentRecordView> {
    // Best-effort — the withdrawal is committed; a no-op if nothing was open
    // (a standalone confirm with no prior requestWithdrawal call).
    try {
      await this.slaTimer.resolve({
        entityType: 'ConsentRecord',
        entityId: id,
        workflowName: CONSENT_SLA_WORKFLOW,
        actorUserId,
        resolvedAt: withdrawnAt,
      });
    } catch (err) {
      this.logger.warn(
        `ConsentRecord ${id}: failed to resolve its withdrawal SLA timer (non-fatal): ${(err as Error).message}`,
      );
    }
    return this.withdrawalOnRecord(id, actorUserId);
  }

  private async withdrawalOnRecord(
    id: string,
    actorUserId: string,
  ): Promise<ConsentRecordView> {
    const after = await this.load(id);
    const view = deriveConsentView(after);
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'ConsentRecord',
      entityId: id,
      afterValue: consentWithdrawalAuditSnapshot({
        consentRecordId: id,
        customerId: after.customerId,
        insuredPersonId: after.insuredPersonId,
        purpose: after.purpose,
        withdrawnAt: after.withdrawnAt ?? new Date(),
        withdrawalReason: view.withdrawalReason,
        withdrawalToldOn: view.withdrawalToldOn,
        withdrawalToldChannel: view.withdrawalToldChannel,
      }),
    });
    return view;
  }

  // --- reads -----------------------------------------------------

  async get(id: string): Promise<ConsentRecordView> {
    return deriveConsentView(await this.load(id));
  }

  async list(query: ListConsentRecordsQueryDto): Promise<ConsentRecordView[]> {
    const rows = await this.repo.findMany(
      {
        customerId: query.customerId,
        insuredPersonId: query.insuredPersonId,
        leadId: query.leadId,
        purpose: query.purpose,
        granted: query.granted,
      },
      CONSENT_READ_LIMIT,
    );
    if (rows.length >= CONSENT_READ_LIMIT) {
      this.logger.warn(
        `Consent-record list truncated at ${CONSENT_READ_LIMIT} rows — narrow with customerId / insuredPersonId / purpose / granted.`,
      );
    }
    return rows.map((r) => deriveConsentView(r));
  }

  /**
   * OWNER DECISION 242/4 — the signed paper of one consent, for whoever may read the consent.
   * The opening is on the record before the bytes leave (`PaperService.open` writes it too, on
   * the document), and a consent without a paper answers as a paper that does not exist.
   */
  async openSignedPaper(
    id: string,
    actorUserId: string,
  ): Promise<OpenedPaper & { fileName: string }> {
    await this.load(id);
    const paper = await this.repo.signedPaperOf(id);
    const noPaper = () =>
      new NotFoundException(`Consent record ${id} holds no signed paper.`);
    if (paper === null) throw noPaper();
    await this.audit.record({
      userId: actorUserId,
      action: 'READ',
      entityType: 'ConsentRecord',
      entityId: id,
      afterValue: { signedPaperOpened: true },
      customerId: paper.customerId,
      isSensitiveDataAccess: true,
    });
    const opened = await this.papers.open(paper.documentId, actorUserId);
    if (opened === null) throw noPaper();
    return { ...opened, fileName: paper.fileName };
  }

  // --- helpers -------------------------------------------------

  /** A blocked file takes one new consent, to longer keeping. Any other waits until he comes back. */
  private async assertFileIsOpen(customerId: string): Promise<void> {
    const blocked = await this.repo.blockedCustomerNumber(customerId);
    if (blocked === null) return;
    throw new ConflictException(
      refusal(
        'BLOCKED_RECORD_IS_NOT_CHANGED',
        `Customer number ${blocked} is blocked: his relationship ended. Record that he came back before writing on his file.`,
      ),
    );
  }

  /**
   * Module 11 — «Longer keeping needs the customer's consent for a stated purpose and period.»
   * Asked for whether he agreed or declined: a refusal says what was offered to him too.
   */
  private longerKeepingTerms(dto: CreateConsentRecordDto): {
    statedPurpose: string | null;
    validUntil: Date | null;
  } {
    if (dto.purpose !== LONGER_KEEPING) {
      if (dto.statedPurpose || dto.validUntil) {
        throw new UnprocessableEntityException(
          refusal(
            'CONSENT_PERIOD_ONLY_FOR_LONGER_KEEPING',
            'A stated purpose and an end day belong to an agreement to longer keeping only.',
          ),
        );
      }
      return { statedPurpose: null, validUntil: null };
    }
    if (!dto.customerId) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_LONGER_KEEPING_IS_FOR_A_CUSTOMER',
          'Agreement to longer keeping is taken from a customer: the retention clock runs on his file.',
        ),
      );
    }
    const statedPurpose = dto.statedPurpose ?? '';
    if (statedPurpose.length < STATED_PURPOSE_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_LONGER_KEEPING_NEEDS_A_PURPOSE',
          `An agreement to longer keeping states what for, in ${STATED_PURPOSE_MIN_LENGTH} characters at least.`,
        ),
      );
    }
    const validUntil = dto.validUntil ? dayFromIso(dto.validUntil) : null;
    if (
      validUntil === null ||
      Number.isNaN(validUntil.getTime()) ||
      validUntil.getTime() <= todayInJordan().getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_LONGER_KEEPING_NEEDS_A_PERIOD',
          'An agreement to longer keeping states its last day, and that day is after today.',
        ),
      );
    }
    return { statedPurpose, validUntil };
  }

  private async load(id: string): Promise<ConsentRecordRow> {
    const record = await this.repo.findById(id);
    if (!record) {
      throw new NotFoundException(`Consent record ${id} not found.`);
    }
    return record;
  }

  private assertWithdrawable(record: ConsentRecordRow): void {
    if (!record.granted) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_WAS_NEVER_GRANTED',
          `Consent record ${record.id} was never granted — there is nothing to withdraw.`,
        ),
      );
    }
    if (record.withdrawnAt !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'CONSENT_ALREADY_WITHDRAWN',
          `Consent record ${record.id} is already withdrawn.`,
        ),
      );
    }
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Consent audit (${input.action} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}

function withdrawalFacts(
  dto: ConfirmConsentWithdrawalDto,
  withdrawnAt: Date,
  actorUserId: string,
): WithdrawalFacts {
  return {
    withdrawnAt,
    withdrawnByUserId: actorUserId,
    withdrawalReason: dto.reason || null,
    ...(dto.toldChannel
      ? {
          withdrawalToldOn: registerDay(withdrawnAt),
          withdrawalToldChannel: dto.toldChannel,
          withdrawalToldByUserId: actorUserId,
        }
      : {}),
  };
}
