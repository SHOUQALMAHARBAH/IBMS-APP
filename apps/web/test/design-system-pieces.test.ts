import { describe, expect, it } from 'vitest';

import { deltaPercent, sparkPaths } from '../components/ui/KpiTile';
import { monthRange } from '../components/ui/PeriodPicker';
import { normalizeForSearch } from '../components/ui/PickList';
import { stripSteps } from '../components/ui/Pipeline';
import { sortByUrgency, type QueueRow } from '../components/ui/WorkQueue';

/**
 * THE DESIGN-SYSTEM BATCH'S ARITHMETIC — owner message 65 §2, owner decision 183 ruling 5.
 *
 * Every piece this batch added is mostly markup, and markup is what a Playwright screenshot is
 * for. What is NOT markup is the handful of pure functions the pieces lean on, and each of them
 * has at least one input where the obvious implementation is wrong:
 *
 *   * a delta against a previous period of ZERO
 *   * a sparkline over a FLAT series (a division by a zero range)
 *   * a month range in JANUARY (minus one is December of the previous YEAR)
 *   * a queue sort where two rows sit at the same fraction
 *   * a search fold over the three alef forms
 *
 * ⟶ So those five are proved here rather than only in a browser, which is the message-57 §29
 *   lesson pointed the useful way: a clause reachable only through a rendered page is a clause
 *   only a screenshot can check, and a screenshot cannot check arithmetic.
 */

