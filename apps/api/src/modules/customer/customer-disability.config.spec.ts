import { describe, expect, it } from 'vitest';
import {
  DISABILITY_TYPES,
  openedPayload,
  reportRequest,
  type DisabilityPayload,
} from './customer-disability.config';

const NEITHER = { seen: false, stored: false };
const SEEN = { seen: true, stored: false };
const STORED = { seen: false, stored: true };

describe('when a medical report is asked for (decision 213 ruling 3)', () => {
  it('is not asked for while the customer was never asked, or has no disability', () => {
    for (const answer of ['NOT_ASKED', 'NONE'] as const)
      for (const report of [NEITHER, SEEN, STORED])
        expect(
          reportRequest({ answer, kinds: [], duration: null }, report),
        ).toBe('NONE');
  });

  it('is asked for once, then never again when permanent, and may be when temporary', () => {
    expect(DISABILITY_TYPES).toHaveLength(6);
    for (const kinds of [
      ...DISABILITY_TYPES.map((k) => [k]),
      [...DISABILITY_TYPES],
    ]) {
      const permanent: DisabilityPayload = {
        answer: 'RECORDED',
        kinds,
        duration: 'PERMANENT',
      };
      const temporary: DisabilityPayload = {
        ...permanent,
        duration: 'TEMPORARY',
      };
      expect(reportRequest(permanent, NEITHER)).toBe('ASK');
      expect(reportRequest(temporary, NEITHER)).toBe('ASK');
      for (const report of [SEEN, STORED]) {
        expect(reportRequest(permanent, report)).toBe('NOT_AGAIN');
        expect(reportRequest(temporary, report)).toBe('MAY_ASK_AGAIN');
      }
    }
  });
});

describe('more than one kind (owner decision 234, question 7)', () => {
  it('reads a row sealed when the kind stood in the answer', () => {
    expect(openedPayload({ answer: 'VISUAL', duration: 'PERMANENT' })).toEqual({
      answer: 'RECORDED',
      kinds: ['VISUAL'],
      duration: 'PERMANENT',
    });
    expect(openedPayload({ answer: 'NONE', duration: null })).toEqual({
      answer: 'NONE',
      kinds: [],
      duration: null,
    });
  });
});
