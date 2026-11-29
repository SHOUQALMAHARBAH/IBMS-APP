import { IsOptional, validateSync } from 'class-validator';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HISTORICAL_INSTANT_FUTURE_SKEW_MS,
  parseHistoricalInstant,
} from './historical-instant.util';
import { IsCalendarDate } from './is-calendar-date.validator';
import { IsNotFutureDate } from './is-not-future-date.validator';
import { fieldFailures } from './validation-failures';

/*
 * A PAST-EVENT DATE CANNOT BE IN THE FUTURE — OWNER DECISION 172 §2 item 4, sentence #20.
 *
 * ⚠️ THE CLOCK IS FROZEN FOR EVERY ASSERTION. A test that built "tomorrow" from the real clock
 * would pass on 364 days a year and fail on the one where the arithmetic crossed a month or a year
 * boundary — and it would be unreproducible when it did. `vi.setSystemTime` makes "today" a fact of
 * the test rather than of the day it runs.
 *
 * ## AND THE CENTRAL CLAIM IS AGREEMENT WITH `parseHistoricalInstant`, NOT A BOUND OF ITS OWN
 *
 * The service runs AFTER the DTO. A DTO more lenient than the service does not soften the refusal —
 * it moves it to a 422 whose English prose carries no rule code, which is the one thing this
 * decision removes. So the sharpest tests here are the ones that run BOTH and require them to
 * agree, which is what caught a first version of this rule that used day numbers and a day of slack.
 */

class Loss {
  @IsNotFutureDate()
  lossDate!: string;

  @IsOptional()
  @IsCalendarDate()
  @IsNotFutureDate()
  surveyDate?: string;
}

function refuses(value: string): boolean {
  const instance = new Loss();
  instance.lossDate = value;
  return validateSync(instance).length > 0;
}

/** Does the SERVICE refuse it? Expressed as a boolean so the two can be compared directly. */
function serviceRefuses(value: string): boolean {
  try {
    parseHistoricalInstant(value, 'lossDate');
    return false;
  } catch {
    return true;
  }
}

describe('the DTO rule and the service agree, which is the point of it', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('🔴 AGREES WITH `parseHistoricalInstant` ON EVERY VALUE EITHER OF THEM JUDGES', () => {
    /*
     * The assertion that matters. A first version of this rule compared UTC DAY NUMBERS with a day
     * of slack, so '2026-11-30' passed the DTO and then the service refused it — a 422 in English on
     * an Arabic screen, which is the defect, arrived at by a rule written to prevent it.
     */
    const values = [
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2027-06-01',
      '1986-01-22',
      '2026-11-29T23:59:59.000Z',
      '2026-11-29T11:59:00.000Z',
      '2026-11-30T00:00:00.000Z',
    ];
    for (const value of values) {
      expect(
        refuses(value),
        `the DTO and the service disagree about ${value}`,
      ).toBe(serviceRefuses(value));
    }
  });

  it("shares the service's tolerance constant rather than restating a number", () => {
    // Inside the skew window: both admit it. One millisecond past: both refuse.
    const inside = new Date(
      Date.now() + HISTORICAL_INSTANT_FUTURE_SKEW_MS - 1,
    ).toISOString();
    const outside = new Date(
      Date.now() + HISTORICAL_INSTANT_FUTURE_SKEW_MS + 1,
    ).toISOString();

    expect(refuses(inside)).toBe(false);
    expect(serviceRefuses(inside)).toBe(false);
    expect(refuses(outside)).toBe(true);
    expect(serviceRefuses(outside)).toBe(true);
  });
});

