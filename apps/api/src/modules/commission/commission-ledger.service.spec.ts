import { describe, expect, it, vi } from 'vitest';
import { segregatedOfficeDutySegregation } from '../duty-segregation/duty-segregation.double';
import { Prisma } from '@ibms/db';
import { CommissionLedgerService } from './commission-ledger.service';
import type { CommissionRepository } from '../../repositories/commission.repository';
import type { CommissionAccrualService } from './commission-accrual.service';
import type { PolicyRepository } from '../../repositories/policy.repository';
import type { AuditService } from '../audit/audit.service';

const d = (v: string) => new Prisma.Decimal(v);

const POLICY = {
  id: 'pol-1',
  insurerId: 'ins-1',
  insuranceLine: 'Property All Risks',
  issuedPremium: d('120000.000'),
  inceptionDate: new Date('2026-10-01T00:00:00.000Z'),
  createdAt: new Date('2026-09-01T00:00:00.000Z'),
};

const OPEN_AGREEMENT = {
  id: 'ag-1',
  ratePercent: d('15'),
  vatRatePercent: d('16'),
  effectiveFrom: new Date('2026-07-01T00:00:00.000Z'),
  effectiveTo: null,
};

const governedEntry = (over: Record<string, unknown> = {}) => ({
  id: 'cle-1',
  policyId: 'pol-1',
  commissionAgreementId: 'ag-1',
  amount: d('18000.000'), // 120000 x 15%
  vatRatePercent: d('16'),
  vatAmount: d('2880.000'), // 18000 x 16%
  overrideAmount: null,
  status: 'outstanding',
  isManualOverride: false,
  overrideReason: null,
  overrideRequestedByUserId: null,
  overrideApprovedByUserId: null,
  paidAmount: null,
  paidAt: null,
  paymentReference: null,
  reversedAmount: null,
  reversedAt: null,
  reversalReason: null,
  createdAt: new Date('2026-09-03T10:00:00.000Z'),
  ...over,
});

