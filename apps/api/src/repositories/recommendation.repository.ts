import { Injectable } from '@nestjs/common';
import type { Prisma, Recommendation } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { RationaleFactors } from '../modules/recommendation/recommendation.config';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

const RECOMMENDATION_INCLUDE = {
  /*
   * 🔴 OWNER DECISION 124 / 173 ROW 23 — the branch's NAME, so the label can read «فرع المكتب عند
   * الإصدار: {الاسم}».
   *
   * ⛔ IDENTITY ONLY — the two names and nothing else. A whole `Branch` row would put
   * `organizationId` and `deactivatedAt` on the wire for a label, which is the raw-join-as-payload
   * shape `rfqForWire`'s own comment records paying for.
   *
   * ⚠️ AND IN THIS READ RATHER THAN A LATER ONE, for the reason §2.4's scope-line names are: a name
   * fetched separately is a second read that can disagree with the id it is meant to describe.
   */
  branch: { select: { name: true, nameAr: true } },
  recommendedQuotation: {
    include: {
      insurer: { select: INSURER_IDENTITY_SELECT },
      // The RFQ's managed-line FK travels with the string, because a Policy INHERITS its line
      // identity from the RFQ it was placed off rather than resolving it again. Selecting only
      // `insuranceLine` here is what left `Policy.insuranceLineId` unpopulated after migration
      // `20261019100000` — the writer had nothing to copy.
      /*
       * 🔴 THE FINAL WALK §ب-٧ — AND IT IS THE ONLY QUERY WIDENED IN THIS BATCH.
       *
       * «Property All Risks · JOD … · 12.50% عمولة» on the recommendation card, on the
       * opportunity page the whole demo path runs through. The two FK ids were already
       * selected and the CATALOGUE ROWS they point at were not, so `insuranceLineNameAr`
       * had nothing to read — the same shape message 49 §1 item 4 reported and declared.
       *
       * ⚠️ `select` AND `include` CANNOT BOTH APPEAR ON ONE PRISMA ARGUMENT, so the two
       * relations are named inside this `select` rather than through
       * `INSURANCE_LINE_NAME_INCLUDE`. The SELECTED COLUMNS are the same two the shared
       * constant names, and `insuranceLineNameAr` is still the one resolver — ⛔ no second
       * implementation of «which source wins».
       */
      rfq: {
        select: {
          id: true,
          insuranceLine: true,
          insuranceLineId: true,
          officeInsuranceLineId: true,
          opportunityId: true,
          insuranceLine_managed: { select: { nameEn: true, nameAr: true } },
          officeInsuranceLine: { select: { nameEn: true, nameAr: true } },
        },
      },
    },
  },
  conflictOfInterestDisclosure: true,
  /**
   * Part 4 step 5 — the combined-duty act.
   *
   * `Recommendation_maker_checker_distinct` requires that whoever DRAFTS the broker's recommendation is not
   * whoever approves it for sending. **This is the advice the client acts on when buying insurance** — the
   * professional-indemnity exposure of the whole product sits on it — so whether a second person agreed
   * with the advice before it went out is what the record is for.
   *
   * `RecommendationWithContext` derives from this object, so the type widens with it and names every site.
   */
  combinedDutyAct: true,
  opportunity: {
    select: {
      id: true,
      customerId: true,
      status: true,
      targetPremiumThreshold: true,
    },
  },
} as const;

/** A recommendation with its recommended `Quotation` (+ insurer + RFQ
 * context), its COI disclosure (or null), and the parent Opportunity's
 * visibility / gate inputs. */
export type RecommendationWithContext = Prisma.RecommendationGetPayload<{
  include: typeof RECOMMENDATION_INCLUDE;
}>;

export interface CreateRecommendationInput {
  /**
   * 🔴 OWNER DECISION 124 — the branch this record was issued from, stamped at creation.
   *
   * ⚠️ REQUIRED-BUT-NULLABLE rather than optional, and that is the load-bearing choice in this
   * type. `branchId?: string | null` would let a caller FORGET it, and a forgotten stamp is
   * indistinguishable on the row from an actor who genuinely has no branch — so the one record
   * nobody stamped would read as the ordinary case. Stated explicitly, every create path has to say
   * what it knows.
   *
   * ⛔ And the value is `BranchStampService.forActor`'s, never a literal: a default is «فرعٌ
   * افتراضيٌّ من عندِ النظام», which she forbids by name.
   */
  branchId: string | null;
  opportunityId: string;
  recommendedQuotationId: string;
  draftedByUserId: string;
  rationale: string;
  rationaleFactors: RationaleFactors;
  approvalRequired: boolean;
  conflictOfInterestFlagged: boolean;
  coiCompetingQuotationId: string | null;
  coiCommissionDiffPercent: Prisma.Decimal | null;
}

