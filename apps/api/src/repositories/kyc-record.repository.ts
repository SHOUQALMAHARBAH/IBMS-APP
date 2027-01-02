import { ownedBy, type WorkScope } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import type {
  ScreeningAttemptOutcome,
  ScreeningProviderKind,
  CustomerEntityKind,
  CustomerType,
  KYCRecord,
  KycStatus,
  Prisma,
  RiskLevel,
  RiskRating,
  ScreeningOutcome,
  ScreeningResult,
  ScreeningType,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

/** findMany()'s row shape — enriched with just enough of the parent
 * Customer to render a queue row (legalName/customerType are not
 * sensitive; see ENCRYPTED_FIELDS in security/encrypted-fields.ts for what
 * IS) without the frontend making one extra GET /customers/:id per row. */
export interface KycRecordWithCustomer extends KycRecordWithAct {
  customer: {
    legalName: string;
    customerType: CustomerType;
    entityKind: CustomerEntityKind | null;
  };
}

export interface CreateKycRecordInput {
  customerId: string;
  createdByUserId: string;
}

export interface KycRecordFilter {
  status?: KycStatus;
  customerId?: string;
  /** Scopes to KYCRecords whose Customer.ownerUserId matches — the Sales
   * Officer's-own-book slice of the Compliance queue (see kyc.service.ts's
   * list()), via the `customer` relation rather than a denormalized column
   * on KYCRecord itself. */
  customerOwnerUserId?: WorkScope;
  /**
   * 🔴 WALK FINDING L11 — «shows what needs work by default», AS A QUERY.
   *
   * The screen filtered this on the client, which was correct while the list was unpaginated:
   * «needs work» is SIX of the eight stages and `status` takes one. ⚠️ Paging makes that
   * wrong — a client-side filter over one page shows fewer rows than the page claims and a
   * total that counts files the reader cannot see. So the set moves into the query.
   *
   * ⛔ DERIVED BY EXCLUDING THE TWO TERMINAL STAGES, never written out — the same construction
   * `KYC_NEEDS_WORK` uses on the web, and for its reason: a hand-written list of six would make
   * a ninth stage default to «finished» and its files would vanish from the one list that
   * exists to find them.
   */
  needsWork?: boolean;
}

/** The two outcomes. Everything else is somewhere mid-path and is somebody's work. */
export const KYC_TERMINAL_STATUSES: readonly KycStatus[] = [
  'APPROVED',
  'REJECTED',
];

export interface CreateScreeningResultInput {
  kycRecordId: string;
  screeningType: ScreeningType;
  result: ScreeningOutcome;
  listSource?: string;
  escalatedToComplianceAt?: Date;
  /** The attempt that produced this result — which provider, which dataset,
   * and the five-value outcome behind the three-value `result`. Optional so
   * callers predating the provider seam still compile; a NULL here means the
   * result was written before attempts were recorded. */
  screeningRequestId?: string;
  provider?: ScreeningProviderKind;
  attemptOutcome?: ScreeningAttemptOutcome;
  datasetVersion?: string;
  /** MODULE 15 item 5 — how old each list was when this check used it; see
   * `screening-list-age.config.ts`. Stored on the result so it says it for ever. */
  listAgeFindings?: Prisma.InputJsonValue;
  /** MODULE 15 item 6 — why this check ran: a person's button, a change of identity, a new
   * list, the recurring batch, an import. */
  trigger?: string;
}

export interface UpsertRiskRatingInput {
  kycRecordId: string;
  level: RiskLevel;
  reason?: string;
}

export interface UpdateKycRecordInput {
  isEdd?: boolean;
  nextReviewDueAt?: Date | null;
  approvedByUserId?: string;
  approvedAt?: Date;
}

/** Process 3-4 (Customer Acquisition/Onboarding) — KYCRecord plus its two
 * child tables, ScreeningResult and RiskRating. `status` is never written
 * here directly (ibms-brain/meta/lex/workflow-state-transitions.md) — every
 * status move goes through WorkflowTransitionService via
 * workflow-transitions.config.ts's `KYCRecord` entity; `update()` below
 * covers only the non-status columns a KYC decision or screening run needs
 * to persist alongside (or independently of) a transition. */
/**
 * The combined-duty act, on every KYC read.
 *
 * `KYCRecord_maker_checker_distinct` requires that whoever creates a KYC file is not whoever approves
 * it. In an office that declared COMBINED mode one person may do both by stating why, and the act
 * lands in `combinedDutyActId`.
 *
 * THE OWNER RULED THIS IN SCOPE rather than deferred, and the reasoning is worth keeping: the money
 * and screening deferral covers screening work, and **showing who performed an act and who approved it
 * is neither.** It does not touch the screening engine, does not extend it, and adds no screening
 * claim anywhere. It is the same line as the other pairs, on a record that happens to be a KYC record.
 */
const KYC_INCLUDE = { combinedDutyAct: true } as const;

export type KycRecordWithAct = Prisma.KYCRecordGetPayload<{
  include: typeof KYC_INCLUDE;
}>;

@Injectable()
export class KycRecordRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateKycRecordInput): Promise<KycRecordWithAct> {
    // The include here too, so one shape serves reads and writes. A newly started KYC file has no act
    // — nothing has approved it — so this always yields null; what it buys is that the row type needs
    // no optional field, and an optional field is what lets the next caller pass a row whose act state
    // nobody knows.
    return this.prisma.client.kYCRecord.create({
      data: input,
      include: KYC_INCLUDE,
    });
  }

  findById(id: string): Promise<KycRecordWithAct | null> {
    return this.prisma.client.kYCRecord.findUnique({
      where: { id },
      include: KYC_INCLUDE,
    });
  }

  /*
   * 🔴 WALK FINDING L11 — THE QUEUE PAGES, AND THE FILTER IS IN THE QUERY.
   *
   * This returned every matching row. A compliance officer's queue is the one list in the
   * product that only grows, and a screen that renders all of it gets slower every week it is
   * used — which is the state her walk met.
   *
   * ⛔ THE WINDOW BOUNDS MATCHING ROWS, NEVER ROWS SCANNED. Filtering a page in memory would
   * let the page size decide which files the officer can see — the `DpoWorkspaceService` defect
   * this codebase has already paid for once, recorded in `insurer-directory.repository.ts`'s own
   * header.
   */
  private whereFor(filter: KycRecordFilter) {
    return {
      /* ⚠️ `needsWork` NARROWS and never widens: an explicit `status` still wins, so asking
         for `APPROVED` with the flag on returns nothing rather than quietly returning the
         six — an empty answer to a contradictory question, not a different question. */
      status: filter.status
        ? filter.status
        : filter.needsWork
          ? { notIn: KYC_TERMINAL_STATUSES as KycStatus[] }
          : undefined,
      customerId: filter.customerId,
      customer: filter.customerOwnerUserId
        ? ownedBy(filter.customerOwnerUserId)
        : undefined,
    };
  }

  findMany(
    filter: KycRecordFilter,
    window?: { take: number; skip: number },
  ): Promise<KycRecordWithCustomer[]> {
    return this.prisma.client.kYCRecord.findMany({
      where: this.whereFor(filter),
      include: {
        customer: {
          select: { legalName: true, customerType: true, entityKind: true },
        },
        ...KYC_INCLUDE,
      },
      // A file that was sent comes before one nobody sent yet: an import can open hundreds of drafts,
      // and they would bury what compliance has to decide.
      orderBy: [
        { submittedAt: { sort: 'desc', nulls: 'last' } },
        { createdAt: 'desc' },
      ],
      ...(window ? { take: window.take, skip: window.skip } : {}),
    });
  }

  /**
   * The risk level in force for each of these files, and whether anything assessed it: a real sanctions
   * check, a person's review, or a high level. A level nobody assessed is not «ordinary».
   */
  async findRiskOf(
    kycRecordIds: readonly string[],
  ): Promise<Map<string, { level: RiskLevel; determined: boolean }>> {
    const ids = [...kycRecordIds];
    const [ratings, checked] = await Promise.all([
      this.prisma.client.riskRating.findMany({
        where: { kycRecordId: { in: ids } },
        select: {
          kycRecordId: true,
          level: true,
          reviews: {
            where: { reviewedByUserId: { not: null } },
            select: { id: true },
            take: 1,
          },
        },
      }),
      this.prisma.client.screeningResult.findMany({
        where: {
          kycRecordId: { in: ids },
          screeningType: 'SANCTIONS',
          recordedWithoutACheck: false,
          result: { in: ['CLEAR', 'HIT'] },
        },
        select: { kycRecordId: true },
        distinct: ['kycRecordId'],
      }),
    ]);
    const really = new Set(checked.map((row) => row.kycRecordId));
    return new Map(
      ratings.map((r) => [
        r.kycRecordId,
        {
          level: r.level,
          determined:
            r.level === 'HIGH' ||
            r.reviews.length > 0 ||
            really.has(r.kycRecordId),
        },
      ]),
    );
  }

  /** The same filter, so the total can never describe a different set than the page. */
  countMany(filter: KycRecordFilter): Promise<number> {
    return this.prisma.client.kYCRecord.count({ where: this.whereFor(filter) });
  }

  /** The most recently created KYCRecord for a Customer, any status — "the
   * current KYC file" a submit/screening/decision call resolves ownership
   * and state against. */
  findLatestByCustomerId(customerId: string): Promise<KycRecordWithAct | null> {
    return this.prisma.client.kYCRecord.findFirst({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      include: KYC_INCLUDE,
    });
  }

  /** Every APPROVED KYCRecord whose nextReviewDueAt has passed — the
   * periodic re-KYC sweep (kyc-periodic-review.scheduler.ts). */
  findApprovedDueForReview(now: Date): Promise<KYCRecord[]> {
    return this.prisma.client.kYCRecord.findMany({
      where: { status: 'APPROVED', nextReviewDueAt: { lte: now } },
    });
  }

  update(id: string, data: UpdateKycRecordInput): Promise<KycRecordWithAct> {
    // The include on the write too — every path out of this repository carries the same shape, so a
    // caller cannot receive a row whose act state is unknowable.
    return this.prisma.client.kYCRecord.update({
      where: { id },
      data,
      include: KYC_INCLUDE,
    });
  }

  createScreeningResult(
    input: CreateScreeningResultInput,
  ): Promise<ScreeningResult> {
    return this.prisma.client.screeningResult.create({ data: input });
  }

  findScreeningResultsByKycRecordId(
    kycRecordId: string,
  ): Promise<ScreeningResult[]> {
    return this.prisma.client.screeningResult.findMany({
      where: { kycRecordId },
      orderBy: { screenedAt: 'desc' },
    });
  }

  upsertRiskRating(input: UpsertRiskRatingInput): Promise<RiskRating> {
    return this.prisma.client.riskRating.upsert({
      where: { kycRecordId: input.kycRecordId },
      create: input,
      update: { level: input.level, reason: input.reason, ratedAt: new Date() },
    });
  }

  /**
   * MODULE 15 item 10 — one line of the rating's history. The rating row itself stays the
   * CURRENT classification; every time it is set, by a screening or by a person's review, a
   * line is written here and never rewritten (the database refuses).
   */
  createRiskRatingReview(input: {
    kycRecordId: string;
    riskRatingId: string;
    level: RiskLevel;
    trigger: 'AUTOMATIC_SCREENING' | 'PERIODIC' | 'CHANGE';
    reason?: string;
    reviewedByUserId?: string;
    nextReviewDueOn?: Date;
  }) {
    return this.prisma.client.riskRatingReview.create({ data: input });
  }

  findRiskRatingReviews(kycRecordId: string) {
    return this.prisma.client.riskRatingReview.findMany({
      where: { kycRecordId },
      orderBy: { reviewedAt: 'desc' },
    });
  }

  findRiskRatingByKycRecordId(kycRecordId: string): Promise<RiskRating | null> {
    return this.prisma.client.riskRating.findUnique({
      where: { kycRecordId },
    });
  }
}
