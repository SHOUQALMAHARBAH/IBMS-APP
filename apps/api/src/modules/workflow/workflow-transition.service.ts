import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { TenantTransactionClient } from '../../prisma/tenant-scope.extension';
import {
  discardableEntity,
  discardedRefusal,
} from '../../common/discard.config';
import { AuditService } from '../audit/audit.service';
import { refusal } from '../../common/domain-refusal-codes';
import {
  getWorkflowDelegate,
  isWorkflowTransitionAllowed,
  allowedNextStatuses,
  WorkflowEntityType,
  WorkflowStatusMap,
} from './workflow-transitions.config';

export interface TransitionParams<E extends WorkflowEntityType> {
  entityType: E;
  entityId: string;
  toStatus: WorkflowStatusMap[E];
  /** The user driving this transition — recorded as the TRANSITION audit row's actor. */
  actorUserId: string;
  /** Extra columns to persist alongside the status change in the same write
   *  (e.g. `closedAt`, `approvedAt`). Must not include `status` itself. */
  data?: Record<string, unknown>;
  /** Runs after the status is persisted and the TRANSITION audit row is
   *  written — the extension point for a linked SLA timer, notification, or
   *  KPI recompute (ibms-brain/meta/lex/workflow-state-transitions.md
   *  rationale #2). Runs outside the status write; a failure here is logged,
   *  not thrown, so a notification/timer bug never rolls back — or hides —
   *  an already-committed, already-audited state change. */
  sideEffect?: (record: { id: string; status: string }) => Promise<void>;
  /**
   * MODULE 6 ITEM 3 — a write that must COMMIT OR FAIL WITH the status change: the data-transfer
   * row of a request for quotes («No row, no send»). Runs inside the transition's transaction,
   * after the status-conditional update and before the audit row; a throw rolls all three back.
   * ⛔ Not for notifications or timers — those are `sideEffect`, which must never undo a move.
   */
  inTransaction?: (tx: TenantTransactionClient) => Promise<void>;
}

/**
 * The one legal path to changing a workflow entity's `status` column
 * (ibms-brain/meta/lex/workflow-state-transitions.md — "Never assign a
 * workflow status field directly"). Validates the move against
 * `WORKFLOW_TRANSITIONS`, writes it, and records the TRANSITION
 * AuditLogEntry every direct write would silently skip.
 *
 * Called from every domain module that owns one of the eighteen workflow
 * entities (Lead, KYCRecord, Customer, NeedsAssessment, InsuranceProgram,
 * CrossSellOpportunity, UpSellRecommendation, Opportunity, RFQInsurer,
 * Policy, Endorsement, Claim, Complaint, RenewalCase, Invoice,
 * DataSubjectRequest, IncidentReport, DisposalBatch) — this is the engine
 * backlog item A.6 asked for, so no service reinvents (or skips) this
 * validation independently.
 */
