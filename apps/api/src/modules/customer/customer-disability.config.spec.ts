import { describe, expect, it } from 'vitest';
import {
  DISABILITY_TYPES,
  openedPayload,
  reportRequest,
  type DisabilityDuration,
  type DisabilityPayload,
} from './customer-disability.config';

const NEITHER = { seen: false, stored: false };
const SEEN = { seen: true, stored: false };
const STORED = { seen: false, stored: true };

const all = (duration: DisabilityDuration): DisabilityPayload => ({
  answer: 'RECORDED',
  kinds: DISABILITY_TYPES.map((kind) => ({ kind, duration })),
});

describe('when a medical report is asked for (decision 213 ruling 3)', () => {
  it('is not asked for while the customer was never asked, or has no disability', () => {
    for (const answer of ['NOT_ASKED', 'NONE'] as const)
      for (const report of [NEITHER, SEEN, STORED])
        expect(reportRequest({ answer, kinds: [] }, report)).toBe('NONE');
  });

  it('is asked for once, then never again when permanent, and may be when one kind is temporary', () => {
    expect(DISABILITY_TYPES).toHaveLength(6);
    const permanent = all('PERMANENT');
    const mixed: DisabilityPayload = {
      ...permanent,
      kinds: [
        ...permanent.kinds.slice(1),
        { kind: 'MOBILITY', duration: 'TEMPORARY' },
      ],
    };
    for (const payload of [permanent, mixed, all('TEMPORARY')])
      expect(reportRequest(payload, NEITHER)).toBe('ASK');
    for (const report of [SEEN, STORED]) {
      expect(reportRequest(permanent, report)).toBe('NOT_AGAIN');
      expect(reportRequest(mixed, report)).toBe('MAY_ASK_AGAIN');
      expect(reportRequest(all('TEMPORARY'), report)).toBe('MAY_ASK_AGAIN');
    }
  });
});

describe('rows sealed before each kind had its own duration (owner decision 236)', () => {
  it('keep the duration they have, for each of their kinds', () => {
    expect(openedPayload({ answer: 'VISUAL', duration: 'PERMANENT' })).toEqual({
      answer: 'RECORDED',
      kinds: [{ kind: 'VISUAL', duration: 'PERMANENT' }],
    });
    expect(
      openedPayload({
        answer: 'RECORDED',
        kinds: ['VISUAL', 'HEARING'],
        duration: 'PERMANENT',
      }),
    ).toEqual({
      answer: 'RECORDED',
      kinds: [
        { kind: 'VISUAL', duration: 'PERMANENT' },
        { kind: 'HEARING', duration: 'PERMANENT' },
      ],
    });
    expect(openedPayload({ answer: 'NONE', duration: null })).toEqual({
      answer: 'NONE',
      kinds: [],
    });
  });
});
