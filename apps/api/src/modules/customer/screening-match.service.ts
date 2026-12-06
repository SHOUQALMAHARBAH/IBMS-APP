import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { canDecide } from './screening-case.config';
import {
  combinedDutyActView,
  type CombinedDutyActView,
} from '../../common/duty-segregation.view';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import {
  clearanceReadiness,
  SANCTIONS_CLEARANCE_NEEDS_PROPOSAL,
  SANCTIONS_CLEARANCE_NOT_YOUR_PROPOSAL,
  SANCTIONS_CLEARANCE_PROPOSAL_EXISTS,
  SCREENING_CLEARANCE_CONSTRAINT,
} from './screening-clearance.config';
import {
  ScreeningMatchRepository,
  type ScreeningMatchWithContext,
} from '../../repositories/screening-match.repository';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { SlaTimerService } from '../sla/sla-timer.service';
import { KycRecordRepository } from '../../repositories/kyc-record.repository';
import { WatchlistEntryRepository } from '../../repositories/watchlist-entry.repository';
import { refusal } from '../../common/domain-refusal-codes';

/** Registry workflow for adjudicating a queued sanctions match. */
const SANCTIONS_MATCH_REVIEW_WORKFLOW = 'sanctions_match_review';

export interface ScreeningMatchView {
  id: string;
  kycRecordId: string;
  customerId: string;
  customerLegalName: string;
  customerStatus: string;
  kycStatus: string;
  isEdd: boolean;
  /** The name that matched — not always the customer's own, since screening
   * covers UBOs too. */
  subjectName: string;
  matchType: string;
  status: string;
  detectedAt: string;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  reviewReason: string | null;
  listSource: string;
  listEntryName: string;
  listEntryRemarks: string | null;
  /** The matched entry has since been removed from the source list. The
   * decision and its reason stand; the entry can no longer be re-checked. */
  listEntryDelisted: boolean;

  /* THE CASE WORKFLOW, which this view did not carry.
   *
   * `status` above is the DECISION (pending / cleared / confirmed);
   * `caseStatus` is the workflow around it, and `decide()` refuses unless the
   * case is UNDER_REVIEW or ESCALATED. Without these fields the queue screen
   * could not show who owns a case or whether anybody had started — so the
   * only control it offered was the decision, which then refused every time
   * (IMPROVEMENTS § 1.62). */
  caseStatus: string;
  assignedToUserId: string | null;
  assignedAt: string | null;
  reviewStartedAt: string | null;
  escalatedToUserId: string | null;
  escalatedAt: string | null;
  escalationReason: string | null;

  /* OWNER DECISION 167/6 — THE SEVENTEENTH MAKER/CHECKER PAIR: the false-positive clearance.
   *
   * `clearanceProposedByUserId` is the MAKER and `reviewedByUserId` the CHECKER, so the screen can
   * show which stage a pending match is at: nobody has proposed anything, or somebody has and a
   * second holder of `sanctions-pep.screen` has to record it.
   *
   * `clearanceProposalReason` is the PROPOSER's basis and is separate from `reviewReason`, which is
   * the person recording it. One field serving both would be a four-eyes control satisfied by
   * copying the cell beside you. */
  clearanceProposedByUserId: string | null;
  clearanceProposedAt: string | null;
  clearanceProposalReason: string | null;
  /** Set only where a COMBINED office declared that one person did both halves — the act carries
   *  the reason, the actor and the roles that granted the checker code. */
  combinedDutyAct: CombinedDutyActView | null;
}

/**
 * Process 49 — the sanctions match review queue.
 *
 * Fuzzy matching deliberately over-fires (see `watchlist-match.config.ts`),
 * which is only a defensible trade if a person actually adjudicates the
 * output. This service is that adjudication, and it is intentionally the ONLY
 * thing in the system that can resolve a match: nothing auto-clears on a
 * re-screen and nothing auto-blocks a customer.
 *
 * Two rules the endpoints enforce and the model comment records:
 *
 *  * **A reason is mandatory** on both outcomes. "Cleared" without a stated
 *    basis is indistinguishable from "ignored", and this is the record a
 *    regulator would ask to see.
 *  * **Clearing never unwinds the escalation.** `KYCRecord.isEdd` and a HIGH
 *    `RiskRating` only ever escalate in `ScreeningService` — a cleared false
 *    positive leaves that trail intact. Unwinding it is a separate, deliberate
 *    Compliance decision, not a side effect of closing a queue item.
 */
