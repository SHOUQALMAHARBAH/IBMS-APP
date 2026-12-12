import { Injectable } from '@nestjs/common';
import type { CommissionAgreement, Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { INSURER_IDENTITY_SELECT, insurerName } from './insurer-identity';

/** An agreement row joined to its insurer name — the shape the commission
 * reads return. */
const AGREEMENT_WITH_INSURER = {
  include: {
    insurer: { select: INSURER_IDENTITY_SELECT },
    /*
     * 🔴 §3 FINDING 10 — «معدلات العمولة كل الجدول بالانجليزي و مش مفهموم».
     *
     * The screen rendered `insuranceLine`, the STORED ENGLISH string, at an Arabic reader. ⛔ And
     * the web may NOT look the Arabic up: `lib/i18n/names.ts` records that the 32-row catalogue
     * is behind `GET /insurance-lines`, gated on five codes — so the SERVER must send it, which
     * is the shape `/profitability-analysis` already settled.
     *
     * ⚠️ MEASURED BEFORE SELECTING IT, because `insuranceLineId` is NULLABLE: on the owner's own
     * database **all 42 agreements are mapped**, and `InsuranceLine.nameAr` is NOT NULL — so
     * every row can carry a name. ⟶ The null branch still exists and is still correct:
     * `lineDisplayName` falls back to the stored English, which is `names.ts`'s own documented
     * behaviour («no Arabic name is known for that row, and the English string it stored is
     * shown») and ⛔ not a cue to invent one.
     */
    insuranceLine_managed: { select: { nameEn: true, nameAr: true } },
  },
} as const;

export type AgreementWithInsurer = Prisma.CommissionAgreementGetPayload<
  typeof AGREEMENT_WITH_INSURER
>;

export interface CreateAgreementRow {
  insurerId: string;
  insuranceLine: string;
  /**
   * The managed catalogue line — the IDENTITY a Policy is matched against.
   *
   * NOT nullable, unlike the other three MUST models' inputs: the service refuses an
   * unresolvable line rather than writing NULL, because this is the table that decides what the
   * broker is paid and a rate on a line nothing can match is a rate that will never be applied.
   * That refusal is what makes the unmapped set stop growing here.
   */
  insuranceLineId: string;
  ratePercent: Prisma.Decimal;
  vatRatePercent: Prisma.Decimal;
  effectiveFrom: Date;
}

/**
 * Which line a Policy is for, as the three columns that can say so.
 *
 * Passed as an object rather than a string so the caller cannot accidentally hand over only the
 * display text — the shape is the reminder that the string is no longer the identity.
 */
export interface PolicyLineRef {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
  /** The retained free-text line. Used ONLY for the transitional clause below. */
  insuranceLine: string;
}

/**
 * The line predicate for matching a Policy to its governing agreement.
 *
 * **Identity first.** When the Policy carries a managed line, agreements are matched on that
 * exact id. No casing, no trimming, no similarity — the same line or not the same line.
 *
 * **One transitional clause, with its removal condition stated.** An agreement written before
 * migration `20261019100000`, or by any writer between that migration and the one that fixed the
 * writers, may carry a line STRING and no FK. Matching identity-only would make such an agreement
 * stop governing policies it governs today — a silent 422 on a commission calculation, which is
 * worse than the leniency being removed. So a Policy WITH an identity also matches agreements
 * that have NO identity and whose string matches.
 *
 * Measured when this was written: 1 such agreement on dev (its line string is `any thing`, which
 * no policy has) and 0 on db-test. **Remove this clause when that count is zero everywhere** —
 * the same measurable gate as the string-column drop, and the query is
 * `SELECT count(*) FROM "CommissionAgreement" WHERE "insuranceLineId" IS NULL AND
 * "officeInsuranceLineId" IS NULL`.
 *
 * **A Policy with NO identity** (the 632 parked rows, and anything written before the writers
 * were fixed) falls back to the string entirely, because there is nothing else it can use.
 */
export function agreementLineMatch(
  line: PolicyLineRef,
): Prisma.CommissionAgreementWhereInput {
  const identity: Prisma.CommissionAgreementWhereInput | null =
    line.insuranceLineId !== null
      ? { insuranceLineId: line.insuranceLineId }
      : line.officeInsuranceLineId !== null
        ? { officeInsuranceLineId: line.officeInsuranceLineId }
        : null;

  const byString: Prisma.CommissionAgreementWhereInput = {
    insuranceLine: { equals: line.insuranceLine.trim(), mode: 'insensitive' },
  };

  if (identity === null) return byString;
  return {
    OR: [
      identity,
      // The transitional clause. An agreement that has an identity and a DIFFERENT one is never
      // matched by this — only an agreement with no identity at all.
      {
        AND: [
          { insuranceLineId: null },
          { officeInsuranceLineId: null },
          byString,
        ],
      },
    ],
  };
}

/**
 * Process 35 — Commission Calculation (backlog Part C #35, Domain D). Owns the
 * `CommissionAgreement` governed rate table and the `CommissionLedgerEntry`
 * commission ledger, wrapping `PrismaService` (services depend on repositories
 * in this codebase, never on Prisma directly).
 *
 * Race backstops (`ibms-brain/meta/lex/race-safe-invariants.md`): the partial
 * `UNIQUE ("insurerId", "insuranceLine") WHERE "effectiveTo" IS NULL`
 * (migration `20260903120000`) makes "one open governed rate per pair"
 * structural; `CommissionLedgerEntry.policyId @unique` makes "one commission
 * entry per policy" structural. `P2002` on either surfaces to the service as
 * a resume-or-409.
 */
/**
 * The combined-duty act, on every ledger-entry read.
 *
 * `CommissionLedgerEntry_maker_checker_distinct` requires that whoever REQUESTS a manual commission
 * override is not whoever approves it. When an office declares COMBINED mode one person may do both by
 * stating why, and the act lands in `combinedDutyActId`.
 *
 * THIS PAIR IS THE MOST URGENT OF THE SIXTEEN, and the reason is what the screen already shows.
 * `CommissionSection.tsx` renders `overrideReason` and `overrideRequestedByUserId` — the MAKER half —
 * and nothing about the approver. **Showing half of a two-person control is worse than showing none
 * of it: it reads as two people to anybody who does not know the field is missing.**
 *
 * On every read and not only the detail one: the override is money the broker is paid, and a row in a
 * book-wide list that was self-approved should not have to be opened to find that out.
 */
const LEDGER_INCLUDE = { combinedDutyAct: true } as const;

export type CommissionLedgerEntryWithAct =
  Prisma.CommissionLedgerEntryGetPayload<{ include: typeof LEDGER_INCLUDE }>;

@Injectable()
export class CommissionRepository {
  constructor(private readonly prisma: PrismaService) {}

  // --- CommissionAgreement -------------------------------------------------

  insurerExists(insurerId: string): Promise<boolean> {
    return this.prisma.client.insurer
      .count({ where: { id: insurerId } })
      .then((n) => n > 0);
  }

  async listInsurers(): Promise<{ id: string; name: string }[]> {
    const rows = await this.prisma.client.insurer.findMany({
      select: INSURER_IDENTITY_SELECT,
    });
    const insurers = rows.map((r) => ({ id: r.id, name: insurerName(r) }));
    // Sorted in JS, not via Prisma `orderBy` (plain Postgres default
    // collation) — the insurer's legal name is genuinely bilingual (Part F
    // item #4), and
    // a fixed 'ar' locale is the only way to get Arabic-aware ordering
    // without a DB-level ICU collation migration. A small, unpaginated
    // lookup list, so an in-memory sort is negligible cost.
    return insurers.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }

  /** Every agreement for a pair, newest window first — the input to
   * `resolveGovernedRate` and the history read.
   *
   * ## Matched on the LINE FK now, not on the string — this is the money path
   *
   * A policy finding its governing commission rate is the one crossing where a mismatch touches
   * money, and until now both sides were free text compared case-insensitively. That leniency was
   * a SYMPTOM: two independently-typed strings had to agree, so the match had to be forgiving,
   * and a forgiving match on a rate table is how a policy silently earns the wrong rate.
   *
   * See `agreementLineMatch` for the predicate and for the one transitional clause it still
   * carries. */
  findAgreementsForPair(
    insurerId: string,
    line: PolicyLineRef,
  ): Promise<AgreementWithInsurer[]> {
    return this.prisma.client.commissionAgreement.findMany({
      where: { insurerId, ...agreementLineMatch(line) },
      ...AGREEMENT_WITH_INSURER,
      orderBy: { effectiveFrom: 'desc' },
    });
  }

  findAgreements(scope: {
    insurerId?: string;
    insuranceLine?: string;
  }): Promise<AgreementWithInsurer[]> {
    return this.prisma.client.commissionAgreement.findMany({
      where: {
        ...(scope.insurerId ? { insurerId: scope.insurerId } : {}),
        ...(scope.insuranceLine
          ? {
              insuranceLine: {
                equals: scope.insuranceLine.trim(),
                mode: 'insensitive',
              },
            }
          : {}),
      },
      ...AGREEMENT_WITH_INSURER,
      orderBy: [{ insuranceLine: 'asc' }, { effectiveFrom: 'desc' }],
    });
  }

  /** The currently-open agreement for a pair (or null) — mirrors the partial
   * UNIQUE index. Case-insensitive / trimmed `insuranceLine` so a supersede
   * catches a casing variant of the same line rather than opening a near-
   * duplicate window. */
  findOpenAgreement(
    insurerId: string,
    insuranceLine: string,
  ): Promise<CommissionAgreement | null> {
    return this.prisma.client.commissionAgreement.findFirst({
      where: {
        insurerId,
        insuranceLine: { equals: insuranceLine.trim(), mode: 'insensitive' },
        effectiveTo: null,
      },
    });
  }

  /** The agreement effective at a specific date for a pair (or null) — used
   * during invoice creation to determine the governed commission rate at the
   * time of billing. Returns the most-recent agreement whose effectiveFrom is
   * before-or-at the given date and whose effectiveTo is after the date (or
   * null if still open). */
  findEffectiveAgreement(
    insurerId: string,
    insuranceLine: string,
    asOfDate: Date,
  ): Promise<CommissionAgreement | null> {
    return this.prisma.client.commissionAgreement.findFirst({
      where: {
        insurerId,
        insuranceLine: { equals: insuranceLine.trim(), mode: 'insensitive' },
        effectiveFrom: { lte: asOfDate },
        OR: [
          { effectiveTo: null }, // Open agreement
          { effectiveTo: { gt: asOfDate } }, // Closed but still in effect
        ],
      },
      orderBy: { effectiveFrom: 'desc' }, // Most recent first
    });
  }

  /**
   * Open a new governed rate window for a pair, closing the prior open one (if
   * any) at the new window's `effectiveFrom` — both in ONE `$transaction` (a
   * deliberate local exception to this codebase's no-`$transaction`
   * convention, same rationale as `PolicyRepository.createIssuanceArtifacts` /
   * `QuotationRepository.reviseChain`: a crash between the close and the open
   * would leave the pair with no open rate or two). The partial UNIQUE index
   * is the race backstop — a concurrent supersede rolls the whole transaction
   * back on `P2002`.
   */
  supersedeAndCreateAgreement(input: {
    create: CreateAgreementRow;
    supersedeId: string | null;
  }): Promise<AgreementWithInsurer> {
    return this.prisma.client.$transaction(async (tx) => {
      if (input.supersedeId !== null) {
        await tx.commissionAgreement.update({
          where: { id: input.supersedeId },
          data: { effectiveTo: input.create.effectiveFrom },
        });
      }
      return tx.commissionAgreement.create({
        data: input.create,
        ...AGREEMENT_WITH_INSURER,
      });
    });
  }

  // --- CommissionLedgerEntry --------------------------------------------

  createLedgerEntry(input: {
    policyId: string;
    commissionAgreementId: string;
    amount: Prisma.Decimal;
    vatRatePercent: Prisma.Decimal;
    vatAmount: Prisma.Decimal;
  }): Promise<CommissionLedgerEntryWithAct> {
    return this.prisma.client.commissionLedgerEntry.create({
      data: {
        policyId: input.policyId,
        commissionAgreementId: input.commissionAgreementId,
        amount: input.amount,
        vatRatePercent: input.vatRatePercent,
        vatAmount: input.vatAmount,
        status: 'outstanding',
        isManualOverride: false,
      },
      // Same shape as every read, so the row type needs no optional field — and an optional field
      // is what lets the next caller pass a row whose act state nobody knows. A newly calculated
      // entry has no override at all, so this always yields null.
      include: LEDGER_INCLUDE,
    });
  }

  findLedgerEntryById(
    id: string,
  ): Promise<CommissionLedgerEntryWithAct | null> {
    return this.prisma.client.commissionLedgerEntry.findUnique({
      where: { id },
      include: LEDGER_INCLUDE,
    });
  }

  findLedgerEntryByPolicyId(
    policyId: string,
  ): Promise<CommissionLedgerEntryWithAct | null> {
    return this.prisma.client.commissionLedgerEntry.findUnique({
      where: { policyId },
      include: LEDGER_INCLUDE,
    });
  }

  /** Book-wide ledger read, optionally narrowed to one policy or one insurer
   * (via the policy relation). Capped — a broker's commission book fits, but
   * an unbounded book-wide `findMany` should still not run away. */
  findLedgerEntries(
    scope: { policyId?: string; insurerId?: string },
    take: number,
  ): Promise<CommissionLedgerEntryWithAct[]> {
    return this.prisma.client.commissionLedgerEntry.findMany({
      include: LEDGER_INCLUDE,
      where: {
        ...(scope.policyId ? { policyId: scope.policyId } : {}),
        ...(scope.insurerId
          ? { policy: { is: { insurerId: scope.insurerId } } }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  /** Raise / revise a still-pending manual override. `amount` is left
   * untouched — the governed figure keeps governing until an approval copies
   * `overrideAmount` into it. */
  recordOverrideRaise(
    id: string,
    input: {
      overrideAmount: Prisma.Decimal;
      overrideReason: string;
      overrideRequestedByUserId: string;
    },
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.commissionLedgerEntry.updateMany({
      where: { id, status: 'outstanding', overrideApprovedByUserId: null },
      data: {
        isManualOverride: true,
        overrideAmount: input.overrideAmount,
        overrideReason: input.overrideReason,
        overrideRequestedByUserId: input.overrideRequestedByUserId,
      },
    });
  }

  /**
   * Approve a pending override: stamp the checker and copy `overrideAmount`
   * into `amount`. Status-conditional `updateMany` — the `where` re-asserts
   * **every** field the service validated (`status`, `isManualOverride`,
   * `overrideApprovedByUserId IS NULL`, **plus** the exact `requestedByUserId`
   * `assertDifferentActors` was checked against and the exact `overrideAmount`
   * being copied into `amount`), so a concurrent `raiseOverride` landing
   * between the service's load and this write turns into a clean 0-row →
   * reload → resume / 409 rather than (a) a DB-CHECK P2004 → 500 if the racing
   * raiser is the approver, or (b) a stale amount being copied while
   * `overrideAmount` now holds a newer value.
   */
  recordOverrideApproval(
    id: string,
    approverUserId: string,
    expected: {
      requestedByUserId: string;
      overrideAmount: Prisma.Decimal;
      /** `overrideAmount × the entry's snapshotted vatRatePercent` — recomputed
       * so the `vatAmount == amount × vatRatePercent%` invariant survives the
       * override. Derived purely from fields the `where` pins, so no extra
       * race surface. */
      vatAmount: Prisma.Decimal;
    },
    /**
     * Part 4 — the declared combined-duty act, when the checker IS the maker in an office that has declared
     * COMBINED mode. Null on every ordinary two-person act. The column is what this pair's CHECK constraint
     * reads: with it null, a self-approval is refused by the database whatever the application decided.
     */
    combinedDutyActId: string | null = null,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.commissionLedgerEntry.updateMany({
      where: {
        id,
        status: 'outstanding',
        isManualOverride: true,
        overrideApprovedByUserId: null,
        overrideRequestedByUserId: expected.requestedByUserId,
        overrideAmount: expected.overrideAmount,
      },
      data: {
        overrideApprovedByUserId: approverUserId,
        amount: expected.overrideAmount,
        vatAmount: expected.vatAmount,
        ...(combinedDutyActId === null ? {} : { combinedDutyActId }),
      },
    });
  }

  // --- Process 36 — reconciliation lifecycle --------------------------

  /**
   * Reconcile an entry against an insurer statement: `outstanding -> paid`.
   * Status-conditional `updateMany` — the `where` re-asserts EVERY condition
   * the service validated between its read and this write
   * (`race-safe-invariants.md`): `status`; the exact `amount` the statement was
   * reconciled against (a concurrent override-approve that changed `amount`
   * lands 0 rows -> 409, never a stale settle); "no PENDING override"
   * (`OR: isManualOverride false | already approved`); and "no Process 22
   * `CommissionReversal` on the policy" as a relation filter, so a
   * `CommissionReversal` minted concurrently (between the service's live
   * `findCommissionReversalAmountsForPolicy` read and here) also lands 0 rows
   * -> 409 rather than settling commission on cancelled cover.
   */
  recordEntrySettlement(
    id: string,
    input: {
      expectedAmount: Prisma.Decimal;
      paidAmount: Prisma.Decimal;
      paymentReference: string;
    },
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.commissionLedgerEntry.updateMany({
      where: {
        id,
        status: 'outstanding',
        amount: input.expectedAmount,
        OR: [
          { isManualOverride: false },
          { overrideApprovedByUserId: { not: null } },
        ],
        policy: {
          is: {
            endorsements: { none: { commissionReversal: { isNot: null } } },
          },
        },
      },
      data: {
        status: 'paid',
        paidAmount: input.paidAmount,
        paidAt: new Date(),
        paymentReference: input.paymentReference,
      },
    });
  }

  /**
   * Reflect a Process 22 CommissionReversal on the policy's ledger entry:
   * accumulate `reversedAmount` and, once the full earned commission is clawed
   * back, flip `status -> reversed`. Status-conditional — 0 rows when the entry
   * is already `reversed`. `toReversed` decides whether this call is the one
   * that makes the status terminal.
   */
  recordEntryReversal(
    id: string,
    input: {
      reversedAmount: Prisma.Decimal;
      reversedAt: Date;
      reversalReason: string;
      toReversed: boolean;
    },
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.commissionLedgerEntry.updateMany({
      where: { id, status: { in: ['outstanding', 'paid'] } },
      data: {
        reversedAmount: input.reversedAmount,
        reversedAt: input.reversedAt,
        reversalReason: input.reversalReason,
        ...(input.toReversed ? { status: 'reversed' as const } : {}),
      },
    });
  }

  /** The amounts of every CommissionReversal tied to the policy's endorsements
   * (Process 22) — the input to `computeReversalState`. */
  findCommissionReversalAmountsForPolicy(
    policyId: string,
  ): Promise<Prisma.Decimal[]> {
    return this.prisma.client.commissionReversal
      .findMany({
        where: { endorsement: { policyId } },
        select: { amount: true },
      })
      .then((rows) => rows.map((r) => r.amount));
  }
}
