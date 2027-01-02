import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import {
  DisposalBatchRepository,
  type DisposalBatchWithAct,
} from '../../repositories/disposal-batch.repository';
import { LegalHoldRepository } from '../../repositories/legal-hold.repository';
import {
  DISPOSAL_BATCH_SLA_WORKFLOW,
  ERASURE_WINDOW_WORKFLOW,
  IDENTITY_ERASED_METHOD,
  deriveDisposalBatchView,
  disposalBatchAuditSnapshot,
  type DisposalBatchView,
} from './disposal-batch.config';
import { DestructionCertificateService } from './destruction-certificate.service';
import type { IssueCertificateDto } from './dto/destruction-certificate.dto';
import type { CreateDisposalBatchDto } from './dto/create-disposal-batch.dto';
import type { ListDisposalBatchesQueryDto } from './dto/list-disposal-batches-query.dto';
import { ErasureRepository } from '../../repositories/erasure.repository';
import { UserRepository } from '../../repositories/user.repository';
import { ErasureService } from '../record-life/erasure.service';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { refusal } from '../../common/domain-refusal-codes';

const P2002 = 'P2002';

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === P2002
  );
}

const alreadyNamed = () =>
  new ConflictException(
    refusal(
      'DISPOSAL_RECORD_ALREADY_NAMED',
      'One of these customers is already named in another disposal batch.',
    ),
  );

/** What the erasure's audit row says of a line: the id of whom it names, and never a name. */
const subjectOf = (item: {
  customerId: string | null;
  leadId?: string | null;
}) => (item.leadId ? { leadId: item.leadId } : { customerId: item.customerId });

/**
 * OWNER DECISION 242/1 — which case of the one function a line is: a line is a lead's only when it
 * carries a lead's id, and every other line is a customer's, as every line was before.
 */
const caseOf = (item: { leadId?: string | null }) =>
  item.leadId ? ('LEAD' as const) : ('CUSTOMER' as const);

/**
 * M06 — Disposal Batch (backlog Part D §5.1, Process #52). Dual control,
 * strictly linear (`WORKFLOW_TRANSITIONS.DisposalBatch`, pre-seeded ahead
 * of this module): `NOMINATED -> MANAGER_APPROVED -> DPO_APPROVED ->
 * EXECUTED -> CLOSED`.
 *
 *   - `nominate` (`retention.dispose.nominate`, Manager) — the maker.
 *   - `managerApprove` (same permission) — a checkpoint before DPO review,
 *     not a second distinct actor: the model has no separate
 *     `managerApprovedByUserId` column, only a timestamp, and the DB CHECK
 *     compares `dpoApprovedByUserId` against `nominatedByUserId` — never
 *     against a manager-approval identity that doesn't exist as a column.
 *   - `dpoApprove` (`retention.dispose.approve`, DPO) — the checker.
 *     `assertDifferentActors` + the pre-existing
 *     `DisposalBatch_maker_checker_distinct` CHECK both guard
 *     `dpoApprovedByUserId != nominatedByUserId`. Stamps `slaDueAt` (30
 *     calendar days from HERE, not from nomination — the model's own field
 *     comment sits after `dpoApprovedAt`) and starts the
 *     `disposal_batch_execution` SLA timer.
 *   - `execute` — a staff attestation that the named external destruction
 *     `method` happened; resolves the execution SLA timer.
 *   - `close` — REQUIRES a `CertificateOfDestruction` already attached
 *     (422 otherwise) — "no closing a disposal batch without one," the
 *     backlog's own words.
 *
 * **Legal Hold exclusion is re-checked at every dual-control step, not
 * just once at nomination** — a hold placed AFTER nomination but before an
 * approval must still block the next step, the #16 `RecommendationService`
 * "re-derive the approval gate from live data" discipline applied here.
 */
@Injectable()
export class DisposalBatchService {
  private readonly logger = new Logger(DisposalBatchService.name);

  constructor(
    private readonly repo: DisposalBatchRepository,
    private readonly legalHolds: LegalHoldRepository,
    private readonly workflow: WorkflowTransitionService,
    private readonly slaTimer: SlaTimerService,
    private readonly audit: AuditService,
    private readonly dutySegregation: DutySegregationService,
    private readonly erasure: ErasureService,
    private readonly erasures: ErasureRepository,
    private readonly users: UserRepository,
    private readonly certificates: DestructionCertificateService,
  ) {}

