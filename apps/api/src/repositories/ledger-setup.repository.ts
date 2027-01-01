import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  CommissionIncomeBasis,
  LedgerAccount,
  LedgerAccountKind,
  LedgerEventKind,
  LedgerYear,
  PostingRule,
  RequiredCapital,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import type { MoneyTx } from './money-paper';

/** Named by an entry, a rule or a request for one: it keeps its place and is retired, never deleted. */
export type AccountRow = LedgerAccount & {
  inUse: boolean;
  namedByARule: boolean;
};
export type PeriodEventRow = Prisma.LedgerPeriodEventGetPayload<{
  include: { request: { select: { requestedByUserId: true } } };
}>;
export type RuleRow = Prisma.PostingRuleGetPayload<{
  include: { debitAccount: true; creditAccount: true };
}>;
export interface NewAccount {
  code: string;
  nameAr: string;
  nameEn: string | null;
  kind: LedgerAccountKind;
  parentId: string | null;
}

/** MODULE 14 items 1, 2, 5 and 8 — what the OFFICE sets: its accounts, its rules, its years and periods. */
@Injectable()
export class LedgerSetupRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ── the chart of accounts ───────────────────────────────────────────────────────────────────────

  accounts(): Promise<AccountRow[]> {
    return this.prisma.client.$queryRaw<AccountRow[]>`
      SELECT a.*, ledger_account_is_in_use(a."id") AS "inUse",
             EXISTS (SELECT 1 FROM "PostingRule" r WHERE a."id" IN (r."debitAccountId", r."creditAccountId")) AS "namedByARule"
        FROM "LedgerAccount" a ORDER BY a."code"`;
  }

  createAccount(data: NewAccount, byUserId: string): Promise<LedgerAccount> {
    return this.prisma.client.ledgerAccount.create({
      data: { ...data, createdByUserId: byUserId },
    });
  }

  updateAccount(
    id: string,
    data: Partial<NewAccount> & { retiredAt?: Date | null },
  ): Promise<LedgerAccount> {
    return this.prisma.client.ledgerAccount.update({ where: { id }, data });
  }

  async deleteAccount(id: string): Promise<void> {
    await this.prisma.client.ledgerAccount.delete({ where: { id } });
  }

  /** The whole file, parents before what stands under them, or none of it. */
  async importAccounts(
    rows: readonly (Omit<NewAccount, 'parentId'> & {
      parentCode: string | null;
    })[],
    byUserId: string,
  ): Promise<number> {
    return this.prisma.client.$transaction(
      async (tx) => {
        const ids = new Map(
          (
            await tx.ledgerAccount.findMany({
              select: { id: true, code: true },
            })
          ).map((a) => [a.code, a.id]),
        );
        for (const { parentCode, ...row } of rows) {
          const id = randomUUID();
          await tx.ledgerAccount.create({
            data: {
              id,
              ...row,
              parentId: parentCode === null ? null : ids.get(parentCode)!,
              createdByUserId: byUserId,
            },
          });
          ids.set(row.code, id);
        }
        return rows.length;
      },
      { timeout: 60_000 },
    );
  }

  // ── posting rules ───────────────────────────────────────────────────────────────────────────────

  rules(): Promise<RuleRow[]> {
    return this.prisma.client.postingRule.findMany({
      include: { debitAccount: true, creditAccount: true },
    });
  }

  async saveRule(input: {
    eventKind: LedgerEventKind;
    part: string;
    debitAccountId: string | null;
    creditAccountId: string | null;
    noEntryReason: string | null;
    setByUserId: string;
  }): Promise<{ before: PostingRule | null; after: PostingRule }> {
    const { eventKind, part, ...what } = input;
    return this.prisma.client.$transaction(async (tx) => {
      const before = await tx.postingRule.findFirst({
        where: { eventKind, part },
      });
      const data = { ...what, setAt: new Date() };
      const after = before
        ? await tx.postingRule.update({ where: { id: before.id }, data })
        : await tx.postingRule.create({ data: { eventKind, part, ...data } });
      return { before, after };
    });
  }

  /** How many entries stand for each kind of movement. */
  async postedByKind(): Promise<Map<LedgerEventKind, number>> {
    const rows = await this.prisma.client.journalEntry.groupBy({
      by: ['eventKind'],
      where: { kind: 'EVENT', reversedBy: null },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.eventKind!, r._count._all]));
  }

  // ── financial years and periods ─────────────────────────────────────────────────────────────────

  years(tx: MoneyTx = this.prisma.client): Promise<LedgerYear[]> {
    return tx.ledgerYear.findMany({ orderBy: { endsOn: 'desc' } });
  }

  declareYear(input: {
    startsOn: Date;
    endsOn: Date;
    commissionBasis: CommissionIncomeBasis;
    declaredByUserId: string;
  }): Promise<LedgerYear> {
    return this.prisma.client.ledgerYear.create({ data: input });
  }

  /** Whether any entry is of one of its days: from then on it keeps its days and its basis. */
  async yearHasEntries(year: LedgerYear): Promise<boolean> {
    const within = { gte: year.startsOn, lte: year.endsOn };
    // Money of a later year may have been posted as the income of a commission earned in this one.
    const [{ used }] = await this.prisma.client.$queryRaw<{ used: boolean }[]>`
      SELECT ledger_year_basis_is_used(${year.startsOn}::date, ${year.endsOn}::date) AS used`;
    return (
      used ||
      (await this.prisma.client.journalEntry.count({
        where: { OR: [{ entryDate: within }, { occurredOn: within }] },
        take: 1,
      })) > 0
    );
  }

  async withdrawYear(id: string): Promise<void> {
    await this.prisma.client.ledgerYear.delete({ where: { id } });
  }

  periodEvents(): Promise<PeriodEventRow[]> {
    return this.prisma.client.ledgerPeriodEvent.findMany({
      orderBy: { number: 'desc' },
      include: { request: { select: { requestedByUserId: true } } },
    });
  }

  async closedThrough(tx: MoneyTx = this.prisma.client): Promise<Date | null> {
    const last = await tx.ledgerPeriodEvent.findFirst({
      orderBy: { number: 'desc' },
      select: { closedThrough: true },
    });
    return last?.closedThrough ?? null;
  }

  /** The entries of each month, by the day they count on. */
  async entriesByMonth(): Promise<{ month: Date; entries: number }[]> {
    return this.prisma.client.$queryRaw`
      SELECT date_trunc('month', "entryDate")::date AS "month", count(*)::int AS "entries"
        FROM "JournalEntry" GROUP BY 1 ORDER BY 1`;
  }

  // ── the required capital, as the office enters it ───────────────────────────────────────────────

  requiredCapital(): Promise<RequiredCapital | null> {
    return this.prisma.client.requiredCapital.findFirst({
      orderBy: { recordedAt: 'desc' },
    });
  }

  recordRequiredCapital(
    amount: string,
    recordedByUserId: string,
  ): Promise<RequiredCapital> {
    return this.prisma.client.requiredCapital.create({
      data: { amount, recordedByUserId },
    });
  }
}
