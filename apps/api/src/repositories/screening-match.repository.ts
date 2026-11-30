import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { ScreeningCaseStatus, ScreeningMatch } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

const SCREENING_MATCH_INCLUDE = {
  watchlistEntry: {
    select: {
      id: true,
      source: true,
      sourceRecordId: true,
      fullName: true,
      listProgram: true,
      remarks: true,
    },
  },
  kycRecord: {
    select: {
      id: true,
      customerId: true,
      status: true,
      isEdd: true,
      customer: { select: { id: true, legalName: true, status: true } },
    },
  },
  /*
   * OWNER DECISION 167/6 — the declared combined act, so the record SHOWS that one person did
   * both halves rather than only the self-approval report knowing.
   *
   * `check:maker-checker-pairs` is what demanded this: with the act written and not projected it
   * named this pair under «WRITING ONLY — the record reads as an ordinary two-person approval»,
   * which is the whole defect Part 4 exists to prevent. The act is on the record screen because
   * that is where a reader looking at THIS clearance is.
   */
  combinedDutyAct: true,
} as const;

export type ScreeningMatchWithContext = Prisma.ScreeningMatchGetPayload<{
  include: typeof SCREENING_MATCH_INCLUDE;
}>;

/** A book-wide queue read is a console view, not a report — capped like every
 * other unbounded read here. */
export const SCREENING_MATCH_PAGE_SIZE = 200;

/**
 * Process 49 — owns `ScreeningMatch`, the human review queue fuzzy matching
 * feeds. Wraps `PrismaService` (services depend on repositories in this
 * codebase, never on Prisma directly).
 */
