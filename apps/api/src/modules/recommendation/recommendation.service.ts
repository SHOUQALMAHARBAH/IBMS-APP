import {
  combinedDutyActView,
  type CombinedDutyActView,
} from '../../common/duty-segregation.view';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { Customer, OpportunityStatus, Recommendation } from '@ibms/db';
import {
  RecommendationRepository,
  type RecommendationWithContext,
} from '../../repositories/recommendation.repository';
import { OpportunityRepository } from '../../repositories/opportunity.repository';
import { QuotationRepository } from '../../repositories/quotation.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { AuditService } from '../audit/audit.service';
import { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import {
  canReadAllRecommendationOwners,
  isHeldBy,
} from '../../common/rbac-visibility.util';
import { assertDifferentActors } from '../../common/maker-checker.util';
import { CombinedDutyDeclarationDto } from '../../common/dto/combined-duty-declaration.dto';
import { discardedRefusal } from '../../common/discard.config';
import {
  assertDiscardWon,
  assertDiscardable,
  discardView,
  type DiscardView,
} from '../../common/discard.util';
import { DiscardDto } from '../../common/dto/discard.dto';
import {
  approvalRequired,
  commissionDiffAgainst,
  detectConflictOfInterest,
  formatMoney,
  normalizeRecommendationRationale,
  recommendationAuditSnapshot,
  type CoiQuote,
} from './recommendation.config';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { DraftRecommendationDto } from './dto/draft-recommendation.dto';
import type { DiscloseConflictOfInterestDto } from './dto/disclose-conflict-of-interest.dto';
import type { ListRecommendationsQueryDto } from './dto/list-recommendations-query.dto';
import { insurerIdentity } from '../../repositories/insurer-identity';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { LicenseGateService } from '../compliance-risk/license-gate.service';
import { BranchStampService } from '../../common/branch-stamp.service';
import { refusal } from '../../common/domain-refusal-codes';

/**
 * OWNER DECISION 178/180 — why a recommendation cannot be sent yet, as CODES.
 *
 * ⛔ A CLOSED UNION so the web's label map is a `Record<…>`: a third blocker added here with no
 * sentence there is a COMPILE error rather than a blank bullet on an underwriter's screen
 * (decision 148's rule). `recommendation-blocker-codes.test.ts` reads both sources.
 */
export const RECOMMENDATION_SEND_BLOCKERS = [
  'APPROVAL_REQUIRED',
  'COI_DISCLOSURE_REQUIRED',
] as const;
export type RecommendationSendBlocker =
  (typeof RECOMMENDATION_SEND_BLOCKERS)[number];

/** The recommendation as the API returns it. `blockedFromSend` lists the
 * gates that still stand between the current state and `send` — empty means
 * "ready to send". */
export interface RecommendationView {
  /**
   * 🔴 OWNER DECISION 124 / 173 ROW 23 — «فرع المكتب عند الإصدار: {الاسم}».
   *
   * The branch this record was issued from, BY NAME. ⛔ Never the id: decision 182's content rule
   * forbids an internal id on a broker's screen, and `branchId` on the row is the join, not the
   * label.
   *
   * ⚠️ NULL IS THE UNIVERSAL ANSWER TODAY — measured, 0 of 41 employees carry a branch, so all 197
   * existing records and every new one are stamped absent. The screen renders «غير مسجَّل» rather
   * than hiding the row, which is her criterion 3's «يُسجَّل ناقصاً صريحاً»: a hidden row lets a
   * reader conclude the branch was never asked for.
   */
  /** `name` nullable since decision 151/3 — an office's branch may carry an Arabic name and
   *  no English one. The screen picks by LANGUAGE, so it already handles an absent half. */
  issuedFromBranch: { name: string | null; nameAr: string | null } | null;
  /** Decision 128 — issued while the office's licence renewal was under study. */
  issuedUnderRenewalStudy: boolean;
  id: string;
  opportunityId: string;
  customerId: string;
  recommendedQuotation: {
    id: string;
    insurerId: string;
    /** The RESOLVED identity — see the quotation service's note on why aliasing
     *  the Prisma payload here hid a blank insurer name from both test suites. */
    insurer: ReturnType<typeof insurerIdentity>;
    insuranceLine: string;
    /** 🔴 THE FINAL WALK §ب-٧ — the line's Arabic name, or null when none is known. Resolved
     *  by `insuranceLineNameAr` from the ONE source that wins, exactly as the policy and RFQ
     *  reads do; the screen falls back to the stored English and ⛔ invents nothing. */
    insuranceLineAr: string | null;
    premium: string;
    currency: string;
    commissionRatePercent: string | null;
  };
  rationale: string;
  rationaleFactors: Record<string, string>;
  approvalRequired: boolean;
  approvedByUserId: string | null;
  approvedAt: Date | null;
  /**
   * Part 4 step 5 — present when ONE person both drafted this recommendation and approved it for sending,
   * in an office that declared COMBINED. `approvedByUserId` is filled either way, and this is the advice
   * the client acts on when buying insurance.
   */
  combinedDutyAct: CombinedDutyActView | null;
  conflictOfInterestFlagged: boolean;
  coiCompetingQuotationId: string | null;
  coiCommissionDiffPercent: string | null;
  conflictOfInterestDisclosure: {
    id: string;
    competingQuotationId: string | null;
    commissionDifferencePercent: string | null;
    disclosureText: string;
    acknowledgedByUserId: string;
    acknowledgedAt: Date;
  } | null;
  sentToClientAt: Date | null;
  sentByUserId: string | null;
  draftedByUserId: string;
  createdAt: Date;
  blockedFromSend: RecommendationSendBlocker[];
  /**
   * Set once this record was withdrawn as raised in error — null on every live one. Carries the actor, the
   * timestamp and the mandatory reason, because a record that vanished and a record marked withdrawn tell a
   * reader two different things and only one of them is true here.
   */
  discard: DiscardView | null;
}

const P2002 = 'P2002';
function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Prisma.PrismaClientKnownRequestError && err.code === P2002
  );
}

