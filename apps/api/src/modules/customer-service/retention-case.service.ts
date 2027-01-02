import { WorkingCalendarService } from '../calendar/working-calendar.service';
import { businessDayOptionsFor } from '../calendar/working-calendar.config';
import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { RetentionCaseRepository } from '../../repositories/retention-case.repository';
import {
  classifyRenewalCaseForRetention,
  RENEWAL_IDLE_WORKFLOW,
  deriveRetentionCaseView,
  retentionCaseAuditSnapshot,
  RETENTION_CASE_READ_LIMIT,
  type RetentionCaseView,
} from './retention-case.config';
import type { CreateRetentionCaseDto } from './dto/create-retention-case.dto';
import type { ListRetentionCasesQueryDto } from './dto/list-retention-cases-query.dto';
import { refusal } from '../../common/domain-refusal-codes';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { computePolicyDueAt } from '../sla/sla-status.config';
import { linkOn } from '../sla/duration-chain.config';

export interface RetentionSweepResult {
  scanned: number;
  openedRenewalInactivity: number;
  openedLapseRisk: number;
  /** Classified as due, but this run did not win the escalation — already
   * escalated by a concurrent / prior run, or the renewal concluded
   * (RENEWED / CANCELLED) between the load and the write. Distinct from
   * `failed` (an actual error) and from a plain skip (not due at all). */
  skippedConcurrent: number;
  failed: number;
}

/**
 * Process 46 — Customer Retention (backlog Part C #46, Domain E — closes the
 * domain). Opens a `RetentionCase` when a `RenewalCase` shows renewal
 * inactivity or lapse risk (`runSweep`, nightly + on-demand — backlog Part C
 * #46's one checkbox), and lets Sales / Manager also open one manually, read
 * the book, and close a resolved case.
 *
 * `RetentionCase.status` is a plain string (`open`/`closed`) — NOT a
 * `WorkflowTransitionService` entity, no maker/checker, no `SlaTimer` (a
 * retention nudge is not a PDPL deadline). `retention-case.manage`
 * (`[SALES_RELATIONSHIP_OFFICER, BRANCH_DEPARTMENT_MANAGER]`) is the sole
 * gate on every route — book-wide reads, the #41 / #42 / #44 / #45 shape.
 */
@Injectable()
export class RetentionCaseService {
  private readonly logger = new Logger(RetentionCaseService.name);

  constructor(
    private readonly repo: RetentionCaseRepository,
    private readonly audit: AuditService,
    /*
     * 🔴 OWNER DECISION 200 — whose working days this service's deadlines count on.
     * ⚠️ LAST, deliberately: a parameter added in the MIDDLE of a constructor silently
     * re-points every positional argument in every spec that builds this service by hand,
     * and `tsc` only notices when two of them happen to have different types.
     */
    private readonly calendars: WorkingCalendarService,
    /** Module 18 item 2 — the office's own durations table. */
    private readonly slaPolicies: SlaPolicyRepository,
  ) {}

  // --- 1. manual open -------------------------------------------------

  async create(
    dto: CreateRetentionCaseDto,
    actorUserId: string,
  ): Promise<RetentionCaseView> {
    if (!(await this.repo.customerExists(dto.customerId))) {
      throw new NotFoundException(`Customer ${dto.customerId} not found.`);
    }

    const row = await this.repo.create({
      customerId: dto.customerId,
      reason: dto.reason,
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'RetentionCase',
      entityId: row.id,
      afterValue: retentionCaseAuditSnapshot({
        retentionCaseId: row.id,
        customerId: row.customerId,
        reason: row.reason,
        status: row.status,
      }),
    });

    return deriveRetentionCaseView(row);
  }

  // --- 2. the detection sweep (backlog Part C #46's automatic-open) --

