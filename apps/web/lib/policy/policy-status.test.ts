import { afterEach, describe, expect, it, vi } from 'vitest';
import { policyStatusToday } from './policy-status';

describe('what a policy is today', () => {
  afterEach(() => vi.useRealTimers());

  it('is in force on its last day and ended from midnight after it, by the clock in Amman', () => {
    const policy = { status: 'ACTIVE', expiryDate: '2027-03-10T00:00:00.000Z' };
    vi.useFakeTimers({ now: new Date('2027-03-10T20:59:00Z') });
    expect(policyStatusToday(policy)).toBe('ACTIVE');
    vi.setSystemTime(new Date('2027-03-10T21:01:00Z'));
    expect(policyStatusToday(policy)).toBe('EXPIRED');
  });

  it('⛔ leaves every other state, and a policy with no end date, as they are', () => {
    vi.useFakeTimers({ now: new Date('2027-03-10T12:00:00Z') });
    expect(
      policyStatusToday({ status: 'CANCELLED', expiryDate: '2020-01-01' }),
    ).toBe('CANCELLED');
    expect(policyStatusToday({ status: 'ACTIVE', expiryDate: null })).toBe(
      'ACTIVE',
    );
  });
});