@Injectable()
export class ScreeningMatchService {
  private readonly logger = new Logger(ScreeningMatchService.name);

  constructor(
    private readonly matches: ScreeningMatchRepository,
    private readonly watchlistEntries: WatchlistEntryRepository,
    private readonly kycRecords: KycRecordRepository,
    private readonly sla: SlaTimerService,
    private readonly audit: AuditService,
    private readonly dutySegregation: DutySegregationService,
  ) {}

  async list(
    filter: { status?: string; kycRecordId?: string },
    actor: AuthenticatedUser,
  ): Promise<ScreeningMatchView[]> {
    const rows = await this.matches.findMany(filter);

    // A queue row names a customer alongside a sanctions entry — Highly
    // Confidential by content, so the read itself is logged (the
    // `CrmService.get360View` / `ClaimService` precedent). Counts and filters
    // only: never a customer name or a list entry in the audit row.
    await this.safeAudit({
      userId: actor.id,
      action: 'READ',
      entityType: 'ScreeningMatch',
      entityId: filter.kycRecordId ?? 'queue',
      isSensitiveDataAccess: rows.length > 0,
      afterValue: {
        status: filter.status ?? 'all',
        kycRecordId: filter.kycRecordId ?? null,
        rowCount: rows.length,
      },
    });

    return rows.map(toView);
  }

  /** `watchlistReady` is false when the synced sanctions cache is empty, which
   * it is on every deployment of this system today — the sync has never been
   * run. An empty queue then means "nothing was ever checked", not "nothing
   * matched", and a Compliance Officer looking at a clean screen has no other
   * way to tell those apart. */
  async pendingCount(): Promise<{ pending: number; watchlistReady: boolean }> {
    const [pending, watchlistReady] = await Promise.all([
      this.matches.countPending(),
      this.watchlistEntries.hasUsableEntries(),
    ]);
    return { pending, watchlistReady };
  }

