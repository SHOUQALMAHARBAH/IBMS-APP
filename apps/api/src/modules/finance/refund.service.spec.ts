import { describe, expect, it, vi } from 'vitest';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { RefundService } from './refund.service';
import { OtherCurrencyService } from './other-currency.service';
import type { RefundMoneyRepository } from '../../repositories/refund-money.repository';
import type { UnpaidPremiumRepository } from '../../repositories/unpaid-premium.repository';
import type { PaperService } from '../paper/paper.service';
import type { CollectionService } from './collection.service';
import type { DisburseRefundDto } from './dto/refund-money.dto';
import type { MoneyDeclarationService } from './money-declaration.service';
import type { MoneySettingsService } from './money-settings.service';
import type { InvoiceRepository } from '../../repositories/invoice.repository';
import type { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';

const actor = { id: 'fin-1' } as AuthenticatedUser;
const d = (v: string) => new Prisma.Decimal(v);

/** Below `REFUND_APPROVAL_THRESHOLD_JOD` (5,000) — no checker required. */
const SMALL = '1200.000';
/** At/above the threshold — a distinct approver is mandatory. */
const LARGE = '9000.000';

/** How finance sends one: the real day, the means and the bank's reference. */
const PAY: DisburseRefundDto = {
  paidOn: '2026-09-05',
  means: 'bank_transfer',
  reference: 'BANK-1',
};
const POLICY = {
  id: 'pol-1',
  customerId: 'cust-1',
  insurerId: 'ins-1',
};

function refundFixture(over: Record<string, unknown> = {}) {
  return {
    id: 'ref-1',
    endorsementId: 'end-1',
    amount: d(SMALL),
    reason: 'cancellation',
    raisedByUserId: 'plc-1',
    approvedByUserId: null,
    approvalThresholdMatrixLevel: 'below_threshold_auto',
    paidAt: null,
    createdAt: new Date('2026-09-01T00:00:00.000Z'),
    moneyMovements: [],
    endorsement: { id: 'end-1', status: 'APPLIED', policy: POLICY },
    ...over,
  };
}

function makeDeps(refund: unknown = refundFixture()) {
  const refunds = {
    find: vi.fn().mockResolvedValue(refund),
    payOut: vi.fn().mockResolvedValue({
      outcome: 'paid',
      paidAt: new Date('2026-09-05T09:00:00.000Z'),
      movement: {
        id: 'mov-1',
        kind: 'REFUND',
        fromSide: 'TRUST_ACCOUNT',
        toSide: 'CUSTOMER',
        amount: d(SMALL),
        currency: 'JOD',
        amountInJod: d(SMALL),
        exchangeRate: null,
        rateDate: null,
        rateSource: null,
        customerId: 'cust-1',
        insurerId: 'ins-1',
      },
    }),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const settings = {
    assertMeansUsable: ({ means }: { means: string }) => Promise.resolve(means),
  };
  const service = new RefundService(
    refunds as unknown as RefundMoneyRepository,
    settings as unknown as MoneySettingsService,
    {} as unknown as CollectionService,
    {} as unknown as PaperService,
    {} as unknown as UnpaidPremiumRepository,
    audit as unknown as AuditService,
    {} as unknown as MoneyDeclarationService,
    {} as unknown as InvoiceRepository,
    new OtherCurrencyService({} as unknown as InvoiceRepository),
  );
  return { service, refunds, audit };
}

describe('RefundService.disburse (Process 37 — IMPROVEMENTS §3.2)', () => {
  it('stamps paidAt and books the client-funds OUT movement together', async () => {
    const deps = makeDeps();
    const view = await deps.service.disburse('ref-1', PAY, actor);

    expect(deps.refunds.payOut).toHaveBeenCalledWith(
      expect.objectContaining({
        refundId: 'ref-1',
        left: d(SMALL),
        means: 'bank_transfer',
        reference: 'BANK-1',
        occurredOn: new Date('2026-09-05T00:00:00.000Z'),
        recordedByUserId: actor.id,
      }),
    );
    expect(view.moneyMovementId).toBe('mov-1');
    const entities = deps.audit.record.mock.calls.map(
      (c) => (c[0] as { entityType: string }).entityType,
    );
    expect(entities).toContain('Refund');
    expect(entities).toContain('MoneyMovement');
  });

  it('REFUSES an at-threshold refund that nobody approved — the maker/checker gate', async () => {
    const deps = makeDeps(
      refundFixture({ amount: d(LARGE), approvedByUserId: null }),
    );
    await expect(
      deps.service.disburse('ref-1', PAY, actor),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.refunds.payOut).not.toHaveBeenCalled();
  });

  it('allows an at-threshold refund once a distinct approver has signed it', async () => {
    const deps = makeDeps(
      refundFixture({ amount: d(LARGE), approvedByUserId: 'mgr-1' }),
    );
    await deps.service.disburse('ref-1', PAY, actor);
    expect(deps.refunds.payOut).toHaveBeenCalled();
  });

  it('re-derives the threshold from the live amount, not the stored matrix level', async () => {
    // A stale `below_threshold_auto` label on a genuinely large refund must
    // not buy a free pass — the gate is recomputed from `amount`.
    const deps = makeDeps(
      refundFixture({
        amount: d(LARGE),
        approvedByUserId: null,
        approvalThresholdMatrixLevel: 'below_threshold_auto',
      }),
    );
    await expect(
      deps.service.disburse('ref-1', PAY, actor),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422s while the endorsement has not been APPLIED to the policy', async () => {
    const deps = makeDeps(
      refundFixture({
        endorsement: {
          id: 'end-1',
          status: 'REFUND_APPROVAL_PENDING',
          policy: POLICY,
        },
      }),
    );
    await expect(
      deps.service.disburse('ref-1', PAY, actor),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.refunds.payOut).not.toHaveBeenCalled();
  });

  it('accepts a CLIENT_NOTIFIED endorsement (past APPLIED)', async () => {
    const deps = makeDeps(
      refundFixture({
        endorsement: {
          id: 'end-1',
          status: 'CLIENT_NOTIFIED',
          policy: POLICY,
        },
      }),
    );
    await deps.service.disburse('ref-1', PAY, actor);
    expect(deps.refunds.payOut).toHaveBeenCalled();
  });

  it('409s an already-disbursed refund — a refund is paid once', async () => {
    const deps = makeDeps(
      refundFixture({
        paidAt: new Date('2026-09-05T00:00:00.000Z'),
        moneyMovements: [{ kind: 'REFUND', amount: d(SMALL) }],
      }),
    );
    await expect(
      deps.service.disburse('ref-1', PAY, actor),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('409s when a concurrent disbursement won the status-conditional write', async () => {
    const deps = makeDeps();
    deps.refunds.payOut.mockResolvedValueOnce({ outcome: 'changed' });
    await expect(
      deps.service.disburse('ref-1', PAY, actor),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('404s an unknown refund', async () => {
    const deps = makeDeps(null);
    await expect(
      deps.service.disburse('nope', PAY, actor),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('never puts the refund reason free text into the audit trail', async () => {
    const deps = makeDeps(
      refundFixture({ reason: 'client complained about pricing' }),
    );
    await deps.service.disburse('ref-1', PAY, actor);
    expect(JSON.stringify(deps.audit.record.mock.calls)).not.toContain(
      'complained',
    );
  });
});
