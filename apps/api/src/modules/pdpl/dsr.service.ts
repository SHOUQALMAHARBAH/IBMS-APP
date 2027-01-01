import { WorkingCalendarService } from '../calendar/working-calendar.service';
import { businessDayOptionsFor } from '../calendar/working-calendar.config';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type {
  DataSubjectRequest,
  DsrIntakeChannel,
  DsrOtherSubjectKind,
  DsrRequesterCapacity,
} from '@ibms/db';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import {
  DsrRepository,
  type DataSubjectRequestWithAct,
} from '../../repositories/dsr.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { LegalHoldRepository } from '../../repositories/legal-hold.repository';
import { RetentionArchiveRepository } from '../../repositories/retention-archive.repository';
import { erasureRefusedWhileBlocked } from './retention-archive.config';
import {
  applyDsrExtension,
  canApplyDsrExtension,
  deriveDsrView,
  dsrCreateAuditSnapshot,
  dsrSlaWorkflowFor,
  dsrUpdateAuditSnapshot,
  isDsrClosed,
  isDsrProcessed,
  type DataSubjectRequestView,
} from './dsr.config';
import type { CreateDsrDto } from './dto/create-dsr.dto';
import type { AssignDsrDto } from './dto/assign-dsr.dto';
import type { ApplyDsrExtensionDto } from './dto/apply-dsr-extension.dto';
import type { FulfilDsrDto } from './dto/fulfil-dsr.dto';
import type { PartiallyFulfilDsrDto } from './dto/partially-fulfil-dsr.dto';
import type { RejectDsrDto } from './dto/reject-dsr.dto';
import type { ListDsrQueryDto } from './dto/list-dsr-query.dto';
import type {
  RecordDsrAnswerDto,
  RecordDsrLegalAdviceDto,
  VerifyDsrIdentityDto,
} from './dto/dsr-step.dto';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { isoDay } from '../finance/money-day';
import { refusal } from '../../common/domain-refusal-codes';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import {
  endsConsents,
  isMarketingConsent,
  standsToday,
  withdrawnSince,
  type DsrTouched,
} from './dsr-handling.config';

/** Cap on a book-wide `DataSubjectRequest` list. */
const DSR_READ_LIMIT = 5000;

/**
 * M04 — Data Subject Request Management (backlog Part D, bundled under
 * Process #52 "Data Protection Compliance"). Logs an Access/Correction/
 * Deletion/Objection request, moves it through
 * `WORKFLOW_TRANSITIONS.DataSubjectRequest` (`RECEIVED -> IDENTITY_VERIFIED
 * -> IN_PROGRESS -> {FULFILLED | PARTIALLY_FULFILLED | REJECTED} ->
 * CLOSED`, `REJECTED` also reachable straight from `RECEIVED` /
 * `IDENTITY_VERIFIED`), and tracks it against the generic `SlaTimerService`
 * engine's two DSR entries (`dsr_access_deletion` 15 business days,
 * `dsr_correction_objection` 10 — both with the DPO-then-General-Manager
 * two-stage escalation `SLA_REGISTRY` already defines).
 *
 * **Mandatory DPO sign-off before closure** (Part 5.2 /
 * maker-checker-segregation.md — CLAUDE.md's own summary names "DSR
 * closure" as covered): `close` (`dsr.close`) requires a DIFFERENT DPO
 * officer than whoever drove the terminal outcome (`processedByUserId`,
 * stamped by `fulfil`/`partiallyFulfil`/`reject`) — `assertDifferentActors`
 * + the `DataSubjectRequest_closure_maker_checker_distinct` CHECK. Both
 * `dsr.handle` and `dsr.close` are DPO-only, so this segregates between two
 * distinct DPO officers, not between roles.
 *
 * **DELETION never closes as fully fulfilled while an active Legal Hold
 * names this subject** (Process #52 widening, migration `20260916120000`
 * on M06's `LegalHold`): `fulfil()` runs a REAL, live
 * `LegalHoldRepository.hasActiveHoldForSubject()` check first — an
 * outright 422 if one exists, not just a staff checkbox. This closes a gap
 * that was honest when M04 first shipped (M06 didn't exist yet, so
 * `confirmNoOpenRetentionHold` was necessarily attestation-only) but went
 * stale once M06 landed with a real, queryable register and nobody wired
 * the two together. The `confirmNoOpenRetentionHold` attestation still
 * gates the case with NO formally-placed hold — a category's retention
 * period not yet elapsed is a real reason to hold off that this register
 * alone cannot detect (`fulfil-dsr.dto.ts`'s own header comment).
 *
 * Reads are audited (`isSensitiveDataAccess: true`) — a DSR is a data
 * subject's own exercise of a PDPL right (Access/Correction/Deletion/
 * Objection), the most privacy-central content this system holds, closer
 * in kind to `Claim`/`TransactionMonitoringAlert` (audited every read) than
 * to the Confidential-tier #33/#34/#41/#44/#45/#46/#51 no-audit precedent.
 */
@Injectable()
export class DsrService {
  private readonly logger = new Logger(DsrService.name);