describe('what it refuses and what it leaves alone', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-29T12:00:00.000Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('refuses tomorrow and anything beyond', () => {
    expect(refuses('2026-11-30')).toBe(true);
    expect(refuses('2027-06-01')).toBe(true);
  });

  it('⛔ ADMITS TODAY — a date-only value is UTC midnight, which is always already past', () => {
    /*
     * A whole-day field carries no time, so a loss reported at 09:00 for a loss that happened at
     * 14:00 the same day is not a future loss. Refusing today would make the rule unusable on the
     * day of the event, which is the day most claims are notified.
     */
    expect(refuses('2026-11-29')).toBe(false);
  });

  it('admits yesterday and the distant past', () => {
    expect(refuses('2026-11-28')).toBe(false);
    expect(refuses('1986-01-22')).toBe(false);
  });

  it("⛔ DOES NOT REFUSE A MALFORMED VALUE — that is the shape rule's sentence, not this one", () => {
    /*
     * Her #19 («أدخل تاريخاً صحيحاً») and #20 («سجلّ لما وقع فعلاً») are different sentences and send
     * a reader to different places. One wrong entry must not produce two complaints, so this rule
     * passes anything it cannot parse and the shape rule refuses it.
     */
    for (const value of ['yesterday', '', 'not-a-date', '2026-13-01']) {
      expect(refuses(value), `${value} should be left to the shape rule`).toBe(
        false,
      );
    }

    // And proven in the pair: a malformed OPTIONAL value fails on the shape rule ALONE.
    const instance = new Loss();
    instance.lossDate = '2026-11-28';
    instance.surveyDate = '2026-02-30';
    const rules = fieldFailures(validateSync(instance)).map((f) => f.rule);
    expect(rules).toEqual(['isCalendarDate']);
  });

  it('⛔ AND A NON-STRING IS NOT ITS BUSINESS EITHER', () => {
    const instance = new Loss();
    instance.lossDate = 7 as unknown as string;
    const rules = fieldFailures(validateSync(instance)).map((f) => f.rule);
    expect(rules).not.toContain('isNotFutureDate');
  });

  it('reaches the wire as the rule `isNotFutureDate`, which the web map keys on', () => {
    const instance = new Loss();
    instance.lossDate = '2026-12-01';
    expect(fieldFailures(validateSync(instance))).toEqual([
      { field: 'lossDate', rule: 'isNotFutureDate', params: undefined },
    ]);
  });

  it('is not thrown off by a month, year or leap-day boundary', () => {
    vi.setSystemTime(new Date('2026-12-31T12:00:00.000Z'));
    expect(refuses('2026-12-31')).toBe(false);
    expect(refuses('2027-01-01')).toBe(true);

    vi.setSystemTime(new Date('2028-02-29T12:00:00.000Z'));
    expect(refuses('2028-02-29')).toBe(false);
    expect(refuses('2028-03-01')).toBe(true);
  });
});

describe('⚠️ the pre-existing edge this rule inherits rather than introduces', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('REFUSES AN AMMAN READER THEIR OWN TODAY IN THE LAST THREE HOURS OF THE UTC DAY', () => {
    /*
     * Amman is UTC+3, so at 2026-11-29T22:00Z it is already the 30th there — and '2026-11-30'
     * parses to UTC midnight on the 30th, which is two hours in the future. So the date the reader
     * sees on their own wall calendar is refused.
     *
     * ⛔ PINNED RATHER THAN FIXED, AND THE REASON IS THAT IT IS NOT THIS RULE'S EDGE.
     * `parseHistoricalInstant` has behaved exactly this way for all 17 of its fields since Part C,
     * and making THIS rule more lenient would re-open the seam the suite above closes: the value
     * would pass the DTO and be refused by the service, in English.
     *
     * ⟶ Fixing it means giving the office's own timezone to `parseHistoricalInstant`, which changes
     * a shipped refusal across 17 fields and is a decision rather than an error-wording change. The
     * mitigation that DOES ship here is the client's `max=today`, built from the BROWSER's local
     * day — so the picker greys out the right days and a reader does not reach this at all.
     */
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-29T22:00:00.000Z'));

    expect(refuses('2026-11-30')).toBe(true);
    // And the service does exactly the same thing, which is the evidence that it is inherited.
    expect(serviceRefuses('2026-11-30')).toBe(true);
  });
});