  /**
   * OWNER DECISION 167/6 — THE MAKER'S HALF: propose that this match is a false positive.
   *
   * ## WHY A SEPARATE ROUTE RATHER THAN THE FIRST PRESS OF «CLEAR»
   *
   * Making the existing button propose on its first press and clear on its second would be one
   * control doing two different things depending on state nobody can see, and the second press
   * would be the dangerous one. Two acts, two routes, two recorded reasons — the shape every other
   * one of the sixteen pairs already has.
   *
   * ## THE CASE MUST BE PICKED UP FIRST, FOR THE SAME REASON THE DECISION MUST
   *
   * Part B §16 refuses a decision from OPEN, because deciding a case nobody picked up is the
   * rubber-stamp the queue exists to prevent. A PROPOSAL is a decision in everything but name — it
   * is the half the second person is asked to agree with — so it takes the same precondition.
   */
  async proposeClearance(
    id: string,
    reason: string,
    actor: AuthenticatedUser,
  ): Promise<ScreeningMatchView> {
    const existing = await this.matches.findById(id);
    if (!existing) {
      throw new NotFoundException(`Screening match ${id} not found.`);
    }
    if (existing.status !== 'pending') {
      throw new ConflictException(
        `Screening match ${id} was already ${existing.status} on ${existing.reviewedAt?.toISOString() ?? 'an earlier date'}. A recorded review decision is not overwritten — re-screen the customer if the position has changed.`,
      );
    }
    if (!canDecide(existing.caseStatus)) {
      throw new UnprocessableEntityException(
        refusal(
          'SCREENING_PROPOSAL_NEEDS_A_PICKED_UP_CASE',
          `Screening case ${id} is ${existing.caseStatus}. Assign it and start the review before proposing a false positive — a proposal on a case nobody picked up is not a review.`,
        ),
      );
    }
    if (existing.clearanceProposedByUserId !== null) {
      throw new ConflictException({
        code: SANCTIONS_CLEARANCE_PROPOSAL_EXISTS,
        message:
          `Screening match ${id} already carries a false-positive proposal. A second person records ` +
          `it, or whoever proposed it withdraws theirs first.`,
      });
    }

    const updated = await this.matches.recordClearanceProposal({
      id,
      clearanceProposedByUserId: actor.id,
      clearanceProposalReason: reason,
      clearanceProposedAt: new Date(),
    });
    if (!updated) {
      // 0 rows — somebody proposed or decided it between our read and our write.
      throw new ConflictException(
        `Screening match ${id} was changed concurrently by another user.`,
      );
    }

    /*
     * The BASIS is not copied into the audit row, for the reason `decide` states one screen down:
     * this is the free-text field where a reviewer writes "our client is not the <name> on the SDN
     * list", so it is a PII capture point by construction. The audit row records THAT a basis was
     * given and points at the entity holding it.
     */
    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'ScreeningMatch',
      entityId: id,
      beforeValue: { clearanceProposedByUserId: null },
      afterValue: {
        clearanceProposedByUserId: actor.id,
        clearanceProposalReasonRecorded: true,
        clearanceProposalReasonLength: reason.length,
      },
    });

    const refreshed = await this.matches.findById(id);
    return toView(refreshed ?? existing);
  }

  /**
   * OWNER DECISION 167/6 — withdraw your own false-positive proposal.
   *
   * ## WHY THIS EXISTS AT ALL, WHICH IS THE PART THAT IS EASY TO MISS
   *
   * The proposer cannot be the checker. So in an office with two holders of `sanctions-pep.screen`,
   * the WRONG one proposing a clearance leaves the match unclearable by anybody: the proposer is
   * barred, and the only other person would have to be the proposer too. Without a withdrawal that
   * match is stranded until the office declares COMBINED mode, which is a far larger thing to do
   * for a typo.
   *
   * ⛔ Only the proposer may withdraw, enforced in the `where` and not only here — a second person
   * taking someone else's proposal away and replacing it with their own would be the self-clearance
   * this pair exists to stop, performed in two steps.
   */
  async withdrawClearanceProposal(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<ScreeningMatchView> {
    const existing = await this.matches.findById(id);
    if (!existing) {
      throw new NotFoundException(`Screening match ${id} not found.`);
    }
    if (existing.clearanceProposedByUserId !== actor.id) {
      throw new UnprocessableEntityException({
        code: SANCTIONS_CLEARANCE_NOT_YOUR_PROPOSAL,
        message:
          `Screening match ${id} does not carry a false-positive proposal of yours. Only whoever ` +
          `proposed it may withdraw it.`,
      });
    }

    const updated = await this.matches.withdrawClearanceProposal({
      id,
      proposedByUserId: actor.id,
    });
    if (!updated) {
      throw new ConflictException(
        `Screening match ${id} was changed concurrently by another user.`,
      );
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'ScreeningMatch',
      entityId: id,
      beforeValue: { clearanceProposedByUserId: actor.id },
      afterValue: { clearanceProposedByUserId: null, withdrawn: true },
    });

    const refreshed = await this.matches.findById(id);
    return toView(refreshed ?? existing);
  }

  /** `cleared` = a false positive, the subject is not the sanctioned party.
   * `confirmed` = a true match; the customer stays escalated and Compliance
   * takes it forward outside this system (a filing decision is not automated
   * here). Both require a written reason. */
  async decide(
    id: string,
    decision: 'cleared' | 'confirmed',
    reviewReason: string,
    actor: AuthenticatedUser,
  ): Promise<ScreeningMatchView> {
    const existing = await this.matches.findById(id);
    if (!existing) {
      throw new NotFoundException(`Screening match ${id} not found.`);
    }
    if (existing.status !== 'pending') {
      throw new ConflictException(
        `Screening match ${id} was already ${existing.status} on ${existing.reviewedAt?.toISOString() ?? 'an earlier date'}. A recorded review decision is not overwritten — re-screen the customer if the position has changed.`,
      );
    }

    // Part B §16 — a decision may only be recorded on a case somebody actually
    // picked up. Deciding straight from OPEN is the rubber-stamp this queue
    // exists to prevent: it produces a cleared sanctions match with nobody
    // having been assigned, nobody having started, and no working record.
    if (!canDecide(existing.caseStatus)) {
      throw new UnprocessableEntityException(
        refusal(
          'SCREENING_DECISION_NEEDS_A_PICKED_UP_CASE',
          `Screening case ${id} is ${existing.caseStatus}. Assign it and start the review before recording a decision — a decision on a case nobody picked up is not a review.`,
        ),
      );
    }

    /*
     * OWNER DECISION 167/6 — THE CLEARANCE IS THE CHECKER'S HALF OF A PAIR.
     *
     * ⛔ The CONFIRMATION is not: her words name «مطابقة خاطئة» alone, and a confirmed match is the
     * conservative outcome. So `combinedDutyActId` stays null on that branch and the CHECK is
     * vacuous for it, because `clearanceProposedByUserId` was never written.
     */
    let combinedDutyActId: string | null = null;
    if (decision === 'cleared') {
      const readiness = clearanceReadiness(existing, actor.id);
      if (readiness.needsProposalFirst) {
        throw new UnprocessableEntityException({
          code: SANCTIONS_CLEARANCE_NEEDS_PROPOSAL,
          message:
            `Screening match ${id} has no recorded false-positive proposal. Clearing a sanctions ` +
            `match is a two-person operation: one holder of sanctions-pep.screen proposes it with ` +
            `the basis, and a second records it. Propose it first.`,
        });
      }
      /*
       * `resolve` returns null the moment the two ids differ, with NO database read — so a
       * SEGREGATED office with two compliance officers pays nothing for this mode existing. Only
       * where the proposer IS the actor does it read the office's declared mode, and only in
       * COMBINED mode does it write an act. In SEGREGATED mode it throws `assertDifferentActors`'
       * own refusal, which names the checker permission and where to see who holds it.
       */
      combinedDutyActId = await this.dutySegregation.resolve({
        constraint: SCREENING_CLEARANCE_CONSTRAINT,
        makerId: existing.clearanceProposedByUserId as string,
        checkerId: actor.id,
        entityId: id,
        context: 'ScreeningMatch.clear',
        actorUserId: actor.id,
        reason: reviewReason,
      });
    }

    const updated = await this.matches.recordDecision({
      id,
      status: decision,
      reviewedByUserId: actor.id,
      reviewReason,
      reviewedAt: new Date(),
      combinedDutyActId,
    });
    if (!updated) {
      // 0 rows — another reviewer decided it between our read and our write.
      throw new ConflictException(
        `Screening match ${id} was reviewed concurrently by another user.`,
      );
    }

    // The reason is the substance of the control, and it IS retained — on the
    // `ScreeningMatch` row itself, durably and first-class, which is where a
    // reviewer and a regulator both read it.
    //
    // It is deliberately NOT copied into the audit row as well. This is the
    // one free-text field on a sanctions path, so it is exactly where a
    // reviewer writes "our client is not the <name> on the SDN list" — i.e.
    // it is a PII capture point by construction. `refund.service.ts` already
    // states the same convention for the same reason ("never `reason` free
    // text"). The audit row records THAT a reason was given and points at the
    // entity holding it (`sensitive-data-handling.md` — log identifiers, not
    // the sensitive value).
    await this.safeAudit({
      userId: actor.id,
      action: decision === 'confirmed' ? 'APPROVE' : 'REJECT',
      entityType: 'ScreeningMatch',
      entityId: id,
      beforeValue: { status: 'pending' },
      afterValue: {
        status: decision,
        matchType: existing.matchType,
        watchlistEntryId: existing.watchlistEntryId,
        listSource: existing.entrySource,
        reviewReasonRecorded: true,
        reviewReasonLength: reviewReason.length,
        reviewedByUserId: actor.id,
      },
    });

    // The deadline is met by a DECISION, either way — a cleared false positive
    // is as much a completed adjudication as a confirmed hit.
    try {
      await this.sla.resolve({
        entityType: 'ScreeningMatch',
        entityId: id,
        workflowName: SANCTIONS_MATCH_REVIEW_WORKFLOW,
        actorUserId: actor.id,
      });
    } catch (err) {
      this.logger.error(
        `ScreeningMatch ${id}: decision committed but its SLA timer was not resolved: ${(err as Error).message}`,
      );
    }

    // A CONFIRMED match must DO something. "Never auto-block" is a deliberate
    // product decision and it stands — but it is not the same as "no effect",
    // and before this the confirmed branch left KYCRecord, Customer, isEdd and
    // RiskRating byte-identical to what clearing left, so adjudicating a TRUE
    // sanctions hit changed nothing observable in the system.
    //
    // The effect is the lightest one that is real and already wired: force the
    // KYC file back into review by expiring `nextReviewDueAt`, which
    // `findDueForPeriodicReview` (the existing re-KYC sweep) already reads. No
    // new sweep, no new status, and no direct `status` write —
    // workflow-state-transitions.md owns that column.
    if (decision === 'confirmed') {
      try {
        await this.kycRecords.update(existing.kycRecordId, {
          nextReviewDueAt: new Date(),
        });
        await this.safeAudit({
          userId: actor.id,
          action: 'UPDATE',
          entityType: 'KYCRecord',
          entityId: existing.kycRecordId,
          afterValue: {
            nextReviewDueAt: 'now',
            reason: 'confirmed_sanctions_match',
            screeningMatchId: id,
          },
        });
      } catch (err) {
        this.logger.error(
          `ScreeningMatch ${id}: confirmed, but forcing KYCRecord ${existing.kycRecordId} back into review failed: ${(err as Error).message}`,
        );
      }
    }

    const refreshed = await this.matches.findById(id);
    return toView(refreshed ?? { ...existing, ...updated });
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Screening-match audit (${input.action} ${input.entityId}) failed after the operation already committed: ${(err as Error).message}`,
      );
    }
  }
}

function toView(row: ScreeningMatchWithContext): ScreeningMatchView {
  return {
    id: row.id,
    kycRecordId: row.kycRecordId,
    customerId: row.kycRecord.customerId,
    customerLegalName: row.kycRecord.customer.legalName,
    customerStatus: row.kycRecord.customer.status,
    kycStatus: row.kycRecord.status,
    isEdd: row.kycRecord.isEdd,
    subjectName: row.subjectName,
    matchType: row.matchType,
    status: row.status,
    detectedAt: row.detectedAt.toISOString(),
    reviewedByUserId: row.reviewedByUserId,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    reviewReason: row.reviewReason,
    clearanceProposedByUserId: row.clearanceProposedByUserId,
    clearanceProposedAt: row.clearanceProposedAt?.toISOString() ?? null,
    clearanceProposalReason: row.clearanceProposalReason,
    combinedDutyAct: combinedDutyActView(row.combinedDutyAct),
    // Read from the SNAPSHOT, never the relation. Generation retention deletes an
    // entry as soon as the subject drops off the source list, and the FK is
    // `SET NULL`, so a confirmed match rendered from the relation would decay
    // into "(deleted)" — the compliance record has to still say what was
    // matched and on which list.
    listSource: row.entryListProgram
      ? `${row.entrySource} (${row.entryListProgram})`
      : row.entrySource,
    listEntryName: row.entryFullName,
    // `remarks` is NOT snapshotted (free text, and only ever contextual), so
    // it is genuinely gone once the entry is pruned.
    listEntryRemarks: row.watchlistEntry?.remarks ?? null,
    /// True once the source list no longer carries this entry — the decision
    /// stands, but it can no longer be re-checked against the live list.
    listEntryDelisted: row.watchlistEntryId === null,
    caseStatus: row.caseStatus,
    assignedToUserId: row.assignedToUserId,
    assignedAt: row.assignedAt?.toISOString() ?? null,
    reviewStartedAt: row.reviewStartedAt?.toISOString() ?? null,
    escalatedToUserId: row.escalatedToUserId,
    escalatedAt: row.escalatedAt?.toISOString() ?? null,
    escalationReason: row.escalationReason,
  };
}
