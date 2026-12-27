import { describe, expect, it } from 'vitest';
import { addMonthsUtc, listAgeFindings } from './screening-list-age.config';

const limits = { daysAutomatic: 7, monthsNational: 6 };
const now = new Date('2026-12-28T10:00:00Z');
const at = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe('MODULE 15 item 5 — how old a list was when a screening used it', () => {
  it('says all three lists, in a fixed order, and NOT_LOADED for a list with no generation', () => {
    const findings = listAgeFindings([], limits, now);
    expect(findings.map((f) => [f.source, f.state])).toEqual([
      ['OFAC_SDN', 'NOT_LOADED'],
      ['UN_CONSOLIDATED', 'NOT_LOADED'],
      ['JO_NATIONAL', 'NOT_LOADED'],
    ]);
  });

  it('an automatic list is within on day 7 and older on day 8', () => {
    const on = (publishedAt: string) =>
      listAgeFindings(
        [
          {
            source: 'OFAC_SDN',
            version: 'v',
            publishedAt: at(publishedAt),
            issuedOn: null,
          },
        ],
        limits,
        now,
      )[0];
    expect(on('2026-12-21')).toMatchObject({ ageDays: 7, state: 'WITHIN' });
    expect(on('2026-12-20')).toMatchObject({ ageDays: 8, state: 'OLDER' });
  });

  it('the national list is measured from its ISSUE date in months, not from its import', () => {
    const on = (issuedOn: string) =>
      listAgeFindings(
        [
          {
            source: 'JO_NATIONAL',
            version: 'n',
            publishedAt: now,
            issuedOn: at(issuedOn),
          },
        ],
        limits,
        now,
      )[2];
    expect(on('2026-06-28')).toMatchObject({
      asOf: '2026-06-28',
      state: 'WITHIN',
    });
    expect(on('2026-06-27')).toMatchObject({ state: 'OLDER' });
    expect(on('2026-06-27').limit).toEqual({ unit: 'MONTHS', value: 6 });
  });

  it('a month that is shorter clamps to its last day', () => {
    expect(addMonthsUtc(at('2026-08-31'), 6).toISOString().slice(0, 10)).toBe(
      '2027-02-28',
    );
  });
});
