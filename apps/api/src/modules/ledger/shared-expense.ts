import { Prisma } from '@ibms/db';
import type { InvoiceSeries } from '@ibms/db';
import { applyPercentage, sumMoney } from '../../common/money.util';

const FILS = new Prisma.Decimal('0.001');

export interface SidedLine {
  accountId: string;
  debit: Prisma.Decimal;
  credit: Prisma.Decimal;
}

/**
 * OWNER DECISION 252/11 — one expense that is life's and general's together: the office types it once with life's
 * percentage, and it becomes two entries. 🔴 Each of the two balances to the fils and the two together are what was
 * typed: the share of a side is rounded ONCE, on its total, and its fils go to the lines they were cut from.
 *
 * Null where one of the two would have nothing to write.
 */
export function splitShared<T extends SidedLine>(
  lines: readonly T[],
  lifePercent: Prisma.Decimal,
): Record<InvoiceSeries, T[]> | null {
  const total = sumMoney(lines.map((l) => l.debit));
  const ofLife = applyPercentage(total, lifePercent);
  if (ofLife.isZero() || ofLife.equals(total)) return null;
  const life = new Map<T, Prisma.Decimal>();
  for (const side of ['debit', 'credit'] as const) {
    const own = lines.filter((l) => !l[side].isZero());
    const exact = own.map((l) => l[side].times(lifePercent).dividedBy(100));
    const cut = exact.map((x) =>
      x.toDecimalPlaces(3, Prisma.Decimal.ROUND_DOWN),
    );
    let left = ofLife.minus(sumMoney(cut)).dividedBy(FILS).toNumber();
    const order = own
      .map((_, i) => i)
      .sort((a, b) =>
        exact[b].minus(cut[b]).comparedTo(exact[a].minus(cut[a])),
      );
    for (const i of order) {
      const more = left > 0 ? FILS : new Prisma.Decimal(0);
      life.set(own[i], cut[i].plus(more));
      left -= 1;
    }
  }
  const zero = new Prisma.Decimal(0);
  const share = (of: (l: T, side: 'debit' | 'credit') => Prisma.Decimal) =>
    lines
      .map((l) => ({
        ...l,
        debit: l.debit.isZero() ? zero : of(l, 'debit'),
        credit: l.credit.isZero() ? zero : of(l, 'credit'),
      }))
      .filter((l) => !l.debit.isZero() || !l.credit.isZero());
  return {
    LIFE: share((l) => life.get(l)!),
    GENERAL: share((l, side) => l[side].minus(life.get(l)!)),
  };
}
