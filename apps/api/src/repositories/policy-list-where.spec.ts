import { describe, expect, it } from 'vitest';
import { buildPolicyListWhere } from './policy.repository';

/** Module 7 item 15 — the old rows are found by what they lack, inside what the reader may see. */
describe('buildPolicyListWhere', () => {
  it('finds a policy nobody is named as placing', () => {
    expect(
      buildPolicyListWhere({ ownerUserId: null, gap: 'NO_PLACER' }),
    ).toEqual({ placedByUserId: null });
  });

  it('finds one ISSUED with no end date, and not one still waiting for it', () => {
    expect(
      buildPolicyListWhere({
        ownerUserId: 'me',
        customerId: 'c1',
        gap: 'NO_EXPIRY',
      }),
    ).toEqual({
      customer: { ownerUserId: 'me' },
      customerId: 'c1',
      expiryDate: null,
      NOT: { status: 'PLACEMENT_CONFIRMED' },
    });
  });

  it('keeps the status asked for beside the gap', () => {
    expect(
      buildPolicyListWhere({
        ownerUserId: null,
        status: 'ACTIVE',
        gap: 'NO_EXPIRY',
      }),
    ).toMatchObject({ status: 'ACTIVE', expiryDate: null });
  });
});
