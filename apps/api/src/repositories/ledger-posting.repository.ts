import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { LedgerEventKind } from '@ibms/db';
import {
  eventKey,
  movementsOf,
  standingOf,
  type LedgerPart,
  type LiveLine,
  type Rule,
  type Standing,
  type WaitReason,
} from '../modules/ledger/posting.config';
import { OrgContextService } from '../common/org-context/org-context.service';
import { PrismaService } from '../prisma/prisma.service';
import type { MoneyTx } from './money-paper';

/** How many movements one transaction posts. A first run over years of them is many short ones. */
const AT_ONCE = 200;

export interface WaitingMovement {
  parts: LedgerPart[];
  reason: WaitReason;
  missing: string[];
}
export interface Unposted {
  waiting: WaitingMovement[];
  /** Movements the office said, with a reason, have no entry. */
  noEntry: number;
}

/**
 * MODULE 14 — THE ONE WRITER OF ENTRIES FOR WHAT THE SYSTEM RECORDED. A movement of modules 7, 8 and 9 keeps its
 * shape; `ledger_parts()` reads them all, and what no entry names yet is posted here by the office's rules or
 * waits. Everything runs under the office's one ledger lock, which the closing of a month takes too.
 */
@Injectable()
export class LedgerPostingRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orgContext: OrgContextService,
  ) {}

  lock(tx: MoneyTx): Promise<number> {
    const organizationId = this.orgContext.currentOrNull();
    if (!organizationId) throw new Error('The ledger needs an Organization.');
    return tx.$executeRaw`SELECT ledger_one_at_a_time(${organizationId})`;
  }

  /** Every movement that has no standing entry, with what each of them needs. */
  private async unposted(tx: MoneyTx) {
    const parts = await tx.$queryRaw<LedgerPart[]>`
      SELECT p.* FROM ledger_parts() p
       WHERE p."occurredOn" <= today_in_jordan()
         AND NOT EXISTS (SELECT 1 FROM "JournalEntry" e
                          WHERE e."eventKind" = p."kind" AND e."sourceId" = p."sourceId"
                            AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."reversesEntryId" = e."id"))
       ORDER BY p."occurredOn", p."recordedAt", p."followsSourceId" NULLS FIRST, p."sourceId", p."part"`;
    const originals = [
      ...new Set(parts.flatMap((p) => p.followsSourceId ?? [])),
    ];
    const [rules, live] = await Promise.all([
      tx.postingRule.findMany(),
      this.live(tx, originals),
    ]);
    const byPart = new Map<string, Rule>(
      rules.map((r) => [`${r.eventKind}.${r.part}`, r]),
    );
    return {
      movements: movementsOf(parts),
      live,
      rule: (kind: string, part: string) => byPart.get(`${kind}.${part}`),
    };
  }

  /** The lines of the entry each of these movements stands in. */
  private async live(
    tx: MoneyTx,
    sourceIds: readonly string[],
  ): Promise<Map<string, LiveLine[]>> {
    const entries =
      sourceIds.length === 0
        ? []
        : await tx.journalEntry.findMany({
            where: {
              kind: 'EVENT',
              sourceId: { in: [...sourceIds] },
              reversedBy: null,
            },
            select: {
              eventKind: true,
              sourceId: true,
              lines: {
                select: {
                  part: true,
                  accountId: true,
                  debit: true,
                  credit: true,
                },
              },
            },
          });
    return new Map(
      entries.map((e) => [
        eventKey(e.eventKind!, e.sourceId!),
        e.lines.map((l) => ({
          part: l.part,
          accountId: l.accountId,
          signed: l.debit.minus(l.credit),
        })),
      ]),
    );
  }

  /** Posts what has its accounts. Answers how many entries were written. */
  async catchUp(): Promise<number> {
    let written = 0;
    for (;;) {
      const now = await this.prisma.client.$transaction(
        async (tx) => {
          await this.lock(tx);
          return this.postNext(tx);
        },
        { timeout: 60_000, maxWait: 60_000 },
      );
      written += now;
      // Until a pass writes nothing: what answers a movement may be dated before it, and waits for it once.
      if (now === 0) return written;
    }
  }

  async postNext(tx: MoneyTx, atMost = AT_ONCE): Promise<number> {
    const { movements, live, rule } = await this.unposted(tx);
    const ready: { parts: LedgerPart[]; standing: Standing; id: string }[] = [];
    for (const [key, parts] of movements) {
      if (ready.length === atMost) break;
      const standing = standingOf(parts, {
        rule,
        live: (kind, sourceId) => live.get(eventKey(kind, sourceId)),
      });
      if (standing.state !== 'READY') continue;
      ready.push({ parts, standing, id: randomUUID() });
      // Its opposite may stand further down the same list.
      live.set(
        key,
        standing.lines.flatMap((l) => [
          { part: l.part, accountId: l.debitAccountId, signed: l.amount },
          {
            part: l.part,
            accountId: l.creditAccountId,
            signed: l.amount.neg(),
          },
        ]),
      );
    }
    if (ready.length === 0) return 0;

    const [{ firstOpenDay }] = await tx.$queryRaw<
      { firstOpenDay: Date | null }[]
    >`SELECT ledger_closed_through(current_setting('app.current_org_id', true)) + 1 AS "firstOpenDay"`;
    const before = await tx.journalEntry.groupBy({
      by: ['eventKind', 'sourceId'],
      where: { sourceId: { in: ready.map((r) => r.parts[0].sourceId) } },
      _count: { _all: true },
    });
    const rounds = new Map(
      before.map((b) => [eventKey(b.eventKind!, b.sourceId!), b._count._all]),
    );
    await tx.journalEntry.createMany({
      data: ready.map(({ id, parts: [p] }) => ({
        id,
        series: p.series,
        // The year and the number are given by the database.
        year: 0,
        number: 0,
        kind: 'EVENT' as const,
        // A movement of a month that is closed counts on the first open day, and keeps its own day beside it.
        entryDate:
          firstOpenDay && p.occurredOn.getTime() < firstOpenDay.getTime()
            ? firstOpenDay
            : p.occurredOn,
        occurredOn: p.occurredOn,
        eventKind: p.kind,
        sourceId: p.sourceId,
        round: (rounds.get(eventKey(p.kind, p.sourceId)) ?? 0) + 1,
        customerId: p.customerId,
        insurerId: p.insurerId,
        policyId: p.policyId,
      })),
    });
    await tx.journalLine.createMany({
      data: ready.flatMap(({ id, standing }) =>
        standing.state !== 'READY'
          ? []
          : standing.lines.flatMap((l, i) => {
              const money = {
                entryId: id,
                part: l.part,
                currency: l.currency,
                foreignAmount: l.foreignAmount,
                exchangeRate: l.exchangeRate,
              };
              return [
                {
                  ...money,
                  position: i * 2 + 1,
                  accountId: l.debitAccountId,
                  debit: l.amount,
                },
                {
                  ...money,
                  position: i * 2 + 2,
                  accountId: l.creditAccountId,
                  credit: l.amount,
                },
              ];
            }),
      ),
    });
    return ready.length;
  }

  /** 🔴 «بلا حساب» — what waits, and why. Nothing here is lost, and nothing is guessed. */
  async waiting(tx: MoneyTx = this.prisma.client): Promise<Unposted> {
    const { movements, live, rule } = await this.unposted(tx);
    const waiting: WaitingMovement[] = [];
    let noEntry = 0;
    for (const parts of movements.values()) {
      const standing = standingOf(parts, {
        rule,
        live: (kind, sourceId) => live.get(eventKey(kind, sourceId)),
      });
      if (standing.state === 'WAITS') {
        waiting.push({
          parts,
          reason: standing.reason,
          missing: standing.missing,
        });
      } else if (standing.state === 'NO_ENTRY') noEntry += 1;
    }
    return { waiting, noEntry };
  }

  /** What answers a movement, and what answers that: its cancellation, its return, the corrections of either. */
  async followersOf(
    tx: MoneyTx,
    kind: LedgerEventKind,
    sourceId: string,
  ): Promise<{ kind: LedgerEventKind; sourceId: string }[]> {
    return tx.$queryRaw`
      WITH RECURSIVE answers AS MATERIALIZED (
        SELECT DISTINCT p."kind", p."sourceId", p."followsKind", p."followsSourceId" FROM ledger_parts() p WHERE p."followsKind" IS NOT NULL
      ), found AS (
        SELECT a."kind", a."sourceId" FROM answers a
         WHERE a."followsKind" = ${kind}::"LedgerEventKind" AND a."followsSourceId" = ${sourceId}
        UNION
        SELECT a."kind", a."sourceId" FROM answers a JOIN found f ON a."followsKind" = f."kind" AND a."followsSourceId" = f."sourceId"
      )
      SELECT * FROM found`;
  }

  /** The parts of one movement, whether it was posted or not. */
  async movement(
    tx: MoneyTx,
    kind: LedgerEventKind,
    sourceId: string,
  ): Promise<LedgerPart[]> {
    return tx.$queryRaw`
      SELECT p.* FROM ledger_parts() p
       WHERE p."kind" = ${kind}::"LedgerEventKind" AND p."sourceId" = ${sourceId} ORDER BY p."part"`;
  }

  /** Where a movement would go today, by the rules as they stand. */
  async standingToday(
    tx: MoneyTx,
    kind: LedgerEventKind,
    sourceId: string,
  ): Promise<Standing | null> {
    const parts = await this.movement(tx, kind, sourceId);
    if (parts.length === 0) return null;
    const [rules, live] = await Promise.all([
      tx.postingRule.findMany(),
      this.live(
        tx,
        parts.flatMap((p) => p.followsSourceId ?? []),
      ),
    ]);
    const byPart = new Map<string, Rule>(
      rules.map((r) => [`${r.eventKind}.${r.part}`, r]),
    );
    return standingOf(parts, {
      rule: (k, part) => byPart.get(`${k}.${part}`),
      live: (k, id) => live.get(eventKey(k, id)),
    });
  }
}
