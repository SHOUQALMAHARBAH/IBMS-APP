import { soldInTheSystem } from '../common/brought-in-policy';
import { Injectable } from '@nestjs/common';
import { startOfOfficeDay } from '../common/period.util';
import { PrismaService } from '../prisma/prisma.service';
import { todayInJordan } from '../modules/regulatory-returns/regulatory-shared';

/**
 * 🔴 THE TWELVE-MONTH TREND — MESSAGE 77 PART 3, ROW 42, AND THE WALK'S VERDICT ON THE BOARDS.
 *
 * Her sentence about all ten of them: *«الرسوم وُضعت، لكنها ليست ما طلبته الإدارة: **لا اتجاه زمني
 * في أيّ لوحة**، ولا إطار للرسم، ورسم مكسور، وبيانات مسطّحة، وإنجليزي»*.
 *
 * ⚠️ MEASURED BEFORE BUILDING: **no monthly series exists anywhere in this product** — not on the
 * executive payload, not on any of its five siblings, and not on the wire. «لا اتجاه زمني في أيّ
 * لوحة» is literally true, and this is the first one.
 *
 * ## ⚠️ WHY THE EXECUTIVE BOARD GETS A QUERY OF ITS OWN, WHICH IT HAS NEVER HAD
 *
 * `ExecutiveDashboardService` composes five sibling dashboards and invents nothing — its own
 * comment records that as the design. ⟶ A trend cannot come from a sibling, because none of them
 * has one, so it is the executive board's own question and gets its own read. ⛔ The composition
 * rule is not broken: the five summaries are still composed, and this sits beside them.
 *
 * ## ⛔ `findMany` AND A REDUCE, NOT A RAW `GROUP BY`
 *
 * Two reasons, and the second is the one that matters:
 *
 *   1. Prisma's `groupBy` cannot bucket by month, so a month grouping means raw SQL;
 *   2. ⚠️ AND A RAW QUERY WOULD LEAVE THE TENANT SCOPE TO ME. `tenantScopeExtension` applies to
 *      the model API and NOT to `$queryRaw`, so a raw month bucket would need its own
 *      `organizationId` predicate — a second place for the rule that decides which office's money
 *      a figure is about. One office's premium on another office's board is the worst defect this
 *      file could have, and the model API makes it unexpressible.
 *
 * ⚠️ The volume makes this free: a demo office holds about sixteen policies and seven claims a
 * year, and a real brokerage's year is thousands of rows, not millions.
 */

export interface TrendMonth {
  /** `YYYY-MM`, so the screen formats it in the reader's own calendar and digits. */
  month: string;
  /** Premium on policies INCEPTING in that month. A decimal string — `money-decimal-jod`. */
  premiumWrittenJod: string;
  /** Claims notified in that month. */
  claimsNotified: number;
}

/** How many months the trend covers. ⛔ Twelve is the owner's own figure in row 42. */
export const TREND_MONTHS = 12;

/** `YYYY-MM` for a date, in UTC — the same pinning `formatWholeDay` uses, for the same reason. */
function monthKey(when: Date): string {
  const year = when.getUTCFullYear();
  const month = String(when.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * The twelve month keys ending with `now`'s own month, oldest first.
 *
 * ⛔ BUILT FROM THE CLOCK RATHER THAN FROM THE DATA, which is the whole point: a month with no
 * policy and no claim has to appear as a ZERO on the chart. Deriving the axis from the rows would
 * silently close the gaps and draw a line that never dips — the «بيانات مسطّحة» defect arriving
 * from the other direction.
 */
export function trendMonthKeys(now: Date): string[] {
  const today = todayInJordan(now);
  const keys: string[] = [];
  for (let back = TREND_MONTHS - 1; back >= 0; back -= 1) {
    keys.push(
      monthKey(
        new Date(
          Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - back, 1),
        ),
      ),
    );
  }
  return keys;
}

@Injectable()
export class ExecutiveTrendRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Premium written and claims notified, per month, for the twelve months ending now.
   *
   * ⚠️ PREMIUM IS BUCKETED BY INCEPTION AND A CLAIM BY ITS NOTIFICATION. Those are the two dates a
   * reader of this board means: «how much business did we write that month» is about cover
   * STARTING, and «how many claims came in» is about the office being TOLD. ⛔ Neither is
   * `updatedAt`, which moves whenever anybody edits a row and would make the past change shape.
   */
  async monthlyTrend(now: Date): Promise<TrendMonth[]> {
    const keys = trendMonthKeys(now);
    const from = new Date(`${keys[0]}-01T00:00:00.000Z`);

    const [policies, claims] = await Promise.all([
      this.prisma.client.policy.findMany({
        where: { inceptionDate: { gte: from }, ...soldInTheSystem },
        /*
         * ⚠️ `issuedPremium` AND NOT `requestedPremium` — «premium WRITTEN» is what the insurer
         * actually issued the policy at, which is the figure the office earns commission on. The
         * requested one is what was asked for before the market answered, and a board reporting
         * that would be reporting hope.
         */
        select: { inceptionDate: true, issuedPremium: true },
      }),
      this.prisma.client.claim.findMany({
        where: { createdAt: { gte: startOfOfficeDay(from) } },
        select: { createdAt: true },
      }),
    ]);

    const premiumByMonth = new Map<string, bigint>();
    for (const policy of policies) {
      if (!policy.inceptionDate) continue;
      const key = monthKey(policy.inceptionDate);
      /*
       * ⚠️ SUMMED IN **FILS** AS A `bigint`, never as a float. `meta/lex/money-decimal-jod.md`:
       * money is Decimal, and the one safe way to add a column of Decimals without a Decimal
       * library here is to scale to the minor unit and use integers. ⛔ `Number(premium)` would
       * make 0.1 + 0.2 a reporting figure.
       */
      const fils = BigInt(Math.round(Number(policy.issuedPremium ?? 0) * 1000));
      premiumByMonth.set(key, (premiumByMonth.get(key) ?? 0n) + fils);
    }

    const claimsByMonth = new Map<string, number>();
    for (const claim of claims) {
      const key = monthKey(todayInJordan(claim.createdAt));
      claimsByMonth.set(key, (claimsByMonth.get(key) ?? 0) + 1);
    }

    return keys.map((month) => ({
      month,
      premiumWrittenJod: filsToJod(premiumByMonth.get(month) ?? 0n),
      claimsNotified: claimsByMonth.get(month) ?? 0,
    }));
  }
}

/** Fils back to a JOD decimal string with three places — the currency's own minor unit. */
function filsToJod(fils: bigint): string {
  const negative = fils < 0n;
  const abs = negative ? -fils : fils;
  const whole = abs / 1000n;
  const part = (abs % 1000n).toString().padStart(3, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${part}`;
}