  constructor(
    private readonly repo: DsrRepository,
    private readonly legalHolds: LegalHoldRepository,
    private readonly archive: RetentionArchiveRepository,
    private readonly workflow: WorkflowTransitionService,
    private readonly slaTimer: SlaTimerService,
    private readonly audit: AuditService,
    private readonly dutySegregation: DutySegregationService,
    // A shared REPOSITORY across modules, which is this codebase's rule — never a service. The gate needs
    // one fact: whether a correction was recorded against this request.
    private readonly customers: CustomerRepository,
    private readonly calendars: WorkingCalendarService,
  ) {}

  // --- 1. create (RECEIVED, "logged the same business day") ---------

  async create(
    dto: CreateDsrDto,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    const subjects = [
      dto.customerId,
      dto.insuredPersonId,
      dto.otherSubjectKind,
    ].filter(Boolean);
    if (
      subjects.length !== 1 ||
      Boolean(dto.otherSubjectKind) !== Boolean(dto.otherSubjectName)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_SUBJECT_EXACTLY_ONE',
          'Exactly one of a customer, an insured person and a named other person is the data subject.',
        ),
      );
    }
    const capacity = (dto.requesterCapacity ?? 'SELF') as DsrRequesterCapacity;
    const forAnother = capacity !== 'SELF';
    // PRIV-SOP-05 exception 3: nothing goes on for a request in another person's name without its paper.
    if (
      forAnother !== Boolean(dto.requesterName) ||
      forAnother !== Boolean(dto.authorityPaperId)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_REQUESTER_NEEDS_NAME_AND_PAPER',
          'Somebody who asks for another person gives his own name and the paper that lets him; whoever asks for himself gives neither.',
        ),
      );
    }
    if (dto.customerId && !(await this.repo.customerExists(dto.customerId))) {
      throw new NotFoundException(`Customer ${dto.customerId} not found.`);
    }
    const fileOfSubject = dto.insuredPersonId
      ? await this.repo.insuredPersonCustomer(dto.insuredPersonId)
      : (dto.customerId ?? null);
    if (dto.insuredPersonId && fileOfSubject === null) {
      throw new NotFoundException(
        `Insured person ${dto.insuredPersonId} not found.`,
      );
    }
    if (
      dto.dpoHandlerUserId &&
      !(await this.repo.userExists(dto.dpoHandlerUserId))
    ) {
      throw new NotFoundException(`User ${dto.dpoHandlerUserId} not found.`);
    }

    const workflowName = dsrSlaWorkflowFor(
      dto.type as DataSubjectRequest['type'],
    );
    const receivedAt = new Date();
    const slaDueAt = await this.slaTimer.computeDueAt(workflowName, receivedAt);

    const row = await this.repo.create({
      customerId: dto.customerId ?? null,
      insuredPersonId: dto.insuredPersonId ?? null,
      type: dto.type as DataSubjectRequest['type'],
      // Already trimmed by `CreateDsrDto`'s `@Transform(trimIfString)`, which runs BEFORE its
      // length check — the order that matters, because trimming here left three spaces
      // satisfying `@Length(3, …)` and storing an empty request. One trim, in the one place
      // where it also guards the floor.
      requestText: dto.requestText,
      // Cast to the ENUM, not to `DataSubjectRequest['intakeChannel']`: that is
      // `DsrIntakeChannel | null`, because the COLUMN is nullable for the requests that
      // predate it — and the repository's non-null input correctly refused it. The DTO
      // guarantees a value here; the column's nullability is about history, not about this.
      intakeChannel: dto.intakeChannel as DsrIntakeChannel,
      slaDueAt,
      dpoHandlerUserId: dto.dpoHandlerUserId ?? null,
      referredToDpoAt:
        dto.referToOfficer || dto.dpoHandlerUserId ? receivedAt : null,
      otherSubjectKind: (dto.otherSubjectKind ??
        null) as DsrOtherSubjectKind | null,
      otherSubjectName: dto.otherSubjectName ?? null,
      requesterCapacity: capacity,
      requesterName: dto.requesterName ?? null,
      authorityPaper: dto.authorityPaperId
        ? {
            paperId: dto.authorityPaperId,
            uploadedByUserId: actorUserId,
            customerId: fileOfSubject,
          }
        : null,
    });

    await this.startSlaTimerBestEffort(
      row.id,
      workflowName,
      slaDueAt,
      // The intake instant the statutory clock is based on — the same `receivedAt` the
      // deadline above is computed from.
      receivedAt,
      actorUserId,
    );

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'DataSubjectRequest',
      entityId: row.id,
      afterValue: dsrCreateAuditSnapshot(row),
      isSensitiveDataAccess: true,
    });

    return deriveDsrView(row, new Date());
  }

  /** Returns whether the timer(s) were actually created — `applyExtension`
   * uses this to decide whether it's safe to resolve the pre-extension
   * rows afterward (see its own comment). */
  private async startSlaTimerBestEffort(
    id: string,
    workflowName: string,
    dueAt: Date,
    /** The transaction's own date — see `StartSlaTimerParams.baseDate`. */
    baseDate: Date,
    actorUserId: string,
  ): Promise<boolean> {
    try {
      await this.slaTimer.startTimer({
        entityType: 'DataSubjectRequest',
        entityId: id,
        workflowName,
        dueAt,
        baseDate,
        actorUserId,
      });
      return true;
    } catch (err) {
      this.logger.warn(
        `DataSubjectRequest ${id}: failed to start its SLA timer — the request itself was logged: ${(err as Error).message}`,
      );
      return false;
    }
  }

  private async resolveSlaTimerBestEffort(
    id: string,
    workflowName: string,
    actorUserId: string,
    createdBefore?: Date,
  ): Promise<void> {
    try {
      await this.slaTimer.resolve({
        entityType: 'DataSubjectRequest',
        entityId: id,
        workflowName,
        actorUserId,
        createdBefore,
      });
    } catch (err) {
      this.logger.warn(
        `DataSubjectRequest ${id}: failed to resolve its SLA timer (non-fatal): ${(err as Error).message}`,
      );
    }
  }

  // --- 2. verify-identity (RECEIVED -> IDENTITY_VERIFIED) ------------

  async verifyIdentity(
    id: string,
    dto: VerifyDsrIdentityDto,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    const dsr = await this.load(id);
    if (dsr.status === 'IDENTITY_VERIFIED') {
      return deriveDsrView(dsr, new Date()); // idempotent
    }

    // A truly concurrent double-call races the engine's 0-row
    // ConflictException — reload and return idempotent if the row is now
    // IDENTITY_VERIFIED (the `start()` shape below, applied uniformly).
    try {
      await this.workflow.transition({
        entityType: 'DataSubjectRequest',
        entityId: id,
        toStatus: 'IDENTITY_VERIFIED',
        actorUserId,
        data: {
          identityVerifiedAt: new Date(),
          verificationMeans: dto.verificationMeans,
          verifiedByUserId: actorUserId,
          ...this.referredBy(dsr),
        },
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (now.status === 'IDENTITY_VERIFIED') {
          return deriveDsrView(now, new Date());
        }
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- 3. start (IDENTITY_VERIFIED -> IN_PROGRESS) -------------------

  async start(
    id: string,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    const dsr = await this.load(id);
    if (dsr.status === 'IN_PROGRESS') {
      return deriveDsrView(dsr, new Date()); // idempotent
    }

    // Engine validates the from-state (RECEIVED -> 422, must verify identity
    // first) and drives IDENTITY_VERIFIED -> IN_PROGRESS. A truly concurrent
    // double-start races the 0-row ConflictException from the engine —
    // reload and return idempotent if the row is now IN_PROGRESS (the
    // #42 `ComplaintService.start` shape).
    try {
      await this.workflow.transition({
        entityType: 'DataSubjectRequest',
        entityId: id,
        toStatus: 'IN_PROGRESS',
        actorUserId,
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (now.status === 'IN_PROGRESS') return deriveDsrView(now, new Date());
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  /** Whoever works on a request has it: one that nobody referred was referred by that. */
  private referredBy(dsr: DataSubjectRequest): { referredToDpoAt: Date } {
    return { referredToDpoAt: dsr.referredToDpoAt ?? new Date() };
  }

  /** PRIV-SOP-05 step 2 — whoever received it hands it to the data-protection officer. */
  async refer(
    id: string,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    const { count } = await this.repo.refer(id, new Date());
    const dsr = await this.load(id);
    if (count === 0) {
      if (dsr.referredToDpoAt === null)
        this.assertNotProcessedOrClosed(dsr, 'referred');
      return deriveDsrView(dsr, new Date()); // idempotent
    }
    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  /** PRIV-SOP-05 exception 2 — kept beside the request; it decides nothing by itself. */
  async recordLegalAdvice(
    id: string,
    dto: RecordDsrLegalAdviceDto,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    await this.load(id);
    const { count } = await this.repo.recordLegalAdvice(
      id,
      dto.legalAdviceNote,
    );
    if (count === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_CLOSED_TAKES_NOTHING_MORE',
          `Data Subject Request ${id} is closed.`,
        ),
      );
    }
    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  /** PRIV-SOP-05 step 9 — the day he was answered and the way. Every kind is closed only after it. */
  async recordAnswer(
    id: string,
    dto: RecordDsrAnswerDto,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    const dsr = await this.load(id);
    if (!isDsrProcessed(dsr.status) && !isDsrClosed(dsr.status)) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_ANSWER_NEEDS_AN_OUTCOME',
          `Data Subject Request ${id} is ${dsr.status}: he is answered after it is decided.`,
        ),
      );
    }
    const answeredOn = dayFromIso(dto.answeredOn);
    this.assertToldBetween(answeredOn, dsr.receivedAt);
    const decision = (await this.repo.outcomesOf(id)).at(-1);
    if (decision && answeredOn < todayInJordan(decision.recordedAt)) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_ANSWER_BEFORE_ITS_DECISION',
          `Data Subject Request ${id}: he is answered on the day it was decided or after it.`,
          { اليوم: isoDay(todayInJordan(decision.recordedAt)) },
        ),
      );
    }
    const { count } = await this.repo.recordAnswer(id, {
      answeredOn,
      answeredChannel: dto.answeredChannel as DsrIntakeChannel,
      answeredByUserId: actorUserId,
    });
    if (count === 0) {
      throw new ConflictException(
        refusal(
          'DSR_ANSWER_ALREADY_RECORDED',
          `Data Subject Request ${id}: the day he was answered is already recorded.`,
        ),
      );
    }
    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  /** A day he was told something is not before his request and not still to come. */
  private assertToldBetween(day: Date, receivedAt: Date): void {
    if (day < todayInJordan(receivedAt) || day > todayInJordan()) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_TOLD_DAY_OUT_OF_RANGE',
          'The day he was told is not before the day his request arrived and not after today.',
        ),
      );
    }
  }

  // --- 4. assign / reassign the DPO handler --------------------------

  async assign(
    id: string,
    dto: AssignDsrDto,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    const dsr = await this.load(id);
    this.assertNotProcessedOrClosed(dsr, 'reassigned');
    if (!(await this.repo.userExists(dto.dpoHandlerUserId))) {
      throw new NotFoundException(`User ${dto.dpoHandlerUserId} not found.`);
    }

    const res = await this.repo.recordHandlerAssignment(
      id,
      dto.dpoHandlerUserId,
      this.referredBy(dsr).referredToDpoAt,
    );
    if (res.count === 0) {
      const now = await this.load(id);
      this.assertNotProcessedOrClosed(now, 'reassigned');
      throw new ConflictException(
        `Data Subject Request ${id} changed concurrently — reload and retry.`,
      );
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- 5. apply-extension (ACCESS only, +15 business days, once) ----

  async applyExtension(
    id: string,
    dto: ApplyDsrExtensionDto,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    const dsr = await this.load(id);
    this.assertNotProcessedOrClosed(dsr, 'extended');
    if (!canApplyDsrExtension(dsr.type)) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_EXTENSION_IS_ACCESS_ONLY',
          `Data Subject Request ${id} is type ${dsr.type} — the +15 business-day extension is ACCESS-only.`,
        ),
      );
    }
    if (dsr.accessExtensionAppliedAt !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_EXTENSION_ALREADY_USED',
          `Data Subject Request ${id} has already used its one extension.`,
        ),
      );
    }

    const extensionNoticeSentOn = dayFromIso(dto.noticeSentOn);
    this.assertToldBetween(extensionNoticeSentOn, dsr.receivedAt);
    if (extensionNoticeSentOn > todayInJordan(dsr.slaDueAt)) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_EXTENSION_TOLD_TOO_LATE',
          `Data Subject Request ${id}: he is told of the extension before the first period ends.`,
        ),
      );
    }

    /*
     * 🔴 THE OFFICE'S OWN WORKING DAYS — owner decision 200. The one allowed PDPL extension is
     * fifteen days THIS OFFICE was open; before this it was fifteen days on a hard-coded
     * Friday+Saturday with no public holidays, on a statutory deadline.
     */
    const newSlaDueAt = applyDsrExtension(
      dsr.slaDueAt,
      businessDayOptionsFor(await this.calendars.forOffice()),
    );
    const appliedAt = new Date();
    const res = await this.repo.applyExtension(
      id,
      newSlaDueAt,
      dto.reason,
      appliedAt,
      {
        extensionNoticeSentOn,
        extensionNoticeChannel: dto.noticeChannel as DsrIntakeChannel,
      },
    );
    if (res.count === 0) {
      throw new ConflictException(
        `Data Subject Request ${id} changed concurrently — reload and retry.`,
      );
    }

    // Best-effort re-basing via two calls to the existing public engine API
    // (no "update dueAt" method exists — see dsr.config.ts's header
    // comment), deliberately ordered START-then-resolve, not the naive
    // resolve-then-start: the old and new rows share the same
    // `workflowName` (the DSR's type never changes on extension), so
    // `resolve()`'s own `startsWith` match would otherwise also catch rows
    // `startTimer()` just created — `rebaseCutoff` (captured before either
    // call) plus `resolve()`'s `createdBefore` filter excludes them.
    // Consequences of a partial failure under this ordering are always the
    // safer of the two possible bad states: if `startTimer` itself fails,
    // `resolve` is skipped entirely and the pre-extension timer(s) are left
    // open — a false-EARLY escalation against the now-superseded deadline a
    // human can dismiss, not a silent gap with no open timer covering this
    // DSR at all. If `startTimer` succeeds but the follow-up `resolve`
    // fails, the pre-extension rows simply stay open alongside the new
    // ones — a harmless, human-visible duplicate, not lost coverage.
    const workflowName = dsrSlaWorkflowFor(dsr.type);
    const rebaseCutoff = new Date();
    const started = await this.startSlaTimerBestEffort(
      id,
      workflowName,
      newSlaDueAt,
      // The extension is being applied NOW; `rebaseCutoff` is that instant and is already
      // captured for the resolve below, so one value serves both.
      rebaseCutoff,
      actorUserId,
    );
    if (started) {
      await this.resolveSlaTimerBestEffort(
        id,
        workflowName,
        actorUserId,
        rebaseCutoff,
      );
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- 6. fulfil (IN_PROGRESS -> FULFILLED) --------------------------

  async fulfil(
    id: string,
    dto: FulfilDsrDto,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    const dsr = await this.load(id);
    if (dsr.status === 'FULFILLED') {
      return deriveDsrView(dsr, new Date()); // idempotent
    }
    const reason = this.assertOutcomeReason(id, dto.reason);
    if (dsr.type === 'DELETION') {
      const hasActiveHold = await this.legalHolds.hasActiveHoldForSubject({
        customerId: dsr.customerId,
        insuredPersonId: dsr.insuredPersonId,
      });
      if (hasActiveHold) {
        throw new UnprocessableEntityException(
          refusal(
            'DSR_HOLD_BLOCKS_FULL_FULFILMENT',
            `Data Subject Request ${id} cannot be marked fully fulfilled — an active Legal Hold names this data subject. Use partially-fulfil, referencing the hold, until it is released.`,
          ),
        );
      }
      // CONDITION 4 OF THE ARCHIVED STATE (batch 5 group 7c) — ERASURE IS REFUSED IN THE BLOCKED
      // PHASE EVEN IF THE CUSTOMER ASKS, and the refusal carries its articles.
      //
      // A LIVE check and not a confirmation flag, for the same reason the CORRECTION branch below
      // uses one: whether a record is blocked is derived from dates the system holds, so there is
      // nothing for an officer to attest to. Asking them to confirm it would turn a computable fact
      // into an opinion.
      //
      // IT RUNS BEFORE THE ATTESTATION, deliberately. Order matters here the way art. 3/a's order
      // mattered: refuse on the thing the caller cannot change by editing the request. An officer
      // who ticks `confirmNoOpenRetentionHold` and is then told about a statutory block has been
      // asked to affirm something the system was about to contradict.
      // An erased customer's records are still in their period and still in the counts; the erasure
      // the request asked for has nevertheless happened, so there is nothing left to refuse.
      const erased = await this.isErased(dsr);
      const blocked = erased
        ? []
        : await this.archive.blockedCountsForSubject({
            customerId: dsr.customerId,
            insuredPersonId: dsr.insuredPersonId,
          });
      if (blocked.length > 0) {
        throw new UnprocessableEntityException(
          refusal(
            'DSR_BLOCKED_RECORDS_STOP_ERASURE',
            erasureRefusedWhileBlocked({ dsrId: id, blocked }),
          ),
        );
      }

      if (dto.confirmNoOpenRetentionHold !== true) {
        throw new UnprocessableEntityException(
          refusal(
            'DSR_DELETION_NEEDS_HOLD_CONFIRMATION',
            `Data Subject Request ${id} is a DELETION request — it cannot be marked fully fulfilled without confirming no retention hold applies (confirmNoOpenRetentionHold: true). Use partially-fulfil if one does.`,
          ),
        );
      }

      // Module 11 — a customer's file is erased in one way: a disposal batch two people approved. A
      // request marked done before that would say his data is gone while it is still here.
      if (dsr.customerId !== null && !erased) {
        throw new UnprocessableEntityException(
          refusal(
            'DSR_ERASURE_NOT_DONE_YET',
            `Data Subject Request ${id}: the customer's file has not been erased. Record that it is kept, or answer the request in part.`,
          ),
        );
      }
    }
    if (endsConsents(dsr.type)) await this.assertConsentsEnded(dsr);
    const copyHandedOverNote = await this.assertCopyHandedOver(dsr, dto);
    if (dsr.type === 'CORRECTION') {
      // NO FALSE CLOSURE. The owner's requirement 4.
      //
      // A CORRECTION request could be marked FULFILLED on a staff member's word alone, with nothing in
      // the system able to verify the data changed — and until this week nothing COULD change it
      // (IMPROVEMENTS § 3.14). A closed request with nothing behind it is worse than an open one: the
      // open one is visible, and the falsely closed one is the record a regulator reads.
      //
      // A LIVE check, deliberately, and not a confirmation flag. The DELETION branch above uses both — a
      // live Legal Hold read AND an attestation — because a hold can exist that the officer must
      // acknowledge. Here there is nothing to acknowledge: either a correction was recorded against this
      // request or it was not, and asking the officer to confirm it would reintroduce exactly the
      // attestation this replaces.
      const corrections = await this.customers.countCorrectionsForDsr(id);
      if (corrections === 0) {
        throw new UnprocessableEntityException(
          refusal(
            'DSR_CORRECTION_NOT_RECORDED',
            `Data Subject Request ${id} is a CORRECTION request and no correction has been recorded against it. Correct the customer's details first (the correction records this request's id), or use partially-fulfil to say what was done and why the rest could not be.`,
          ),
        );
      }
    }

    const touched = await this.touchedBy(dsr);
    const workflowName = dsrSlaWorkflowFor(dsr.type);
    try {
      await this.workflow.transition({
        entityType: 'DataSubjectRequest',
        entityId: id,
        toStatus: 'FULFILLED',
        actorUserId,
        data: {
          processedByUserId: actorUserId,
          // Persist the DELETION attestation this guard just required — a
          // @code-reviewer MAJOR on the first pass: the flag was validated
          // in-memory and then discarded, leaving no record of which DPO
          // officer attested "no retention hold applies" before closing a
          // Deletion request as fully fulfilled.
          ...(dsr.type === 'DELETION'
            ? { noOpenRetentionHoldConfirmedAt: new Date() }
            : {}),
          ...(copyHandedOverNote === null ? {} : { copyHandedOverNote }),
        },
        inTransaction: (tx) =>
          this.repo.recordOutcome(tx, {
            dsrId: id,
            outcome: 'DONE',
            reason,
            touched,
            recordedByUserId: actorUserId,
          }),
        sideEffect: () =>
          this.resolveSlaTimerBestEffort(id, workflowName, actorUserId),
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (now.status === 'FULFILLED') return deriveDsrView(now, new Date());
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  /**
   * OWNER DECISION 242/7 — «نسخة من بياناته» is done only after the copy was downloaded, or with a
   * written line on how it was handed over.
   *
   * The download is a fact this system holds (the audit row `GET /dsr/:id/copy` writes before the
   * file leaves), so it is READ and never attested. A request of an insured person has no copy
   * here to download — his data stands on another customer's file — so his is done with the line
   * alone. Answering in part and refusing are other acts and ask for neither.
   */
  private async assertCopyHandedOver(
    dsr: DataSubjectRequest,
    dto: FulfilDsrDto,
  ): Promise<string | null> {
    const note = dto.copyHandedOverNote?.trim() ?? '';
    if (dsr.type !== 'ACCESS') {
      if (note === '') return null;
      throw new UnprocessableEntityException(
        refusal(
          'DSR_COPY_NOTE_IS_FOR_ACCESS_ONLY',
          `Data Subject Request ${dsr.id} is ${dsr.type}: how a copy was handed over belongs to a request to see his data.`,
        ),
      );
    }
    if (note !== '' && note.length < DECLARATION_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_COPY_HAND_OVER_NOTE_TOO_SHORT',
          `Data Subject Request ${dsr.id}: how the copy was handed over is written in ${DECLARATION_REASON_MIN_LENGTH} characters at least.`,
          { العدد: DECLARATION_REASON_MIN_LENGTH },
        ),
      );
    }
    if (note !== '') return note;
    if (dsr.customerId === null) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_COPY_HAND_OVER_NOT_WRITTEN',
          `Data Subject Request ${dsr.id} is an insured person's: no copy is downloaded here, so write how his data was handed to him.`,
        ),
      );
    }
    if ((await this.repo.copyTakenAt(dsr.id)) === null) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_COPY_NOT_YET_HANDED_OVER',
          `Data Subject Request ${dsr.id}: the copy of his data was not downloaded. Download it, or write how the copy was handed over.`,
        ),
      );
    }
    return null;
  }

  /** Module 11 item 12 — an objection, a hiding or a withdrawal is not «done» while nothing stopped. */
  private async assertConsentsEnded(dsr: DataSubjectRequest): Promise<void> {
    const consents = await this.repo.consentsOfSubject(dsr);
    if (dsr.type === 'CONSENT_WITHDRAWAL') {
      if (withdrawnSince(consents, dsr.receivedAt).length === 0) {
        throw new UnprocessableEntityException(
          refusal(
            'DSR_NO_CONSENT_WITHDRAWN',
            `Data Subject Request ${dsr.id} asks to take back a consent and none was taken back since it arrived.`,
          ),
        );
      }
      return;
    }
    if (consents.some((c) => isMarketingConsent(c) && standsToday(c))) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_MARKETING_CONSENT_STANDS',
          `Data Subject Request ${dsr.id}: his agreement to marketing still stands, so the office would go on writing to him.`,
        ),
      );
    }
  }

  private async isErased(dsr: DataSubjectRequest): Promise<boolean> {
    if (dsr.customerId === null) return false;
    const customer = await this.repo.customerFile(dsr.customerId);
    return customer?.identityErasedAt != null;
  }

  private assertOutcomeReason(id: string, reason: string | undefined): string {
    const text = reason?.trim() ?? '';
    if (text.length < DECLARATION_REASON_MIN_LENGTH) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_OUTCOME_NEEDS_A_REASON',
          `Data Subject Request ${id}: an outcome is recorded with its reason, ${DECLARATION_REASON_MIN_LENGTH} characters at least.`,
        ),
      );
    }
    return text;
  }

  /** What was really done about this request, read from what is recorded and never typed. */
  private async touchedBy(dsr: DataSubjectRequest): Promise<DsrTouched[]> {
    if (dsr.type === 'ACCESS') {
      return (await this.repo.copyTakenAt(dsr.id)) ? ['COPY_GIVEN'] : [];
    }
    if (dsr.type === 'CORRECTION') {
      return (await this.customers.countCorrectionsForDsr(dsr.id)) > 0
        ? ['CUSTOMER_DETAILS']
        : [];
    }
    if (dsr.type === 'DELETION') {
      return (await this.isErased(dsr)) ? ['CUSTOMER_FILE'] : [];
    }
    const ended = withdrawnSince(
      await this.repo.consentsOfSubject(dsr),
      dsr.receivedAt,
    );
    return [
      ...(ended.some(isMarketingConsent) ? ['MARKETING_CONSENT' as const] : []),
      ...(ended.some((c) => !isMarketingConsent(c))
        ? ['OTHER_CONSENT' as const]
        : []),
    ];
  }

  // --- 7. partially-fulfil (IN_PROGRESS -> PARTIALLY_FULFILLED) -----

  async partiallyFulfil(
    id: string,
    dto: PartiallyFulfilDsrDto,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    const dsr = await this.load(id);
    if (dsr.status === 'PARTIALLY_FULFILLED') {
      if (
        dsr.retentionScheduleReference === dto.retentionScheduleReference &&
        dsr.partialFulfilmentJustification ===
          dto.partialFulfilmentJustification
      ) {
        return deriveDsrView(dsr, new Date()); // idempotent
      }
      throw new ConflictException(
        `Data Subject Request ${id} is already PARTIALLY_FULFILLED with a different reference/justification.`,
      );
    }

    const reason = this.assertOutcomeReason(
      id,
      dto.partialFulfilmentJustification,
    );
    const touched = await this.touchedBy(dsr);
    const workflowName = dsrSlaWorkflowFor(dsr.type);
    try {
      await this.workflow.transition({
        entityType: 'DataSubjectRequest',
        entityId: id,
        toStatus: 'PARTIALLY_FULFILLED',
        actorUserId,
        data: {
          retentionScheduleReference: dto.retentionScheduleReference,
          partialFulfilmentJustification: dto.partialFulfilmentJustification,
          processedByUserId: actorUserId,
        },
        inTransaction: (tx) =>
          this.repo.recordOutcome(tx, {
            dsrId: id,
            outcome: 'PARTLY_DONE',
            reason,
            touched,
            recordedByUserId: actorUserId,
          }),
        sideEffect: () =>
          this.resolveSlaTimerBestEffort(id, workflowName, actorUserId),
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (
          now.status === 'PARTIALLY_FULFILLED' &&
          now.retentionScheduleReference === dto.retentionScheduleReference &&
          now.partialFulfilmentJustification ===
            dto.partialFulfilmentJustification
        ) {
          return deriveDsrView(now, new Date());
        }
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- 8. reject (RECEIVED | IDENTITY_VERIFIED | IN_PROGRESS -> REJECTED) --

  async reject(
    id: string,
    dto: RejectDsrDto,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    const dsr = await this.load(id);
    if (dsr.status === 'REJECTED') {
      if (dsr.rejectionReason === dto.reason) {
        return deriveDsrView(dsr, new Date()); // idempotent
      }
      throw new ConflictException(
        `Data Subject Request ${id} is already REJECTED with a different reason.`,
      );
    }

    const reason = this.assertOutcomeReason(id, dto.reason);
    const workflowName = dsrSlaWorkflowFor(dsr.type);
    try {
      await this.workflow.transition({
        entityType: 'DataSubjectRequest',
        entityId: id,
        toStatus: 'REJECTED',
        actorUserId,
        data: {
          rejectionReason: dto.reason,
          processedByUserId: actorUserId,
          ...this.referredBy(dsr),
        },
        inTransaction: (tx) =>
          this.repo.recordOutcome(tx, {
            dsrId: id,
            outcome: 'REFUSED',
            reason,
            touched: [],
            recordedByUserId: actorUserId,
          }),
        sideEffect: () =>
          this.resolveSlaTimerBestEffort(id, workflowName, actorUserId),
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (now.status === 'REJECTED' && now.rejectionReason === dto.reason) {
          return deriveDsrView(now, new Date());
        }
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- 9. close ({PARTIALLY_FULFILLED | FULFILLED | REJECTED} -> CLOSED) --
  // Mandatory DPO sign-off — see this class's own header comment.

  async close(
    id: string,
    actorUserId: string,
    /** Part 4 — present only when the checker is also the maker in an office that declared COMBINED. */
    combinedDutyReason?: string,
  ): Promise<DataSubjectRequestView> {
    const dsr = await this.load(id);
    if (isDsrClosed(dsr.status)) {
      return deriveDsrView(dsr, new Date()); // idempotent
    }
    if (!isDsrProcessed(dsr.status)) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_CLOSURE_NEEDS_AN_OUTCOME',
          `Data Subject Request ${id} is ${dsr.status} — it must be FULFILLED, PARTIALLY_FULFILLED, or REJECTED before closure.`,
        ),
      );
    }
    if (dsr.answeredOn === null) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_CLOSE_NEEDS_THE_ANSWER',
          `Data Subject Request ${id}: record the day he was answered and the way before it is closed.`,
        ),
      );
    }
    // Fail CLOSED, not open: a processed DSR with no recorded processor
    // means the segregation check has nothing to compare against — reject
    // rather than pass `?? ''` (which no real actorUserId can equal). No
    // code path produces this today (fulfil/partiallyFulfil/reject all
    // persist processedByUserId in the same write as the status), but the
    // guard must not silently no-op if one ever does (the #42 `Complaint.
    // close` precedent).
    if (!dsr.processedByUserId) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_HAS_NO_PROCESSOR',
          `Data Subject Request ${id} is ${dsr.status} but has no recorded processor — closure sign-off cannot be verified.`,
        ),
      );
    }
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'DataSubjectRequest_closure_maker_checker_distinct',
      makerId: dsr.processedByUserId,
      checkerId: actorUserId,
      entityId: id,
      context: 'DataSubjectRequest.close',
      actorUserId,
      reason: combinedDutyReason,
    });

    try {
      await this.workflow.transition({
        entityType: 'DataSubjectRequest',
        entityId: id,
        toStatus: 'CLOSED',
        actorUserId,
        data: {
          closedByUserId: actorUserId,
          closedAt: new Date(),
          closureCombinedDutyActId: combinedDutyActId,
        },
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (isDsrClosed(now.status)) return deriveDsrView(now, new Date());
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- reads -----------------------------------------------------

  /**
   * Stop this request's clock — every open timer on it, for one stated reason.
   *
   * A request does not have A clock: measured, one carries four `SlaTimer` rows (two
   * escalation stages, and a second pair once an extension re-bases the deadline). The
   * engine's `pauseForEntity` covers all of them, because pausing one of four looks
   * exactly like a control that worked while the request still escalates.
   */
  async pauseSla(
    id: string,
    reason: string,
    actor: AuthenticatedUser,
  ): Promise<{ paused: number; alreadyPaused: number; open: number }> {
    const dsr = await this.load(id);
    if (dsr.closedAt !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_CLOSED_CLOCK_ALREADY_STOPPED',
          `Request ${id} is closed. A closed request's clock has already stopped — there is nothing to pause.`,
        ),
      );
    }
    const result = await this.slaTimer.pauseForEntity(
      'DataSubjectRequest',
      id,
      reason,
      actor.id,
    );
    if (result.open === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_HAS_NO_RUNNING_CLOCK',
          `Request ${id} has no running clock to pause.`,
        ),
      );
    }
    return result;
  }

  async resumeSla(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{ resumed: number; notPaused: number }> {
    await this.load(id);
    return this.slaTimer.resumeForEntity('DataSubjectRequest', id, actor.id);
  }

  async get(id: string, actorUserId: string): Promise<DataSubjectRequestView> {
    const dsr = await this.load(id);
    await this.safeAudit({
      userId: actorUserId,
      action: 'READ',
      entityType: 'DataSubjectRequest',
      entityId: id,
      afterValue: { dataSubjectRequestId: id },
      isSensitiveDataAccess: true,
    });
    // The clock state on the DETAIL read only — a list would pay one timer query per row
    // for a figure no list shows.
    const slaClock = await this.slaTimer.entityClockState(
      'DataSubjectRequest',
      id,
    );
    return { ...deriveDsrView(dsr, new Date()), slaClock };
  }

  async list(
    query: ListDsrQueryDto,
    actorUserId: string,
  ): Promise<
    (DataSubjectRequestView & {
      insuredPersonName: string | null;
      customer: {
        customerNumber: number;
        name: string | null;
        erased: boolean;
      } | null;
    })[]
  > {
    const now = new Date();
    const rows = await this.repo.findMany(
      {
        customerId: query.customerId,
        insuredPersonId: query.insuredPersonId,
        status: query.status,
        type: query.type,
        dpoHandlerUserId: query.dpoHandlerUserId,
      },
      DSR_READ_LIMIT,
    );
    if (rows.length >= DSR_READ_LIMIT) {
      this.logger.warn(
        `Data Subject Request list truncated at ${DSR_READ_LIMIT} rows — narrow with customerId / insuredPersonId / status / type / dpoHandlerUserId.`,
      );
    }
    await this.safeAudit({
      userId: actorUserId,
      action: 'READ',
      entityType: 'DataSubjectRequest',
      entityId: 'list',
      afterValue: { count: rows.length },
      isSensitiveDataAccess: rows.length > 0,
    });
    const [names, customers] = await Promise.all([
      this.repo.insuredPersonNames(
        rows.flatMap((r) => r.insuredPersonId ?? []),
      ),
      this.repo.customersNamed(rows.flatMap((r) => r.customerId ?? [])),
    ]);
    return rows.map((r) => ({
      ...deriveDsrView(r, now),
      insuredPersonName: r.insuredPersonId
        ? (names.get(r.insuredPersonId) ?? null)
        : null,
      customer: r.customerId ? (customers.get(r.customerId) ?? null) : null,
    }));
  }

  // --- helpers -------------------------------------------------

  /**
   * One read, one shape — including the combined-duty relation.
   *
   * Widened here rather than making the row type's field optional. An optional field would have kept
   * every existing caller compiling and let the next one pass a row whose act state nobody knows;
   * requiring it turned this into a handful of compile errors that named each site, which is the
   * whole value of the strict shape.
   */
  private async load(id: string): Promise<DataSubjectRequestWithAct> {
    const dsr = await this.repo.findById(id);
    if (!dsr) {
      throw new NotFoundException(`Data Subject Request ${id} not found.`);
    }
    return dsr;
  }

  private assertNotProcessedOrClosed(
    dsr: DataSubjectRequest,
    verb: string,
  ): void {
    if (isDsrClosed(dsr.status) || isDsrProcessed(dsr.status)) {
      throw new UnprocessableEntityException(
        refusal(
          'DSR_STATE_FORBIDS_THAT_STEP',
          `Data Subject Request is ${dsr.status} — it cannot be ${verb}.`,
        ),
      );
    }
  }

  private async reloadAndAuditUpdate(
    id: string,
    actorUserId: string,
  ): Promise<DataSubjectRequestView> {
    const after = await this.load(id);
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'DataSubjectRequest',
      entityId: after.id,
      afterValue: dsrUpdateAuditSnapshot(after),
      isSensitiveDataAccess: true,
    });
    return deriveDsrView(after, new Date());
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `DataSubjectRequest audit (${input.action} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}