@Injectable()
export class ScreeningMatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Record a candidate, or do nothing if this (KYC file, list entry, CANONICAL
   * subject name) is already queued. Canonical, not raw: re-casing or
   * re-spacing a customer's legal name must not mint a second queue item that
   * a prior `cleared` decision no longer suppresses.
   *
   * The `@@unique` is the invariant, not a preceding `findFirst` — the
   * 4-hourly recurring batch re-screens every active customer, so this is
   * called repeatedly with the same triple by design and a check-then-act
   * would race with itself (`race-safe-invariants.md`). `P2002` is the
   * expected, uninteresting outcome and is swallowed deliberately.
   *
   * A previously REVIEWED match is left exactly as the reviewer left it: a
   * re-screen must never quietly reopen a decision a person already made,
   * nor overwrite their reason. `update: {}` expresses that.
   */
  async recordCandidate(input: {
    kycRecordId: string;
    watchlistEntryId: string;
    subjectName: string;
    subjectCanonical: string;
    matchType: string;
    entrySource: string;
    entrySourceRecordId: string | null;
    entryFullName: string;
    entryListProgram: string | null;
    /** Part B §13 — the matcher that raised this candidate and the review
     * threshold it was measured against. Written on CREATE only: a re-screen
     * under a newer matcher must not rewrite the provenance of a match a
     * reviewer is already working, or has already decided. */
    algorithmVersion?: string;
    reviewThreshold?: number;
  }): Promise<{ id: string; created: boolean }> {
    const before = await this.prisma.client.screeningMatch.findUnique({
      where: {
        kycRecordId_watchlistEntryId_subjectCanonical: {
          kycRecordId: input.kycRecordId,
          watchlistEntryId: input.watchlistEntryId,
          subjectCanonical: input.subjectCanonical,
        },
      },
      select: { id: true },
    });

    const row = await this.prisma.client.screeningMatch.upsert({
      where: {
        kycRecordId_watchlistEntryId_subjectCanonical: {
          kycRecordId: input.kycRecordId,
          watchlistEntryId: input.watchlistEntryId,
          subjectCanonical: input.subjectCanonical,
        },
      },
      create: {
        kycRecordId: input.kycRecordId,
        watchlistEntryId: input.watchlistEntryId,
        subjectName: input.subjectName,
        subjectCanonical: input.subjectCanonical,
        matchType: input.matchType,
        entrySource: input.entrySource,
        entrySourceRecordId: input.entrySourceRecordId,
        entryFullName: input.entryFullName,
        entryListProgram: input.entryListProgram,
        algorithmVersion: input.algorithmVersion,
        reviewThreshold: input.reviewThreshold,
      },
      update: {},
      select: { id: true },
    });

    // `created` drives the SLA timer, so it must not fire for a re-screen of
    // a match that is already queued — the 4-hourly batch would otherwise
    // start a fresh deadline every four hours for the same pending item. A
    // concurrent duplicate resolves to `created: false` here, which is the
    // safe direction: a missing timer is visible in the queue, a storm of
    // them is not.
    return { id: row.id, created: before === null };
  }

  findMany(filter: {
    status?: string;
    kycRecordId?: string;
  }): Promise<ScreeningMatchWithContext[]> {
    return this.prisma.client.screeningMatch.findMany({
      where: { status: filter.status, kycRecordId: filter.kycRecordId },
      include: SCREENING_MATCH_INCLUDE,
      // Oldest first: a sanctions match that has sat unreviewed longest is
      // the most urgent, and this is a work queue, not a newsfeed.
      orderBy: { detectedAt: 'asc' },
      take: SCREENING_MATCH_PAGE_SIZE,
    });
  }

  /**
   * DOOR FOUR — the Compliance Officer's anchor. The id of an OPEN screening case on this customer
   * ASSIGNED TO this user, or null.
   *
   * The customer is reached through the KYC record (`ScreeningMatch` has no `customerId` of its
   * own), which is one hop and both sides are indexed: `KYCRecord[customerId]` and
   * `ScreeningMatch[assignedToUserId, caseStatus]` — that composite index IS this query, and it
   * existed before this feature did.
   *
   * `assignedToUserId` rather than merely open: "an open review on that customer" would let one
   * officer read a file on the strength of a colleague's case. The status set arrives from
   * `CustomerFileAnchorService`, which owns the vocabulary, so there is no second answer here to
   * what counts as open.
   */
  findOpenCaseAssignedTo(
    customerId: string,
    userId: string,
    openStatuses: readonly ScreeningCaseStatus[],
  ): Promise<string | null> {
    return this.prisma.client.screeningMatch
      .findFirst({
        where: {
          assignedToUserId: userId,
          caseStatus: { in: [...openStatuses] },
          kycRecord: { customerId },
        },
        select: { id: true },
        // Oldest first, matching `findMany` above: the case open longest is the stable answer.
        orderBy: { detectedAt: 'asc' },
      })
      .then((row) => row?.id ?? null);
  }

  findById(id: string): Promise<ScreeningMatchWithContext | null> {
    return this.prisma.client.screeningMatch.findUnique({
      where: { id },
      include: SCREENING_MATCH_INCLUDE,
    });
  }

  countPending(): Promise<number> {
    return this.prisma.client.screeningMatch.count({
      where: { status: 'pending' },
    });
  }

  /**
   * Record a review decision, conditional on the item still being `pending`.
   *
   * A status-conditional `updateMany` rather than a read-then-write: two
   * compliance officers opening the same queue item is an entirely ordinary
   * thing to happen, and the loser must get a clean 0-row conflict instead of
   * silently overwriting the winner's decision and reason
   * (`race-safe-invariants.md`).
   */
  async recordDecision(input: {
    id: string;
    status: 'cleared' | 'confirmed';
    reviewedByUserId: string;
    reviewReason: string;
    reviewedAt: Date;
    /**
     * OWNER DECISION 167/6 — the escape column. `null` for every ordinary two-person clearance and
     * for every confirmation; an act id only where a COMBINED office declared that one person did
     * both halves. `ScreeningMatch_maker_checker_distinct` refuses the write without it, so this is
     * not a convention a caller can forget.
     */
    combinedDutyActId: string | null;
  }): Promise<ScreeningMatch | null> {
    const { count } = await this.prisma.client.screeningMatch.updateMany({
      where: { id: input.id, status: 'pending' },
      data: {
        status: input.status,
        reviewedByUserId: input.reviewedByUserId,
        reviewReason: input.reviewReason,
        reviewedAt: input.reviewedAt,
        combinedDutyActId: input.combinedDutyActId,
        // Part B §16 — a decision CLOSES the case, in the same write. Two
        // database CHECKs make the pair inseparable: a CLOSED case must carry
        // a decision and a written reason, and a decided match must be CLOSED.
        // Without the second, a confirmed sanctions match could still show as
        // open work in the queue while the screening hold already treated it
        // as confirmed.
        caseStatus: 'CLOSED',
        closedAt: input.reviewedAt,
        closedByUserId: input.reviewedByUserId,
      },
    });
    if (count === 0) return null;
    return this.prisma.client.screeningMatch.findUniqueOrThrow({
      where: { id: input.id },
    });
  }

  /**
   * OWNER DECISION 167/6 — record the MAKER's half of a false-positive clearance.
   *
   * Status-conditional on `pending` AND on there being no proposal yet, for the same reason
   * `recordDecision` is: two compliance officers opening the same queue item is ordinary, and the
   * loser must get a clean 0-row conflict rather than silently replacing the winner's basis. The
   * `clearanceProposedByUserId: null` clause is what makes "propose" idempotent-safe — a second
   * press cannot overwrite the first person's reason and so cannot quietly make the proposer the
   * same person as the checker.
   */
  async recordClearanceProposal(input: {
    id: string;
    clearanceProposedByUserId: string;
    clearanceProposalReason: string;
    clearanceProposedAt: Date;
  }): Promise<ScreeningMatch | null> {
    const { count } = await this.prisma.client.screeningMatch.updateMany({
      where: {
        id: input.id,
        status: 'pending',
        clearanceProposedByUserId: null,
      },
      data: {
        clearanceProposedByUserId: input.clearanceProposedByUserId,
        clearanceProposalReason: input.clearanceProposalReason,
        clearanceProposedAt: input.clearanceProposedAt,
      },
    });
    if (count === 0) return null;
    return this.prisma.client.screeningMatch.findUniqueOrThrow({
      where: { id: input.id },
    });
  }

  /**
   * OWNER DECISION 167/6 — withdraw a proposal that was made in error.
   *
   * Without this a mistyped basis would strand the match: the proposer cannot be the checker, so
   * the WRONG person proposing it means nobody in a two-person office can clear it. All three
   * columns go together, because `ScreeningMatch_clearance_proposal_is_whole` refuses a partial
   * one — and the withdrawal is audited by the caller, so the attempt survives even though the
   * columns do not.
   */
  async withdrawClearanceProposal(input: {
    id: string;
    proposedByUserId: string;
  }): Promise<ScreeningMatch | null> {
    const { count } = await this.prisma.client.screeningMatch.updateMany({
      where: {
        id: input.id,
        status: 'pending',
        clearanceProposedByUserId: input.proposedByUserId,
      },
      data: {
        clearanceProposedByUserId: null,
        clearanceProposalReason: null,
        clearanceProposedAt: null,
      },
    });
    if (count === 0) return null;
    return this.prisma.client.screeningMatch.findUniqueOrThrow({
      where: { id: input.id },
    });
  }
}
