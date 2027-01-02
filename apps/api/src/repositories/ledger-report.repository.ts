import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  InvoiceSeries,
  JournalEntryKind,
  LedgerAccountKind,
  LedgerEventKind,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { MoneyTx } from './money-paper';

export interface AccountSums {
  accountId: string;
  openingDebit: Prisma.Decimal;
  openingCredit: Prisma.Decimal;
  debit: Prisma.Decimal;
  credit: Prisma.Decimal;
}
export interface LedgerLineRow {
  entryId: string;
  series: InvoiceSeries;
  year: number;
  number: number;
  kind: JournalEntryKind;
  eventKind: LedgerEventKind | null;
  entryDate: Date;
  occurredOn: Date;
  description: string | null;
  opening: boolean;
  accountId: string;
  part: string | null;
  debit: Prisma.Decimal;
  credit: Prisma.Decimal;
  /** Debit less credit, from the first entry of all to this line. */
  running: Prisma.Decimal;
  customerId: string | null;
  insurerId: string | null;
  policyId: string | null;
}
export interface ReportRange {
  /** Null: from the first entry there is. */
  from: Date | null;
  to: Date;
  series: InvoiceSeries | null;
  /** Leaves out the entries that close a year inside the range, and those that undo them. */
  beforeClosing: boolean;
}

const seriesIs = (series: InvoiceSeries | null) =>
  series === null
    ? Prisma.empty
    : Prisma.sql`AND e."series" = ${series}::"InvoiceSeries"`;
const inside = (from: Date | null) =>
  from === null ? Prisma.sql`TRUE` : Prisma.sql`e."entryDate" >= ${from}::date`;
const withoutClosing = (r: ReportRange) =>
  r.beforeClosing
    ? Prisma.sql`AND NOT (e."ledgerYearId" IS NOT NULL AND ${inside(r.from)})`
    : Prisma.empty;

/**
 * MODULE 14 item 6 — every figure of every statement, added up from the entries when it is asked for. ⛔ There is
 * no stored total anywhere: a new entry changes them all.
 */
@Injectable()
export class LedgerReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  sums(
    r: ReportRange,
    tx: Pick<MoneyTx, '$queryRaw'> = this.prisma.client,
  ): Promise<AccountSums[]> {
    return tx.$queryRaw<AccountSums[]>`
      SELECT l."accountId",
             COALESCE(sum(l."debit") FILTER (WHERE NOT (${inside(r.from)})), 0) AS "openingDebit",
             COALESCE(sum(l."credit") FILTER (WHERE NOT (${inside(r.from)})), 0) AS "openingCredit",
             COALESCE(sum(l."debit") FILTER (WHERE ${inside(r.from)}), 0) AS "debit",
             COALESCE(sum(l."credit") FILTER (WHERE ${inside(r.from)}), 0) AS "credit"
        FROM "JournalLine" l JOIN "JournalEntry" e ON e."id" = l."entryId"
       WHERE e."entryDate" <= ${r.to}::date ${seriesIs(r.series)} ${withoutClosing(r)}
       GROUP BY 1`;
  }

  /** The lines of these accounts with the balance after each, the oldest first. */
  async lines(
    accountIds: readonly string[],
    r: ReportRange & { customerId?: string; insurerId?: string },
    page: { skip: number; take: number },
  ): Promise<{
    rows: LedgerLineRow[];
    total: number;
    /** What stood on them before the range, and what stands at its end. */
    opening: Prisma.Decimal;
    closing: Prisma.Decimal;
  }> {
    const whose = Prisma.sql`
      ${r.customerId ? Prisma.sql`AND e."customerId" = ${r.customerId}` : Prisma.empty}
      ${r.insurerId ? Prisma.sql`AND e."insurerId" = ${r.insurerId}` : Prisma.empty}`;
    const of = Prisma.sql`
        FROM "JournalLine" l JOIN "JournalEntry" e ON e."id" = l."entryId"
        LEFT JOIN "JournalRequest" q ON q."id" = e."requestId"
       WHERE l."accountId" IN (${Prisma.join([...accountIds])}) AND e."entryDate" <= ${r.to}::date
         ${seriesIs(r.series)} ${withoutClosing(r)} ${whose}`;
    const rows = await this.prisma.client.$queryRaw<LedgerLineRow[]>`
      SELECT * FROM (
        SELECT e."id" AS "entryId", e."series", e."year", e."number", e."kind", e."eventKind", e."entryDate", e."occurredOn",
               q."description", (e."kind" = 'MANUAL' AND q."kind" = 'OPENING') AS "opening", l."accountId", l."part", l."debit", l."credit", e."customerId", e."insurerId", e."policyId",
               sum(l."debit" - l."credit") OVER (ORDER BY e."entryDate", e."recordedAt", e."series", e."year", e."number", l."position") AS "running",
               row_number() OVER (ORDER BY e."entryDate", e."recordedAt", e."series", e."year", e."number", l."position") AS "at"
          ${of}) x
       WHERE ${r.from === null ? Prisma.sql`TRUE` : Prisma.sql`x."entryDate" >= ${r.from}::date`}
       ORDER BY x."at" OFFSET ${page.skip} LIMIT ${page.take}`;
    const [sums] = await this.prisma.client.$queryRaw<
      { total: number; opening: Prisma.Decimal; closing: Prisma.Decimal }[]
    >`SELECT count(*) FILTER (WHERE ${inside(r.from)})::int AS total,
             COALESCE(sum(l."debit" - l."credit") FILTER (WHERE NOT (${inside(r.from)})), 0) AS opening,
             COALESCE(sum(l."debit" - l."credit"), 0) AS closing ${of}`;
    return { rows, ...sums };
  }

  /** What stands on the accounts of income and expense, one row per account and type of insurance. */
  resultThrough(
    tx: Pick<MoneyTx, '$queryRaw'>,
    day: Date,
  ): Promise<
    {
      accountId: string;
      series: InvoiceSeries;
      kind: LedgerAccountKind;
      balance: Prisma.Decimal;
    }[]
  > {
    return tx.$queryRaw`
      SELECT l."accountId", e."series", a."kind", sum(l."debit" - l."credit") AS "balance"
        FROM "JournalLine" l JOIN "JournalEntry" e ON e."id" = l."entryId" JOIN "LedgerAccount" a ON a."id" = l."accountId"
       WHERE a."kind" IN ('INCOME', 'EXPENSE') AND e."entryDate" <= ${day}::date
       GROUP BY 1, 2, 3 HAVING sum(l."debit" - l."credit") <> 0 ORDER BY 2, 1`;
  }

  /** The audited accounts the office recorded as given to the Central Bank, for a financial year. */
  finalAccountsSent(year: number) {
    return this.prisma.client.regulatorSubmission.findFirst({
      where: { kind: 'FINAL_ACCOUNTS', year },
      orderBy: { sentOn: 'desc' },
      select: { id: true, sentOn: true },
    });
  }
}