/**
 * Process 16 — Broker Recommendation (backlog Part C #16, Domain B).
 *
 *  - `draft` — one `Recommendation` per Opportunity (`opportunityId
 *    @unique`), pointing at one **current-version** `Quotation` on one of the
 *    Opportunity's RFQs. The documented rationale must address all six
 *    factors (coverage / price / financial strength / claims service /
 *    deductible / policy conditions — never price alone). Two gate flags are
 *    snapshotted at draft: `approvalRequired` (premium over the Opportunity's
 *    `targetPremiumThreshold`) and `conflictOfInterestFlagged` (a comparable
 *    competing quote carried a materially lower commission rate). A draft
 *    best-effort advances `Opportunity COMPARISON_BUILT ->
 *    RECOMMENDATION_DRAFTED`.
 *  - `approve` — senior officer (`recommendation.approve`), only meaningful
 *    when `approvalRequired`. Maker/checker: `assertDifferentActors` +
 *    the `Recommendation_maker_checker_distinct` CHECK constraint. Stamps
 *    `approvedByUserId` / `approvedAt` through a status-conditional write.
 *  - `discloseConflictOfInterest` — records the mandatory disclosure for a
 *    flagged recommendation; the acknowledger must differ from the drafter.
 *  - `send` — stamps `sentToClientAt` and advances `Opportunity
 *    RECOMMENDATION_DRAFTED -> SENT_TO_CLIENT`. Refuses (422) while an
 *    approval is required-but-missing, or a COI disclosure is
 *    flagged-but-missing.
 *
 * `Recommendation` is NOT a `WorkflowTransitionService` entity (no `status`
 * column) — its lifecycle is nullable timestamps, and the parent Opportunity
 * carries the same progression through the engine. Visibility mirrors
 * `ComparisonService` / `QuotationService`: a recommendation inherits its
 * Opportunity's Customer's visibility.
 */
@Injectable()
export class RecommendationService {
  private readonly logger = new Logger(RecommendationService.name);

  constructor(
    private readonly recommendations: RecommendationRepository,
    private readonly opportunities: OpportunityRepository,
    private readonly quotations: QuotationRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
    private readonly workflow: WorkflowTransitionService,
    private readonly dutySegregation: DutySegregationService,
    private readonly licenseGate: LicenseGateService,
    /**
     * 🔴 OWNER DECISION 124 — the branch a record is stamped with at creation.
     *
     * ONE implementation for all four stamped records, which her own reasoning requires: «والشكلُ
     * الذي يُبنى فيه تقرأه خمسةُ مديولاتٍ بعده».
     *
     * ⚠️ LAST, DELIBERATELY. Inserted FIRST — which is where it went at first — it shifts every
     * positional argument in four `new XService(...)` spec constructions, and two doubles built
     * `as unknown as` in swapped slots still COMPILE. Appending leaves every existing argument
     * where it was, so the only thing a spec has to get right is the new one.
     */
    private readonly branchStamp: BranchStampService,
  ) {}

  /** Placement / Manager / Executive work the whole commercial book
   * plus Compliance, which must be able to reach any recommendation to clear
   * its conflict-of-interest disclosure — `conflict-of-interest.disclose` is a
   * Compliance grant, and the conflicted officer cannot self-clear
   * (maker/checker). Sales sees only recommendations on a Customer they own.
   *
   * That union is why this is its own permission rather than
   * `customer-file.all-owners.read`: the two sets differ by exactly Compliance,
   * and collapsing them would have silently given Compliance cross-owner reach
   * over the whole commercial file, or taken away the one reach it needs. */
  private canReachAnyCustomer(actor: AuthenticatedUser): boolean {
    return canReadAllRecommendationOwners(actor);
  }

