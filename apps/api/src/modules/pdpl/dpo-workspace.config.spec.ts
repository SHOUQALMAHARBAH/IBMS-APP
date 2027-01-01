import { describe, expect, it } from 'vitest';
import {
  dsrReferralSummary,
  computeDaysUntilDue,
} from './dpo-workspace.config';

describe('computeDaysUntilDue', () => {
  it('is positive for a future due date', () => {
    const now = new Date('2026-09-07T00:00:00.000Z');
    expect(computeDaysUntilDue('2026-09-10T00:00:00.000Z', now)).toBe(3);
  });

  it('is negative for an already-overdue due date', () => {
    const now = new Date('2026-09-07T00:00:00.000Z');
    expect(computeDaysUntilDue('2026-09-04T00:00:00.000Z', now)).toBe(-3);
  });
});

describe('PRIV-SOP-05 indicator 2 — how long a request waits before it reaches the officer', () => {
  const at = (iso: string) => new Date(`2026-09-01T${iso}:00.000Z`);
  it('is the average over those that were referred, and the others are counted as waiting', () => {
    expect(
      dsrReferralSummary([
        { receivedAt: at('09:00'), referredToDpoAt: at('09:10') },
        { receivedAt: at('09:00'), referredToDpoAt: at('10:00') },
        { receivedAt: at('09:00'), referredToDpoAt: null },
      ]),
    ).toEqual({ referred: 2, waiting: 1, averageMinutes: 35 });
  });
  it('is no figure at all while none was referred', () => {
    expect(dsrReferralSummary([])).toEqual({
      referred: 0,
      waiting: 0,
      averageMinutes: null,
    });
  });
});
