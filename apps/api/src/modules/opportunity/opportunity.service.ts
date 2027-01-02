import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { Opportunity, OpportunityStatus } from '@ibms/db';
import {
  OpportunityRepository,
  type CreateOpportunityInput,
  type OpportunityWithCustomer,
} from '../../repositories/opportunity.repository';
import { pageWindow, wholeSet, type Paginated } from '../../common/pagination';
import { InsuranceProgramRepository } from '../../repositories/insurance-program.repository';
import { RiskProfileRepository } from '../../repositories/risk-profile.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import {
  canReadAllCustomerFileOwners,
  isHeldBy,
} from '../../common/rbac-visibility.util';
import { quantizeMoney } from '../../common/money.util';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { CreateOpportunityDto } from './dto/create-opportunity.dto';
import type { ListOpportunitiesQueryDto } from './dto/list-opportunities-query.dto';
import type { SetTargetPremiumThresholdDto } from './dto/set-target-premium-threshold.dto';
import { refusal } from '../../common/domain-refusal-codes';

/** The programme context echoed back on a create / get so the caller can see
 * which finalized Insurance Program this Opportunity was taken to market
 * from. */
export interface OpportunityContext {
  insuranceProgramId: string | null;
  customerId: string;
}

export interface OpportunityView extends Opportunity {
  context: OpportunityContext;
}

/**
 * 🔴 OWNER DECISION 163 RULING 1 — WHAT THE DETAIL SCREEN'S TITLE IS MADE OF.
 *
 * «فرصة تجارية — {اسم العميل}», and the programme link carries the programme's name. Both
 * names travel WITH the record, so the screen does not fetch a customer to write its own
 * heading and cannot be told 403 for a name it is already showing the record of.
 *
 * ⛔ A SEPARATE VIEW TYPE RATHER THAN NULLABLE FIELDS ON `OpportunityView`. `create` and
 * `setTargetPremiumThreshold` also return a view, and measured, both callers DISCARD the body —
 * `create`'s is read for its id and the threshold's is dropped in favour of a re-read. Making
 * the names nullable on the shared type would put a branch on the screen that renders a uuid
 * again, and that branch is exactly the defect the ruling is about.
 */
export interface OpportunityDetailContext extends OpportunityContext {
  /** The customer's legal name, for the title. Never null: `Opportunity.customerId` is a
   *  required FK. */
  customerLegalName: string;
  /** The programme's own name — `RiskProfile.siteLabel`, which `iprogdHeadingWithSite` already
   *  renders, so the two screens name one programme the same way. Null exactly when
   *  `insuranceProgramId` is null (a renewal opportunity has no programme). */
  insuranceProgramName: string | null;
  /**
   * The responsible employee's NAME — owner decision 183 rulings 1 and 2.
   *
   * ⛔ It is the CUSTOMER's owner: an opportunity has no owner column and ⛔ none is added
   * («كل ما للعميل … يتبع مسؤوله»). `null` when that user's row is gone, which is a real state —
   * a `User` can be deactivated while the customers they signed up keep their `ownerUserId`.
   */
  ownerName: string | null;
}

export interface OpportunityDetailView extends Opportunity {
  context: OpportunityDetailContext;
}

/**
 * Process 11 — RFQ / Market Submission (backlog Part C #11, Domain B). This
 * module is the **minimal parent** an `RFQ` hangs off, in the same shape as
 * Process 5's minimal RiskProfile parent: it creates an `Opportunity` from a
 * FINALIZED `InsuranceProgram` (ibms-brain/meta/context/policy-lifecycle.md —
 * the designed programme is what feeds an Opportunity/RFQ) and then only
 * lists / reads it. The full Opportunity lifecycle — Recommendation, Client
 * Decision (6 outcomes), renegotiation, close-lost, `targetPremiumThreshold`
 * — is Processes 16-17 and NOT built here.
 *
 * `status` moves ONLY through WorkflowTransitionService (A.6). This module
 * exposes no transition endpoint: the one move this backlog item drives
 * (NEEDS_CONFIRMED -> RFQ_ISSUED) happens from `rfq.service.ts` when the
 * first RFQ is issued.
 *
 * "At most one live Opportunity per InsuranceProgram" is a real DB invariant
 * — the partial UNIQUE index `Opportunity_one_live_per_insurance_program`
 * (migration 20260828120000, ibms-brain/meta/lex/race-safe-invariants.md).
 * `create()` keeps a descriptive pre-check for the common non-racing path
 * and maps the Prisma P2002 to the same 409 for the concurrent case.
 *
 * Visibility: an Opportunity inherits its Risk Profile's Customer's
 * visibility — the Sales/Relationship Officer who owns that Customer sees it;
 * Placement/Manager/Executive (`customer-file.all-owners.read`) work the
 * whole book. Same pattern as InsuranceProgramService.
 */
