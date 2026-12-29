import { describe, expect, it } from 'vitest';
import {
  isRenewalWorkNarrowed,
  rateFigureHref,
  rateGroupFilter,
  readRenewalWorkAddress,
  renewalWorkHref,
} from './renewal-work-address';

const INSURER = '11111111-1111-4111-8111-111111111111';
const LINE = '22222222-2222-4222-8222-222222222222';
const PERSON = '33333333-3333-4333-8333-333333333333';

const read = (query: string) => {
  const params = new URLSearchParams(query);
  return readRenewalWorkAddress((key) => params.get(key));
};

describe('the address of the renewal work list', () => {
  it('an empty address is the whole open list', () => {
    expect(read('')).toEqual({ view: 'open' });
    expect(isRenewalWorkNarrowed(read(''))).toBe(false);
    expect(renewalWorkHref({ view: 'open' })).toBe('/renewal-cases');
  });

  it('what is written is what is read back, word for word', () => {
    const address = {
      view: 'ended' as const,
      year: 2026,
      outcome: 'LOST' as const,
      insurerId: INSURER,
    };
    const href = renewalWorkHref(address);
    expect(href).toBe(
      `/renewal-cases?view=ended&year=2026&outcome=LOST&insurerId=${INSURER}`,
    );
    expect(read(href.split('?')[1] ?? '')).toEqual(address);
    expect(isRenewalWorkNarrowed(address)).toBe(true);
  });

  it('the year and the outcome belong to ended renewals: the open list drops them', () => {
    expect(read('year=2026&outcome=LOST')).toEqual({ view: 'open' });
    expect(read('view=open&year=2026')).toEqual({ view: 'open' });
    expect(
      renewalWorkHref({ view: 'open', year: 2026, outcome: 'LOST' }),
    ).toBe('/renewal-cases');
  });

  it('a value the api would refuse is left out, on each side of its boundary', () => {
    expect(read('view=ended&year=1999').year).toBeUndefined();
    expect(read('view=ended&year=2000').year).toBe(2000);
    expect(read('view=ended&year=2200').year).toBe(2200);
    expect(read('view=ended&year=2201').year).toBeUndefined();
    expect(read('view=ended&year=20x6').year).toBeUndefined();
    expect(read('view=ended&outcome=RENEWED').outcome).toBeUndefined();
    expect(read('view=ended&outcome=NONE').outcome).toBe('NONE');
    expect(read('insurerId=ins-1').insurerId).toBeUndefined();
    expect(read(`insurerId=${INSURER}`).insurerId).toBe(INSURER);
    expect(read('view=sideways').view).toBe('open');
  });

  it('a group of the rate is named by the filter the list takes', () => {
    expect(rateGroupFilter('insurer', INSURER)).toEqual({ insurerId: INSURER });
    expect(rateGroupFilter('employee', PERSON)).toEqual({
      responsibleUserId: PERSON,
    });
    expect(rateGroupFilter('line', `office:${LINE}`)).toEqual({
      officeInsuranceLineId: LINE,
    });
    expect(rateGroupFilter('line', `std:${LINE}`)).toEqual({
      insuranceLineId: LINE,
    });
  });

  it('a group the list cannot name has no link, never a wider one', () => {
    expect(rateGroupFilter('employee', 'NONE')).toBeNull();
    expect(rateGroupFilter('line', 'NONE')).toBeNull();
    expect(rateGroupFilter('line', LINE)).toBeNull();
    expect(
      rateFigureHref(2026, 'LOST', { by: 'employee', key: 'NONE' }),
    ).toBeNull();
  });

  it('a figure opens exactly the year, the outcome and the group it counts', () => {
    expect(rateFigureHref(2026, 'NOT_WANTED')).toBe(
      '/renewal-cases?view=ended&year=2026&outcome=NOT_WANTED',
    );
    expect(rateFigureHref(2025, 'NONE', { by: 'insurer', key: INSURER })).toBe(
      `/renewal-cases?view=ended&year=2025&outcome=NONE&insurerId=${INSURER}`,
    );
    expect(
      rateFigureHref(2026, 'RENEWED_SAME_INSURER', {
        by: 'line',
        key: `office:${LINE}`,
      }),
    ).toBe(
      `/renewal-cases?view=ended&year=2026&outcome=RENEWED_SAME_INSURER&officeInsuranceLineId=${LINE}`,
    );
    expect(
      rateFigureHref(2026, 'RENEWED_OTHER_INSURER', {
        by: 'employee',
        key: PERSON,
      }),
    ).toBe(
      `/renewal-cases?view=ended&year=2026&outcome=RENEWED_OTHER_INSURER&responsibleUserId=${PERSON}`,
    );
  });
});