export interface CreateDisclosureInput {
  recommendationId: string;
  competingQuotationId: string | null;
  commissionDifferencePercent: Prisma.Decimal | null;
  disclosureText: string;
  acknowledgedByUserId: string;
}

/**
 * Process 16 — Broker Recommendation (backlog Part C #16, Domain B). Owns
 * `Recommendation` (one per Opportunity, `opportunityId @unique`) and its
 * `ConflictOfInterestDisclosure` (one per recommendation, `recommendationId
 * @unique`).
 *
 * `Recommendation` has no workflow `status` — the approve / send steps stamp
 * nullable timestamps directly here, each through a **status-conditional
 * `updateMany`** (`... WHERE approvedByUserId IS NULL` / `... WHERE
 * sentToClientAt IS NULL`) so a double-approve / double-send loses the race
 * cleanly (0 rows → the service maps it to 409) rather than a check-then-act
 * (ibms-brain/meta/lex/race-safe-invariants.md). Maker/checker on approve is
 * enforced by `assertDifferentActors` in the service + the
 * `Recommendation_maker_checker_distinct` CHECK constraint.
 */
@Injectable()
export class RecommendationRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateRecommendationInput): Promise<Recommendation> {
    return this.prisma.client.recommendation.create({
      data: {
        opportunityId: input.opportunityId,
        recommendedQuotationId: input.recommendedQuotationId,
        draftedByUserId: input.draftedByUserId,
        rationale: input.rationale,
        rationaleFactors: input.rationaleFactors,
        approvalRequired: input.approvalRequired,
        conflictOfInterestFlagged: input.conflictOfInterestFlagged,
        coiCompetingQuotationId: input.coiCompetingQuotationId,
        coiCommissionDiffPercent: input.coiCommissionDiffPercent,
        /*
         * 🔴 OWNER DECISION 124 — and it has to be NAMED here, because this create writes an
         * explicit field list rather than spreading the input.
         *
         * ⚠️ WHICH IS A HAZARD WORTH STATING: `policy.repository.ts` and `rfq.repository.ts` both
         * do `data: input`, so their stamp arrived the moment the type gained the field. This one
         * would have compiled and silently written NULL for every recommendation — a column that
         * exists, a service that resolves it, and a row that never receives it. The only thing
         * standing between that and a reader is this line.
         */
        branchId: input.branchId,
      },
    });
  }

  findById(id: string): Promise<RecommendationWithContext | null> {
    return this.prisma.client.recommendation.findUnique({
      where: { id },
      include: RECOMMENDATION_INCLUDE,
    });
  }

  /**
   * The LIVE recommendation for an opportunity, or null.
   *
   * `findFirst` with an explicit `discardedAt: null`, not `findUnique` — because since the discard landed,
   * `opportunityId` is no longer unique across the table. It is unique among LIVE rows, enforced by a partial
   * unique index, and that is exactly what this filter selects. Dropping the filter would return whichever
   * row the query plan reached first, which could be a recommendation somebody discarded as raised in error.
   */
  findByOpportunityId(
    opportunityId: string,
  ): Promise<RecommendationWithContext | null> {
    return this.prisma.client.recommendation.findFirst({
      where: { opportunityId, discardedAt: null },
      include: RECOMMENDATION_INCLUDE,
    });
  }

  /**
   * MODULE 19, PART 2 — the quotation the company amended AFTER the customer chose it, once his agreement was
   * recorded. The recommendation goes on naming the version he chose; this is the one his policy follows.
   */
  async findAmendedQuotation(opportunityId: string) {
    const amended = await this.prisma.client.gateQuotation.findFirst({
      where: {
        kind: { not: 'EXTENSION' },
        customerAgreedAt: { not: null },
        officeQuotationId: { not: null },
        gateRequest: {
          state: {
            in: [
              'SELECTED',
              'ISSUANCE_PENDING',
              'POLICY_ISSUED',
              'SENT_TO_BROKER',
              'COMPLETED',
            ],
          },
          rfqInsurer: { rfq: { opportunityId } },
        },
      },
      orderBy: { versionNumber: 'desc' },
      select: { officeQuotationId: true },
    });
    if (!amended?.officeQuotationId) return null;
    return this.prisma.client.quotation.findUnique({
      where: { id: amended.officeQuotationId },
      select: {
        premium: true,
        limits: true,
        sumsInsured: true,
        namedPerils: true,
        extensions: true,
      },
    });
  }

  /**
   * The AGREED coverage figures for an opportunity — the accepted quotation's `limits`, and nothing
   * else — for the policy quality check's form to prefill (message 60 §1).
   *
   * ## Why this is its own method and not `findByOpportunityId`
   *
   * That method carries `RECOMMENDATION_INCLUDE`: the insurer identity, the line's catalogue rows,
   * the conflict-of-interest disclosure, the combined-duty act. Every one of its callers is deciding
   * something about the recommendation itself. This caller wants one JSON column to prefill a form
   * with, and is reached on EVERY detail read of a policy — the `findByIdWithNames` precedent
   * (message 53 §1): a read that answers a different question gets its own narrow query rather than
   * making four existing callers pay for a join none of them uses.
   *
   * ## Why `sentToClientAt` is in the filter and not only `discardedAt`
   *
   * A drafted recommendation is the broker's working opinion; the client agreed to the one that was
   * SENT. Prefilling a quality check from an unsent draft would seed the agreed column with figures
   * nobody outside the office has seen — and this form's whole purpose is to compare what the client
   * agreed against what the insurer issued. `PolicyService.place` refuses to place a policy at all
   * until `sentToClientAt` is set, so on any policy that can reach a check the filter costs nothing;
   * it is here so that it cannot start costing something later.
   *
   * Returns null where there is no such recommendation. ⛔ NOT an empty object: "no agreed figures on
   * record" and "an agreement that listed no limits" are different states, and the form says so.
   */
  async findAcceptedCoverageForOpportunity(opportunityId: string): Promise<{
    limits: Prisma.JsonValue;
    sumsInsuredBasis: string[];
    quotedSumsInsured: Prisma.JsonValue;
    quotedNamedPerils: string[];
    quotedExtensions: string[];
  } | null> {
    const row = await this.prisma.client.recommendation.findFirst({
      where: {
        opportunityId,
        discardedAt: null,
        sentToClientAt: { not: null },
      },
      select: {
        // OWNER DECISION 175 — the three the accepted quotation now carries beside the limits.
        recommendedQuotation: {
          select: {
            limits: true,
            sumsInsured: true,
            namedPerils: true,
            extensions: true,
          },
        },
        /*
         * 🔴 WALK FINDING C5 — THE AGREED SUM INSURED, WHICH WAS RECORDED AS NOT EXISTING.
         *
         * `AcceptedCoverageView`'s own docblock reads: «`sumsInsured`, `namedPerils` and
         * `extensions` are columns on `PolicySchedule` and on NO other model, so there is nothing
         * anywhere to prefill them from». That measurement searched for a column NAMED
         * `sumsInsured` and was right about it — and the agreed figure is
         * `InsuranceProgramLine.sumInsuredBasis`, which is the designed Sum Insured the client's
         * accepted programme carries. ⚠️ A true measurement, a wrong conclusion: walk findings
         * ن6 and S3's shape, for the third time in this message.
         *
         * ⛔ AND THE SELECT STAYS NARROW. One column, through the opportunity's own programme —
         * no rationale, no conflict-of-interest disclosure, no competing quotation, which is what
         * this method's caller says the narrow select enforces structurally.
         */
        opportunity: {
          select: {
            insuranceProgram: {
              select: { lines: { select: { sumInsuredBasis: true } } },
            },
          },
        },
      },
    });
    if (!row) return null;
    // Module 19 — what the customer agreed to last is what the policy is checked against.
    const quoted =
      (await this.findAmendedQuotation(opportunityId)) ??
      row.recommendedQuotation;
    return {
      limits: quoted.limits,
      quotedSumsInsured: quoted.sumsInsured,
      quotedNamedPerils: quoted.namedPerils,
      quotedExtensions: quoted.extensions,
      /*
       * ⚠️ DECIMAL → STRING AT THE BOUNDARY, never a number: `meta/lex/money-decimal-jod.md`,
       * and `JSON.stringify` on a Prisma Decimal is not a figure anybody can compare at fils
       * precision. ⛔ And a line with no basis is DROPPED rather than sent as zero — «nothing
       * agreed» and «zero agreed» are different facts and the form prefills from this.
       */
      sumsInsuredBasis: (
        row.opportunity?.insuranceProgram?.lines ?? []
      ).flatMap((l) =>
        l.sumInsuredBasis === null ? [] : [l.sumInsuredBasis.toString()],
      ),
    };
  }

  /**
   * Every recommendation for an opportunity, discarded ones included, newest first.
   *
   * The reason discarded rows are kept rather than deleted: this is the history of what was recommended and
   * withdrawn, with who and why on each row.
   */
  findAllByOpportunityId(
    opportunityId: string,
  ): Promise<RecommendationWithContext[]> {
    return this.prisma.client.recommendation.findMany({
      where: { opportunityId },
      include: RECOMMENDATION_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  findManyByCustomerId(
    customerId: string,
  ): Promise<RecommendationWithContext[]> {
    return this.prisma.client.recommendation.findMany({
      where: { opportunity: { customerId } },
      include: RECOMMENDATION_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Stamp `approvedByUserId` / `approvedAt`, conditional on it not already
   * being set. Returns the updated row, or `null` when 0 rows matched (a
   * concurrent approve won). */
  async recordApproval(
    id: string,
    approvedByUserId: string,
    /**
     * Part 4 — the declared combined-duty act, when the checker IS the maker in an office that has declared
     * COMBINED mode. Null on every ordinary two-person act, which is every one until an office declares it.
     * The column is what this pair's CHECK constraint reads: with it null, a self-approval is refused by the
     * database whatever the application decided.
     */
    combinedDutyActId: string | null = null,
  ): Promise<Recommendation | null> {
    const { count } = await this.prisma.client.recommendation.updateMany({
      where: { id, approvedByUserId: null },
      data: {
        approvedByUserId,
        approvedAt: new Date(),
        ...(combinedDutyActId === null ? {} : { combinedDutyActId }),
      },
    });
    if (count === 0) return null;
    return this.prisma.client.recommendation.findUniqueOrThrow({
      where: { id },
    });
  }

  /** Stamp `sentToClientAt` / `sentByUserId`, conditional on it not already
   * being set. Returns the updated row, or `null` when 0 rows matched. */
  async recordSent(
    id: string,
    sentByUserId: string,
    /** 🔴 OWNER DECISION 128 — the stamp, written in the SAME statement that records the send.
     *
     *  ⚠️ THE ACT HERE IS SENDING, NOT DRAFTING. `ISSUE_RECOMMENDATION` gates the send — an
     *  office under study may prepare advice and may not issue it — so the record the act
     *  produces is the SENT recommendation, and this is the moment it comes into being. Writing
     *  it at draft time would stamp advice that was never issued. */
    issuedUnderStudyLicenseId: string | null,
  ): Promise<Recommendation | null> {
    const { count } = await this.prisma.client.recommendation.updateMany({
      where: { id, sentToClientAt: null },
      data: {
        sentToClientAt: new Date(),
        sentByUserId,
        issuedUnderStudyLicenseId,
      },
    });
    if (count === 0) return null;
    return this.prisma.client.recommendation.findUniqueOrThrow({
      where: { id },
    });
  }

  createDisclosure(
    input: CreateDisclosureInput,
  ): Promise<Prisma.ConflictOfInterestDisclosureGetPayload<object>> {
    return this.prisma.client.conflictOfInterestDisclosure.create({
      data: {
        recommendationId: input.recommendationId,
        competingQuotationId: input.competingQuotationId,
        commissionDifferencePercent: input.commissionDifferencePercent,
        disclosureText: input.disclosureText,
        acknowledgedByUserId: input.acknowledgedByUserId,
      },
    });
  }
  /**
   * Mark this record discarded — raised in error, never took effect.
   *
   * `updateMany` re-asserting `discardedAt: null` in its own `where`, not `update`: two people discarding
   * the same record at once must not have the second silently overwrite the first one's reason. A count of
   * 0 means somebody else got there, and the service turns that into a 409 naming it
   * (`race-safe-invariants.md`).
   *
   * The three columns are written together because a CHECK constraint refuses them apart — a discard
   * carrying no reason is the one shape nobody can read later.
   */
  async discard(
    id: string,
    input: { discardedByUserId: string; discardedReason: string },
  ): Promise<{ discarded: boolean }> {
    const { count } = await this.prisma.client.recommendation.updateMany({
      where: { id, discardedAt: null },
      data: {
        discardedAt: new Date(),
        discardedByUserId: input.discardedByUserId,
        discardedReason: input.discardedReason.trim(),
      },
    });
    return { discarded: count > 0 };
  }
}