  /**
   * OWNER DECISION 240 — the batch NAMES its records. Every one of them is due today by the database's
   * own answer; one that is not is refused, and the refusal gives no reason (item 4 of the message
   * after decision 240: a suspicion report must read as «not due yet» and as nothing else).
   */
  async nominate(
    dto: CreateDisposalBatchDto,
    actor: { id: string; organizationId: string },
  ): Promise<DisposalBatchView> {
    const named = [...new Set(dto.customerIds ?? [])];
    // OWNER DECISION 242/1 — leads who never became customers, named on the same batch.
    const namedLeads = [...new Set(dto.leadIds ?? [])];
    // Said before «not due»: the list leaves out whoever a batch already names.
    if ((await this.erasures.countNamed(named, namedLeads)) > 0) {
      throw alreadyNamed();
    }
    if (named.length > 0) {
      const due = new Set(
        (await this.erasures.dueForErasure(actor.organizationId)).map(
          (c) => c.customerId,
        ),
      );
      if (named.some((id) => !due.has(id))) {
        throw new UnprocessableEntityException(
          refusal(
            'CUSTOMER_NOT_DUE_FOR_ERASURE',
            'One of the customers named is not due for erasure today. Read the list again.',
          ),
        );
      }
    }
    if (namedLeads.length > 0) {
      const dueLeads = new Set(
        (await this.erasures.leadsDueForErasure(actor.organizationId)).map(
          (l) => l.leadId,
        ),
      );
      // No reason is given: whether something is open in his name, a court stopped it, or the
      // office's period has not passed is not said about anybody.
      if (namedLeads.some((id) => !dueLeads.has(id))) {
        throw new UnprocessableEntityException(
          refusal(
            'LEAD_NOT_DUE_FOR_ERASURE',
            'One of the leads named is not offered for erasure today. Read the list again.',
          ),
        );
      }
    }
    let row: DisposalBatchWithAct;
    try {
      row = await this.repo.createNaming(named, namedLeads, actor.id);
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw alreadyNamed();
      }
      throw err;
    }
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'DisposalBatch',
      entityId: row.id,
      afterValue: {
        ...disposalBatchAuditSnapshot(row),
        customerIds: named,
        ...(namedLeads.length > 0 ? { leadIds: namedLeads } : {}),
      },
    });
    return this.toView(row, actor.id);
  }

  /** Who may be nominated today: the names, and nothing about anybody who is not on the list. */
  due(organizationId: string) {
    return this.erasures.dueForErasure(organizationId);
  }

  /**
   * OWNER DECISION 242/1 — the leads who never became customers and may be offered today: the name and
   * the day of the last contact, and nothing about any lead who is not on the list.
   */
  async dueLeads(organizationId: string) {
    const rows = await this.erasures.leadsDueForErasure(organizationId);
    return rows.map((l) => ({
      leadId: l.leadId,
      fullName: l.fullName,
      lastContactOn: l.lastContactOn.toISOString().slice(0, 10),
    }));
  }

  holdsOnEveryone(organizationId: string) {
    return this.erasures.holdsOnEveryone(organizationId);
  }

  async managerApprove(
    id: string,
    actorUserId: string,
  ): Promise<DisposalBatchView> {
    const batch = await this.load(id);
    if (batch.status === 'MANAGER_APPROVED') {
      return this.toView(batch, actorUserId); // idempotent
    }
    await this.assertNamesARecord(id);
    await this.assertNoActiveLegalHold(batch.retentionScheduleItemId);

    try {
      await this.workflow.transition({
        entityType: 'DisposalBatch',
        entityId: id,
        toStatus: 'MANAGER_APPROVED',
        actorUserId,
        data: {
          managerApprovedAt: new Date(),
          managerApprovedByUserId: actorUserId,
        },
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (now.status === 'MANAGER_APPROVED')
          return this.toView(now, actorUserId);
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  async dpoApprove(
    id: string,
    actorUserId: string,
    /** Part 4 — present only when the checker is also the maker in an office that declared COMBINED. */
    combinedDutyReason?: string,
  ): Promise<DisposalBatchView> {
    const batch = await this.load(id);
    if (batch.status === 'DPO_APPROVED') {
      return this.toView(batch, actorUserId); // idempotent
    }
    await this.assertNamesARecord(id);
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'DisposalBatch_maker_checker_distinct',
      makerId: batch.nominatedByUserId,
      checkerId: actorUserId,
      entityId: id,
      context: 'DisposalBatch.dpoApprove',
      actorUserId,
      reason: combinedDutyReason,
    });
    await this.assertNoActiveLegalHold(batch.retentionScheduleItemId);

    const dpoApprovedAt = new Date();
    const slaDueAt = await this.slaTimer.computeDueAt(
      DISPOSAL_BATCH_SLA_WORKFLOW,
      dpoApprovedAt,
    );

    try {
      await this.workflow.transition({
        entityType: 'DisposalBatch',
        entityId: id,
        toStatus: 'DPO_APPROVED',
        actorUserId,
        data: {
          dpoApprovedByUserId: actorUserId,
          dpoApprovedAt,
          slaDueAt,
          combinedDutyActId,
        },
        sideEffect: () =>
          this.startSlaTimerBestEffort(
            id,
            slaDueAt,
            dpoApprovedAt,
            actorUserId,
          ),
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (now.status === 'DPO_APPROVED') return this.toView(now, actorUserId);
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  /**
   * The erasure itself, record by record, through `erase_under_rule`. By hand once the days to change
   * one's mind have passed, or by the nightly job; both come here. The batch is EXECUTED when every
   * record in it was erased or cancelled, and one that is refused today stays where it is.
   */
  async execute(id: string, actorUserId: string): Promise<DisposalBatchView> {
    const batch = await this.load(id);
    if (batch.status === 'EXECUTED' || batch.status === 'CLOSED') {
      return this.toView(batch, actorUserId); // idempotent
    }
    if (batch.status !== 'DPO_APPROVED' || batch.dpoApprovedAt === null) {
      throw new ConflictException(
        refusal(
          'DISPOSAL_IS_NOT_APPROVED',
          `DisposalBatch ${id} is ${batch.status}: nothing is erased before both approvals.`,
        ),
      );
    }
    await this.assertNamesARecord(id);
    const runsAt = await this.runsAt(batch.dpoApprovedAt);
    if (runsAt > new Date()) {
      throw new ConflictException(
        refusal(
          'DISPOSAL_IS_WAITING',
          `The erasure runs from ${runsAt.toISOString()}. Until then it may be cancelled.`,
          { from: runsAt.toISOString().slice(0, 10) },
        ),
      );
    }
    const open = (await this.erasures.itemsOf([id])).filter(
      (i) => i.executedAt === null && i.cancelledAt === null,
    );
    for (const item of open) {
      // OWNER DECISION 242/1 — a line that names a lead is the function's LEAD case: the same batch,
      // the same two people and the same days, all read again by the database itself.
      const answer = await this.erasure.run(caseOf(item), item.id);
      if (answer.erased) {
        await this.safeAudit({
          userId: actorUserId,
          action: 'DELETE',
          entityType: 'DisposalBatchItem',
          entityId: item.id,
          afterValue: {
            disposalBatchId: id,
            ...subjectOf(item),
            identityErased: true,
          },
        });
      }
    }
    return this.settle(id, actorUserId);
  }

  /** One record is taken out of the batch, with a reason, while its identity still stands. */
  async cancelItem(
    id: string,
    itemId: string,
    reason: string,
    actorUserId: string,
  ): Promise<DisposalBatchView> {
    const item = await this.erasures.findItem(itemId);
    if (!item || item.disposalBatchId !== id) {
      throw new NotFoundException(`Disposal record ${itemId} not found.`);
    }
    if (!(await this.erasures.cancelItem(itemId, actorUserId, reason))) {
      throw new ConflictException(
        refusal(
          'DISPOSAL_ITEM_ALREADY_SETTLED',
          'This record was already erased or cancelled.',
        ),
      );
    }
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'DisposalBatchItem',
      entityId: itemId,
      afterValue: {
        disposalBatchId: id,
        ...subjectOf(item),
        cancelled: true,
        reason,
      },
    });
    return this.settle(id, actorUserId);
  }

  /** The nightly half: every approved batch whose days have passed. One failure does not stop the next. */
  async runDue(systemUserId: string): Promise<number> {
    let ran = 0;
    const now = new Date();
    for (const batch of await this.erasures.approvedBatchesWithOpenItems()) {
      if (batch.dpoApprovedAt === null) continue;
      if ((await this.runsAt(batch.dpoApprovedAt)) > now) continue;
      try {
        await this.execute(batch.id, systemUserId);
        ran += 1;
      } catch (err) {
        this.logger.error(
          `Disposal batch ${batch.id} could not run: ${(err as Error).message}`,
        );
      }
    }
    return ran;
  }

  private runsAt(approvedAt: Date): Promise<Date> {
    return this.slaTimer.computeDueAt(ERASURE_WINDOW_WORKFLOW, approvedAt);
  }

  private async settle(
    id: string,
    actorUserId: string,
  ): Promise<DisposalBatchView> {
    const batch = await this.load(id);
    const items = await this.erasures.itemsOf([id]);
    const open = items.some(
      (i) => i.executedAt === null && i.cancelledAt === null,
    );
    if (open || batch.status !== 'DPO_APPROVED')
      return this.toView(batch, actorUserId);
    if (!items.some((i) => i.executedAt !== null)) {
      // Every record was taken out: nothing was erased, so there is nothing to certify.
      await this.resolveSlaTimerBestEffort(id, actorUserId);
      return this.toView(batch, actorUserId);
    }
    try {
      await this.workflow.transition({
        entityType: 'DisposalBatch',
        entityId: id,
        toStatus: 'EXECUTED',
        actorUserId,
        data: { method: IDENTITY_ERASED_METHOD, executedAt: new Date() },
        sideEffect: () => this.resolveSlaTimerBestEffort(id, actorUserId),
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (now.status === 'EXECUTED') return this.toView(now, actorUserId);
      }
      throw err;
    }
    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  /** A batch raised before decision 240 names nobody. It is read as history and goes no further. */
  private async assertNamesARecord(id: string): Promise<void> {
    if ((await this.erasures.itemsOf([id])).length > 0) return;
    throw new UnprocessableEntityException(
      refusal(
        'DISPOSAL_NAMES_NO_RECORD',
        `DisposalBatch ${id} names no record, so there is nothing to approve or to erase.`,
      ),
    );
  }

  certificateForm() {
    return this.certificates.template();
  }

  /** Not a status transition: what `close()` asks for, once the destruction was done. */
  async issueCertificate(
    id: string,
    dto: IssueCertificateDto,
    actorUserId: string,
  ): Promise<DisposalBatchView> {
    await this.certificates.issue(await this.load(id), dto, actorUserId);
    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  async signCertificate(
    id: string,
    actorUserId: string,
  ): Promise<DisposalBatchView> {
    await this.load(id);
    await this.certificates.sign(id, actorUserId);
    return this.toView(await this.load(id), actorUserId);
  }

  async vendorCertificate(id: string, userId: string) {
    return this.certificates.vendorPaper(await this.load(id), userId);
  }

  /** EXECUTED -> CLOSED. Requires a `CertificateOfDestruction` already
   * attached — "no closing a disposal batch without one," the backlog's
   * own words. */
  async close(
    id: string,
    actor: { id: string; organizationId: string },
  ): Promise<DisposalBatchView> {
    const actorUserId = actor.id;
    const batch = await this.load(id);
    if (batch.status === 'CLOSED') {
      return this.toView(batch, actorUserId); // idempotent
    }
    const certificate = await this.repo.findCertificateByBatchId(id);
    if (!certificate) {
      throw new UnprocessableEntityException(
        refusal(
          'DISPOSAL_CLOSURE_NEEDS_A_CERTIFICATE',
          `DisposalBatch ${id} cannot be closed — no Certificate of Destruction is attached yet. Issue one first.`,
        ),
      );
    }
    await this.certificates.refuseUnsigned(batch, certificate, actor);

    try {
      await this.workflow.transition({
        entityType: 'DisposalBatch',
        entityId: id,
        toStatus: 'CLOSED',
        actorUserId,
      });
    } catch (err) {
      if (err instanceof ConflictException) {
        const now = await this.load(id);
        if (now.status === 'CLOSED') return this.toView(now, actorUserId);
      }
      throw err;
    }

    return this.reloadAndAuditUpdate(id, actorUserId);
  }

  // --- reads -----------------------------------------------------

  async get(id: string, userId: string): Promise<DisposalBatchView> {
    return this.toView(await this.load(id), userId);
  }

  async list(
    query: ListDisposalBatchesQueryDto,
    userId: string,
  ): Promise<DisposalBatchView[]> {
    const rows = await this.repo.findMany({
      retentionScheduleItemId: query.retentionScheduleItemId,
      status: query.status,
    });
    return Promise.all(rows.map((r) => this.toView(r, userId)));
  }

  private async load(id: string): Promise<DisposalBatchWithAct> {
    const row = await this.repo.findById(id);
    if (!row) {
      throw new NotFoundException(`Disposal batch ${id} not found.`);
    }
    return row;
  }

  private async toView(
    row: DisposalBatchWithAct,
    userId: string,
  ): Promise<DisposalBatchView> {
    const certificate = await this.repo.findCertificateByBatchId(row.id);
    const items = await this.erasures.itemsOf([row.id]);
    const names = await this.users.displayNamesForUserIds([
      row.nominatedByUserId,
      row.managerApprovedByUserId,
      row.dpoApprovedByUserId,
      ...items.map((i) => i.cancelledByUserId),
    ]);
    const seen = await this.certificates.view(row, certificate, userId);
    return deriveDisposalBatchView(row, seen, {
      items,
      names,
      runsAt:
        row.dpoApprovedAt === null
          ? null
          : await this.runsAt(row.dpoApprovedAt),
    });
  }

  /** "Exclude records under an active Legal Hold from routine disposal" —
   * a no-op when the batch carries no `retentionScheduleItemId` (nothing
   * to exclude against). */
  private async assertNoActiveLegalHold(
    retentionScheduleItemId: string | null,
  ): Promise<void> {
    if (!retentionScheduleItemId) return;
    /*
     * BATCH 5 GROUP 7b — THE REFUSAL NAMES THE HOLD.
     *
     * It used to name the schedule item id and stop, which told a reader that something was in the
     * way without saying what. A hold is the one of the three old destruction conditions that
     * survives as a machine — because it is a stored FACT rather than a judgement — so the refusal
     * can point at the row: its id, its scope and the reason somebody placed it.
     *
     * `findActiveHold` rather than `hasActiveHold`: the boolean is enough to refuse and not enough
     * to explain, and an officer who cannot see which hold stands cannot go and ask about it.
     */
    const hold = await this.legalHolds.findActiveHold(retentionScheduleItemId);
    if (hold) {
      throw new UnprocessableEntityException(
        refusal(
          'DISPOSAL_ITEM_UNDER_LEGAL_HOLD',
          `Retention schedule item ${retentionScheduleItemId} is under an active Legal Hold and is excluded from routine disposal. ` +
            `The hold is ${hold.id}, placed ${hold.placedAt.toISOString().slice(0, 10)}, covering "${hold.scope}" — ${hold.reason}. ` +
            'Release the hold deliberately, or extend the retention of these records on a basis that cites it.',
        ),
      );
    }
  }

  private async startSlaTimerBestEffort(
    id: string,
    dueAt: Date,
    /** The transaction's own date — see `StartSlaTimerParams.baseDate`. */
    baseDate: Date,
    actorUserId: string,
  ): Promise<void> {
    try {
      await this.slaTimer.startTimer({
        entityType: 'DisposalBatch',
        entityId: id,
        workflowName: DISPOSAL_BATCH_SLA_WORKFLOW,
        dueAt,
        baseDate,
        actorUserId,
      });
    } catch (err) {
      this.logger.warn(
        `DisposalBatch ${id}: failed to start its execution SLA timer: ${(err as Error).message}`,
      );
    }
  }

  private async resolveSlaTimerBestEffort(
    id: string,
    actorUserId: string,
  ): Promise<void> {
    try {
      await this.slaTimer.resolve({
        entityType: 'DisposalBatch',
        entityId: id,
        workflowName: DISPOSAL_BATCH_SLA_WORKFLOW,
        actorUserId,
      });
    } catch (err) {
      this.logger.warn(
        `DisposalBatch ${id}: failed to resolve its execution SLA timer (non-fatal): ${(err as Error).message}`,
      );
    }
  }

  private async reloadAndAuditUpdate(
    id: string,
    actorUserId: string,
  ): Promise<DisposalBatchView> {
    const after = await this.load(id);
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'DisposalBatch',
      entityId: after.id,
      afterValue: disposalBatchAuditSnapshot(after),
    });
    return this.toView(after, actorUserId);
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `DisposalBatch audit (${input.action} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}
