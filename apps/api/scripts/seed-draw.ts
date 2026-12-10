import { randomInt as cryptoRandomInt } from 'node:crypto';

/*
 * THE SEED'S PURE DRAWS AND DATE ARITHMETIC — no database, no HTTP, NO CREDENTIAL.
 *
 * ## 🔴 WHY THIS FILE EXISTS, AND IT IS NOT TIDYING
 *
 * `seed-demo-core.ts` resolves `DEMO_PASSWORD` in an IIFE **at module scope** and THROWS when it
 * is unset — correctly, because every account it creates needs one. ⟶ So importing that module
 * from a unit test is impossible without putting a credential in the environment, and
 * `adjuster-progress-dates.spec.ts` failed on exactly that: *«DEMO_PASSWORD is not set»*, raised
 * from `seed-demo-core.ts:174` during collection, before a single test ran.
 *
 * ⛔ AND THE ANSWER IS NOT TO SET ONE IN A TEST. Inventing a value there is the one thing this
 * repository forbids around this variable — `ensureActor` re-hashes every demo password on every
 * run, so a credential that exists to satisfy a test is a credential somebody will eventually run
 * the seeder with. Decision 180 ruling 6-ب names a credential as the one thing to stop for.
 *
 * ⟶ **So the pure layer moved out from behind the credential check**, and `seed-demo-core.ts`
 *   re-exports every name below. ⚠️ No call site changed: `seed-demo-topup.script.ts` imports
 *   `randomInt` and `isoDateDaysAgo` from core and still does.
 *
 * ## ⛔ THESE ARE MOVED, NOT REWRITTEN
 *
 * Each body is the one that was in `seed-demo-core.ts`, including its comment. A second
 * implementation of `randomInt`'s inclusive upper bound is precisely the kind of duplicate this
 * repository keeps paying for — and the inclusive/half-open difference against `crypto.randomInt`
 * is already a recorded trap.
 */

/**
 * A whole number between `min` and `max`, INCLUSIVE of both.
 *
 * ⚠️ `crypto.randomInt` is HALF-OPEN; this is not. Every call site in the seeder assumes the
 * inclusive form — hence `max + 1`.
 */
export function randomInt(min: number, max: number): number {
  // Inclusive of `max`, which is what every call site here assumes — hence `max + 1`.
  return cryptoRandomInt(min, max + 1);
}

export function isoDateDaysFromNow(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isoDateDaysAgo(days: number): string {
  return isoDateDaysFromNow(-days);
}

/**
 * The adjuster's two dates, DERIVED FROM THE LOSS and never drawn independently of it.
 *
 * 🔴 THE DEFECT IT REPLACES — owner's walk, 10 December, and message 70 §4 names it. `settleClaim`
 * posted `surveyCompletedAt: isoDateDaysAgo(randomInt(2, 10))` and `investigationCompletedAt:
 * isoDateDaysAgo(randomInt(1, 2))` with no reference to the claim's own `lossDate`, which
 * `maybeClaimPolicy` drew from `randomInt(1, inceptionDaysAgo - 1)` and threw away. ⟶ A loss
 * recorded ONE day ago could carry a survey completed TEN days ago: **the adjuster surveyed the
 * damage before it happened.**
 *
 * ⚠️ IT WAS A DRAW AND NOT A CONSTANT, so most runs looked right — which is why it survived a
 * seeder that has been run many times, and why this needs a test rather than a careful reading.
 * The same reason this seeder's halted-chain chooser is not a random share.
 *
 * ## THE ARITHMETIC, BECAUSE THE DIRECTION IS EASY TO INVERT
 *
 * ⚠️ FEWER DAYS AGO IS LATER. Bounding the survey at `lossDaysAgo - 1` therefore puts it strictly
 * AFTER the loss, and bounding the investigation at the survey's own figure puts it at or after
 * the survey. ⟶ **loss < survey ≤ investigation ≤ today, by construction rather than by luck.**
 *
 * ⚠️ `randomInt(0, 0)` is today, which is the right degenerate answer for a loss recorded
 * yesterday: there is no room for anything earlier, and a same-day survey is ordinary.
 */
export function adjusterProgressDates(lossDaysAgo: number): {
  surveyCompletedAt: string;
  investigationCompletedAt: string;
} {
  const surveyDaysAgo = randomInt(0, Math.max(0, lossDaysAgo - 1));
  return {
    surveyCompletedAt: isoDateDaysAgo(surveyDaysAgo),
    investigationCompletedAt: isoDateDaysAgo(randomInt(0, surveyDaysAgo)),
  };
}