@Injectable()
export class WorkflowTransitionService {
  private readonly logger = new Logger(WorkflowTransitionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async transition<E extends WorkflowEntityType>(
    params: TransitionParams<E>,
  ): Promise<{ id: string; status: string }> {
    const {
      entityType,
      entityId,
      toStatus,
      actorUserId,
      data,
      sideEffect,
      inTransaction,
    } = params;
    const delegate = getWorkflowDelegate(this.prisma.client, entityType);

    const current = await delegate.findUnique({ where: { id: entityId } });
    if (!current) {
      throw new NotFoundException(`${entityType} ${entityId} not found`);
    }
    // A DISCARDED RECORD CANNOT ADVANCE — and this is the only place that has to say so.
    //
    // Every forward move of a Policy, a Claim or an Endorsement passes through here, so the guard lives
    // here rather than in each of their services: four copies of a terminal-state rule is four chances for
    // one of them to be forgotten, and the one forgotten would be the one that mattered.
    //
    // The cast is deliberate and narrow. This engine serves eighteen entity types and only three of them
    // carry a discard, so the column is read defensively — but WHICH types may carry it is registered in
    // `discard.config.ts` rather than inferred from the column being present, because a column renamed
    // would otherwise turn the guard off silently.
    if (discardableEntity(entityType)) {
      const discardedAt = (current as { discardedAt?: Date | null })
        .discardedAt;
      if (discardedAt != null) {
        throw new UnprocessableEntityException(
          refusal(
            'DISCARD_RECORD_IS_COMMITTED',
            discardedRefusal(entityType, entityId),
          ),
        );
      }
    }

    const fromStatus = current.status as WorkflowStatusMap[E];

    if (fromStatus === (toStatus as unknown as WorkflowStatusMap[E])) {
      throw new UnprocessableEntityException(
        refusal(
          'WORKFLOW_ALREADY_IN_THAT_STATUS',
          `${entityType} ${entityId}: already in status ${String(toStatus)}`,
        ),
      );
    }

    if (!isWorkflowTransitionAllowed(entityType, fromStatus, toStatus)) {
      const allowed = allowedNextStatuses(entityType, fromStatus);
      throw new UnprocessableEntityException(
        refusal(
          'WORKFLOW_TRANSITION_NOT_ALLOWED',
          `${entityType} ${entityId}: cannot transition from ${String(fromStatus)} to ${String(toStatus)}. Allowed: ${
            allowed.length ? allowed.join(', ') : '(terminal state)'
          }`,
        ),
      );
    }

    // Conditional on the status observed above so a concurrent transition
    // landing between that read and this write loses the race explicitly
    // (count 0 below) instead of being silently overwritten (see
    // maker-checker.util.ts for the same "guard right at the write"
    // philosophy applied elsewhere). The write itself and its TRANSITION
    // audit row are committed together in one `$transaction` — a status
    // change that persists with no audit row (e.g. a transient failure on
    // the second, separate round-trip) is exactly the silently-incomplete
    // state ibms-brain/meta/lex/workflow-state-transitions.md's rationale
    // warns is worse than an obviously broken record, since every timer/
    // notification wired off `sideEffect` below would then also never run
    // with nothing in the log to show why.
    const { updated, auditEntry } = await this.prisma.client.$transaction(
      async (tx) => {
        const txDelegate = getWorkflowDelegate(tx, entityType);
        const result = await txDelegate.updateMany({
          where: { id: entityId, status: fromStatus },
          data: { status: toStatus, ...data },
        });
        if (result.count === 0) {
          throw new ConflictException(
            `${entityType} ${entityId}: status changed concurrently — expected ${String(fromStatus)}`,
          );
        }

        const updatedRow = await txDelegate.findUnique({
          where: { id: entityId },
        });
        if (!updatedRow) {
          // Deleted between the update above and this read — vanishingly
          // unlikely for these entities (none of the eleven support hard
          // delete), but fail loudly rather than return a fabricated record.
          throw new NotFoundException(
            `${entityType} ${entityId} not found immediately after transition`,
          );
        }

        if (inTransaction) await inTransaction(tx);

        const entry = await this.audit.recordInTransaction(tx, {
          userId: actorUserId,
          action: 'TRANSITION',
          entityType,
          entityId,
          beforeValue: { status: fromStatus },
          afterValue: { status: toStatus },
        });

        return { updated: updatedRow, auditEntry: entry };
      },
    );

    // Anomaly detection reads the persisted row and performs its own
    // (best-effort, never-throwing) writes — it runs after the transaction
    // above has actually committed, never inside it.
    await this.audit.runAnomalyDetection(auditEntry);

    if (sideEffect) {
      try {
        await sideEffect(updated);
      } catch (err) {
        this.logger.error(
          `${entityType} ${entityId}: transition side effect failed after ${String(fromStatus)} -> ${String(toStatus)} (status change and audit row already committed)`,
          err as Error,
        );
      }
    }

    return updated;
  }
}
