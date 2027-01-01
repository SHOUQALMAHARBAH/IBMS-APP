import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  InvoiceSeries,
  MoneyDifference,
  MoneyHolder,
  MoneyMovement,
  TrustAccount,
  TrustAccountServes,
  Voucher,
  VoucherBook,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import {
  heldCurrencies,
  heldForPaying,
  writeExchangeDifference,
  type HeldCurrency,
} from './other-currency';
import { storeUploadedFile } from './document.repository';
import {
  openTrustAccountId,
  writeMovement,
  writeVoucher,
  type MoneyTx,
} from './money-paper';

/** One party's money inside the trust account: what stands there for him now. */
export interface LedgerRow {
  holder: MoneyHolder;
  partyId: string | null;
  name: string | null;
  nameAr: string | null;
  balance: Prisma.Decimal;
  movements: number;
}

export interface LedgerTotals {
  holder: MoneyHolder;
  balance: Prisma.Decimal;
  parties: number;
  /** Parties whose account stands below zero: money of others went out for them. */
  below: number;
}

/** In or out of the trust account, in dinars. A foreign receipt is what it came to that day. */
const SIGNED = Prisma.sql`(CASE WHEN m."toSide" = 'TRUST_ACCOUNT' THEN 1 ELSE -1 END) * COALESCE(m."amountInJod", m."amount")`;
const IN_TRUST = Prisma.sql`(m."fromSide" = 'TRUST_ACCOUNT' OR m."toSide" = 'TRUST_ACCOUNT')`;
const PARTY = Prisma.sql`CASE m."heldFor" WHEN 'CUSTOMER' THEN m."customerId" WHEN 'INSURER' THEN m."insurerId" END`;

const CHEQUE_CAME_BACK = [
  'REMITTANCE_RETURNED',
  'REFUND_RETURNED',
  'CLAIM_MONEY_OUT_RETURNED',
  'PARTNER_SHARE_PAID_RETURNED',
] as const;

export const VOUCHER_INCLUDE = {
  customer: { select: { id: true, legalName: true } },
  partner: { select: { id: true, name: true } },
  insurer: { select: INSURER_IDENTITY_SELECT },
  recordedBy: { select: { fullName: true } },
  cancellations: {
    where: { OR: [{ decision: null }, { decision: 'APPROVED' }] },
    select: { decision: true, reason: true },
  },
  statementMatches: {
    select: { isReturn: true, line: { select: { bookedOn: true } } },
  },
  // The day the bank gave the money of this paper back, where its cheque was returned.
  movements: {
    where: { kind: { in: [...CHEQUE_CAME_BACK] } },
    select: { occurredAt: true },
    take: 1,
  },
} satisfies Prisma.VoucherInclude;
export type VoucherRow = Prisma.VoucherGetPayload<{
  include: typeof VOUCHER_INCLUDE;
}>;

export const DIFFERENCE_INCLUDE = {
  insurer: { select: INSURER_IDENTITY_SELECT },
  closedBy: { select: { fullName: true } },
  statementLine: {
    select: {
      id: true,
      lineNumber: true,
      bookedOn: true,
      amount: true,
      reference: true,
      description: true,
      statementId: true,
    },
  },
  voucher: {
    select: {
      id: true,
      book: true,
      series: true,
      year: true,
      number: true,
      purpose: true,
      customer: { select: { legalName: true } },
    },
  },
} satisfies Prisma.MoneyDifferenceInclude;
export type DifferenceRow = Prisma.MoneyDifferenceGetPayload<{
  include: typeof DIFFERENCE_INCLUDE;
}>;

export interface NewStatementLine {
  lineNumber: number;
  bookedOn: Date;
  amount: Prisma.Decimal;
  reference: string | null;
  description: string | null;
}

/**
 * MODULE 8 part 1 — the trust account, the ledger inside it, its numbered papers and its bank
 * statements. Every figure is worked out from the movements; no balance is stored anywhere.
 */
/** A paper as the bank shows it once: as it was written, or the money of a returned cheque coming back. */
export interface BankSide {
  voucherId: string;
  isReturn: boolean;
}

