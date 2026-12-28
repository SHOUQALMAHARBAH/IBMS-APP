import { describe, expect, it } from 'vitest';
import type { MandateEventKind } from '@ibms/db';
import {
  DEFAULT_MANDATE_TEXT,
  mandateGap,
  mandateState,
  type StandingMandate,
} from './mandate.config';

const NOW = new Date('2026-06-15T09:00:00.000Z');
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const MOTOR = { insuranceLineId: 'motor', officeInsuranceLineId: null };
const FIRE = { insuranceLineId: 'fire', officeInsuranceLineId: null };

function mandate(
  events: MandateEventKind[],
  over: Partial<StandingMandate> = {},
): StandingMandate {
  return {
    kind: 'GENERAL',
    opportunityId: null,
    startsOn: day('2026-06-01'),
    endsOn: null,
    createdAt: day('2026-06-01'),
    lines: [MOTOR],
    events: events.map((kind) => ({ kind })),
    ...over,
  };
}

const gap = (
  mandates: StandingMandate[],
  over: Partial<Parameters<typeof mandateGap>[0]> = {},
) =>
  mandateGap({
    mandates,
    line: MOTOR,
    opportunityId: null,
    collection: false,
    withdrawnOnly: false,
    now: NOW,
    ...over,
  });

describe('a mandate’s state is computed from what happened to it', () => {
  it.each<[MandateEventKind[], string]>([
    [[], 'AWAITING_CUSTOMER'],
    [['DECLINED_BY_CUSTOMER'], 'DECLINED'],
    [['REQUEST_CANCELLED'], 'CANCELLED'],
    [['CONFIRMED_BY_CUSTOMER'], 'IN_FORCE'],
    [['CONFIRMED_BY_SIGNED_PAPER'], 'IN_FORCE'],
    [['CONFIRMED_BY_CUSTOMER', 'REPLACED'], 'REPLACED'],
    [['CONFIRMED_BY_CUSTOMER', 'WITHDRAWAL_RECORDED'], 'WITHDRAWN'],
    [['CONFIRMED_BY_CUSTOMER', 'WITHDRAWN_BY_CUSTOMER'], 'WITHDRAWN'],
  ])('%j is %s', (events, state) => {
    expect(mandateState(mandate(events), NOW)).toBe(state);
  });

  it('is in force on its first day and on its last, and not the day after', () => {
    const at = (endsOn: string, startsOn = '2026-06-01') =>
      mandateState(
        mandate(['CONFIRMED_BY_CUSTOMER'], {
          startsOn: day(startsOn),
          endsOn: day(endsOn),
        }),
        NOW,
      );
    expect(at('2026-06-15')).toBe('IN_FORCE');
    expect(at('2026-06-14')).toBe('ENDED');
    expect(at('2026-12-31', '2026-06-15')).toBe('IN_FORCE');
    expect(at('2026-12-31', '2026-06-16')).toBe('NOT_STARTED');
  });

  it('counts the day in Amman, not in UTC', () => {
    // 22:30 UTC on the 15th is already the 16th in Amman.
    expect(
      mandateState(
        mandate(['CONFIRMED_BY_CUSTOMER'], { endsOn: day('2026-06-15') }),
        new Date('2026-06-15T22:30:00.000Z'),
      ),
    ).toBe('ENDED');
  });
});

describe('what an act is warned about', () => {
  const confirmed: MandateEventKind[] = ['CONFIRMED_BY_CUSTOMER'];

  it('nothing at all when a mandate in force covers the line', () => {
    expect(gap([mandate(confirmed)])).toBeNull();
  });

  it('a line the mandate does not name', () => {
    expect(gap([mandate(confirmed)], { line: FIRE })).toBe('LINE_NOT_COVERED');
  });

  it('a customer who never gave one', () => {
    expect(gap([])).toBe('NEVER_GIVEN');
  });

  it('a mandate for one request answers for that request alone', () => {
    const one = mandate(confirmed, {
      kind: 'ONE_REQUEST',
      opportunityId: 'opp-1',
    });
    expect(gap([one], { opportunityId: 'opp-1' })).toBeNull();
    expect(gap([one], { opportunityId: 'opp-2' })).toBe('NEVER_GIVEN');
  });

  it('a claims-collection mandate never answers for a request, nor the reverse', () => {
    const collection = mandate(confirmed, { kind: 'CLAIMS_COLLECTION' });
    expect(gap([collection])).toBe('NEVER_GIVEN');
    expect(gap([collection], { collection: true })).toBeNull();
    expect(gap([mandate(confirmed)], { collection: true })).toBe('NEVER_GIVEN');
  });

  it('work on an existing file is warned about a withdrawal, and about nothing else', () => {
    const work = { withdrawnOnly: true };
    expect(gap([], work)).toBeNull();
    expect(
      gap([mandate(confirmed, { endsOn: day('2026-06-10') })], work),
    ).toBeNull();
    const withdrawn = mandate([...confirmed, 'WITHDRAWAL_RECORDED']);
    expect(gap([withdrawn], work)).toBe('WITHDRAWN');
    // A new request that the customer has not answered does not hide the withdrawal…
    const asked = mandate([], { createdAt: day('2026-06-10') });
    expect(gap([withdrawn, asked], work)).toBe('WITHDRAWN');
    // …and a new mandate in force ends the warning.
    expect(gap([withdrawn, mandate(confirmed)], work)).toBeNull();
  });
});

describe('the default texts', () => {
  it('never call a mandate exclusive', () => {
    for (const body of Object.values(DEFAULT_MANDATE_TEXT)) {
      expect(body).not.toMatch(/حصر|وحيد/);
      expect(body).toContain('أسحب هذا التفويض في أي وقت، بلا شرط وبلا مقابل');
    }
  });
});
