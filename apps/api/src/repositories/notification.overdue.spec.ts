import { describe, expect, it, vi } from 'vitest';

import { NotificationRepository } from './notification.repository';
import {
  buildSlaDashboardSummary,
  type SlaTimerLike,
} from '../modules/sla-dashboard/sla-dashboard.config';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * 🔴 WALK 2 ROW 3 — ONE DEFINITION OF «OVERDUE», AND THE PROOF IS THAT TWO SURFACES AGREE.
 *
 *   > «الجرس: «المتجاوزة ٨»، ولوحة المهل: «تجاوزت المهلة ٠» و«مصعّدة ١٩»»
 *
 * The bell asked `dueAt < now AND pausedAt IS NULL`; the dashboard folds through `classifyTimer`
 * against the PAUSE-ADJUSTED deadline and reports `breached` and `escalated` as separate leaves.
 * Two questions, three numbers, and a reader with no way to reconcile them.
 *
 * ⟶ `countOverdueSlaTimers` counts through `classifyTimer` now, so «overdue» is `breached` +
 *   `escalated` — which IS `openBreached`, the figure `/sla-dashboard` has computed since it was
 *   written and now draws.
 *
 * ## ⚠️ THE ASSERTION IS AN EQUALITY BETWEEN THE TWO FOLDS, NOT A HARD-CODED COUNT
 *
 * A test asserting «3» would pass over two implementations that both happened to read 3 of this
 * fixture. The thing that must stay true is that the bell's number and the board's roll-up are
 * the SAME number over the SAME rows — so that is what is compared, on a fixture built to contain
 * every row shape the old query got wrong.
 */

const T0 = new Date('2026-12-24T10:00:00.000Z');
const HOUR = 60 * 60 * 1000;

function timer(over: Partial<SlaTimerLike> & { id: string }): SlaTimerLike {
  return {
    entityType: 'Complaint',
    entityId: `e-${over.id}`,
    workflowName: 'complaint_resolution',
    dueAt: new Date(T0.getTime() + 48 * HOUR),
    createdAt: new Date(T0.getTime() - 48 * HOUR),
    escalatedAt: null,
    escalatedTo: null,
    resolvedAt: null,
    pausedAt: null,
    pausedTotalMs: 0,
    breachedAt: null,
    ...over,
  };
}

/**
 * Every shape the pause-blind query decided differently from the fold.
 *
 * ⚠️ ROW `resumed` IS THE ONE THAT MATTERS MOST and the one no fixture had: a timer paused for
 * three hours and resumed, whose raw `dueAt` is an hour in the past and whose ADJUSTED deadline is
 * two hours in the future. The old query counted it overdue. It is not.
 */
const ROWS: SlaTimerLike[] = [
  timer({ id: 'on-track' }),
  timer({
    id: 'breached',
    dueAt: new Date(T0.getTime() - 5 * HOUR),
  }),
  timer({
    id: 'escalated',
    dueAt: new Date(T0.getTime() - 9 * HOUR),
    escalatedAt: new Date(T0.getTime() - 8 * HOUR),
    escalatedTo: 'BRANCH_DEPARTMENT_MANAGER',
  }),
  timer({
    id: 'paused-past-raw-due',
    dueAt: new Date(T0.getTime() - 2 * HOUR),
    pausedAt: new Date(T0.getTime() - 3 * HOUR),
  }),
  timer({
    id: 'resumed',
    dueAt: new Date(T0.getTime() - 1 * HOUR),
    pausedTotalMs: 3 * HOUR,
  }),
  timer({
    id: 'resolved-late',
    dueAt: new Date(T0.getTime() - 20 * HOUR),
    resolvedAt: new Date(T0.getTime() - 2 * HOUR),
  }),
];

function repositoryOver(rows: SlaTimerLike[]): {
  repo: NotificationRepository;
  findMany: ReturnType<typeof vi.fn>;
} {
  /*
   * ⚠️ THE FAKE HONOURS `where.resolvedAt` AND `where.escalatedTo`, because those two are the only
   * narrowing the method asks the DATABASE for — everything else is the fold's. A fake that
   * returned every row regardless would make the `escalatedTo` test vacuous.
   */
  const findMany = vi.fn((args: { where: Record<string, unknown> }) => {
    const targets = (args.where.escalatedTo as { in?: string[] } | undefined)
      ?.in;
    return Promise.resolve(
      rows.filter(
        (row) =>
          row.resolvedAt === null &&
          (targets === undefined ||
            (row.escalatedTo !== null && targets.includes(row.escalatedTo))),
      ),
    );
  });
  const prisma = {
    client: { slaTimer: { findMany } },
  } as unknown as PrismaService;
  return { repo: new NotificationRepository(prisma), findMany };
}

describe('the bell’s overdue count', () => {
  it('🔴 equals the dashboard’s own openBreached roll-up, over the same rows', async () => {
    const { repo } = repositoryOver(ROWS);

    const bell = await repo.countOverdueSlaTimers(T0);
    const board = buildSlaDashboardSummary(ROWS, T0);

    expect(bell).toBe(board.totals.openBreached);
    // Non-vacuity: a fixture where both read zero would satisfy the equality and prove nothing.
    expect(bell).toBeGreaterThan(0);
  });

  it('🔴 does not count a timer whose pause has not been worked off', async () => {
    const { repo } = repositoryOver([ROWS.find((r) => r.id === 'resumed')!]);

    /*
     * The pause-blind query answered 1 here: `dueAt` is an hour in the past and `pausedAt` is null,
     * which is exactly the predicate it used. The adjusted deadline is two hours away.
     */
    expect(await repo.countOverdueSlaTimers(T0)).toBe(0);
  });

  it('counts an escalated timer, which the «breached» LEAF state does not', async () => {
    const rows = [ROWS.find((r) => r.id === 'escalated')!];
    const { repo } = repositoryOver(rows);

    expect(await repo.countOverdueSlaTimers(T0)).toBe(1);
    /*
     * ⚠️ AND THIS IS WHY «تجاوزت المهلة ٠» WAS CORRECT. `classifyTimer` puts `escalated` ahead of
     * `breached`, the sweep escalates every past-due timer, so the leaf count empties as the sweep
     * runs. The tile that reads zero is right; the one the reader wanted was never drawn.
     */
    expect(buildSlaDashboardSummary(rows, T0).totals.breached).toBe(0);
    expect(buildSlaDashboardSummary(rows, T0).totals.escalated).toBe(1);
  });

  it('⚠️ narrows to the escalation targets the caller names, and says so by counting fewer', async () => {
    const { repo, findMany } = repositoryOver(ROWS);

    const mine = await repo.countOverdueSlaTimers(T0, [
      'BRANCH_DEPARTMENT_MANAGER',
    ]);
    const book = await repo.countOverdueSlaTimers(T0);

    expect(mine).toBe(1);
    expect(mine).toBeLessThan(book);
    // The narrowing is asked of the DATABASE, not applied after the fold.
    const firstCall = findMany.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
    };
    expect(firstCall.where.escalatedTo).toEqual({
      in: ['BRANCH_DEPARTMENT_MANAGER'],
    });
  });
});
