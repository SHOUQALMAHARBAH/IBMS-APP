import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { InvoiceSeries, LedgerYear } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { ENTRY_INCLUDE, JournalRepository } from './journal.repository';
import { LedgerPostingRepository } from './ledger-posting.repository';
import { LedgerReportRepository } from './ledger-report.repository';
import { LedgerSetupRepository } from './ledger-setup.repository';
import type { MoneyTx } from './money-paper';

const DAY_MS = 86_400_000;
export const monthOf = (day: Date): Date =>
  new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1));
export const lastDayOf = (month: Date): Date =>
  new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0));
export const dayBefore = (day: Date): Date => new Date(day.getTime() - DAY_MS);

const LONG = { timeout: 60_000, maxWait: 60_000 } as const;

export type Closed =
  | { outcome: 'closed' }
  /** Movements of the month or before it have no entry yet: the office says why it closes all the same. */
  | { outcome: 'waiting'; count: number }
  | { outcome: 'changed' };

/** MODULE 14 items 5 and 7 — closing a month, closing a year and going one step back. */
@Injectable()
export class LedgerPeriodRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posting: LedgerPostingRepository,
    private readonly journal: JournalRepository,
    private readonly reports: LedgerReportRepository,
    private readonly setup: LedgerSetupRepository,
  ) {}

  closeMonth(input: {
    month: Date;
    /** What the caller read: closed meanwhile by somebody else, it is another month's turn. */
    closedThrough: Date | null;
    reason: string | null;
    byUserId: string;
  }): Promise<Closed> {
    return this.prisma.client.$transaction(async (tx) => {
      await this.posting.lock(tx);
      if (await this.moved(tx, input.closedThrough)) {
        return { outcome: 'changed' as const };
      }
      const left = await this.leftWaiting(tx, lastDayOf(input.month));
      if (left > 0 && !input.reason) {
        return { outcome: 'waiting' as const, count: left };
      }
      await this.event(tx, 'CLOSE', input);
      return { outcome: 'closed' as const };
    }, LONG);
  }

  /**
   * The year's income and expenses go to the equity account the office names, one entry for each type of
   * insurance, on the year's last day; and the year's last month is closed with it.
   */
  closeYear(input: {
    year: LedgerYear;
    equityAccountId: string;
    closedThrough: Date | null;
    reason: string | null;
    byUserId: string;
  }): Promise<Closed> {
    const { endsOn } = input.year;
    return this.prisma.client.$transaction(async (tx) => {
      await this.posting.lock(tx);
      if (await this.moved(tx, input.closedThrough)) {
        return { outcome: 'changed' as const };
      }
      const left = await this.leftWaiting(tx, endsOn);
      if (left > 0 && !input.reason) {
        return { outcome: 'waiting' as const, count: left };
      }
      const rows = await this.reports.resultThrough(tx, endsOn);
      for (const series of ['GENERAL', 'LIFE'] as const) {
        const own = rows.filter((r) => r.series === series);
        if (own.length === 0) continue;
        await this.journal.write(tx, {
          series,
          kind: 'YEAR_CLOSE',
          entryDate: endsOn,
          occurredOn: endsOn,
          ledgerYearId: input.year.id,
          recordedByUserId: input.byUserId,
          lines: closingLines(own, input.equityAccountId),
        });
      }
      const month = monthOf(endsOn);
      if (lastDayOf(month).getTime() === endsOn.getTime()) {
        await this.event(tx, 'CLOSE', { ...input, month });
      }
      return { outcome: 'closed' as const };
    }, LONG);
  }

  /**
   * A second person agreed: the last closed month opens again, and a year closed on one of its days, or after it,
   * with it. The answer and what it does are one transaction (owner decision 252/14-أ).
   */
  reopen(input: {
    requestId: string;
    closedThrough: Date;
    reason: string;
    decisionReason: string | null;
    byUserId: string;
    combinedDutyActId: string | null;
  }): Promise<'reopened' | 'changed' | 'already_decided'> {
    return this.prisma.client.$transaction(async (tx) => {
      await this.posting.lock(tx);
      if (await this.moved(tx, input.closedThrough)) return 'changed' as const;
      const { count } = await tx.journalRequest.updateMany({
        where: { id: input.requestId, decision: null },
        data: {
          decision: 'APPROVED',
          decisionReason: input.decisionReason,
          decidedByUserId: input.byUserId,
          decidedAt: new Date(),
          combinedDutyActId: input.combinedDutyActId,
        },
      });
      if (count === 0) return 'already_decided' as const;
      const month = monthOf(input.closedThrough);
      await this.event(tx, 'REOPEN', { ...input, month });
      const closings = await tx.journalEntry.findMany({
        where: {
          kind: 'YEAR_CLOSE',
          reversedBy: null,
          entryDate: { gte: month },
        },
        include: ENTRY_INCLUDE,
      });
      for (const e of closings) {
        await this.journal.opposite(tx, e, {
          ledgerYearId: e.ledgerYearId!,
          entryDate: e.entryDate,
          recordedByUserId: input.byUserId,
        });
      }
      return 'reopened' as const;
    }, LONG);
  }

  /** The years whose income and expenses stand closed to equity by an entry. */
  async yearsClosedByAnEntry(): Promise<Set<string>> {
    const rows = await this.prisma.client.journalEntry.findMany({
      where: { kind: 'YEAR_CLOSE', reversedBy: null },
      select: { ledgerYearId: true },
    });
    return new Set(rows.map((r) => r.ledgerYearId!));
  }

  private async moved(tx: MoneyTx, was: Date | null): Promise<boolean> {
    const now = await this.setup.closedThrough(tx);
    return now?.getTime() !== was?.getTime();
  }

  private async leftWaiting(tx: MoneyTx, through: Date): Promise<number> {
    const { waiting } = await this.posting.waiting(tx);
    return waiting.filter(
      (w) => w.parts[0].occurredOn.getTime() <= through.getTime(),
    ).length;
  }

  private event(
    tx: MoneyTx,
    action: 'CLOSE' | 'REOPEN',
    of: {
      month: Date;
      reason: string | null;
      byUserId: string;
      requestId?: string;
    },
  ) {
    return tx.ledgerPeriodEvent.create({
      data: {
        action,
        month: of.month,
        reason: of.reason,
        requestId: of.requestId ?? null,
        actedByUserId: of.byUserId,
        // Both are given by the database.
        number: 0,
        closedThrough: of.month,
      },
    });
  }
}

/** Each account back to nothing, and what is left of them all on the equity account. */
export function closingLines(
  rows: readonly {
    accountId: string;
    series: InvoiceSeries;
    balance: Prisma.Decimal;
  }[],
  equityAccountId: string,
) {
  const zero = new Prisma.Decimal(0);
  const line = (accountId: string, signed: Prisma.Decimal) => ({
    accountId,
    debit: signed.isNegative() ? zero : signed,
    credit: signed.isNegative() ? signed.neg() : zero,
  });
  const left = rows.reduce((sum, r) => sum.plus(r.balance), zero);
  return [
    ...rows.map((r) => line(r.accountId, r.balance.neg())),
    ...(left.isZero() ? [] : [line(equityAccountId, left)]),
  ];
}