/**
 * A list row: the opportunity, its customer, and the responsible employee's NAME.
 *
 * ⚠️ `ownerName` SITS BESIDE `customer.ownerUserId` RATHER THAN REPLACING IT, and both are on the
 * wire for a reason: the owner FILTER posts the id back, and the COLUMN renders the name.
 * `check:rendered-identifiers` is the gate that keeps the two apart.
 */
export type OpportunityListRow = OpportunityWithCustomer & {
  ownerName: string | null;
};

@Injectable()
export class OpportunityService {
  private readonly logger = new Logger(OpportunityService.name);

  constructor(
    private readonly opportunities: OpportunityRepository,
    private readonly programs: InsuranceProgramRepository,
    private readonly riskProfiles: RiskProfileRepository,
    private readonly customers: CustomerRepository,
    private readonly audit: AuditService,
    /* Owner decision 183 ruling 2 — the responsible employee's NAME. A REPOSITORY, so the
       house rule («share the repository, never the service») holds. */
    private readonly users: UserRepository,
  ) {}

  private canReachAnyCustomer(actor: AuthenticatedUser): boolean {
    return canReadAllCustomerFileOwners(actor);
  }

  /** Logged, not thrown — the real write already committed; an audit hiccup
   * must not turn a successful operation into a reported failure (same
   * philosophy as InsuranceProgramService / the workflow engine's own
   * sideEffect catch). */
  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Opportunity ${input.entityId}: audit record (${input.action}) failed after the operation already committed`,
        err as Error,
      );
    }
  }

  /** Resolves the Customer behind a Risk Profile and enforces the caller's
   * visibility on it. NotFoundException either way (missing customer, or one
   * the caller can't see) so the response can't be used as an existence
   * oracle — same pattern as InsuranceProgramService.assertCustomerVisible(). */
  private async assertCustomerVisible(
    customerId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const customer = await this.customers.findById(customerId);
    if (
      !customer ||
      (!this.canReachAnyCustomer(actor) && !isHeldBy(customer, actor))
    ) {
      throw new NotFoundException('Customer not found');
    }
  }

  /** Resolves the Customer behind an already-loaded Insurance Program
   * (program -> risk profile -> customer) and enforces the caller's
   * visibility on it. Every failure mode collapses to one NotFoundException
   * on the program — no existence oracle. */
  private async resolveVisibleProgramCustomerId(
    program: { id: string; riskProfileId: string },
    actor: AuthenticatedUser,
  ): Promise<string> {
    const riskProfile = await this.riskProfiles.findById(program.riskProfileId);
    if (!riskProfile) {
      throw new NotFoundException('InsuranceProgram not found');
    }
    try {
      await this.assertCustomerVisible(riskProfile.customerId, actor);
    } catch {
      throw new NotFoundException('InsuranceProgram not found');
    }
    return riskProfile.customerId;
  }

  private async findVisible(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<Opportunity> {
    const opportunity = await this.opportunities.findById(id);
    if (!opportunity) {
      throw new NotFoundException('Opportunity not found');
    }
    try {
      await this.assertCustomerVisible(opportunity.customerId, actor);
    } catch {
      throw new NotFoundException('Opportunity not found');
    }
    return opportunity;
  }

  private toView(opportunity: Opportunity): OpportunityView {
    return {
      ...opportunity,
      context: {
        insuranceProgramId: opportunity.insuranceProgramId,
        customerId: opportunity.customerId,
      },
    };
  }

  /** Inserts the Opportunity row, translating the partial-UNIQUE-index
   * violation (a concurrent create() for the same Insurance Program lost the
   * race — see migration 20260828120000) into the same 409 the pre-check
   * raises. */
  private async insertRow(input: CreateOpportunityInput): Promise<Opportunity> {
    try {
      return await this.opportunities.create(input);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          `InsuranceProgram ${input.insuranceProgramId} already has a live Opportunity — take that one to market instead of creating another.`,
        );
      }
      throw err;
    }
  }

  async create(
    dto: CreateOpportunityDto,
    actor: AuthenticatedUser,
  ): Promise<OpportunityView> {
    const program = await this.programs.findById(dto.insuranceProgramId);
    if (!program) {
      throw new NotFoundException('InsuranceProgram not found');
    }
    const customerId = await this.resolveVisibleProgramCustomerId(
      program,
      actor,
    );

    if (program.status !== 'FINALIZED') {
      throw new UnprocessableEntityException(
        refusal(
          'MARKET_NEEDS_A_FINAL_PROGRAM',
          `InsuranceProgram ${program.id} is ${program.status}; finalize it before taking it to market.`,
        ),
      );
    }

    // The partial UNIQUE index (migration 20260828120000) is the real
    // enforcement — insertRow() maps its violation to 409. This pre-check is
    // the fast path: a descriptive 409 (naming the existing Opportunity)
    // whenever there is no actual race.
    const existing = await this.opportunities.findManyByInsuranceProgramId(
      dto.insuranceProgramId,
    );
    const live = existing.find((o) => o.status !== 'CLOSED_LOST');
    if (live) {
      throw new ConflictException(
        `InsuranceProgram ${dto.insuranceProgramId} already has a ${live.status} Opportunity (${live.id}).`,
      );
    }

    const opportunity = await this.insertRow({
      customerId,
      insuranceProgramId: dto.insuranceProgramId,
      createdByUserId: actor.id,
    });

    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'Opportunity',
      entityId: opportunity.id,
      afterValue: {
        customerId: opportunity.customerId,
        insuranceProgramId: opportunity.insuranceProgramId,
        status: opportunity.status,
      },
    });

    return this.toView(opportunity);
  }

  /**
   * 🔴 OWNER DECISION 150 RULING 1 — THE LIST OPENS FROM THE SIDEBAR NOW.
   *
   * It was `customerId`-only, so `/opportunities` reached from the navigation rendered one
   * sentence and nothing else: there was no route to an opportunity for anyone who did not
   * already have a customer in hand. The owner's second walk reported exactly that.
   *
   * ⛔ THE VISIBILITY RULE IS NOT NEW AND NO CODE WAS MINTED. It is the rule `/policies` and
   * `/claims` already use, and the family code it reads — `customer-file.all-owners.read` — is
   * the one `assertCustomerVisible` below has always consulted for this record. The scoped branch
   * enforces it PER ROW; the book-wide branch expresses the same thing as a query filter, because
   * a list narrowed after the read would let the page size decide what the caller cannot see.
   *
   * The `customerId` branch is unchanged in meaning, so existing links do not break; both
   * branches return ONE envelope, which is `/policies`'s own arrangement and means one client.
   */
  async list(
    query: ListOpportunitiesQueryDto,
    actor: AuthenticatedUser,
  ): Promise<Paginated<OpportunityListRow>> {
    if (query.customerId) {
      await this.assertCustomerVisible(query.customerId, actor);
      return wholeSet(
        await this.withOwnerNames(
          await this.opportunities.findManyByCustomerId(query.customerId),
        ),
      );
    }

    const filter = {
      ownerUserId: this.canReachAnyCustomer(actor)
        ? (query.ownerUserId ?? null)
        : actor.id,
      search: query.search,
      /* 🔴 Walk finding P2 — `/rfqs/new` offers the opportunities an RFQ can be raised from
         rather than refusing when none was named. The status set is the SERVER's rule and is
         applied in the query, never to the page. */
      readyForRfq: query.readyForRfq,
    };
    const window = pageWindow(query.page, query.pageSize);
    const [rows, total] = await Promise.all([
      this.opportunities.findManyForActor(filter, window),
      this.opportunities.countForActor(filter),
    ]);
    return {
      items: await this.withOwnerNames(rows),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /**
   * The responsible employee's NAME on every row — owner decision 183 ruling 2.
   *
   * ⚠️ ONE QUERY FOR THE WHOLE PAGE. `Customer.ownerUserId` is a bare column rather than a
   * relation, so the name cannot be joined; `displayNamesForUserIds` takes the page's ids at once.
   * ⛔ A per-row `displayNameForUserId` would be a query per row — the `deriveInvoiceView` ruling
   * this repository has now made three times.
   *
   * ⛔ AND THE OWNER IS THE CUSTOMER'S (183 ruling 1). There is no owner on `Opportunity` and none
   * is added: «كل ما للعميل … يتبع مسؤوله».
   */
  private async withOwnerNames(
    rows: readonly OpportunityWithCustomer[],
  ): Promise<OpportunityListRow[]> {
    const names = await this.users.displayNamesForUserIds(
      rows.map((r) => r.customer.ownerUserId),
    );
    return rows.map((row) => ({
      ...row,
      /* `null` when the owner's user row is gone — a real state, since a `User` can be
         deactivated while the customers they signed up keep their `ownerUserId`. */
      ownerName: names.get(row.customer.ownerUserId) ?? null,
    }));
  }

  async get(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<OpportunityDetailView> {
    const opportunity = await this.opportunities.findByIdWithNames(id);
    if (!opportunity) {
      throw new NotFoundException('Opportunity not found');
    }
    // The same two-step refusal `findVisible` makes, and for the same reason: a caller who
    // cannot reach the customer is told the opportunity does not exist rather than that it does.
    try {
      await this.assertCustomerVisible(opportunity.customerId, actor);
    } catch {
      throw new NotFoundException('Opportunity not found');
    }
    const { customer, insuranceProgram, ...rest } = opportunity;
    // ⛔ The two joins are FLATTENED and STRIPPED — the raw-join-as-payload shape that left the
    // RFQ's insurer column blank for months (message 45 §2).
    return {
      ...rest,
      context: {
        insuranceProgramId: opportunity.insuranceProgramId,
        customerId: opportunity.customerId,
        customerLegalName: customer.legalName,
        /* The responsible employee, BY NAME — owner decision 183 ruling 2, on the head of the
           opportunity's own file. ⛔ Never the id: `check:rendered-identifiers` is the gate. */
        ownerName: await this.users.displayNameForUserId(customer.ownerUserId),
        insuranceProgramName: insuranceProgram?.riskProfile.siteLabel ?? null,
      },
    };
  }

  /**
   * Backlog Part C #16 — set (or clear) the Opportunity's configurable
   * senior-officer approval threshold. A recommended quote whose premium
   * exceeds this needs `recommendation.approve` before it can be sent to the
   * client. Changing it at `RECOMMENDATION_DRAFTED` **does** take effect on
   * an already-drafted recommendation: `RecommendationService` re-derives the
   * send-gates from live data (this field + the current competing quotes),
   * OR'd with the draft-time snapshot, so a gate can be added late but never
   * silently cleared. Refused only once the recommendation has been sent
   * (`SENT_TO_CLIENT` onward), where changing the bar would be pointless.
   */
  async setTargetPremiumThreshold(
    id: string,
    dto: SetTargetPremiumThresholdDto,
    actor: AuthenticatedUser,
  ): Promise<OpportunityView> {
    const opportunity = await this.findVisible(id, actor);

    const OPEN_TO_THRESHOLD_CHANGE: OpportunityStatus[] = [
      'NEEDS_CONFIRMED',
      'RFQ_ISSUED',
      'QUOTES_RECEIVED',
      'COMPARISON_BUILT',
      'RECOMMENDATION_DRAFTED',
      'RENEGOTIATE',
    ];
    if (!OPEN_TO_THRESHOLD_CHANGE.includes(opportunity.status)) {
      throw new UnprocessableEntityException(
        refusal(
          'THRESHOLD_LOCKED_AFTER_SEND',
          `Opportunity ${id} is ${opportunity.status}; the target premium threshold can only be changed before the recommendation is sent.`,
        ),
      );
    }

    const value =
      dto.targetPremiumThreshold === null
        ? null
        : quantizeMoney(dto.targetPremiumThreshold);
    if (value !== null && value.isNegative()) {
      throw new UnprocessableEntityException(
        refusal(
          'THRESHOLD_NEGATIVE',
          'targetPremiumThreshold cannot be negative.',
        ),
      );
    }

    const updated = await this.opportunities.updateTargetPremiumThreshold(
      id,
      value,
    );

    await this.safeAudit({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'Opportunity',
      entityId: id,
      afterValue: {
        targetPremiumThreshold: value === null ? null : value.toFixed(3),
      },
    });

    return this.toView(updated);
  }
}
