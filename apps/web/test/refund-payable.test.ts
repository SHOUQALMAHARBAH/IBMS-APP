import { describe, expect, it } from 'vitest';
import { refundIsPayable } from '../lib/finance/money-api';

/*
 * WHETHER MONEY CAN LEAVE THE OFFICE, as a condition that can be observed. Three facts have to agree, and
 * the one under the approval threshold is the one a reasonable person gets wrong: it awaits nobody, so the
 * api answers `needsApproval: false` with no approver named, and it is paid.
 */
const refund = (over: Partial<Parameters<typeof refundIsPayable>[0]> = {}) => ({
  paidAt: null,
  ready: true,
  needsApproval: false,
  ...over,
});

describe('refundIsPayable', () => {
  it('pays an unpaid refund that awaits nobody, approved or under the threshold', () => {
    expect(refundIsPayable(refund())).toBe(true);
  });

  it('is false once it has been paid', () => {
    expect(
      refundIsPayable(refund({ paidAt: '2026-11-20T00:00:00.000Z' })),
    ).toBe(false);
  });

  it('is false while it still awaits its approver', () => {
    expect(refundIsPayable(refund({ needsApproval: true }))).toBe(false);
  });

  it('is false until its endorsement is applied to the policy', () => {
    expect(refundIsPayable(refund({ ready: false }))).toBe(false);
  });

  it('is false when it is both paid and awaiting, so neither can mask the other', () => {
    expect(
      refundIsPayable(
        refund({ paidAt: '2026-11-20T00:00:00.000Z', needsApproval: true }),
      ),
    ).toBe(false);
  });
});