@Injectable()
export class TrustAccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  accounts() {
    return this.prisma.client.trustAccount.findMany({
      orderBy: [
        { closedOn: { sort: 'asc', nulls: 'first' } },
        { openedOn: 'desc' },
      ],
      include: {
        recordedBy: { select: { fullName: true } },
        _count: { select: { statements: true } },
      },
    });
  }

  findAccount(id: string): Promise<TrustAccount | null> {
    return this.prisma.client.trustAccount.findUnique({ where: { id } });
  }

  createAccount(input: {
    bankName: string;
    ibanEnc: string;
    ibanLast4: string;
    openedOn: Date;
    serves: TrustAccountServes;
    recordedByUserId: string;
  }): Promise<TrustAccount> {
    return this.prisma.client.trustAccount.create({ data: input });
  }

  async closeAccount(id: string, closedOn: Date): Promise<boolean> {
    const { count } = await this.prisma.client.trustAccount.updateMany({
      where: { id, closedOn: null },
      data: { closedOn },
    });
    return count > 0;
  }

  // --- the ledger -----------------------------------------------------------

  /** The balance of the trust account and the balances inside it, read in ONE statement so the two
   * can be compared. */
  async totals(): Promise<{
    trustBalance: Prisma.Decimal;
    holders: LedgerTotals[];
  }> {
    const rows = await this.prisma.client.$queryRaw<
      {
        holder: MoneyHolder | null;
        balance: Prisma.Decimal;
        parties: bigint;
        below: bigint;
      }[]
    >`
      WITH moved AS (
        SELECT m."heldFor" AS holder, ${PARTY} AS party, ${SIGNED} AS signed
          FROM "MoneyMovement" m WHERE ${IN_TRUST}
      ), parties AS (
        SELECT holder, party, SUM(signed) AS balance FROM moved GROUP BY 1, 2
      )
      SELECT holder, SUM(balance) AS balance, COUNT(*)::bigint AS parties,
             COUNT(*) FILTER (WHERE balance < 0)::bigint AS below
        FROM parties GROUP BY holder
      UNION ALL
      SELECT NULL, COALESCE(SUM(signed), 0), 0, 0 FROM moved
    `;
    const whole = rows.find((r) => r.holder === null);
    return {
      trustBalance: whole?.balance ?? new Prisma.Decimal(0),
      holders: rows.flatMap((r) =>
        r.holder === null
          ? []
          : [
              {
                holder: r.holder,
                balance: r.balance,
                parties: Number(r.parties),
                below: Number(r.below),
              },
            ],
      ),
    };
  }

  /** The accounts inside the ledger, the largest first. A party with nothing standing is left out
   * unless he is asked for by name. */
  async ledger(input: {
    holder: 'CUSTOMER' | 'INSURER';
    search?: string;
    skip: number;
    take: number;
  }): Promise<{ rows: LedgerRow[]; total: number }> {
    const named =
      input.holder === 'CUSTOMER'
        ? Prisma.sql`JOIN "Customer" p ON p."id" = b.party`
        : Prisma.sql`JOIN "Insurer" p ON p."id" = b.party LEFT JOIN "InsurerMaster" im ON im."id" = p."insurerMasterId"`;
    const name =
      input.holder === 'CUSTOMER'
        ? Prisma.sql`p."legalName"`
        : Prisma.sql`CASE WHEN im."id" IS NOT NULL THEN im."legalName" ELSE p."legalName" END`;
    const nameAr =
      input.holder === 'CUSTOMER'
        ? Prisma.sql`NULL::text`
        : Prisma.sql`CASE WHEN im."id" IS NOT NULL THEN im."legalNameAr" ELSE p."legalNameAr" END`;
    const like = `%${(input.search ?? '').replace(/[\\%_]/g, '\\$&')}%`;
    const wanted = input.search
      ? Prisma.sql`(${name} ILIKE ${like} OR COALESCE(${nameAr}, '') ILIKE ${like})`
      : Prisma.sql`b.balance <> 0`;
    const rows = await this.prisma.client.$queryRaw<
      {
        partyId: string;
        name: string;
        nameAr: string | null;
        balance: Prisma.Decimal;
        movements: bigint;
        total: bigint;
      }[]
    >`
      WITH b AS (
        SELECT ${PARTY} AS party, SUM(${SIGNED}) AS balance, COUNT(*) AS movements
          FROM "MoneyMovement" m
         WHERE ${IN_TRUST} AND m."heldFor" = ${input.holder}::"MoneyHolder"
         GROUP BY 1
      )
      SELECT b.party AS "partyId", ${name} AS name, ${nameAr} AS "nameAr", b.balance, b.movements::bigint,
             COUNT(*) OVER ()::bigint AS total
        FROM b ${named}
       WHERE ${wanted}
       ORDER BY b.balance DESC, b.party
       LIMIT ${input.take} OFFSET ${input.skip}
    `;
    return {
      total: Number(rows[0]?.total ?? 0),
      rows: rows.map((r) => ({
        holder: input.holder,
        partyId: r.partyId,
        name: r.name,
        nameAr: r.nameAr,
        balance: r.balance,
        movements: Number(r.movements),
      })),
    };
  }

  /** Every movement of one party through the trust account, oldest first. */
  movementsOf(holder: MoneyHolder, partyId: string | null) {
    return this.prisma.client.moneyMovement.findMany({
      where: {
        heldFor: holder,
        ...(holder === 'CUSTOMER'
          ? { customerId: partyId }
          : holder === 'INSURER'
            ? { insurerId: partyId }
            : {}),
      },
      orderBy: [{ occurredAt: 'asc' }, { recordedAt: 'asc' }, { id: 'asc' }],
      include: {
        voucher: true,
        policy: { select: { policyNumber: true } },
        instalment: { select: { sequence: true } },
        claim: { select: { claimNumber: true } },
        recordedBy: { select: { fullName: true } },
      },
    });
  }

  partyName(holder: 'CUSTOMER' | 'INSURER', id: string) {
    return holder === 'CUSTOMER'
      ? this.prisma.client.customer.findUnique({
          where: { id },
          select: { legalName: true },
        })
      : this.prisma.client.insurer.findUnique({
          where: { id },
          select: INSURER_IDENTITY_SELECT,
        });
  }

  findInsurer(id: string) {
    return this.prisma.client.insurer.findUnique({
      where: { id },
      select: { id: true },
    });
  }

  /** Owner decision 252/3 — every currency but the dinar that stands in the trust account. */
  async currencies(): Promise<HeldCurrency[]> {
    const rows = await heldCurrencies(this.prisma.client);
    return rows.filter((c) => !c.amount.isZero() || !c.dinars.isZero());
  }

  /** The bank turned some of a currency into dinars: one paper, in dinars, that says what went of it. */
  exchange(input: {
    series: InvoiceSeries;
    currency: string;
    currencyAmount: Prisma.Decimal;
    dinars: Prisma.Decimal;
    occurredOn: Date;
    reference: string;
    recordedByUserId: string;
  }): Promise<
    | {
        outcome: 'recorded';
        voucher: Voucher;
        difference: Prisma.Decimal | null;
      }
    | { outcome: 'no_account' }
    | { outcome: 'more_than_held'; held: Prisma.Decimal }
    | { outcome: 'looks_repeated' }
  > {
    return this.prisma.client.$transaction(async (tx) => {
      const trustAccountId = await openTrustAccountId(tx, input.series);
      if (trustAccountId === null) return { outcome: 'no_account' as const };
      const held = await heldForPaying(tx, {
        trustAccountId,
        currency: input.currency,
      });
      const before = await tx.voucher.count({
        where: {
          purpose: 'CURRENCY_EXCHANGE',
          trustAccountId,
          reference: input.reference,
          cancelledOn: null,
        },
      });
      if (before > 0) return { outcome: 'looks_repeated' as const };
      const amount = held?.amount ?? new Prisma.Decimal(0);
      if (amount.lessThan(input.currencyAmount)) {
        return { outcome: 'more_than_held' as const, held: amount };
      }
      const { bankName } = await tx.trustAccount.findUniqueOrThrow({
        where: { id: trustAccountId },
        select: { bankName: true },
      });
      const voucher = await writeVoucher(tx, {
        book: 'RECEIPT',
        purpose: 'CURRENCY_EXCHANGE',
        series: input.series,
        occurredOn: input.occurredOn,
        means: 'bank_transfer',
        reference: input.reference,
        totalAmount: input.dinars,
        trustAccountId,
        other: {
          currency: input.currency,
          currencyAmount: input.currencyAmount,
          // What the bank gave is what was recorded; the rate is read from it.
          exchangeRate: input.dinars
            .dividedBy(input.currencyAmount)
            .toDecimalPlaces(6),
          rateDate: input.occurredOn,
          rateSource: bankName,
        },
        recordedByUserId: input.recordedByUserId,
      });
      const moved = await writeExchangeDifference(
        tx,
        voucher,
        input.recordedByUserId,
      );
      return {
        outcome: 'recorded' as const,
        voucher,
        difference:
          moved &&
          (moved.toSide === 'TRUST_ACCOUNT'
            ? moved.amount
            : moved.amount.neg()),
      };
    });
  }

  // --- the numbered papers --------------------------------------------------

  async vouchers(input: {
    book?: VoucherBook;
    series?: InvoiceSeries;
    year?: number;
    skip: number;
    take: number;
  }): Promise<{ rows: VoucherRow[]; total: number }> {
    const where: Prisma.VoucherWhereInput = {
      book: input.book,
      series: input.series,
      year: input.year,
    };
    const [rows, total] = await Promise.all([
      this.prisma.client.voucher.findMany({
        where,
        include: VOUCHER_INCLUDE,
        orderBy: [{ createdAt: 'desc' }, { number: 'desc' }],
        skip: input.skip,
        take: input.take,
      }),
      this.prisma.client.voucher.count({ where }),
    ]);
    return { rows, total };
  }

  /** Art. 17/أ/٧ — each book with its first and last number and how many papers it holds. */
  voucherBooks(): Promise<
    {
      book: VoucherBook;
      series: InvoiceSeries;
      year: number;
      first: number;
      last: number;
      papers: number;
      cancelled: number;
      total: Prisma.Decimal;
    }[]
  > {
    return this.prisma.client.$queryRaw`
      SELECT "book", "series", "year", MIN("number")::int AS first, MAX("number")::int AS last,
             COUNT(*)::int AS papers, COUNT("cancelledOn")::int AS cancelled,
             COALESCE(SUM("totalAmount") FILTER (WHERE "cancelledOn" IS NULL), 0) AS total
        FROM "Voucher" GROUP BY 1, 2, 3 ORDER BY 3 DESC, 2, 1
    `;
  }

  // --- money that is neither a premium nor a claim ---------------------------

  /**
   * Art. 15/ك — a movement for another purpose, declared with its reason; or money of an insurer that
   * no customer's record explains (`insurerId`), and its going back. One paper, one movement.
   */
  recordOther(input: {
    into: boolean;
    insurerId: string | null;
    series: InvoiceSeries;
    amount: Prisma.Decimal;
    occurredOn: Date;
    means: string;
    reference: string | null;
    meansParty: string | null;
    reason: string;
    /** A person said it is another movement of the same amount on the same day. */
    anotherPayment: boolean;
    recordedByUserId: string;
  }): Promise<
    | { outcome: 'recorded'; voucher: Voucher; movement: MoneyMovement }
    | { outcome: 'no_account' }
    | { outcome: 'more_than_held'; held: Prisma.Decimal }
    | { outcome: 'looks_repeated' }
  > {
    return this.prisma.client.$transaction(async (tx) => {
      const trustAccountId = await openTrustAccountId(tx, input.series);
      if (trustAccountId === null) return { outcome: 'no_account' as const };
      if (!input.into) {
        // Two at once take turns on the money they both draw on,
        // and one party's money may stand in both of the office's accounts, so all of them are taken.
        await tx.$queryRaw`SELECT "id" FROM "TrustAccount" ORDER BY "id" FOR UPDATE`;
        const held = await heldInTrust(
          tx,
          input.insurerId === null
            ? { holder: 'OFFICE' }
            : { holder: 'INSURER', partyId: input.insurerId },
        );
        // ⛔ The rest would come out of the customers' money.
        if (held.lessThan(input.amount)) {
          return { outcome: 'more_than_held' as const, held };
        }
      }
      const paper = {
        book: input.into ? ('RECEIPT' as const) : ('PAYMENT' as const),
        purpose:
          input.insurerId === null
            ? ('OTHER_PURPOSE' as const)
            : ('INSURER_SURPLUS' as const),
        insurerId: input.insurerId,
      };
      // The same money the same day is asked about, never doubled: a button pressed twice, or two people.
      if (!input.anotherPayment) {
        await tx.$queryRaw`SELECT "id" FROM "TrustAccount" ORDER BY "id" FOR UPDATE`;
        const same = await tx.voucher.count({
          where: {
            ...paper,
            totalAmount: input.amount,
            occurredOn: input.occurredOn,
            reference: input.reference,
            cancelledOn: null,
          },
        });
        if (same > 0) return { outcome: 'looks_repeated' as const };
      }
      const voucher = await writeVoucher(tx, {
        ...paper,
        series: input.series,
        occurredOn: input.occurredOn,
        means: input.means,
        reference: input.reference,
        meansParty: input.meansParty,
        totalAmount: input.amount,
        trustAccountId,
        otherPurposeReason: input.reason,
        recordedByUserId: input.recordedByUserId,
      });
      const movement = await writeMovement(tx, {
        kind:
          input.insurerId === null
            ? input.into
              ? 'OTHER_PURPOSE_IN'
              : 'OTHER_PURPOSE_OUT'
            : input.into
              ? 'INSURER_SURPLUS_IN'
              : 'INSURER_SURPLUS_OUT',
        amount: input.amount,
        voucher,
        insurerId: input.insurerId,
        recordedByUserId: input.recordedByUserId,
      });
      return { outcome: 'recorded' as const, voucher, movement };
    });
  }

  // --- the bank's statements -------------------------------------------------

  statements() {
    return this.prisma.client.trustAccountStatement.findMany({
      orderBy: [{ periodFrom: 'desc' }, { createdAt: 'desc' }],
      include: {
        document: { select: { fileName: true } },
        uploadedBy: { select: { fullName: true } },
        trustAccount: {
          select: { bankName: true, ibanLast4: true, serves: true },
        },
        lines: {
          select: {
            id: true,
            _count: { select: { matches: true } },
            differences: { where: { closedAt: null }, select: { id: true } },
          },
        },
      },
    });
  }

  findStatement(id: string) {
    return this.prisma.client.trustAccountStatement.findUnique({
      where: { id },
      include: {
        document: { select: { id: true, fileName: true } },
        uploadedBy: { select: { fullName: true } },
        trustAccount: {
          select: { id: true, bankName: true, ibanLast4: true, serves: true },
        },
        lines: {
          orderBy: { lineNumber: 'asc' },
          include: {
            matches: {
              include: { voucher: { include: VOUCHER_INCLUDE } },
            },
            differences: { include: DIFFERENCE_INCLUDE },
          },
        },
      },
    });
  }

  /** A statement of the same account whose days cross these. */
  statementCrossing(input: { trustAccountId: string; from: Date; to: Date }) {
    return this.prisma.client.trustAccountStatement.findFirst({
      where: {
        trustAccountId: input.trustAccountId,
        periodFrom: { lte: input.to },
        periodTo: { gte: input.from },
      },
      select: { id: true, periodFrom: true, periodTo: true },
    });
  }

  createStatement(input: {
    trustAccountId: string;
    periodFrom: Date;
    periodTo: Date;
    openingBalance: Prisma.Decimal;
    closingBalance: Prisma.Decimal;
    /** The bank's own file, already encrypted. */
    file: {
      fileName: string;
      contentType: string;
      bytes: Buffer;
      encryptionKeyId: string;
    };
    lines: readonly NewStatementLine[];
    uploadedByUserId: string;
  }): Promise<{ id: string } | 'days_already_kept'> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "TrustAccount" WHERE "id" = ${input.trustAccountId} FOR UPDATE`;
      // Asked again under the lock: two people sending one statement at once keep it once.
      const kept = await tx.trustAccountStatement.count({
        where: {
          trustAccountId: input.trustAccountId,
          periodFrom: { lte: input.periodTo },
          periodTo: { gte: input.periodFrom },
        },
      });
      if (kept > 0) return 'days_already_kept' as const;
      const document = await storeUploadedFile(tx, {
        ...input.file,
        category: 'TRUST_ACCOUNT_STATEMENT',
        classification: 'HIGHLY_CONFIDENTIAL',
        uploadedByUserId: input.uploadedByUserId,
      });
      const statement = await tx.trustAccountStatement.create({
        data: {
          trustAccountId: input.trustAccountId,
          periodFrom: input.periodFrom,
          periodTo: input.periodTo,
          openingBalance: input.openingBalance,
          closingBalance: input.closingBalance,
          documentId: document.id,
          uploadedByUserId: input.uploadedByUserId,
        },
        select: { id: true },
      });
      if (input.lines.length > 0) {
        await tx.trustStatementLine.createMany({
          data: input.lines.map((line) => ({
            ...line,
            statementId: statement.id,
          })),
        });
      }
      return statement;
    });
  }

  /** The papers of this account that a bank line may explain: not matched yet, and of a means the
   * bank shows. The bank shows one whose cheque came back twice, so it is offered until both are seen. One written before the papers were numbered names no account, so it is offered too. */
  papersToMatch(trustAccountId: string, until: Date) {
    return this.prisma.client.voucher.findMany({
      where: {
        nonBank: false,
        cancelledOn: null,
        occurredOn: { lte: until },
        AND: [
          { OR: [{ trustAccountId }, { trustAccountId: null }] },
          // A partner's share, and a premium the office carried, are paid from the office's own account,
          // whose statements are not these.
          { purpose: { not: 'PARTNER_SHARE' } },
          { carriedPremiumPayment: { is: null } },
          {
            OR: [
              { statementMatches: { none: {} } },
              {
                movements: {
                  some: {
                    kind: { in: [...CHEQUE_CAME_BACK] },
                    occurredAt: { lte: until },
                  },
                },
                statementMatches: { none: { isReturn: true } },
              },
            ],
          },
        ],
      },
      include: VOUCHER_INCLUDE,
      orderBy: [{ occurredOn: 'asc' }, { number: 'asc' }],
    });
  }

  /** Lines nobody has matched, with the difference already open about each. */
  linesToMatch(statementId: string) {
    return this.prisma.client.trustStatementLine.findMany({
      where: { statementId, matches: { none: {} } },
      include: { differences: { select: { id: true, closedAt: true } } },
      orderBy: { lineNumber: 'asc' },
    });
  }

  findLine(id: string) {
    return this.prisma.client.trustStatementLine.findUnique({
      where: { id },
      include: {
        statement: { select: { trustAccountId: true, periodTo: true } },
        matches: { select: { id: true, voucherId: true } },
        differences: { where: { closedAt: null } },
      },
    });
  }

  /**
   * What the matching found, in one transaction. A line already matched, or a difference already
   * raised about the same line, is left as it is: reading a statement twice writes nothing twice.
   */
  async recordMatching(input: {
    matches: readonly {
      lineId: string;
      papers: readonly BankSide[];
    }[];
    differences: readonly {
      kind: 'BANK_LINE_WITHOUT_PAPER' | 'BANK_LINE_AMOUNT_DIFFERS';
      lineId: string;
      voucherId: string | null;
      theirAmount: Prisma.Decimal;
      ourAmount: Prisma.Decimal;
      insurerId: string | null;
    }[];
    raisedByUserId: string;
  }): Promise<{ matched: number; raised: number }> {
    return this.prisma.client.$transaction(async (tx) => {
      const lineIds = [
        ...input.matches.map((m) => m.lineId),
        ...input.differences.map((d) => d.lineId),
      ];
      if (lineIds.length === 0) return { matched: 0, raised: 0 };
      await tx.$queryRaw`SELECT "id" FROM "TrustStatementLine" WHERE "id" IN (${Prisma.join(lineIds)}) ORDER BY "id" FOR UPDATE`;
      let matched = 0;
      for (const { lineId, papers } of input.matches) {
        if (
          (await tx.trustStatementMatch.count({
            where: {
              OR: [{ lineId }, ...papers],
            },
          })) > 0
        ) {
          continue;
        }
        await tx.trustStatementMatch.createMany({
          data: papers.map((p) => ({ lineId, ...p })),
        });
        matched += 1;
      }
      let raised = 0;
      for (const d of input.differences) {
        if (
          (await tx.moneyDifference.count({
            where: { statementLineId: d.lineId },
          })) > 0 ||
          (await tx.trustStatementMatch.count({
            where: { lineId: d.lineId },
          })) > 0
        ) {
          continue;
        }
        await writeDifference(tx, {
          kind: d.kind,
          statementLineId: d.lineId,
          voucherId: d.voucherId,
          insurerId: d.insurerId,
          theirAmount: d.theirAmount,
          ourAmount: d.ourAmount,
          raisedByUserId: input.raisedByUserId,
        });
        raised += 1;
      }
      return { matched, raised };
    });
  }

  /** A person says which papers a line is, and closes the difference that stood about it. */
  matchByHand(input: {
    lineId: string;
    papers: readonly BankSide[];
    closeReason: string | null;
    actorUserId: string;
  }): Promise<'matched' | 'taken'> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "TrustStatementLine" WHERE "id" = ${input.lineId} FOR UPDATE`;
      const taken = await tx.trustStatementMatch.count({
        where: {
          OR: [{ lineId: input.lineId }, ...input.papers],
        },
      });
      if (taken > 0) return 'taken' as const;
      await tx.trustStatementMatch.createMany({
        data: input.papers.map((p) => ({ lineId: input.lineId, ...p })),
      });
      if (input.closeReason !== null) {
        await tx.moneyDifference.updateMany({
          where: { statementLineId: input.lineId, closedAt: null },
          data: {
            closedAt: new Date(),
            closedByUserId: input.actorUserId,
            closeReason: input.closeReason,
          },
        });
      }
      return 'matched' as const;
    });
  }

  // --- differences -----------------------------------------------------------

  async differences(input: {
    open: boolean | null;
    skip: number;
    take: number;
  }): Promise<{ rows: DifferenceRow[]; total: number; open: number }> {
    const where: Prisma.MoneyDifferenceWhereInput =
      input.open === null
        ? {}
        : { closedAt: input.open ? null : { not: null } };
    const [rows, total, open] = await Promise.all([
      this.prisma.client.moneyDifference.findMany({
        where,
        include: DIFFERENCE_INCLUDE,
        orderBy: [{ raisedAt: 'desc' }, { id: 'asc' }],
        skip: input.skip,
        take: input.take,
      }),
      this.prisma.client.moneyDifference.count({ where }),
      this.prisma.client.moneyDifference.count({ where: { closedAt: null } }),
    ]);
    return { rows, total, open };
  }

  /**
   * MODULE 17 (owner decision 247/2) — of the answers these differences came from, those whose insurer
   * confirmed the transfer afterwards. It closes nothing: a person reads it and closes.
   */
  async confirmedAfterwards(
    gateTransferAnswerIds: readonly string[],
  ): Promise<Set<string>> {
    if (gateTransferAnswerIds.length === 0) return new Set();
    const rows = await this.prisma.client.gateTransferAnswer.findMany({
      where: {
        id: { in: [...gateTransferAnswerIds] },
        gateTransfer: { state: 'CONFIRMED' },
      },
      select: { id: true },
    });
    return new Set(rows.map((r) => r.id));
  }

  findDifference(id: string): Promise<DifferenceRow | null> {
    return this.prisma.client.moneyDifference.findUnique({
      where: { id },
      include: DIFFERENCE_INCLUDE,
    });
  }

  async closeDifference(
    id: string,
    actorUserId: string,
    reason: string,
  ): Promise<boolean> {
    const { count } = await this.prisma.client.moneyDifference.updateMany({
      where: { id, closedAt: null },
      data: {
        closedAt: new Date(),
        closedByUserId: actorUserId,
        closeReason: reason,
      },
    });
    return count > 0;
  }
}

