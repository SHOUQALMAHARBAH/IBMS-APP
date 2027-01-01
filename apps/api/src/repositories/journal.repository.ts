import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  InvoiceSeries,
  JournalEntryKind,
  JournalRequest,
  LedgerEventKind,
} from '@ibms/db';
import { splitShared, type SidedLine } from '../modules/ledger/shared-expense';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerPostingRepository } from './ledger-posting.repository';
import type { MoneyTx } from './money-paper';

const NUMBER = { id: true, series: true, year: true, number: true } as const;

export const ENTRY_INCLUDE = {
  lines: { include: { account: true }, orderBy: { position: 'asc' } },
  reversesEntry: { select: NUMBER },
  reversedBy: { select: NUMBER },
  request: { select: { id: true, kind: true, description: true } },
  ledgerYear: { select: { endsOn: true } },
} satisfies Prisma.JournalEntryInclude;
export type EntryRow = Prisma.JournalEntryGetPayload<{
  include: typeof ENTRY_INCLUDE;
}>;

export const REQUEST_INCLUDE = {
  lines: { include: { account: true }, orderBy: { position: 'asc' } },
  reversesEntry: { include: ENTRY_INCLUDE },
  entries: {
    select: { ...NUMBER, kind: true },
    orderBy: [{ series: 'asc' }, { number: 'asc' }],
  },
  combinedDutyAct: true,
} satisfies Prisma.JournalRequestInclude;
export type RequestRow = Prisma.JournalRequestGetPayload<{
  include: typeof REQUEST_INCLUDE;
}>;

export interface EntryFilter {
  from?: Date;
  to?: Date;
  series?: InvoiceSeries;
  kind?: JournalEntryKind;
  eventKind?: LedgerEventKind;
  accountId?: string;
  customerId?: string;
  insurerId?: string;
  sourceId?: string;
  /** A number of the journal, alone or with its year. */
  number?: { number: number; year?: number };
}

export type WhyNotReversed =
  'reversed_already' | 'not_reversible' | 'follows_another' | 'would_repeat';

export interface NewLine {
  accountId: string;
  debit: string;
  credit: string;
}

