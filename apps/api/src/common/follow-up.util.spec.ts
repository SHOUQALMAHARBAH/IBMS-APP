import { describe, expect, it } from 'vitest';
import { isFollowUpDue } from './follow-up.util';

/*
 * 🔴 THE CALENDAR IS A PARAMETER NOW — owner decision 200, message 73 row 13.
 *
 * This file's claims are UNCHANGED: the same Thursday, the same two-day window, the same four
 * malformed thresholds. What changed is that the Friday+Saturday week is stated BY THE TEST
 * instead of being a constant inside the function — which is the whole point of the change, and
 * is why the figures below still hold.
 */
const JORDAN = { weekendDays: [5, 6], holidays: new Set<string>() };

/*
 * ⚠️ AND A SECOND WEEK, WHICH IS WHAT MAKES THIS A TEST OF THE CHANGE RATHER THAN OF THE OLD
 * BEHAVIOUR WITH AN EXTRA ARGUMENT. An office resting Sunday+Monday counts the SAME two days
 * differently, and the assertion at the bottom is that the answer really moves.
 */
const SUNDAY_MONDAY = { weekendDays: [0, 1], holidays: new Set<string>() };

// Thu 1 Jan 2026 — Jordan weekend is Fri/Sat, so + 2 business days is Mon 5 Jan.
const STARTED_THURSDAY = new Date('2026-01-01T09:00:00.000Z');

describe('isFollowUpDue (shared: RFQ #11/#12 + Claim #27, JORDAN)', () => {
  it('is not due mid-window (Fri/Sat do not count)', () => {
    expect(
      isFollowUpDue(
        STARTED_THURSDAY,
        2,
        new Date('2026-01-02T09:00:00Z'),
        JORDAN,
      ),
    ).toBe(false);
    expect(
      isFollowUpDue(
        STARTED_THURSDAY,
        2,
        new Date('2026-01-04T12:00:00Z'),
        JORDAN,
      ),
    ).toBe(false);
  });

  it('is due once the whole business-day window has elapsed', () => {
    expect(
      isFollowUpDue(
        STARTED_THURSDAY,
        2,
        new Date('2026-01-05T09:00:00Z'),
        JORDAN,
      ),
    ).toBe(true);
    expect(
      isFollowUpDue(
        STARTED_THURSDAY,
        2,
        new Date('2026-01-06T09:00:00Z'),
        JORDAN,
      ),
    ).toBe(true);
  });

  it('a non-positive / malformed threshold never fires', () => {
    const now = new Date('2026-02-01T00:00:00Z');
    expect(isFollowUpDue(STARTED_THURSDAY, 0, now, JORDAN)).toBe(false);
    expect(isFollowUpDue(STARTED_THURSDAY, -3, now, JORDAN)).toBe(false);
    expect(isFollowUpDue(STARTED_THURSDAY, Number.NaN, now, JORDAN)).toBe(
      false,
    );
    expect(
      isFollowUpDue(STARTED_THURSDAY, Number.POSITIVE_INFINITY, now, JORDAN),
    ).toBe(false);
  });

  /*
   * 🔴 THE SAME WINDOW ON TWO WEEKS GIVES TWO ANSWERS — decision 200's whole content, in one
   * assertion. On Jordan's Fri+Sat week, Thursday + 2 working days is Monday 5 January. On a
   * Sun+Mon week it is Friday 2 January: the two rest days fall on different sides of the window.
   *
   * ⛔ WITHOUT THIS THE FILE WOULD PASS AGAINST THE OLD FUNCTION with an argument it ignored,
   * which is the shape this repository has recorded repeatedly: a parameter nothing reads.
   */
  it('counts the SAME window differently on a different week', () => {
    /*
     * ⚠️ WORKED OUT RATHER THAN GUESSED, and the first version of this test had it wrong — which
     * is the point of writing the days down:
     *
     *   Jordan (rests Fri+Sat): Thu 1 Jan → Sun 4 (one) → Mon 5 (two). Due MONDAY.
     *   Sun+Mon             : Thu 1 Jan → Fri 2 (one) → Sat 3 (two). Due SATURDAY.
     *
     * So Saturday noon is the instant that separates them.
     */
    const saturday = new Date('2026-01-03T12:00:00Z');
    expect(isFollowUpDue(STARTED_THURSDAY, 2, saturday, JORDAN)).toBe(false);
    expect(isFollowUpDue(STARTED_THURSDAY, 2, saturday, SUNDAY_MONDAY)).toBe(
      true,
    );
  });

  /*
   * AND A HOLIDAY PUSHES IT OUT. ⚠️ Monday 5 January is the due date on Jordan's week; declaring
   * it a holiday moves the deadline to Tuesday, so a sweep running on Monday must not fire.
   */
  it('a holiday in the window pushes the deadline out', () => {
    const monday = new Date('2026-01-05T12:00:00Z');
    expect(isFollowUpDue(STARTED_THURSDAY, 2, monday, JORDAN)).toBe(true);
    expect(
      isFollowUpDue(STARTED_THURSDAY, 2, monday, {
        weekendDays: [5, 6],
        holidays: new Set(['2026-01-05']),
      }),
    ).toBe(false);
  });
});