/** What stands in the trust account for one party, or for the office's own declared purposes. */
export async function heldInTrust(
  tx: MoneyTx,
  of:
    { holder: 'OFFICE' } | { holder: 'CUSTOMER' | 'INSURER'; partyId: string },
): Promise<Prisma.Decimal> {
  const whose =
    of.holder === 'OFFICE'
      ? Prisma.sql`TRUE`
      : Prisma.sql`${PARTY} = ${of.partyId}`;
  const [row] = await tx.$queryRaw<{ held: Prisma.Decimal }[]>`
    SELECT COALESCE(SUM(${SIGNED}), 0) AS held FROM "MoneyMovement" m
     WHERE ${IN_TRUST} AND m."heldFor" = ${of.holder}::"MoneyHolder" AND ${whose}
  `;
  return row.held;
}

/** ⛔ The one way a difference is raised: with both figures, and open until a person closes it. */
export function writeDifference(
  tx: MoneyTx,
  input: {
    kind: MoneyDifference['kind'];
    theirAmount: Prisma.Decimal;
    ourAmount: Prisma.Decimal;
    insurerId?: string | null;
    statementLineId?: string | null;
    voucherId?: string | null;
    raisedByUserId: string | null;
    gateTransferAnswerId?: string;
    theirWords?: string | null;
  },
): Promise<MoneyDifference> {
  return tx.moneyDifference.create({
    data: {
      ...input,
      difference: input.theirAmount.minus(input.ourAmount),
    },
  });
}