describe('KpiTile — the delta chip', () => {
  it('reports a rise and a fall as a signed percentage of the previous figure', () => {
    expect(deltaPercent(120, 100)).toBeCloseTo(20);
    expect(deltaPercent(80, 100)).toBeCloseTo(-20);
  });

  it('⛔ returns null when the previous period was ZERO — every change from zero is infinite', () => {
    // The chip is not rendered at all in this case. Both «+100%» and «+∞%» would be inventions:
    // there is no percentage of nothing, and a tile that showed one would be stating a figure the
    // data does not contain.
    expect(deltaPercent(50, 0)).toBeNull();
    expect(deltaPercent(0, 0)).toBeNull();
  });

  it('⚠️ measures against the MAGNITUDE of the previous figure, so a negative base still reads correctly', () => {
    // A loss that got smaller is an improvement. Dividing by a raw negative would flip the sign
    // and paint a recovery red.
    expect(deltaPercent(-80, -100)).toBeCloseTo(20);
  });

  it('refuses a non-finite input rather than rendering NaN%', () => {
    expect(deltaPercent(Number.NaN, 100)).toBeNull();
    expect(deltaPercent(100, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('KpiTile — the sparkline', () => {
  it('draws nothing for fewer than two points, because one point is not a line', () => {
    expect(sparkPaths([])).toBeNull();
    expect(sparkPaths([5])).toBeNull();
  });

  it('spans the full box and closes the area back along the baseline', () => {
    const paths = sparkPaths([0, 10]);
    expect(paths).not.toBeNull();
    // First point at x=0, last at x=100: the line fills the width whatever the series length.
    expect(paths?.line.startsWith('M0.00')).toBe(true);
    expect(paths?.endX).toBeCloseTo(100);
    // The area is the line plus two corners and a close.
    expect(paths?.area.endsWith('L100 100 L0 100 Z')).toBe(true);
  });

  it('🔴 a FLAT series sits in the middle rather than dividing by a zero range', () => {
    // Every value equal means `max - min === 0`. Dividing by it yields NaN for every y, and an
    // SVG path full of NaN renders as nothing at all — a tile that silently loses its chart.
    const paths = sparkPaths([7, 7, 7]);
    expect(paths).not.toBeNull();
    expect(paths?.line).not.toContain('NaN');
    // 50 is the honest position for «no change»: not pinned to the top, not to the bottom.
    expect(paths?.endY).toBeCloseTo(50);
  });

  it('puts the amber end-point on the LAST value, which is the one a reader is looking for', () => {
    const rising = sparkPaths([0, 50, 100]);
    // y is inverted (0 is the top), so the highest value sits at y=0.
    expect(rising?.endY).toBeCloseTo(0);
    const falling = sparkPaths([100, 50, 0]);
    expect(falling?.endY).toBeCloseTo(100);
  });

  it('ignores a non-finite point rather than poisoning the whole path', () => {
    const paths = sparkPaths([1, Number.NaN, 3]);
    expect(paths?.line).not.toContain('NaN');
  });
});

describe('PeriodPicker — the month arithmetic', () => {
  // A FIXED `now`. ⚠️ Passing it in is what makes this testable at all: `monthRange()` defaults to
  // `new Date()`, and a test that let it read the clock would pass for eleven months a year.
  const march = new Date(2026, 2, 17);

  it('«this month» is the first to the last day of the month the reader is in', () => {
    expect(monthRange(0, march)).toEqual({ from: '2026-03-01', to: '2026-03-31' });
  });

  it('«last month» is the whole previous month, including its own last day', () => {
    expect(monthRange(-1, march)).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });

  it('🔴 JANUARY minus one is DECEMBER OF THE PREVIOUS YEAR', () => {
    // The case that breaks a hand-rolled `month - 1`: it yields month -1 of the same year.
    expect(monthRange(-1, new Date(2026, 0, 9))).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  });

  it('and a LEAP February ends on the 29th, which is not a special case here', () => {
    // `new Date(y, m + 1, 0)` is day zero of the next month — the last day of this one — so the
    // calendar supplies the answer rather than a table of month lengths.
    expect(monthRange(0, new Date(2028, 1, 3)).to).toBe('2028-02-29');
  });

  it('⛔ builds the strings from the LOCAL calendar, never from an ISO slice', () => {
    /*
     * The defect this guards: `toISOString().slice(0, 10)` is the UTC day. At 01:00 on the first
     * of the month in Amman that is still the PREVIOUS month, so «this month» would hand back
     * last month's range under a label saying «هذا الشهر».
     *
     * 🔴 AND THE CONTRAST HALF OF THIS TEST ASSUMED THE RUNNER WAS EAST OF UTC, WHICH CI IS NOT.
     *
     * It read `expect(instant.toISOString().slice(0, 10)).not.toBe('2026-06-01')` against a fixed
     * 01:00 local on the 1st. That instant's UTC day differs from its local day only east of
     * Greenwich: the authoring machine is Asia/Amman (−180) and the assertion held; a GitHub
     * runner is UTC, where the two are the same string by definition — so CI failed with
     * «expected '2026-06-01' not to be '2026-06-01'», a test about timezones broken by one.
     *
     * ⟶ The instant is now chosen FROM THE RUNNER'S OWN OFFSET so the two days differ in either
     *   hemisphere: just after local midnight on the first (east), or just before local midnight
     *   on the last (west). Both are inside June locally, so the POSITIVE assertion is one
     *   string in every zone.
     */
    const eastOfUtc = new Date(2026, 5, 1, 0, 30).getTimezoneOffset() < 0;
    const instant = eastOfUtc
      ? new Date(2026, 5, 1, 0, 30)
      : new Date(2026, 5, 30, 23, 30);

    // The real claim, and it holds in every zone: the local calendar says June either way.
    expect(monthRange(0, instant).from).toBe('2026-06-01');
    expect(monthRange(0, instant).to).toBe('2026-06-30');

    const utcDay = instant.toISOString().slice(0, 10);
    if (instant.getTimezoneOffset() === 0) {
      /*
       * ⚠️ REPORTED, NOT SKIPPED. In UTC itself the ISO slice and the local calendar agree by
       * definition, so there is no contrast to draw and the wrong implementation would pass this
       * file — which is worth saying out loud rather than hiding behind a green line. The two
       * assertions above still run, and `check:date-formatting` is what forbids the slice by
       * source inspection, in every zone.
       */
      /* ⚠️ NO `eslint-disable` HERE — `no-console` is not enabled for test
       * files in this workspace, so the directive was an UNUSED one and eslint reported it as a
       * warning, taking the recorded baseline 8 → 9. Removed rather than kept: a disable for a
       * rule that is not on is noise that hides the one that is. */
      console.warn(
        '[design-system-pieces] this runner is UTC, where the UTC day and the local day are the ' +
          'same string — the contrast assertion below cannot be drawn here. The positive ' +
          'assertions above ran; the source-level ban is `check:date-formatting`.',
      );
      // What «they agree» means, asserted rather than asserted-of-a-guessed-date: the UTC day
      // equals this instant's own LOCAL day, built from local fields.
      const localDay = `${instant.getFullYear()}-${String(instant.getMonth() + 1).padStart(2, '0')}-${String(instant.getDate()).padStart(2, '0')}`;
      expect(utcDay).toBe(localDay);
      return;
    }
    // The same instant's UTC day, for contrast — this is the value the wrong implementation uses.
    expect(utcDay).not.toBe('2026-06-01');
    expect(utcDay.slice(0, 7)).not.toBe('2026-06');
  });

  it('pads single-digit months and days, so the strings sort', () => {
    expect(monthRange(0, new Date(2026, 0, 5))).toEqual({ from: '2026-01-01', to: '2026-01-31' });
  });
});

describe('WorkQueue — the ordering', () => {
  const row = (id: string, elapsed?: number, limit?: number): QueueRow => ({
    id,
    what: 'w',
    about: 'a',
    href: `/x/${id}`,
    elapsed,
    limit,
  });

  it('puts the row nearest its limit first', () => {
    const sorted = sortByUrgency([row('a', 2, 10), row('b', 9, 10), row('c', 5, 10)]);
    expect(sorted.map((r) => r.id)).toEqual(['b', 'c', 'a']);
  });

  it('compares FRACTIONS rather than elapsed days — a 9-of-10 beats a 20-of-100', () => {
    const sorted = sortByUrgency([row('slow', 20, 100), row('urgent', 9, 10)]);
    expect(sorted.map((r) => r.id)).toEqual(['urgent', 'slow']);
  });

  it('⛔ a row with NO limit sorts last rather than first', () => {
    // A missing limit is «no threshold», not «zero days left». Treating an absent denominator as
    // urgent would put every unbounded draft at the top of a queue meant for things running out
    // of time.
    const sorted = sortByUrgency([row('nolimit'), row('some', 1, 10)]);
    expect(sorted.map((r) => r.id)).toEqual(['some', 'nolimit']);
  });

  it('⚠️ breaks a tie on the id, so the list cannot reorder itself between renders', () => {
    // Two rows at the same fraction with no tie-break is the under-specified-selection defect
    // this repository has already paid for in a paginated query: the order is whatever the sort
    // happened to produce, and it can differ on the next render.
    const once = sortByUrgency([row('z', 5, 10), row('a', 5, 10)]);
    const twice = sortByUrgency([row('a', 5, 10), row('z', 5, 10)]);
    expect(once.map((r) => r.id)).toEqual(['a', 'z']);
    expect(twice.map((r) => r.id)).toEqual(['a', 'z']);
  });

  it('⛔ does not mutate the array it was given', () => {
    // `Array.prototype.sort` sorts in place. A caller holding the server's own ordering would
    // find it rearranged under them.
    const input = [row('a', 1, 10), row('b', 9, 10)];
    sortByUrgency(input);
    expect(input.map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('treats a limit of zero as no limit rather than dividing by it', () => {
    const sorted = sortByUrgency([row('zero', 3, 0), row('real', 1, 10)]);
    expect(sorted.map((r) => r.id)).toEqual(['real', 'zero']);
  });
});

describe('PickList — the search fold', () => {
  it('folds all three written alef forms together', () => {
    // A typist entering «احمد» must find «أحمد», and vice versa. This is the commonest class of
    // Arabic data-entry difference there is.
    const target = normalizeForSearch('أحمد');
    expect(normalizeForSearch('احمد')).toBe(target);
    expect(normalizeForSearch('إحمد')).toBe(target);
    expect(normalizeForSearch('آحمد')).toBe(target);
  });

  it('folds ة to ه and ى to ي', () => {
    expect(normalizeForSearch('مكة')).toBe(normalizeForSearch('مكه'));
    expect(normalizeForSearch('مصطفى')).toBe(normalizeForSearch('مصطفي'));
  });

  it('strips harakat and tatweel, so a vocalised label still matches a plain query', () => {
    expect(normalizeForSearch('مُحَمَّد')).toBe(normalizeForSearch('محمد'));
    expect(normalizeForSearch('عـــمّان')).toBe(normalizeForSearch('عمان'));
  });

  it('lowercases, so the English half of a bilingual label is case-insensitive', () => {
    expect(normalizeForSearch('Amman')).toBe(normalizeForSearch('AMMAN'));
  });

  it('⛔ AND IT IS NOT AN IDENTITY FUNCTION — it folds MORE than the company matcher does', () => {
    /*
     * ⚠️ THE DIFFERENCE IS DELIBERATE AND IT IS THE POINT OF THE COMMENT IN `PickList.tsx`.
     *
     * Decision 167/3's company matcher pointedly does NOT fold ى → ي, and it is right not to:
     * there, a fold decides whether two rows are the SAME LEGAL PERSON, and over-folding merges
     * two companies. Here the same fold decides whether a row stays visible while somebody
     * types, and showing one row too many costs nothing.
     *
     * This test exists so that nobody "harmonises" the two functions later: two different folds
     * with two different consequences is the correct state, and it must look deliberate.
     */
    expect(normalizeForSearch('مصطفى')).toBe('مصطفي');
    expect(normalizeForSearch('مصطفى')).not.toBe('مصطفى');
  });

  it('trims, so a trailing space from a paste does not empty the result list', () => {
    expect(normalizeForSearch('  عمان  ')).toBe('عمان');
  });
});

/*
 * «المسار» — owner decision 166 ruling 7's ONE piece (owner message 66 §2).
 *
 * The markup is Playwright's. What is NOT markup is how a stage's SELECTION becomes a `Stepper`
 * state and how each stage's click is bound, and both have an input where the obvious
 * implementation is wrong: a stage bar has no «done», and a handler built in a loop is the
 * oldest closure bug there is.
 */
describe('Pipeline — the stage strip', () => {
  const STAGES = [
    { key: 'ALL_OPEN', label: 'all-open', count: 30 },
    { key: 'NEW', label: 'new', count: 14 },
    { key: 'CONTACTED', label: 'contacted', count: 10 },
    { key: 'CONVERTED', label: 'converted', count: 40, terminal: true },
  ] as const;

  it('makes the SELECTED stage current and every other one todo', () => {
    const steps = stripSteps(STAGES, 'CONTACTED', () => {});
    expect(steps.map((s) => s.state)).toEqual(['todo', 'todo', 'current', 'todo']);
  });

  it('⛔ never marks a stage `done`, whichever one is selected', () => {
    // A journey bar's `done` means «this has happened to this record». A stage bar is over a
    // LIST, so painting the earlier stages done would assert that the office's whole book had
    // walked past them — which is false of every row sitting in an earlier stage right now.
    for (const stage of STAGES) {
      const steps = stripSteps(STAGES, stage.key, () => {});
      expect(steps.some((s) => s.state === 'done')).toBe(false);
    }
  });

  it('carries the SERVER count onto each step', () => {
    // ⛔ Never `rows.length`: that is one page of 25, so a stage holding 40 would read 25.
    expect(stripSteps(STAGES, 'ALL_OPEN', () => {}).map((s) => s.count)).toEqual([30, 14, 10, 40]);
  });

  it('binds each stage to ITS OWN key, not to the last one in the loop', () => {
    const picked: string[] = [];
    const steps = stripSteps(STAGES, 'ALL_OPEN', (key) => picked.push(key));
    for (const step of steps) step.onSelect?.();
    expect(picked).toEqual(['ALL_OPEN', 'NEW', 'CONTACTED', 'CONVERTED']);
  });

  it('gives every stage a test hook naming the stage rather than its position', () => {
    // A position-keyed hook silently re-points the moment a stage is inserted, which is how a
    // green spec ends up asserting a different stage than the one it names.
    expect(stripSteps(STAGES, 'NEW', () => {}).map((s) => s.testId)).toEqual([
      'pipeline-stage-ALL_OPEN',
      'pipeline-stage-NEW',
      'pipeline-stage-CONTACTED',
      'pipeline-stage-CONVERTED',
    ]);
  });
});