/** MODULE 14 items 3 and 4 — the entries, and what a person asks to write or to reverse. */
@Injectable()
export class JournalRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posting: LedgerPostingRepository,
  ) {}

  async entries(filter: EntryFilter, page: { skip: number; take: number }) {
    const where: Prisma.JournalEntryWhereInput = {
      entryDate: { gte: filter.from, lte: filter.to },
      series: filter.series,
      kind: filter.kind,
      eventKind: filter.eventKind,
      customerId: filter.customerId,
      insurerId: filter.insurerId,
      sourceId: filter.sourceId,
      ...(filter.accountId
        ? { lines: { some: { accountId: filter.accountId } } }
        : {}),
      ...filter.number,
    };
    const [rows, total] = await Promise.all([
      this.prisma.client.journalEntry.findMany({
        where,
        include: ENTRY_INCLUDE,
        orderBy: [
          { entryDate: 'desc' },
          { recordedAt: 'desc' },
          { year: 'desc' },
          { number: 'desc' },
        ],
        ...page,
      }),
      this.prisma.client.journalEntry.count({ where }),
    ]);
    return { rows, total };
  }

  entry(id: string): Promise<EntryRow | null> {
    return this.prisma.client.journalEntry.findUnique({
      where: { id },
      include: ENTRY_INCLUDE,
    });
  }

  async requests(input: {
    waiting: boolean;
    only?: string;
    skip: number;
    take: number;
  }) {
    const where = (waiting: boolean): Prisma.JournalRequestWhereInput => ({
      decision: waiting ? null : { not: null },
    });
    const [rows, waiting, answered] = await Promise.all([
      this.prisma.client.journalRequest.findMany({
        where: input.only ? { id: input.only } : where(input.waiting),
        include: REQUEST_INCLUDE,
        orderBy: [
          input.waiting ? { requestedAt: 'asc' } : { decidedAt: 'desc' },
          { id: 'asc' },
        ],
        skip: input.skip,
        take: input.take,
      }),
      this.prisma.client.journalRequest.count({ where: where(true) }),
      this.prisma.client.journalRequest.count({ where: where(false) }),
    ]);
    return { rows, counts: { waiting, answered } };
  }

  request(id: string): Promise<RequestRow | null> {
    return this.prisma.client.journalRequest.findUnique({
      where: { id },
      include: REQUEST_INCLUDE,
    });
  }

  /** An entry a person writes, of one type or shared between the two; or the balances the office begins with. */
  askWritten(input: {
    kind: 'MANUAL' | 'OPENING';
    series: InvoiceSeries | null;
    lifePercent: string | null;
    entryDate: Date;
    description: string;
    requestedByUserId: string;
    lines: readonly NewLine[];
  }): Promise<JournalRequest> {
    const { lines, ...request } = input;
    return this.prisma.client.$transaction(async (tx) => {
      const row = await tx.journalRequest.create({
        data: request,
      });
      await tx.journalRequestLine.createMany({
        data: lines.map((l, i) => ({
          requestId: row.id,
          position: i + 1,
          ...l,
        })),
      });
      return row;
    });
  }

  /** The opening balances of one type of insurance that stand: waiting for an answer, or in the ledger. */
  openingThatStands(series: InvoiceSeries): Promise<RequestRow | null> {
    return this.prisma.client.journalRequest.findFirst({
      where: {
        kind: 'OPENING',
        series,
        OR: [
          { decision: null },
          { entries: { some: { kind: 'MANUAL', reversedBy: null } } },
        ],
      },
      include: REQUEST_INCLUDE,
    });
  }

  /** The reopening of a month that waits for its second person. */
  reopeningThatWaits(): Promise<RequestRow | null> {
    return this.prisma.client.journalRequest.findFirst({
      where: { kind: 'REOPEN', decision: null },
      include: REQUEST_INCLUDE,
    });
  }

  askReopening(input: {
    entryDate: Date;
    description: string;
    requestedByUserId: string;
  }): Promise<JournalRequest> {
    return this.prisma.client.journalRequest.create({
      data: { ...input, kind: 'REOPEN' },
    });
  }

  askReversal(input: {
    entryId: string;
    entryDate: Date;
    description: string;
    requestedByUserId: string;
  }): Promise<
    | { outcome: 'asked'; row: JournalRequest }
    | { outcome: 'refused'; why: WhyNotReversed }
  > {
    return this.prisma.client.$transaction(async (tx) => {
      await this.posting.lock(tx);
      const entry = await tx.journalEntry.findUniqueOrThrow({
        where: { id: input.entryId },
        include: ENTRY_INCLUDE,
      });
      const why = await this.whyNot(tx, entry);
      if (why) return { outcome: 'refused' as const, why };
      const row = await tx.journalRequest.create({
        data: {
          kind: 'REVERSAL',
          series: entry.series,
          entryDate: input.entryDate,
          reversesEntryId: entry.id,
          description: input.description,
          requestedByUserId: input.requestedByUserId,
        },
      });
      return { outcome: 'asked' as const, row };
    });
  }

  /** The approval and what it writes are one transaction, or neither is. */
  decide(input: {
    id: string;
    decision: 'APPROVED' | 'REFUSED';
    decisionReason: string | null;
    decidedByUserId: string;
    combinedDutyActId: string | null;
  }): Promise<
    | { outcome: 'decided' }
    | { outcome: 'already_decided' }
    | { outcome: 'refused'; why: WhyNotReversed }
  > {
    return this.prisma.client.$transaction(
      async (tx) => {
        await this.posting.lock(tx);
        const asked = await tx.journalRequest.findUniqueOrThrow({
          where: { id: input.id },
          include: REQUEST_INCLUDE,
        });
        if (asked.decision !== null) {
          return { outcome: 'already_decided' as const };
        }
        const { id, ...answer } = input;
        if (input.decision === 'APPROVED' && asked.reversesEntry) {
          const why = await this.whyNot(tx, asked.reversesEntry);
          if (why) return { outcome: 'refused' as const, why };
        }
        await tx.journalRequest.update({
          where: { id },
          data: { ...answer, decidedAt: new Date() },
        });
        if (input.decision === 'REFUSED') {
          return { outcome: 'decided' as const };
        }
        if (asked.reversesEntry) {
          await this.reverse(tx, asked.reversesEntry, asked, input);
        } else {
          for (const [series, lines] of byType(asked)) {
            await this.write(tx, {
              series,
              kind: 'MANUAL',
              entryDate: asked.entryDate,
              occurredOn: asked.entryDate,
              requestId: asked.id,
              recordedByUserId: input.decidedByUserId,
              lines,
            });
          }
        }
        return { outcome: 'decided' as const };
      },
      { timeout: 60_000 },
    );
  }

  /** One entry and its lines. The database gives its number and refuses one that does not balance. */
  async write(
    tx: MoneyTx,
    input: {
      series: InvoiceSeries;
      kind: JournalEntryKind;
      entryDate: Date;
      occurredOn: Date;
      requestId?: string;
      ledgerYearId?: string;
      reversesEntryId?: string;
      customerId?: string | null;
      insurerId?: string | null;
      policyId?: string | null;
      recordedByUserId: string;
      lines: readonly {
        accountId: string;
        part?: string | null;
        debit: Prisma.Decimal;
        credit: Prisma.Decimal;
        currency?: string | null;
        foreignAmount?: Prisma.Decimal | null;
        exchangeRate?: Prisma.Decimal | null;
      }[];
    },
  ): Promise<string> {
    const { lines, ...entry } = input;
    const { id } = await tx.journalEntry.create({
      // The year and the number are given by the database.
      data: { ...entry, year: 0, number: 0 },
      select: { id: true },
    });
    await tx.journalLine.createMany({
      data: lines.map((l, i) => ({
        entryId: id,
        position: i + 1,
        accountId: l.accountId,
        part: l.part ?? null,
        debit: l.debit,
        credit: l.credit,
        currency: l.currency ?? null,
        foreignAmount: l.foreignAmount ?? null,
        exchangeRate: l.exchangeRate ?? null,
      })),
    });
    return id;
  }

  /** The same lines the other way round, and with them what answered the entry: its cancellation or correction. */
  private async reverse(
    tx: MoneyTx,
    entry: EntryRow,
    asked: { id: string; entryDate: Date },
    by: { decidedByUserId: string },
  ): Promise<void> {
    const all: EntryRow[] = [entry];
    if (entry.eventKind && entry.sourceId) {
      const followers = await this.posting.followersOf(
        tx,
        entry.eventKind,
        entry.sourceId,
      );
      if (followers.length > 0) {
        all.push(
          ...(await tx.journalEntry.findMany({
            where: {
              reversedBy: null,
              OR: followers.map((f) => ({
                eventKind: f.kind,
                sourceId: f.sourceId,
              })),
            },
            include: ENTRY_INCLUDE,
          })),
        );
      }
    }
    for (const e of all) {
      await this.opposite(tx, e, {
        requestId: asked.id,
        // What answered it may stand on a later day than the one asked for.
        entryDate:
          e.entryDate.getTime() > asked.entryDate.getTime()
            ? e.entryDate
            : asked.entryDate,
        recordedByUserId: by.decidedByUserId,
      });
    }
  }

  opposite(
    tx: MoneyTx,
    entry: EntryRow,
    by: {
      requestId?: string;
      ledgerYearId?: string;
      entryDate: Date;
      recordedByUserId: string;
    },
  ): Promise<string> {
    return this.write(tx, {
      ...by,
      series: entry.series,
      kind: 'REVERSAL',
      occurredOn: by.entryDate,
      reversesEntryId: entry.id,
      customerId: entry.customerId,
      insurerId: entry.insurerId,
      policyId: entry.policyId,
      lines: entry.lines.map((l) => ({
        ...l,
        debit: l.credit,
        credit: l.debit,
      })),
    });
  }

  private async whyNot(
    tx: MoneyTx,
    entry: EntryRow,
  ): Promise<WhyNotReversed | null> {
    if (entry.reversedBy) return 'reversed_already';
    if (entry.kind === 'REVERSAL' || entry.kind === 'YEAR_CLOSE') {
      return 'not_reversible';
    }
    if (entry.kind === 'MANUAL') return null;
    const parts = await this.posting.movement(
      tx,
      entry.eventKind!,
      entry.sourceId!,
    );
    if (parts.length > 0 && parts.every((p) => p.followsKind !== null)) {
      return 'follows_another';
    }
    // Reversed with its rule unchanged, it would be posted again to the same accounts the same night.
    const today = await this.posting.standingToday(
      tx,
      entry.eventKind!,
      entry.sourceId!,
    );
    if (today?.state !== 'READY') return null;
    const sides = (debit: string, credit: string) => `${debit}>${credit}`;
    const now = today.lines
      .map((l) => `${l.part}:${sides(l.debitAccountId, l.creditAccountId)}`)
      .sort();
    const was = [...new Set(entry.lines.map((l) => l.part))]
      .map((part) => {
        const own = entry.lines.filter((l) => l.part === part);
        return `${part}:${sides(
          own.find((l) => !l.debit.isZero())!.accountId,
          own.find((l) => !l.credit.isZero())!.accountId,
        )}`;
      })
      .sort();
    return now.join() === was.join() ? 'would_repeat' : null;
  }
}

/** One entry; or life's and general's own, where the expense is shared. */
function byType(
  asked: RequestRow,
): (readonly [InvoiceSeries, readonly SidedLine[]])[] {
  if (asked.series !== null) return [[asked.series, asked.lines]];
  const shared = splitShared(asked.lines, asked.lifePercent!)!;
  return [
    ['GENERAL', shared.GENERAL],
    ['LIFE', shared.LIFE],
  ];
}