  /** Logged, not thrown — the real write already committed. */
  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Recommendation audit record (${input.action} ${input.entityType} ${input.entityId}) failed after the operation already committed`,
        err as Error,
      );
    }
  }

  /** Returns the Customer (not just a boolean) so a caller that also needs
   * the row — `loadVisibleWithCustomer()`'s language/legalName lookup — is
   * not forced into a second, redundant `findById` immediately after this
   * one already fetched it (the same lesson Part F item #7's comparison
   * slice applied after a `@code-reviewer` MINOR finding). */
  private async assertCustomerVisible(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<Customer> {
    const customer = await this.customers.findById(customerId);
    if (
      !customer ||
      (!this.canReachAnyCustomer(actor) && !isHeldBy(customer, actor))
    ) {
      throw new NotFoundException('Customer not found');
    }
    return customer;
  }

  /** Loads an Opportunity and enforces the caller's visibility on its
   * Customer; every failure mode collapses to one NotFoundException with the
   * given label (no existence oracle). */
  private async loadVisibleOpportunity(
    opportunityId: string,
    actor: AuthenticatedUser,
    label: string,
  ): Promise<{
    id: string;
    customerId: string;
    status: OpportunityStatus;
    targetPremiumThreshold: Prisma.Decimal | null;
  }> {
    const opportunity = await this.opportunities.findById(opportunityId);
    if (!opportunity) {
      throw new NotFoundException(label);
    }
    try {
      await this.assertCustomerVisible(opportunity.customerId, actor);
    } catch {
      throw new NotFoundException(label);
    }
    return {
      id: opportunity.id,
      customerId: opportunity.customerId,
      status: opportunity.status,
      targetPremiumThreshold: opportunity.targetPremiumThreshold,
    };
  }

  /** Loads a recommendation + resolves visibility through its Opportunity. */
  /**
   * A DISCARDED RECOMMENDATION CANNOT ADVANCE.
   *
   * The other three discardable entities get this from `WorkflowTransitionService`, which every forward move
   * of a Policy, Claim or Endorsement passes through. A Recommendation has no `status` column and drives the
   * Opportunity's transitions instead of its own, so there is no single chokepoint to guard — which is
   * exactly why `discard.config.ts` records `advancesViaWorkflowEngine: false` against it rather than
   * leaving a reader to assume the engine covers all four.
   *
   * Called by `approve`, `discloseConflictOfInterest` and `send` — every move that takes a recommendation
   * closer to the client. NOT called by `loadVisible` itself: reading a discarded recommendation has to keep
   * working, because seeing that one was raised and withdrawn is the point of keeping the row.
   */
  private assertNotDiscarded(
    id: string,
    rec: { discardedAt: Date | null },
  ): void {
    if (rec.discardedAt !== null) {
      throw new UnprocessableEntityException(
        refusal('RECORD_IS_DISCARDED', discardedRefusal('Recommendation', id)),
      );
    }
  }

  private async loadVisible(
    id: string,
    actor: AuthenticatedUser,
    label = 'Recommendation not found',
  ): Promise<RecommendationWithContext> {
    const recommendation = await this.recommendations.findById(id);
    if (!recommendation) {
      throw new NotFoundException(label);
    }
    try {
      await this.assertCustomerVisible(
        recommendation.opportunity.customerId,
        actor,
      );
    } catch {
      throw new NotFoundException(label);
    }
    return recommendation;
  }

  /** Part F item #7 — recommendation-report document generation. Same
   * lookup/visibility as `loadVisible()` above, but also returns the
   * `Customer` row (for the document's language default and display
   * name) without a second, redundant fetch. A sibling helper rather
   * than changing `loadVisible()`'s own return shape — that method has 5
   * other callers (`draft`/`approve`/`discloseConflictOfInterest`/`send`/
   * `get`) that only need the recommendation itself; broadening its
   * return type would have forced every one of them to re-destructure
   * for no benefit. */
  private async loadVisibleWithCustomer(
    id: string,
    actor: AuthenticatedUser,
    label = 'Recommendation not found',
  ): Promise<{
    recommendation: RecommendationWithContext;
    customer: Customer;
  }> {
    const recommendation = await this.recommendations.findById(id);
    if (!recommendation) {
      throw new NotFoundException(label);
    }
    let customer: Customer;
    try {
      customer = await this.assertCustomerVisible(
        recommendation.opportunity.customerId,
        actor,
      );
    } catch {
      throw new NotFoundException(label);
    }
    return { recommendation, customer };
  }

  /** Best-effort Opportunity advance. Logged, never thrown — not
   * authoritative (derive "a recommendation exists / was sent" from the
   * `Recommendation` table). */
  private async advanceOpportunity(
    opportunityId: string,
    from: OpportunityStatus,
    to: OpportunityStatus,
    currentStatus: OpportunityStatus,
    actorUserId: string,
  ): Promise<void> {
    if (currentStatus !== from) return;
    try {
      await this.workflow.transition({
        entityType: 'Opportunity',
        entityId: opportunityId,
        toStatus: to,
        actorUserId,
      });
    } catch (err) {
      this.logger.warn(
        `Recommendation moved for Opportunity ${opportunityId} but the ${from} -> ${to} transition did not apply: ${(err as Error).message}`,
      );
    }
  }

  /**
   * The **effective** send-gates — re-derived from LIVE data and OR'd with
   * the draft-time snapshot, so a gate can be *added* after draft (a
   * threshold configured, or a comparable competitor quoting a lower
   * commission) but never silently *cleared*. The snapshot columns
   * (`approvalRequired` / `conflictOfInterestFlagged` / `coiCompeting*`)
   * stay the draft-time record; this is what `send` / `approve` / `disclose`
   * and every view actually gate on. (`@code-reviewer` MAJOR, Part C #16 —
   * "a control that fires only when a human configured data in the right
   * order before draft is procedural, not structural".)
   *
   * COI competitors are scoped to the recommended quote's own RFQ line — a
   * quote on a different insurance line is not a "comparable competing
   * offer" (`policy-lifecycle.md` § "The rules that aren't obvious"), and
   * this matches #14's per-RFQ `ComparisonMatrix` scoping.
   */
  private async effectiveGates(rec: RecommendationWithContext): Promise<{
    approvalRequired: boolean;
    conflictOfInterestFlagged: boolean;
    coiCompetingQuotationId: string | null;
    coiCommissionDiffPercent: string | null;
  }> {
    const q = rec.recommendedQuotation;

    const liveApproval = approvalRequired(
      q.premium,
      rec.opportunity.targetPremiumThreshold,
    );

    const competitors: CoiQuote[] = (
      await this.quotations.findManyByRfqId(q.rfqId)
    )
      .filter((c) => c.isCurrentVersion && c.id !== q.id)
      .map((c) => ({
        id: c.id,
        insurerId: c.insurerId,
        premium: c.premium,
        commissionRatePercent: c.commissionRatePercent,
      }));
    const liveCoi = detectConflictOfInterest(
      {
        id: q.id,
        insurerId: q.insurerId,
        premium: q.premium,
        commissionRatePercent: q.commissionRatePercent,
      },
      competitors,
    );

    return {
      approvalRequired: rec.approvalRequired || liveApproval,
      conflictOfInterestFlagged:
        rec.conflictOfInterestFlagged || liveCoi.flagged,
      coiCompetingQuotationId:
        rec.coiCompetingQuotationId ?? liveCoi.competingQuotationId,
      coiCommissionDiffPercent:
        rec.coiCommissionDiffPercent !== null
          ? rec.coiCommissionDiffPercent.toFixed(2)
          : liveCoi.commissionDiffPercent,
    };
  }

  private computeBlocked(
    rec: RecommendationWithContext,
    gates: { approvalRequired: boolean; conflictOfInterestFlagged: boolean },
  ): RecommendationSendBlocker[] {
    if (rec.sentToClientAt) return [];
    /*
     * 🔴 CODES, NEVER PROSE — OWNER DECISION 178/180, 30 November 2026.
     *
     * These two were ENGLISH SENTENCES, and `RecommendationSection.tsx` rendered them one per
     * bullet: «Senior-officer approval is required…» on the screen an underwriter sends a
     * recommendation from. ⚠️ AND BOTH OF THIS REPOSITORY'S CENSUSES MISSED IT — `raw-server-text.py`
     * because they ride a 200 BODY rather than a `.message`, and the first version of
     * `server-prose-in-body.py` because they are rendered by a `.map(` into `<li>` rather than by a
     * `.join(`. That gate counts both shapes now, and this is the repair.
     *
     * ⛔ The web owns the words (decision 172), so rewording anything here cannot change which
     * Arabic sentence a reader sees.
     */
    const blocked: RecommendationSendBlocker[] = [];
    if (gates.approvalRequired && rec.approvedAt === null) {
      blocked.push('APPROVAL_REQUIRED');
    }
    if (
      gates.conflictOfInterestFlagged &&
      rec.conflictOfInterestDisclosure === null
    ) {
      blocked.push('COI_DISCLOSURE_REQUIRED');
    }
    return blocked;
  }

  /** The first thing that stops the letter, by its own code: one refusal says one thing to do. */
  private assertNothingBlocks(
    blocked: readonly RecommendationSendBlocker[],
  ): void {
    if (blocked.includes('APPROVAL_REQUIRED')) {
      throw new UnprocessableEntityException(
        refusal('RECOMMENDATION_NEEDS_APPROVAL_FIRST', blocked.join(' ')),
      );
    }
    if (blocked.includes('COI_DISCLOSURE_REQUIRED')) {
      throw new UnprocessableEntityException(
        refusal('RECOMMENDATION_NEEDS_DISCLOSURE_FIRST', blocked.join(' ')),
      );
    }
  }

  private async toView(
    rec: RecommendationWithContext,
  ): Promise<RecommendationView> {
    const q = rec.recommendedQuotation;
    const disc = rec.conflictOfInterestDisclosure;
    const gates = await this.effectiveGates(rec);
    return {
      id: rec.id,
      opportunityId: rec.opportunityId,
      discard: discardView(rec),
      /*
       * 🔴 OWNER DECISION 124 / 173 ROW 23 — the stamp, BY NAME.
       *
       * ⛔ The relation, never `rec.branchId`: the screen prints a name and an id would be
       * decision 182's own forbidden case. `null` where no branch was stamped, which is every
       * record in the product today.
       */
      issuedFromBranch: rec.branch
        ? { name: rec.branch.name, nameAr: rec.branch.nameAr }
        : null,
      issuedUnderRenewalStudy: rec.issuedUnderStudyLicenseId !== null,
      customerId: rec.opportunity.customerId,
      recommendedQuotation: {
        id: q.id,
        insurerId: q.insurerId,
        // Flattened — see the quotation service. `RecommendationSection.tsx` reads
        // `rec.recommendedQuotation.insurer.name`, which the raw join does not have.
        insurer: insurerIdentity(q.insurer),
        insuranceLine: q.rfq.insuranceLine,
        insuranceLineAr: insuranceLineNameAr(q.rfq),
        premium: formatMoney(q.premium),
        currency: q.currency,
        commissionRatePercent:
          q.commissionRatePercent === null
            ? null
            : q.commissionRatePercent.toFixed(2),
      },
      rationale: rec.rationale,
      rationaleFactors: (rec.rationaleFactors ?? {}) as Record<string, string>,
      approvalRequired: gates.approvalRequired,
      approvedByUserId: rec.approvedByUserId,
      approvedAt: rec.approvedAt,
      combinedDutyAct: combinedDutyActView(rec.combinedDutyAct),
      conflictOfInterestFlagged: gates.conflictOfInterestFlagged,
      coiCompetingQuotationId: gates.coiCompetingQuotationId,
      coiCommissionDiffPercent: gates.coiCommissionDiffPercent,
      conflictOfInterestDisclosure: disc
        ? {
            id: disc.id,
            competingQuotationId: disc.competingQuotationId,
            commissionDifferencePercent:
              disc.commissionDifferencePercent == null
                ? null
                : disc.commissionDifferencePercent.toFixed(2),
            disclosureText: disc.disclosureText,
            acknowledgedByUserId: disc.acknowledgedByUserId,
            acknowledgedAt: disc.acknowledgedAt,
          }
        : null,
      sentToClientAt: rec.sentToClientAt,
      sentByUserId: rec.sentByUserId,
      draftedByUserId: rec.draftedByUserId,
      createdAt: rec.createdAt,
      blockedFromSend: this.computeBlocked(rec, gates),
    };
  }

  async draft(
    dto: DraftRecommendationDto,
    actor: AuthenticatedUser,
  ): Promise<RecommendationView> {
    const opportunity = await this.loadVisibleOpportunity(
      dto.opportunityId,
      actor,
      'Opportunity not found',
    );

    if (opportunity.status !== 'COMPARISON_BUILT') {
      throw new UnprocessableEntityException(
        refusal(
          'RECOMMENDATION_NEEDS_A_COMPARISON',
          `Opportunity ${opportunity.id} is ${opportunity.status}; a recommendation is drafted once the comparison is built (COMPARISON_BUILT).`,
        ),
      );
    }

    const recommended = await this.quotations.findById(
      dto.recommendedQuotationId,
    );
    if (!recommended || recommended.rfq.opportunityId !== opportunity.id) {
      throw new UnprocessableEntityException(
        refusal(
          'QUOTATION_NOT_ON_THIS_OPPORTUNITY',
          `Quotation ${dto.recommendedQuotationId} is not a quote on Opportunity ${opportunity.id}.`,
        ),
      );
    }
    if (!recommended.isCurrentVersion) {
      throw new UnprocessableEntityException(
        refusal(
          'QUOTATION_IS_A_SUPERSEDED_VERSION',
          `Quotation ${dto.recommendedQuotationId} is a superseded version — recommend the current version of its chain.`,
        ),
      );
    }

    const { rationale, rationaleFactors } = normalizeRecommendationRationale({
      rationale: dto.rationale,
      rationaleFactors: dto.rationaleFactors,
    });

    const needsApproval = approvalRequired(
      recommended.premium,
      opportunity.targetPremiumThreshold,
    );

    // Competitors scoped to the recommended quote's own RFQ line — a
    // cross-line quote is not a "comparable competing offer".
    const competitors: CoiQuote[] = (
      await this.quotations.findManyByRfqId(recommended.rfqId)
    )
      .filter((q) => q.isCurrentVersion && q.id !== recommended.id)
      .map((q) => ({
        id: q.id,
        insurerId: q.insurerId,
        premium: q.premium,
        commissionRatePercent: q.commissionRatePercent,
      }));
    const coi = detectConflictOfInterest(
      {
        id: recommended.id,
        insurerId: recommended.insurerId,
        premium: recommended.premium,
        commissionRatePercent: recommended.commissionRatePercent,
      },
      competitors,
    );

    let created: Recommendation;
    try {
      created = await this.recommendations.create({
        /*
         * 🔴 OWNER DECISION 124 — THE BRANCH THIS RECORD IS ISSUED FROM, stamped here and frozen by
         * `transaction_branch_stamp_is_frozen`. Owner decision 173 row 23 prints it.
         *
         * ⚠️ NULL IS A REAL AND CURRENTLY UNIVERSAL ANSWER: measured on dev, 0 of 41 employees
         * carry a branch. Her criterion 3 permits «يُرفَض أو يُسجَّل ناقصاً صريحاً» and refusing
         * would stop every issuance in the product, so it is recorded absent and the screen says so.
         * ⛔ And never a default — «ولا يُكتَب فرعٌ افتراضيٌّ من عندِ النظام».
         */
        branchId: await this.branchStamp.forActor(actor.id),
        opportunityId: opportunity.id,
        recommendedQuotationId: recommended.id,
        draftedByUserId: actor.id,
        rationale,
        rationaleFactors,
        approvalRequired: needsApproval,
        conflictOfInterestFlagged: coi.flagged,
        coiCompetingQuotationId: coi.competingQuotationId,
        coiCommissionDiffPercent:
          coi.commissionDiffPercent === null
            ? null
            : new Prisma.Decimal(coi.commissionDiffPercent),
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `A recommendation already exists for this Opportunity (or this quotation already backs one).`,
        );
      }
      throw err;
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Recommendation',
      entityId: created.id,
      afterValue: recommendationAuditSnapshot({
        opportunityId: created.opportunityId,
        recommendedQuotationId: created.recommendedQuotationId,
        draftedByUserId: created.draftedByUserId,
        approvalRequired: created.approvalRequired,
        conflictOfInterestFlagged: created.conflictOfInterestFlagged,
        coiCompetingQuotationId: created.coiCompetingQuotationId,
        coiCommissionDiffPercent: created.coiCommissionDiffPercent,
        rationale: created.rationale,
        rationaleFactors: created.rationaleFactors,
      }),
    });

    await this.advanceOpportunity(
      opportunity.id,
      'COMPARISON_BUILT',
      'RECOMMENDATION_DRAFTED',
      opportunity.status,
      actor.id,
    );

    return await this.toView(await this.loadVisible(created.id, actor));
  }

  async approve(
    id: string,
    dto: CombinedDutyDeclarationDto | undefined,
    actor: AuthenticatedUser,
  ): Promise<RecommendationView> {
    const rec = await this.loadVisible(id, actor);
    this.assertNotDiscarded(id, rec);
    const gates = await this.effectiveGates(rec);

    if (!gates.approvalRequired) {
      throw new UnprocessableEntityException(
        refusal(
          'RECOMMENDATION_BELOW_THRESHOLD',
          `Recommendation ${id} is below the Opportunity's target premium threshold — it needs no senior-officer approval.`,
        ),
      );
    }
    if (rec.approvedAt !== null) {
      throw new ConflictException(
        `Recommendation ${id} has already been approved.`,
      );
    }
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'Recommendation_maker_checker_distinct',
      makerId: rec.draftedByUserId,
      checkerId: actor.id,
      entityId: id,
      context: 'Recommendation.approve',
      actorUserId: actor.id,
      reason: dto?.combinedDutyReason,
    });

    const updated = await this.recommendations.recordApproval(
      id,
      actor.id,
      combinedDutyActId,
    );
    if (updated === null) {
      throw new ConflictException(
        `Recommendation ${id} was approved concurrently.`,
      );
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Recommendation',
      entityId: id,
      afterValue: {
        approvedByUserId: actor.id,
        approvalRequired: true,
      },
    });

    return await this.toView(await this.loadVisible(id, actor));
  }

  async discloseConflictOfInterest(
    id: string,
    dto: DiscloseConflictOfInterestDto,
    actor: AuthenticatedUser,
  ): Promise<RecommendationView> {
    const rec = await this.loadVisible(id, actor);
    this.assertNotDiscarded(id, rec);
    const gates = await this.effectiveGates(rec);

    if (!gates.conflictOfInterestFlagged) {
      throw new UnprocessableEntityException(
        refusal(
          'RECOMMENDATION_NOT_FLAGGED_FOR_CONFLICT',
          `Recommendation ${id} was not flagged for a conflict of interest — no disclosure is required.`,
        ),
      );
    }
    if (rec.conflictOfInterestDisclosure !== null) {
      throw new ConflictException(
        `Recommendation ${id} already has a conflict-of-interest disclosure.`,
      );
    }
    assertDifferentActors(
      rec.draftedByUserId,
      actor.id,
      'ConflictOfInterestDisclosure.acknowledge',
      // DELIBERATELY no constraint name. This compares against Recommendation.draftedByUserId, but the
      // act is a conflict-of-interest disclosure gated by conflict-of-interest.disclose, not by
      // recommendation.approve — and NO check constraint covers this pair at all. Naming the
      // Recommendation constraint would put the wrong permission in the remedy, which is worse than no
      // remedy. Recorded in IMPROVEMENTS as one of the two application-only pairs.
    );

    // Resolve which competing quote this disclosure is against. Default to
    // the flagged competitor (draft-time snapshot, or the live-detected one
    // if COI only became flagged after draft). A supplied override is a
    // **deliberate human choice** — the discloser may know of a competing
    // offer the heuristic did not rank as "comparable" (e.g. a verbal
    // indication); it is only checked to be a current-version quote on this
    // Opportunity and not the recommended one, and `commissionDiffAgainst`
    // then records whatever the rate gap is (it may be small or negative).
    let competingQuotationId = gates.coiCompetingQuotationId;
    let commissionDiff: Prisma.Decimal | null =
      gates.coiCommissionDiffPercent === null
        ? null
        : new Prisma.Decimal(gates.coiCommissionDiffPercent);
    if (dto.competingQuotationId) {
      if (dto.competingQuotationId === rec.recommendedQuotationId) {
        throw new UnprocessableEntityException(
          refusal(
            'COMPETING_QUOTE_IS_THE_RECOMMENDED_ONE',
            'competingQuotationId cannot be the recommended quotation.',
          ),
        );
      }
      const competing = await this.quotations.findById(
        dto.competingQuotationId,
      );
      if (
        !competing ||
        competing.rfq.opportunityId !== rec.opportunityId ||
        !competing.isCurrentVersion
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'QUOTATION_NOT_A_CURRENT_VERSION',
            `Quotation ${dto.competingQuotationId} is not a current-version quote on this Opportunity.`,
          ),
        );
      }
      competingQuotationId = competing.id;
      commissionDiff =
        rec.recommendedQuotation.commissionRatePercent !== null &&
        competing.commissionRatePercent !== null
          ? new Prisma.Decimal(
              commissionDiffAgainst(
                rec.recommendedQuotation.commissionRatePercent,
                competing.commissionRatePercent,
              ),
            )
          : null;
    }

    let disclosure: { id: string };
    try {
      disclosure = await this.recommendations.createDisclosure({
        recommendationId: id,
        competingQuotationId,
        commissionDifferencePercent: commissionDiff,
        disclosureText: dto.disclosureText,
        acknowledgedByUserId: actor.id,
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new ConflictException(
          `Recommendation ${id} already has a conflict-of-interest disclosure.`,
        );
      }
      throw err;
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'ConflictOfInterestDisclosure',
      entityId: disclosure.id,
      afterValue: {
        recommendationId: id,
        competingQuotationId,
        commissionDifferencePercent:
          commissionDiff === null ? null : commissionDiff.toFixed(2),
        acknowledgedByUserId: actor.id,
      },
    });

    return await this.toView(await this.loadVisible(id, actor));
  }

  async send(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<RecommendationView> {
    /*
     * ز.١ — ISSUING a recommendation to the customer.
     *
     * ON `send`, NOT ON `draft`, and that is measured rather than cautious: this module has a
     * separate send step, so drafting is internal preparation and sending is what reaches the
     * customer. An office whose renewal is with the regulator may prepare its advice and may not
     * issue it — which is the narrowest reading that still blocks the act the owner named.
     */
    const stamp = await this.licenseGate.assertMayPractise(
      'ISSUE_RECOMMENDATION',
      async () => {
        // Art. 21/b/5 — a recommendation carries no line of its own; the branch is the one behind
        // the quotation it recommends. LAZY, so no extra query unless a partial suspension exists.
        //
        // MEASURED 2026-11-10: all 89 opportunities on dev span exactly ONE insurance line across
        // their RFQs, so the recommended quotation's line is the recommendation's line. A
        // multi-line opportunity is structurally possible (`Opportunity.rfqs` is a list) and has
        // zero instances; if one appears, this names ONE of its branches and the gate would permit
        // an act touching a suspended one. That is a product question -- which branch a multi-line
        // recommendation belongs to -- and it is reported rather than guessed at here.
        const sending = await this.loadVisible(id, actor);
        return sending.recommendedQuotation.rfq ?? null;
      },
      undefined,
      undefined,
      { entity: 'Recommendation', entityId: id, actorUserId: actor.id },
    );
    const rec = await this.loadVisible(id, actor);
    this.assertNotDiscarded(id, rec);

    if (rec.sentToClientAt !== null) {
      throw new ConflictException(
        `Recommendation ${id} has already been sent to the client.`,
      );
    }
    // Gates are re-derived from live data, not the draft-time snapshot, so a
    // threshold set — or a comparable competitor quoted — after the draft
    // still blocks the send (`@code-reviewer` MAJOR, Part C #16).
    const gates = await this.effectiveGates(rec);
    const blocked = this.computeBlocked(rec, gates);
    this.assertNothingBlocks(blocked);

    const updated = await this.recommendations.recordSent(
      id,
      actor.id,
      stamp.issuedUnderStudyLicenseId,
    );
    if (updated === null) {
      throw new ConflictException(
        `Recommendation ${id} was sent concurrently.`,
      );
    }

    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Recommendation',
      entityId: id,
      afterValue: {
        sentByUserId: actor.id,
        approvalRequired: gates.approvalRequired,
        conflictOfInterestFlagged: gates.conflictOfInterestFlagged,
      },
    });

    await this.advanceOpportunity(
      rec.opportunityId,
      'RECOMMENDATION_DRAFTED',
      'SENT_TO_CLIENT',
      rec.opportunity.status,
      actor.id,
    );

    return await this.toView(await this.loadVisible(id, actor));
  }

  async list(
    query: ListRecommendationsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<RecommendationView[]> {
    const scopes = [query.opportunityId, query.customerId].filter(
      (v) => v != null,
    );
    if (scopes.length !== 1) {
      throw new UnprocessableEntityException(
        refusal(
          'DECISION_FILTER_OPPORTUNITY_OR_CUSTOMER',
          'Provide exactly one of opportunityId or customerId.',
        ),
      );
    }

    if (query.opportunityId) {
      await this.loadVisibleOpportunity(
        query.opportunityId,
        actor,
        'Opportunity not found',
      );
      const rec = await this.recommendations.findByOpportunityId(
        query.opportunityId,
      );
      return rec ? [await this.toView(rec)] : [];
    }

    await this.assertCustomerVisible(query.customerId as string, actor);
    const rows = await this.recommendations.findManyByCustomerId(
      query.customerId as string,
    );
    // One recommendation per Opportunity, so a customer has only a handful —
    // the per-row live-gate query in `toView` is not a hot path.
    return Promise.all(rows.map((r) => this.toView(r)));
  }

  async get(id: string, actor: AuthenticatedUser): Promise<RecommendationView> {
    return await this.toView(await this.loadVisible(id, actor));
  }

  /** Part F item #7 — recommendation-report document generation. Same
   * visibility rule as `get()` PLUS the resolved `Customer` row, and —
   * a deliberate, user-confirmed design decision — the SAME gate `send()`
   * itself enforces: refuses (422, the identical `blockedFromSend`
   * messages) while a required senior-officer approval or
   * conflict-of-interest disclosure is still outstanding. This is
   * "retained as professional-indemnity evidence" (this module's own
   * header comment) — letting an ungated draft leave the system as a
   * PDF that could reach a client by hand would defeat the entire
   * maker/checker + COI safeguard `send()` exists to enforce. Once this
   * check passes, `conflictOfInterestFlagged` implies
   * `conflictOfInterestDisclosure` is non-null (the same gate guarantees
   * it) — the template can render the disclosure text without a
   * separate null check. */
  async getByIdWithCustomer(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{
    view: RecommendationView;
    customer: Customer;
    recommendation: RecommendationWithContext;
  }> {
    const { recommendation, customer } = await this.loadVisibleWithCustomer(
      id,
      actor,
    );
    const view = await this.toView(recommendation);
    this.assertNothingBlocks(view.blockedFromSend);
    // The raw `recommendation` (real Prisma.Decimal fields on
    // `recommendedQuotation`) is also returned, alongside the already-
    // formatted `view` — the recommendation-report document reads
    // straight from here rather than re-parsing `view`'s display strings,
    // the same raw-Decimal-in pattern the quotation-comparison document
    // already uses (`@code-reviewer` MINOR, this slice's own first pass).
    return { view, customer, recommendation };
  }
  /**
   * DISCARD — this recommendation was raised in error and never took effect.
   *
   * The record STAYS. It is marked discarded, carrying who withdrew it, when, and a mandatory reason, which
   * is the whole difference between this and a delete: somebody reading the file next year needs to see that
   * a recommendation was raised before it was sent to the client and withdrawn, not a gap where one used to be.
   *
   * Three properties are not decided here, deliberately:
   *  - WHETHER IT MAY BE DISCARDED is `assertDiscardable`, shared by all four entities, so the commitment
   *    rule and the reason's floor cannot drift between them.
   *  - THE PERMISSION is `@RequirePermissions('recommendation.discard')` on the route — one code, because
   *    `PermissionsGuard` ORs what it is given and a second code there would weaken rather than tighten it.
   *  - WHETHER IT MAY STILL ADVANCE afterwards is the engine's guard, not this method's problem.
   *
   * VISIBILITY comes from the same `loadVisible` every other read of this entity uses, so a discard reaches
   * exactly the records the caller could already see — a permission to discard is not a permission to
   * discover.
   */
  async discard(
    id: string,
    dto: DiscardDto,
    actor: AuthenticatedUser,
  ): Promise<RecommendationView> {
    const row = await this.loadVisible(id, actor);
    assertDiscardable('Recommendation', id, row, dto.reason);

    const { discarded } = await this.recommendations.discard(id, {
      discardedByUserId: actor.id,
      discardedReason: dto.reason,
    });
    assertDiscardWon('Recommendation', id, discarded);

    await this.safeAudit({
      userId: actor.id,
      action: 'DISCARD',
      entityType: 'Recommendation',
      entityId: id,
      beforeValue: { sentToClientAt: null },
      afterValue: { discardedReason: dto.reason.trim() },
    });

    return await this.toView(await this.loadVisible(id, actor));
  }
}
