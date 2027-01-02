import { describe, expect, it, vi } from 'vitest';

import {
  ExecutiveTrendRepository,
  TREND_MONTHS,
  trendMonthKeys,
} from './executive-trend.repository';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * 🔴 THE TWELVE-MONTH TREND — MESSAGE 77 PART 3, ROW 42.
 *
 * Two properties carry the whole value of this chart, and neither is «the numbers are right»:
 *
 *   1. **Twelve entries, always.** A month with nothing in it appears as a ZERO. The walk's
 *      verdict on the boards names both halves of the same defect — «لا اتجاه زمني في أيّ لوحة»
 *      AND «بيانات مسطّحة» — and an axis derived from the rows produces the second while
 *      pretending to fix the first: the gaps close, and the line never dips.
 *   2. **Money added as integers.** `meta/lex/money-decimal-jod.md`. A reporting figure summed as
 *      a float is the defect nobody sees until a regulator does.
 */

function repoWith(
  policies: { inceptionDate: Date | null; issuedPremium: unknown }[],
  claims: { createdAt: Date }[],
): ExecutiveTrendRepository {
  const prisma = {
    client: {
      policy: { findMany: vi.fn().mockResolvedValue(policies) },
      claim: { findMany: vi.fn().mockResolvedValue(claims) },
    },
  } as unknown as PrismaService;
  return new ExecutiveTrendRepository(prisma);
}

const NOW = new Date('2026-12-22T10:00:00.000Z');

describe('the executive board’s twelve-month trend', () => {
  it('returns TWELVE months, oldest first, ending with this one', async () => {
    const repo = repoWith([], []);
    const trend = await repo.monthlyTrend(NOW);

    expect(trend).toHaveLength(TREND_MONTHS);
    expect(trend[0].month).toBe('2026-01');
    expect(trend[TREND_MONTHS - 1].month).toBe('2026-12');
  });

  it('🔴 a month with NOTHING in it is a zero, not a missing entry', async () => {
    /*
     * ⛔ THE ASSERTION THE WHOLE CHART RESTS ON. With the axis derived from the data, a quiet
     * August simply would not appear and the line would run from July to September as though
     * nothing had changed — which is «بيانات مسطّحة» produced by the fix for «لا اتجاه زمني».
     */
    const repo = repoWith(
      [
        {
          inceptionDate: new Date('2026-03-15T00:00:00.000Z'),
          issuedPremium: '500.000',
        },
      ],
      [],
    );
    const trend = await repo.monthlyTrend(NOW);

    const august = trend.find((m) => m.month === '2026-08');
    expect(august, 'August is missing from the axis').toBeDefined();
    expect(august?.premiumWrittenJod).toBe('0.000');
    expect(august?.claimsNotified).toBe(0);
  });

  it('⛔ sums premium as INTEGER fils — 0.1 + 0.2 is not a reporting figure', async () => {
    /*
     * The three amounts below sum to exactly 0.600 in decimal and to 0.6000000000000001 in
     * binary floating point. ⟶ The assertion is on the STRING, because that is what reaches the
     * screen and what a float would spoil.
     */
    const march = new Date('2026-03-02T00:00:00.000Z');
    const repo = repoWith(
      [
        { inceptionDate: march, issuedPremium: '0.100' },
        { inceptionDate: march, issuedPremium: '0.200' },
        { inceptionDate: march, issuedPremium: '0.300' },
      ],
      [],
    );
    const trend = await repo.monthlyTrend(NOW);

    expect(trend.find((m) => m.month === '2026-03')?.premiumWrittenJod).toBe(
      '0.600',
    );
  });

  it('buckets a policy by its INCEPTION and a claim by its notification', async () => {
    const repo = repoWith(
      [
        {
          inceptionDate: new Date('2026-05-20T00:00:00.000Z'),
          issuedPremium: '1000.000',
        },
      ],
      [
        { createdAt: new Date('2026-07-01T00:00:00.000Z') },
        { createdAt: new Date('2026-07-30T00:00:00.000Z') },
      ],
    );
    const trend = await repo.monthlyTrend(NOW);

    expect(trend.find((m) => m.month === '2026-05')?.premiumWrittenJod).toBe(
      '1000.000',
    );
    expect(trend.find((m) => m.month === '2026-07')?.claimsNotified).toBe(2);
    /* ⚠️ AND THE PREMIUM DID NOT ALSO LAND IN JULY, which a shared accumulator would do. */
    expect(trend.find((m) => m.month === '2026-07')?.premiumWrittenJod).toBe(
      '0.000',
    );
  });

  it('🔴 a claim reported after midnight in Amman on the first is of the month that began', async () => {
    const repo = repoWith(
      [],
      [
        { createdAt: new Date('2026-06-30T21:30:00.000Z') },
        { createdAt: new Date('2026-06-30T20:30:00.000Z') },
      ],
    );
    const trend = await repo.monthlyTrend(NOW);
    const of = (month: string) =>
      trend.find((m) => m.month === month)?.claimsNotified;
    expect(of('2026-07')).toBe(1);
    expect(of('2026-06')).toBe(1);
  });

  it('⚠️ a policy with no inception date is skipped, not bucketed into «now»', async () => {
    /*
     * `Policy.inceptionDate` is nullable. A policy with none has no month, and putting it in the
     * current one would make this month's bar include business that has not started.
     */
    const repo = repoWith(
      [{ inceptionDate: null, issuedPremium: '999.000' }],
      [],
    );
    const trend = await repo.monthlyTrend(NOW);

    expect(trend.every((m) => m.premiumWrittenJod === '0.000')).toBe(true);
  });

  /* ⚠️ NOT `async` — `trendMonthKeys` is pure, and `require-await` said so. */
  it('the month keys cross a year boundary correctly', () => {
    /* January's twelve months reach back into the previous year — the one case a naive
       `month - back` on a number rather than through `Date.UTC` gets wrong. */
    const keys = trendMonthKeys(new Date('2027-01-15T00:00:00.000Z'));
    expect(keys[0]).toBe('2026-02');
    expect(keys[keys.length - 1]).toBe('2027-01');
  });
});