function makeService(
  over: {
    policy?: unknown;
    commission?: Record<string, unknown>;
  } = {},
) {
  const policies = {
    findById: vi
      .fn()
      .mockResolvedValue(over.policy === undefined ? POLICY : over.policy),
  };
  const commission = {
    findLedgerEntryByPolicyId: vi.fn().mockResolvedValue(null),
    findLedgerEntryById: vi.fn(),
    findLedgerEntries: vi.fn().mockResolvedValue([]),
    recordOverrideRaise: vi.fn().mockResolvedValue({ count: 1 }),
    recordOverrideApproval: vi.fn().mockResolvedValue({ count: 1 }),
    ...over.commission,
  };
  const accrual = {
    rateOf: vi.fn().mockResolvedValue(OPEN_AGREEMENT),
    bring: vi.fn().mockResolvedValue({ outcome: 'counted' }),
    bringQuietly: vi.fn().mockResolvedValue(undefined),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  // The SHARED double, not a local `mockResolvedValue(null)`: a permissive mock would make this file's
  // own self-approval assertions pass on the mock rather than on the code.
  const dutySegregation = segregatedOfficeDutySegregation();

  const service = new CommissionLedgerService(
    commission as unknown as CommissionRepository,
    policies as unknown as PolicyRepository,
    accrual as unknown as CommissionAccrualService,
    audit as unknown as AuditService,
    dutySegregation,
  );
  return { service, commission, policies, accrual, audit };
}

describe('CommissionLedgerService.calculate (Process 35)', () => {
  it('opens the commission of a policy at the rate it was issued under', async () => {
    const { service, commission, accrual } = makeService();
    commission.findLedgerEntryByPolicyId
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(governedEntry());
    const v = await service.calculate({ policyId: 'pol-1' }, 'fin-1');

    expect(v).toMatchObject({ amount: '18000.000', status: 'outstanding' });
    expect(accrual.rateOf).toHaveBeenCalledWith('pol-1');
    expect(accrual.bring).toHaveBeenCalledWith('pol-1', 'fin-1', {
      open: true,
    });
  });

  it('422s a policy with no issued premium', async () => {
    const { service } = makeService({
      policy: { ...POLICY, issuedPremium: null },
    });
    await expect(
      service.calculate({ policyId: 'pol-1' }, 'fin-1'),
    ).rejects.toThrow(/issued premium/i);
  });

  it('422s when no rate was in force on the day the policy was issued', async () => {
    const { service, accrual } = makeService();
    accrual.rateOf.mockResolvedValue(null);
    await expect(
      service.calculate({ policyId: 'pol-1' }, 'fin-1'),
    ).rejects.toThrow(/No commission agreement in force/);
    expect(accrual.bring).not.toHaveBeenCalled();
  });

  it('is once per policy: asked again it answers with what is recorded, whatever the table says now', async () => {
    const { service, accrual } = makeService({
      policy: { ...POLICY, issuedPremium: null },
      commission: {
        findLedgerEntryByPolicyId: vi.fn().mockResolvedValue(governedEntry()),
      },
    });
    accrual.rateOf.mockResolvedValue(null);
    const v = await service.calculate({ policyId: 'pol-1' }, 'fin-1');
    expect(v.amount).toBe('18000.000');
    // Its rate is not asked for again; what was paid since is counted.
    expect(accrual.rateOf).not.toHaveBeenCalled();
    expect(accrual.bring).toHaveBeenCalledWith('pol-1', 'fin-1', {
      open: false,
    });
  });
});

describe('CommissionLedgerService override (Process 35 — maker/checker)', () => {
  const REASON = 'Negotiated a lower book rate for this key account.';

  it('raise: records the proposal, leaves amount governed, marks it pending', async () => {
    const { service, commission, audit } = makeService({
      commission: {
        findLedgerEntryById: vi
          .fn()
          .mockResolvedValueOnce(governedEntry())
          .mockResolvedValue(
            governedEntry({
              isManualOverride: true,
              overrideAmount: d('12000.000'),
              overrideReason: REASON,
              overrideRequestedByUserId: 'fin-1',
            }),
          ),
      },
    });
    const v = await service.raiseOverride(
      'cle-1',
      { overrideAmount: '12000.000', reason: REASON },
      'fin-1',
    );

    expect(commission.recordOverrideRaise).toHaveBeenCalledWith(
      'cle-1',
      expect.objectContaining({
        overrideReason: REASON,
        overrideRequestedByUserId: 'fin-1',
      }),
    );
    const raiseArg = commission.recordOverrideRaise.mock.calls[0]?.[1] as {
      overrideAmount: Prisma.Decimal;
    };
    expect(raiseArg.overrideAmount.toFixed(3)).toBe('12000.000');
    expect(v).toMatchObject({
      amount: '18000.000', // governed, unchanged
      overrideAmount: '12000.000',
      effectiveAmount: '18000.000',
      overridePending: true,
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'UPDATE' }),
    );
  });

  it('raise: 422s a paid/reversed entry', async () => {
    const { service } = makeService({
      commission: {
        findLedgerEntryById: vi
          .fn()
          .mockResolvedValue(governedEntry({ status: 'paid' })),
      },
    });
    await expect(
      service.raiseOverride(
        'cle-1',
        { overrideAmount: '12000.000', reason: REASON },
        'fin-1',
      ),
    ).rejects.toThrow(/outstanding/i);
  });

  it("raise: 404s when the entry's policy is missing / not issued", async () => {
    const { service } = makeService({
      policy: null,
      commission: {
        findLedgerEntryById: vi.fn().mockResolvedValue(governedEntry()),
      },
    });
    await expect(
      service.raiseOverride(
        'cle-1',
        { overrideAmount: '12000.000', reason: REASON },
        'fin-1',
      ),
    ).rejects.toThrow(/missing or not issued/i);
  });

  it('raise: 422s an overrideAmount above the premium', async () => {
    const { service } = makeService({
      commission: {
        findLedgerEntryById: vi.fn().mockResolvedValue(governedEntry()),
      },
    });
    await expect(
      service.raiseOverride(
        'cle-1',
        { overrideAmount: '200000.000', reason: REASON },
        'fin-1',
      ),
    ).rejects.toThrow(/exceeds the premium/i);
  });

  it('approve: rejects the raiser approving their own override (403)', async () => {
    const pending = governedEntry({
      isManualOverride: true,
      overrideAmount: d('12000.000'),
      overrideReason: REASON,
      overrideRequestedByUserId: 'fin-1',
    });
    const { service } = makeService({
      commission: {
        findLedgerEntryById: vi.fn().mockResolvedValue(pending),
      },
    });
    await expect(service.approveOverride('cle-1', 'fin-1')).rejects.toThrow(
      /different user/i,
    );
  });

  it('approve: a distinct actor stamps the checker and copies overrideAmount into amount', async () => {
    const pending = governedEntry({
      isManualOverride: true,
      overrideAmount: d('12000.000'),
      overrideReason: REASON,
      overrideRequestedByUserId: 'fin-1',
    });
    const approved = governedEntry({
      amount: d('12000.000'),
      isManualOverride: true,
      overrideAmount: d('12000.000'),
      overrideReason: REASON,
      overrideRequestedByUserId: 'fin-1',
      overrideApprovedByUserId: 'mgr-1',
    });
    const { service, commission, audit } = makeService({
      commission: {
        findLedgerEntryById: vi
          .fn()
          .mockResolvedValueOnce(pending)
          .mockResolvedValue(approved),
        recordOverrideApproval: vi.fn().mockResolvedValue({ count: 1 }),
      },
    });
    const v = await service.approveOverride('cle-1', 'mgr-1');

    expect(commission.recordOverrideApproval).toHaveBeenCalledWith(
      'cle-1',
      'mgr-1',
      expect.objectContaining({ requestedByUserId: 'fin-1' }),
      // The combined-duty escape column, pinned as null on the ordinary two-person path. This is the
      // assertion that would catch a call site sending an act id when the approver differs from the
      // requester — and lint caught the mirror image of it, a resolve() whose id was never threaded here.
      null,
    );
    const approveArg = commission.recordOverrideApproval.mock.calls[0]?.[2] as {
      overrideAmount: Prisma.Decimal;
      vatAmount: Prisma.Decimal;
    };
    expect(approveArg.overrideAmount.toFixed(3)).toBe('12000.000');
    // Process 36 — VAT recomputed against the frozen 16% rate: 12000 x 16%
    expect(approveArg.vatAmount.toFixed(3)).toBe('1920.000');
    expect(v).toMatchObject({
      amount: '12000.000',
      effectiveAmount: '12000.000',
      overrideApprovedByUserId: 'mgr-1',
      overridePending: false,
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'APPROVE',
        entityType: 'CommissionLedgerEntry',
      }),
    );
  });

  it('approve: 422s an entry with no override pending', async () => {
    const { service } = makeService({
      commission: {
        findLedgerEntryById: vi.fn().mockResolvedValue(governedEntry()),
      },
    });
    await expect(service.approveOverride('cle-1', 'mgr-1')).rejects.toThrow(
      /no override pending/i,
    );
  });

  it('approve: a different approver on an already-approved override is a 409', async () => {
    const approved = governedEntry({
      amount: d('12000.000'),
      isManualOverride: true,
      overrideAmount: d('12000.000'),
      overrideReason: REASON,
      overrideRequestedByUserId: 'fin-1',
      overrideApprovedByUserId: 'mgr-1',
    });
    const { service } = makeService({
      commission: {
        findLedgerEntryById: vi.fn().mockResolvedValue(approved),
      },
    });
    await expect(service.approveOverride('cle-1', 'mgr-2')).rejects.toThrow(
      /already approved/i,
    );
    // the same approver is idempotent
    const v = await service.approveOverride('cle-1', 'mgr-1');
    expect(v.overrideApprovedByUserId).toBe('mgr-1');
  });

  it('approve: a status-conditional 0-row update surfaces as a 409 (concurrent)', async () => {
    const pending = governedEntry({
      isManualOverride: true,
      overrideAmount: d('12000.000'),
      overrideReason: REASON,
      overrideRequestedByUserId: 'fin-1',
    });
    const { service } = makeService({
      commission: {
        findLedgerEntryById: vi
          .fn()
          .mockResolvedValueOnce(pending)
          .mockResolvedValue(pending), // still shows pending on reload -> not us
        recordOverrideApproval: vi.fn().mockResolvedValue({ count: 0 }),
      },
    });
    await expect(service.approveOverride('cle-1', 'mgr-1')).rejects.toThrow(
      /concurrently/i,
    );
  });
});