  /**
   * Shared by the nightly `RetentionSweepScheduler` and the on-demand
   * `POST /retention-cases/sweep`. For each `RenewalCase` not yet escalated
   * whose renewal cycle has not concluded: classify it (pure,
   * `classifyRenewalCaseForRetention`); if it is due,
   * `repo.escalateAndCreateRetentionCase` stamps `RenewalCase.retentionEscalatedAt`
   * and creates the `RetentionCase` in ONE transaction
   * (`ibms-brain/meta/lex/race-safe-invariants.md`) — a failed create rolls
   * the stamp back too, so a partial failure never permanently strands a
   * `RenewalCase` as "escalated" with nothing to show for it; the stamp's
   * `where` also re-asserts the renewal has not concluded, so a `RenewalCase`
   * that transitions to `RENEWED` / `CANCELLED` between the load above and
   * this write yields `null` (no spurious case for a customer who just
   * renewed) rather than a stale-data race. Per-row isolation — one bad row
   * must not abandon the rest of the sweep (the #9 / #12 / #27 shape).
   */
  async runSweep(actorUserId: string): Promise<RetentionSweepResult> {
    const now = new Date();
    const candidates = await this.repo.findRenewalCasesForSweep();
    /*
     * 🔴 THE OFFICE'S OWN WEEK — owner decision 200. What «inactivity on a renewal case» measures
     * is the office's own silence, so the days that count are the days the office was open.
     *
     * ⚠️ RESOLVED ONCE FOR THE WHOLE SWEEP, which is right here and would be wrong in the claim
     * sweep one module over: every case in this run belongs to the same office, where two claims
     * can sit with two companies on two different weeks.
     */
    const calendar = businessDayOptionsFor(await this.calendars.forOffice(now));
    /*
     * MODULE 18 ITEM 2 — how long a case may sit is the office's own row (`renewal_idle`), read
     * ONCE for the sweep. No row in force: no case opened since is idle, and the log says why.
     */
    const idleLinks = await this.slaPolicies.linksOf(RENEWAL_IDLE_WORKFLOW);
    if (linkOn(idleLinks, now, now) === null) {
      this.logger.warn(
        'Retention sweep: no renewal_idle duration is in force for this office, so no open renewal case is counted idle.',
      );
    }
    // A case counts by the figure of the day it opened (owner decision 137 rule أ).
    const idleFrom = (triggeredAt: Date): Date | null => {
      const idleRow = linkOn(idleLinks, triggeredAt, now);
      return idleRow === null
        ? null
        : computePolicyDueAt(
            {
              ...idleRow,
              calendarType:
                idleRow.calendarType === 'CONTINUOUS_24_7'
                  ? 'CONTINUOUS_24_7'
                  : 'CUSTOM',
              customWeekendDays: [...(calendar.weekendDays ?? [])],
            },
            triggeredAt,
            calendar.holidays ?? new Set<string>(),
          );
    };

    let openedRenewalInactivity = 0;
    let openedLapseRisk = 0;
    let skippedConcurrent = 0;
    let failed = 0;

    for (const renewalCase of candidates) {
      const reason = classifyRenewalCaseForRetention(
        { status: renewalCase.status, triggeredAt: renewalCase.triggeredAt },
        now,
        idleFrom,
      );
      if (reason === null) continue;

      try {
        // Stamp + create in ONE transaction (repository.ts) — a failed
        // create rolls the stamp back too, so a partial failure never
        // permanently strands this RenewalCase as "escalated" with no
        // RetentionCase to show for it.
        const row = await this.repo.escalateAndCreateRetentionCase({
          renewalCaseId: renewalCase.id,
          escalatedAt: now,
          customerId: renewalCase.policy.customerId,
          reason,
        });
        if (row === null) {
          // Already escalated by a concurrent / prior run, or the renewal
          // concluded (RENEWED / CANCELLED) between the load above and this
          // write — either way, not this run's case to open.
          skippedConcurrent += 1;
          continue;
        }

        if (reason === 'renewal_inactivity') openedRenewalInactivity += 1;
        else openedLapseRisk += 1;

        await this.safeAudit({
          userId: actorUserId,
          action: 'CREATE',
          entityType: 'RetentionCase',
          entityId: row.id,
          afterValue: retentionCaseAuditSnapshot({
            retentionCaseId: row.id,
            customerId: row.customerId,
            reason: row.reason,
            status: row.status,
          }),
        });
      } catch (err) {
        failed += 1;
        this.logger.error(
          `Retention sweep: RenewalCase ${renewalCase.id} failed (${(err as Error).message}) — continuing; next run will retry (the transaction rolled back, so this row stays eligible).`,
        );
      }
    }

    return {
      scanned: candidates.length,
      openedRenewalInactivity,
      openedLapseRisk,
      skippedConcurrent,
      failed,
    };
  }

  // --- 3. close --------------------------------------------------------

  async close(id: string, actorUserId: string): Promise<RetentionCaseView> {
    const existing = await this.mustFind(id);
    if (existing.status === 'closed') {
      return deriveRetentionCaseView(existing); // idempotent
    }
    if (existing.status !== 'open') {
      throw new UnprocessableEntityException(
        refusal(
          'RETENTION_CASE_CANNOT_BE_CLOSED',
          `Retention case ${id} is ${existing.status} — it cannot be closed.`,
        ),
      );
    }

    const closedAt = new Date();
    const res = await this.repo.recordClosure(id, closedAt);
    if (res.count === 0) {
      const now = await this.mustFind(id);
      return deriveRetentionCaseView(now); // already closed concurrently
    }

    const after = await this.mustFind(id);
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'RetentionCase',
      entityId: after.id,
      afterValue: retentionCaseAuditSnapshot({
        retentionCaseId: after.id,
        customerId: after.customerId,
        reason: after.reason,
        status: after.status,
      }),
    });
    return deriveRetentionCaseView(after);
  }

  // --- reads -----------------------------------------------------

  async get(id: string): Promise<RetentionCaseView> {
    return deriveRetentionCaseView(await this.mustFind(id));
  }

  async list(query: ListRetentionCasesQueryDto): Promise<RetentionCaseView[]> {
    const rows = await this.repo.findMany(
      {
        customerId: query.customerId,
        status: query.status,
        reason: query.reason,
      },
      RETENTION_CASE_READ_LIMIT,
    );
    if (rows.length >= RETENTION_CASE_READ_LIMIT) {
      this.logger.warn(
        `Retention-case list truncated at ${RETENTION_CASE_READ_LIMIT} rows — narrow with customerId / status / reason.`,
      );
    }
    return rows.map((r) => deriveRetentionCaseView(r));
  }

  // --- helpers -------------------------------------------------

  private async mustFind(id: string) {
    const row = await this.repo.findById(id);
    if (!row) {
      throw new NotFoundException(`Retention case ${id} not found.`);
    }
    return row;
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Retention-case audit (${input.action} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}
