import { describe, expect, it } from 'vitest';

import { adjusterProgressDates } from './seed-draw';

/**
 * THE ADJUSTER NEVER SURVEYS A LOSS BEFORE IT HAPPENS — message 70 §4.
 *
 * The owner's walk reports an adjuster date earlier than its own claim's loss date. The cause was
 * two independent draws: `surveyCompletedAt: isoDateDaysAgo(randomInt(2, 10))` against a
 * `lossDate` that could be one day old. ⚠️ **It was a draw and not a constant, so most runs looked
 * right** — which is exactly why it survived a seeder that has been run many times, and why the
 * invariant needs a test rather than a careful reading.
 *
 * ## WHY IT IMPORTS `seed-draw.ts` AND NOT `seed-demo-core.ts`
 *
 * 🔴 Because core CANNOT BE IMPORTED BY A TEST. It resolves `DEMO_PASSWORD` in an IIFE at module
 * scope and throws when it is unset, so this spec's first version failed during COLLECTION with
 * «DEMO_PASSWORD is not set» and ran no tests at all. ⛔ Setting one in a test is the one thing
 * forbidden around that variable — `ensureActor` re-hashes every demo password on every run. ⟶ The
 * pure layer moved out from behind the credential check; core re-exports it, so no caller changed.
 *
 * `apps/api/vitest.config.ts` includes `scripts/**\/*.spec.ts`, so this needs no new wiring and CI
 * already runs it. ⛔ And the `.spec.ts` suffix is what keeps the SEEDERS out of that same glob —
 * every script there is `*.script.ts` and ends in a `test()` making hundreds of real HTTP calls
 * against `.env`.
 */

/*
 * Every plausible loss age, not a sample. `maybeClaimPolicy` draws `lossDaysAgo` from
 * `randomInt(1, max(1, inceptionDaysAgo - 1))` and the seeder's inceptions run 45–200 days back,
 * so 1..200 covers the real range with room over it. 1 is the degenerate case that produced the
 * defect and is therefore the one that must be in the list rather than rounded away.
 */
const LOSS_AGES = Array.from({ length: 200 }, (_, i) => i + 1);

/** Many draws per age, because the defect was a draw: one sample per age could miss it. */
const DRAWS_PER_AGE = 25;

function daysAgoOf(iso: string): number {
  // The helper formats a UTC calendar date; compare in the same unit it was built in.
  const then = Date.parse(`${iso}T00:00:00.000Z`);
  const today = new Date();
  const todayUtc = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  return Math.round((todayUtc - then) / 86_400_000);
}

describe('adjusterProgressDates', () => {
  it('never dates a survey or an investigation before the loss', () => {
    const offenders: string[] = [];
    for (const lossDaysAgo of LOSS_AGES) {
      for (let i = 0; i < DRAWS_PER_AGE; i += 1) {
        const { surveyCompletedAt, investigationCompletedAt } =
          adjusterProgressDates(lossDaysAgo);
        const survey = daysAgoOf(surveyCompletedAt);
        const investigation = daysAgoOf(investigationCompletedAt);

        // FEWER days ago is LATER. The survey must be strictly after the loss.
        if (survey >= lossDaysAgo) {
          offenders.push(
            `loss ${lossDaysAgo}d ago, survey ${survey}d ago — not after the loss`,
          );
        }
        // The investigation is at or after the survey.
        if (investigation > survey) {
          offenders.push(
            `survey ${survey}d ago, investigation ${investigation}d ago — before the survey`,
          );
        }
        // And neither is in the future.
        if (survey < 0 || investigation < 0) {
          offenders.push(
            `a date in the future: survey ${survey}d, investigation ${investigation}d`,
          );
        }
      }
    }
    expect(
      offenders.slice(0, 10),
      `${offenders.length} draw(s) put an adjuster date before the loss it belongs to. ` +
        'The ordering is loss < survey <= investigation <= today, and `randomInt` here is ' +
        'INCLUSIVE — bounding the survey at `lossDaysAgo - 1` is what makes it strict.',
    ).toEqual([]);
  });

  /*
   * NON-VACUITY, AND IT IS THE HALF THAT MATTERS HERE. Every assertion above is an inequality that
   * an all-zero function satisfies trivially: returning today for both dates would pass the
   * ordering and the no-future check for every loss age above 1. ⟶ So the dates must also be
   * SPREAD — if this function stopped varying, the seed would put every adjuster visit on the same
   * day and the test above would still be green.
   */
  it('actually varies, so the ordering above is not satisfied by a constant', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      seen.add(adjusterProgressDates(60).surveyCompletedAt);
    }
    expect(
      seen.size,
      'every draw for a 60-day-old loss returned the same survey date — the ordering assertions ' +
        'above are then satisfied by a constant and prove nothing about the real seed.',
    ).toBeGreaterThan(5);
  });

  it('a loss recorded yesterday puts both dates today, which is the only room left', () => {
    for (let i = 0; i < 50; i += 1) {
      const { surveyCompletedAt, investigationCompletedAt } =
        adjusterProgressDates(1);
      expect(daysAgoOf(surveyCompletedAt)).toBe(0);
      expect(daysAgoOf(investigationCompletedAt)).toBe(0);
    }
  });
});
