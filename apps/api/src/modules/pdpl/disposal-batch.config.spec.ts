import { describe, expect, it } from 'vitest';
import {
  deriveDisposalBatchView,
  disposalBatchAuditSnapshot,
  type DisposalBatchRow,
} from './disposal-batch.config';
import type { CertificateView } from './destruction-certificate.service';

const row = (over: Partial<DisposalBatchRow> = {}): DisposalBatchRow => ({
  id: 'db-1',
  retentionScheduleItemId: 'rsi-1',
  status: 'NOMINATED',
  nominatedByUserId: 'u-manager',
  // The read includes this relation now, so the fixture carries it.
  combinedDutyAct: null,
  managerApprovedAt: null,
  managerApprovedByUserId: null,
  dpoApprovedByUserId: null,
  dpoApprovedAt: null,
  method: null,
  executedAt: null,
  slaDueAt: null,
  createdAt: new Date('2026-09-14T00:00:00.000Z'),
  ...over,
});

const naming = {
  items: [],
  names: new Map([['u-manager', 'مدير']]),
  runsAt: null,
};

describe('deriveDisposalBatchView', () => {
  it('serialises timestamps and carries the certificate flag', () => {
    const v = deriveDisposalBatchView(
      row({
        status: 'EXECUTED',
        method: 'certified_shredding',
        executedAt: new Date('2026-10-01T00:00:00.000Z'),
      }),
      { issuedByUserId: 'u-dpo' } as CertificateView,
      naming,
    );
    expect(v.status).toBe('EXECUTED');
    expect(v.executedAt).toBe('2026-10-01T00:00:00.000Z');
    expect(v.hasCertificateOfDestruction).toBe(true);
  });

  it('reports no certificate for a freshly nominated batch', () => {
    const v = deriveDisposalBatchView(row(), null, naming);
    expect(v.hasCertificateOfDestruction).toBe(false);
    expect(v.managerApprovedAt).toBeNull();
    expect(v.dpoApprovedAt).toBeNull();
  });
});

describe('the records a batch names', () => {
  const item = {
    id: 'i-1',
    customerId: 'c-1',
    customer: { customerNumber: 7, legalName: 'سامر', identityErasedAt: null },
    cancelledAt: null,
    cancelledByUserId: null,
    cancelReason: null,
    executedAt: null,
    oldAuditRowsRemaining: null,
  };
  it('shows the name while the identity stands and the number alone after it is erased', () => {
    const at = new Date('2026-12-01T00:00:00.000Z');
    const v = deriveDisposalBatchView(row(), null, {
      ...naming,
      items: [
        item,
        {
          ...item,
          id: 'i-2',
          executedAt: at,
          customer: { ...item.customer, identityErasedAt: at },
        },
        { ...item, id: 'i-3', cancelledAt: at },
      ],
    });
    expect(v.items.map((i) => [i.state, i.customerName])).toEqual([
      ['OPEN', 'سامر'],
      ['ERASED', null],
      ['CANCELLED', 'سامر'],
    ]);
    expect(v.nominatedByName).toBe('مدير');
  });
});

describe('disposalBatchAuditSnapshot', () => {
  it('carries ids and the maker/checker identities, not the method/certificate detail', () => {
    const snap = disposalBatchAuditSnapshot(
      row({ dpoApprovedByUserId: 'u-dpo', status: 'DPO_APPROVED' }),
    );
    expect(snap).toEqual({
      disposalBatchId: 'db-1',
      retentionScheduleItemId: 'rsi-1',
      status: 'DPO_APPROVED',
      nominatedByUserId: 'u-manager',
      dpoApprovedByUserId: 'u-dpo',
    });
  });
});
