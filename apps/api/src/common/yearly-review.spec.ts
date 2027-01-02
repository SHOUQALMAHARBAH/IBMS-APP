import { describe, expect, it } from 'vitest';
import { isDueForYearlyReview } from './yearly-review';

const day = (text: string) => new Date(`${text}T00:00:00.000Z`);

describe('isDueForYearlyReview', () => {
  it.each([
    [null, '2027-03-01', true],
    ['2026-03-02', '2027-03-01', false],
    ['2026-03-01', '2027-03-01', true],
    ['2028-02-29', '2029-02-28', false],
    ['2028-02-29', '2029-03-01', true],
  ])('reviewed on %s, read on %s: %s', (reviewed, today, due) => {
    expect(
      isDueForYearlyReview(reviewed ? day(reviewed) : null, day(today)),
    ).toBe(due);
  });
});
