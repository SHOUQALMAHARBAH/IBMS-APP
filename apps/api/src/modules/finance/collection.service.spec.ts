import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '@ibms/db';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CollectionService } from './collection.service';
import type {
  InvoiceRepository,
  InvoiceWithCycle,
} from '../../repositories/invoice.repository';
import type { PolicyRepository } from '../../repositories/policy.repository';
import type { PaymentChannelRepository } from '../../repositories/payment-channel.repository';
import type { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { withDerivedPermissions } from '../../../test/fixtures/authenticated-user';

const d = (s: string) => new Prisma.Decimal(s);

const actor: AuthenticatedUser = withDerivedPermissions({
  id: 'fin-1',
  organizationId: 'org-1',
  email: 'finance@ibms.test',
  roles: ['FINANCE_COLLECTIONS_OFFICER'],
  roleIds: [],
  sessionId: 's-1',
});

type InstalmentFixture = InvoiceWithCycle['instalments'][number];
type RemittanceFixture = Omit<
  NonNullable<InstalmentFixture['remittance']>,
  'instalmentId' | 'moneyMovement'
>;
/** A receipt, and what went to the insurer on its instalment. */
type ReceiptFixture = InvoiceWithCycle['receipts'][number] & {
  remittance?: RemittanceFixture;
};

function invoiceFixture(over?: {
  status?: string;
  policyId?: string | null;
  receipts?: ReceiptFixture[];
  instalments?: InstalmentFixture[];
}): InvoiceWithCycle {
  const receipts = over?.receipts ?? [];
  const status = over?.status ?? 'INVOICED';
  const paid = receipts.reduce((sum, r) => sum.plus(r.amount), d('0'));
  const remittance = receipts.find((r) => r.remittance)?.remittance ?? null;
  const at = new Date('2026-09-22T00:00:00.000Z');
  return {
    splitReason: null,
    openingBalance: null,
    // One instalment for the whole invoice, unless a test says otherwise.
    instalments: over?.instalments ?? [
      instalmentFixture({
        collectedAt: paid.equals('129750.000') ? at : null,
        reconciledAt:
          status === 'RECONCILED' || status === 'REMITTED' ? at : null,
        remittedAt: remittance?.remittedAt ?? null,
        remittance: remittance && {
          ...remittance,
          instalmentId: 'inst-1',
          moneyMovement: null,
        },
      }),
    ],
    id: 'inv-1',
    organizationId: 'org-1',
    policyId: over?.policyId === undefined ? 'pol-1' : over.policyId,
    customerId: 'cust-1',
    invoiceType: 'new_business_premium',
    premiumAmount: d('120000.000'),
    taxAmount: d('9600.000'),
    feesAmount: d('150.000'),
    commissionAmount: d('14400.000'),
    numberSeries: 'GENERAL',
    numberYear: 2026,
    numberInSeries: 14,
    totalBeforeGrossCorrection: null,
    commissionBeforeGrossCorrection: null,
    grossCorrectedAt: null,
    cancelledAt: null,
    cancelReason: null,
    cancelledByUserId: null,
    cancelledBy: null,
    totalAmount: d('129750.000'),
    currency: 'JOD',
    dueDate: new Date('2026-10-01T00:00:00.000Z'),
    status: status as InvoiceWithCycle['status'],
    createdAt: new Date('2026-09-16T00:00:00.000Z'),
    receipts,
  };
}

function instalmentFixture(
  over?: Partial<InstalmentFixture>,
): InstalmentFixture {
  return {
    id: 'inst-1',
    organizationId: 'org-1',
    invoiceId: 'inv-1',
    sequence: 1,
    amount: d('129750.000'),
    premiumAmount: d('120000.000'),
    dueDate: new Date('2026-10-01T00:00:00.000Z'),
    collectedAt: null,
    reconciledAt: null,
    remittedAt: null,
    createdAt: new Date('2026-09-16T00:00:00.000Z'),
    remittance: null,
    ...over,
  };
}

/** The whole premium, already sent. */
const SENT: RemittanceFixture = {
  id: 'rem-1',
  organizationId: 'org-1',
  receiptId: 'rcpt-1',
  insurerId: 'ins-1',
  amount: d('120000.000'),
  paymentChannelId: null,
  remittedAt: new Date('2026-09-25T00:00:00.000Z'),
};

const MOVEMENT = {
  id: 'mov-1',
  kind: 'RECEIPT',
  fromSide: 'CUSTOMER',
  toSide: 'TRUST_ACCOUNT',
  amount: d('129750.000'),
  currency: 'JOD',
  amountInJod: d('129750.000'),
  exchangeRate: null,
  rateDate: null,
  rateSource: null,
  customerId: 'cust-1',
  insurerId: 'ins-1',
  occurredAt: new Date('2026-09-20T00:00:00.000Z'),
};

function receiptFixture(over?: Partial<ReceiptFixture>): ReceiptFixture {
  return {
    id: 'rcpt-1',
    organizationId: 'org-1',
    invoiceId: 'inv-1',
    instalmentId: 'inst-1',
    amount: d('129750.000'),
    method: 'bank_transfer',
    reference: null,
    paymentChannelId: null,
    receivedAt: new Date('2026-09-20T00:00:00.000Z'),
    moneyMovement: null,
    ...over,
  };
}

/** A `PaymentChannel` row as `PaymentChannelRepository.findById` returns it. */
function channelFixture(over: Record<string, unknown> = {}) {
  return {
    id: 'pc-1',
    ownerType: 'customer',
    customerId: 'cust-1',
    insurerId: null,
    channelType: 'bank_transfer',
    label: 'Primary JOD',
    bankName: 'Cairo Amman Bank',
    accountLast4: '1234',
    currency: 'JOD',
    status: 'active',
    disabledAt: null,
    createdAt: new Date('2026-09-01T00:00:00.000Z'),
    ...over,
  };
}

function makeDeps(sequence: InvoiceWithCycle[]) {
  // `findById` returns the next fixture in `sequence` on each call (the
  // service reloads after each transition).
  let i = 0;
  const invoices = {
    findById: vi.fn(() =>
      Promise.resolve(sequence[Math.min(i++, sequence.length - 1)]),
    ),
    recordReceipt: vi.fn().mockResolvedValue({
      outcome: 'recorded',
      receipt: receiptFixture(),
      movement: MOVEMENT,
      allCollected: true,
    }),
    reconcileInstalment: vi
      .fn()
      .mockResolvedValue({ changed: true, allReconciled: true }),
    currencyIsOffered: vi.fn().mockResolvedValue(true),
    recordRemittance: vi.fn().mockResolvedValue({
      outcome: 'recorded',
      allRemitted: true,
      remittance: {
        id: 'rem-1',
        receiptId: 'rcpt-1',
        insurerId: 'ins-1',
        amount: d('120000.000'),
        paymentChannelId: null,
        remittedAt: new Date('2026-09-25T00:00:00.000Z'),
      },
      movement: MOVEMENT,
    }),
  };
  const policies = {
    findById: vi.fn(() => Promise.resolve({ id: 'pol-1', insurerId: 'ins-1' })),
  };
  const channels = {
    findById: vi.fn(() => Promise.resolve(null as unknown)),
  };
  const workflow = {
    transition: vi.fn(() => Promise.resolve({ id: 'inv-1', status: 'x' })),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new CollectionService(
    invoices as unknown as InvoiceRepository,
    policies as unknown as PolicyRepository,
    channels as unknown as PaymentChannelRepository,
    workflow as unknown as WorkflowTransitionService,
    audit as unknown as AuditService,
  );
  return { service, invoices, policies, channels, workflow, audit };
}

describe('CollectionService.recordReceipt (Process 32)', () => {
  it('drives INVOICED -> COLLECTED, records the receipt + its movement of money, and audits', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'INVOICED' }),
      invoiceFixture({ status: 'COLLECTED', receipts: [receiptFixture()] }),
    ]);
    const view = await deps.service.recordReceipt(
      'inv-1',
      { amount: '129750.000', method: 'bank_transfer', reference: 'REF-AUTO' },
      actor,
    );
    expect(deps.workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({ entityType: 'Invoice', toStatus: 'COLLECTED' }),
    );
    expect(deps.invoices.recordReceipt).toHaveBeenCalledWith(
      expect.objectContaining({
        instalmentId: 'inst-1',
        customerId: 'cust-1',
        insurerId: 'ins-1',
        policyId: 'pol-1',
        recordedByUserId: 'fin-1',
      }),
    );
    const actions = deps.audit.record.mock.calls.map(
      (c) => (c[0] as { entityType: string }).entityType,
    );
    expect(actions).toContain('Receipt');
    expect(actions).toContain('MoneyMovement');
    expect(view.status).toBe('COLLECTED');
    expect(view.receipt?.amount).toBe('129750.000');
  });

  it('records a PART payment without transitioning — the invoice stays INVOICED until it is whole', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'INVOICED' }),
      invoiceFixture({
        status: 'INVOICED',
        receipts: [receiptFixture({ amount: d('100000.000') })],
      }),
    ]);
    deps.invoices.recordReceipt.mockResolvedValueOnce({
      outcome: 'recorded',
      receipt: receiptFixture({ amount: d('100000.000') }),
      movement: MOVEMENT,
      allCollected: false,
    });

    const view = await deps.service.recordReceipt(
      'inv-1',
      { amount: '100000.000', reference: 'REF-AUTO' },
      actor,
    );

    expect(deps.invoices.recordReceipt).toHaveBeenCalledTimes(1);
    // The money is booked, but the cycle has not moved on — which is what
    // keeps the invoice on the #33 ageing report for its remaining balance
    // and off the #34 insurer-payables report.
    expect(deps.workflow.transition).not.toHaveBeenCalled();
    expect(view.status).toBe('INVOICED');
  });

  it('422s an instalment that would take the running total past the invoiced amount', async () => {
    const deps = makeDeps([
      invoiceFixture({
        status: 'INVOICED',
        receipts: [receiptFixture({ amount: d('100000.000') })],
      }),
    ]);
    deps.invoices.recordReceipt.mockResolvedValueOnce({
      outcome: 'exceeds_instalment',
      collectedBefore: d('100000.000'),
      instalmentAmount: d('129750.000'),
    });
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        { amount: '90000.000', reference: 'REF-AUTO' },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });

  it('422s a further receipt once the invoice is collected in full', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'INVOICED', receipts: [receiptFixture()] }),
    ]);
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        { amount: '1.000', reference: 'REF-AUTO' },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.invoices.recordReceipt).not.toHaveBeenCalled();
  });

  it('resumes when the reference-collision race fires at the write ', async () => {
    // The retry this reference exists to make safe raced itself: the winner's
    // row committed between our idempotency read and our write.
    const deps = makeDeps([
      invoiceFixture({ status: 'INVOICED' }),
      invoiceFixture({
        status: 'COLLECTED',
        receipts: [receiptFixture({ reference: 'BANK-REF-9' })],
      }),
    ]);
    deps.invoices.recordReceipt.mockResolvedValueOnce({
      outcome: 'reference_taken',
    });
    const view = await deps.service.recordReceipt(
      'inv-1',
      {
        amount: '129750.000',
        method: 'bank_transfer',
        reference: 'BANK-REF-9',
      },
      actor,
    );
    expect(view.status).toBe('COLLECTED');
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });

  it('409s when the concurrently-landed reference carries different figures', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'INVOICED' }),
      invoiceFixture({
        status: 'INVOICED',
        receipts: [
          receiptFixture({ amount: d('999.000'), reference: 'BANK-REF-9' }),
        ],
      }),
    ]);
    deps.invoices.recordReceipt.mockResolvedValueOnce({
      outcome: 'reference_taken',
    });
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        { amount: '129750.000', reference: 'BANK-REF-9' },
        actor,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('422s a non-positive instalment', async () => {
    const deps = makeDeps([invoiceFixture({ status: 'INVOICED' })]);
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        { amount: '0.000', reference: 'REF-AUTO' },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.invoices.recordReceipt).not.toHaveBeenCalled();
  });

  it('422s when the invoice is already past collection', async () => {
    const deps = makeDeps([invoiceFixture({ status: 'RECONCILED' })]);
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        { amount: '129750.000', reference: 'REF-AUTO' },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('is idempotent on the payment reference: an identical retry returns the view without a second receipt', async () => {
    const deps = makeDeps([
      invoiceFixture({
        status: 'COLLECTED',
        receipts: [receiptFixture({ reference: 'BANK-REF-9' })],
      }),
    ]);
    const view = await deps.service.recordReceipt(
      'inv-1',
      {
        amount: '129750.000',
        method: 'bank_transfer',
        reference: 'BANK-REF-9',
      },
      actor,
    );
    expect(view.status).toBe('COLLECTED');
    expect(deps.workflow.transition).not.toHaveBeenCalled();
    expect(deps.invoices.recordReceipt).not.toHaveBeenCalled();
  });

  it('409s when the same payment reference comes back with different figures', async () => {
    const deps = makeDeps([
      invoiceFixture({
        status: 'INVOICED',
        receipts: [
          receiptFixture({ amount: d('999.000'), reference: 'BANK-REF-9' }),
        ],
      }),
    ]);
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        { amount: '129750.000', reference: 'BANK-REF-9' },
        actor,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(deps.invoices.recordReceipt).not.toHaveBeenCalled();
  });

  it('treats an unreferenced repeat as a genuine second instalment, not a retry', async () => {
    const deps = makeDeps([
      invoiceFixture({
        status: 'INVOICED',
        receipts: [receiptFixture({ amount: d('50000.000') })],
      }),
      invoiceFixture({
        status: 'COLLECTED',
        receipts: [
          receiptFixture({ amount: d('50000.000') }),
          receiptFixture({ id: 'rcpt-2', amount: d('79750.000') }),
        ],
      }),
    ]);
    deps.invoices.recordReceipt.mockResolvedValueOnce({
      outcome: 'recorded',
      receipt: receiptFixture({ id: 'rcpt-2', amount: d('79750.000') }),
      movement: MOVEMENT,
      allCollected: true,
    });
    const view = await deps.service.recordReceipt(
      'inv-1',
      { amount: '79750.000', reference: 'REF-AUTO' },
      actor,
    );
    expect(deps.invoices.recordReceipt).toHaveBeenCalledTimes(1);
    // The instalment that completes the invoice is the one that moves it on.
    expect(deps.workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({ toStatus: 'COLLECTED' }),
    );
    expect(view.status).toBe('COLLECTED');
  });

  it('still records an instalment against an invoice already walked to COLLECTED (crash recovery)', async () => {
    // The receipt + ledger write now happens BEFORE the transition, so this
    // is the reverse seam from #32's original ordering: a COLLECTED invoice
    // with no receipt row can only come from a partially-applied older write.
    const deps = makeDeps([
      invoiceFixture({ status: 'COLLECTED' }),
      invoiceFixture({ status: 'COLLECTED', receipts: [receiptFixture()] }),
    ]);
    const view = await deps.service.recordReceipt(
      'inv-1',
      { amount: '129750.000', method: 'bank_transfer', reference: 'REF-AUTO' },
      actor,
    );
    // Already COLLECTED — nothing to transition.
    expect(deps.workflow.transition).not.toHaveBeenCalled();
    expect(deps.invoices.recordReceipt).toHaveBeenCalledTimes(1);
    expect(view.status).toBe('COLLECTED');
  });

  it('404s an unknown invoice', async () => {
    const deps = makeDeps([]);
    deps.invoices.findById.mockResolvedValueOnce(
      undefined as unknown as InvoiceWithCycle,
    );
    await expect(
      deps.service.recordReceipt(
        'nope',
        { amount: '1.000', reference: 'REF-AUTO' },
        actor,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('CollectionService.reconcile (Process 32)', () => {
  it('drives COLLECTED -> RECONCILED once the receipts reconcile to the total', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'COLLECTED', receipts: [receiptFixture()] }),
      invoiceFixture({ status: 'RECONCILED', receipts: [receiptFixture()] }),
    ]);
    const view = await deps.service.reconcile('inv-1', {}, actor);
    expect(deps.workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({ toStatus: 'RECONCILED' }),
    );
    expect(view.status).toBe('RECONCILED');
  });

  it('SELF-HEALS a fully-collected invoice stranded at INVOICED', async () => {
    // recordReceipt commits the receipt and its client-money ledger row and
    // then swallows a failed INVOICED -> COLLECTED transition, because the
    // money record is already authoritative. Before this branch existed that
    // stranded the invoice permanently: recordReceipt refused it ("already
    // collected in full"), reconcile refused it (not COLLECTED), and no other
    // caller transitions an Invoice to COLLECTED. The client's money was
    // banked and the invoice could never be reconciled or remitted.
    const deps = makeDeps([
      // Fully paid, but still INVOICED — the stranded state.
      invoiceFixture({ status: 'INVOICED', receipts: [receiptFixture()] }),
      invoiceFixture({ status: 'COLLECTED', receipts: [receiptFixture()] }),
      invoiceFixture({ status: 'RECONCILED', receipts: [receiptFixture()] }),
    ]);

    const view = await deps.service.reconcile('inv-1', {}, actor);

    expect(deps.workflow.transition).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ toStatus: 'COLLECTED' }),
    );
    expect(deps.workflow.transition).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ toStatus: 'RECONCILED' }),
    );
    expect(view.status).toBe('RECONCILED');
  });

  it('does NOT self-heal a PART-paid invoice — that is not a missed transition', async () => {
    // Only an exact match to the invoiced total is a stranded transition. A
    // part payment legitimately stays INVOICED, and healing it to COLLECTED
    // would mark an unpaid balance as collected.
    const deps = makeDeps([
      invoiceFixture({
        status: 'INVOICED',
        receipts: [receiptFixture({ amount: d('1000.000') })],
      }),
    ]);
    await expect(deps.service.reconcile('inv-1', {}, actor)).rejects.toThrow(
      /is INVOICED/,
    );
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });

  it('is an idempotent no-op when already RECONCILED', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'RECONCILED', receipts: [receiptFixture()] }),
    ]);
    const view = await deps.service.reconcile('inv-1', {}, actor);
    expect(view.status).toBe('RECONCILED');
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });

  it('422s when the invoice has not been collected', async () => {
    const deps = makeDeps([invoiceFixture({ status: 'INVOICED' })]);
    await expect(
      deps.service.reconcile('inv-1', {}, actor),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422s a variance rather than writing it off', async () => {
    const deps = makeDeps([
      invoiceFixture({
        status: 'COLLECTED',
        receipts: [receiptFixture({ amount: d('100000.000') })],
      }),
    ]);
    await expect(
      deps.service.reconcile('inv-1', {}, actor),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });
});

describe('CollectionService.recordRemittance (Process 32)', () => {
  it('sends the whole premium, drives RECONCILED -> REMITTED, and writes its movement', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'RECONCILED', receipts: [receiptFixture()] }),
      invoiceFixture({
        status: 'RECONCILED',
        receipts: [receiptFixture({ remittance: SENT })],
      }),
      invoiceFixture({
        status: 'REMITTED',
        receipts: [
          receiptFixture({
            remittance: {
              id: 'rem-1',
              organizationId: 'org-1',
              receiptId: 'rcpt-1',
              insurerId: 'ins-1',
              amount: d('120000.000'),
              paymentChannelId: null,
              remittedAt: new Date('2026-09-25T00:00:00.000Z'),
            },
          }),
        ],
      }),
    ]);
    const view = await deps.service.recordRemittance('inv-1', {}, actor);
    const remitCalls = deps.invoices.recordRemittance.mock
      .calls as unknown as Array<
      [{ insurerId: string; moved: { amount: Prisma.Decimal } }]
    >;
    const arg = remitCalls[0][0];
    expect(arg.insurerId).toBe('ins-1');
    expect(arg.moved.amount.toFixed(3)).toBe('120000.000'); // the whole premium
    expect(view.status).toBe('REMITTED');
    expect(view.remittance?.amount).toBe('120000.000');
  });

  it('422s a non-policy invoice — no insurer to remit to', async () => {
    const deps = makeDeps([
      invoiceFixture({
        status: 'RECONCILED',
        policyId: null,
        receipts: [receiptFixture()],
      }),
    ]);
    await expect(
      deps.service.recordRemittance('inv-1', {}, actor),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422s when the invoice is not yet reconciled', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'COLLECTED', receipts: [receiptFixture()] }),
    ]);
    deps.invoices.recordRemittance.mockResolvedValueOnce({
      outcome: 'not_reconciled',
    });
    await expect(
      deps.service.recordRemittance('inv-1', {}, actor),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('is an idempotent no-op when the remittance already exists (figures match)', async () => {
    const deps = makeDeps([
      invoiceFixture({
        status: 'REMITTED',
        receipts: [
          receiptFixture({
            remittance: {
              id: 'rem-1',
              organizationId: 'org-1',
              receiptId: 'rcpt-1',
              insurerId: 'ins-1',
              amount: d('120000.000'),
              paymentChannelId: null,
              remittedAt: new Date('2026-09-25T00:00:00.000Z'),
            },
          }),
        ],
      }),
    ]);
    const view = await deps.service.recordRemittance('inv-1', {}, actor);
    expect(view.status).toBe('REMITTED');
    expect(deps.workflow.transition).not.toHaveBeenCalled();
    expect(deps.invoices.recordRemittance).not.toHaveBeenCalled();
  });

  it('409s when a stored remittance disagrees on the figures', async () => {
    const deps = makeDeps([
      invoiceFixture({
        status: 'REMITTED',
        receipts: [
          receiptFixture({
            remittance: {
              id: 'rem-1',
              organizationId: 'org-1',
              receiptId: 'rcpt-1',
              insurerId: 'ins-1',
              amount: d('999.000'),
              paymentChannelId: null,
              remittedAt: new Date('2026-09-25T00:00:00.000Z'),
            },
          }),
        ],
      }),
    ]);
    await expect(
      deps.service.recordRemittance('inv-1', {}, actor),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('resumes a crash between the transition and the remittance write (REMITTED, no remittance)', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'REMITTED', receipts: [receiptFixture()] }),
      invoiceFixture({
        status: 'REMITTED',
        receipts: [
          receiptFixture({
            remittance: {
              id: 'rem-1',
              organizationId: 'org-1',
              receiptId: 'rcpt-1',
              insurerId: 'ins-1',
              amount: d('120000.000'),
              paymentChannelId: null,
              remittedAt: new Date('2026-09-25T00:00:00.000Z'),
            },
          }),
        ],
      }),
    ]);
    const view = await deps.service.recordRemittance('inv-1', {}, actor);
    expect(deps.workflow.transition).not.toHaveBeenCalled();
    expect(deps.invoices.recordRemittance).toHaveBeenCalledTimes(1);
    expect(view.status).toBe('REMITTED');
  });

  it('a lost race on the same instalment resumes (figures are deterministic)', async () => {
    const withRemittance = invoiceFixture({
      status: 'REMITTED',
      receipts: [
        receiptFixture({
          remittance: {
            id: 'rem-1',
            organizationId: 'org-1',
            receiptId: 'rcpt-1',
            insurerId: 'ins-1',
            amount: d('120000.000'),
            paymentChannelId: null,
            remittedAt: new Date('2026-09-25T00:00:00.000Z'),
          },
        }),
      ],
    });
    const deps = makeDeps([
      invoiceFixture({ status: 'RECONCILED', receipts: [receiptFixture()] }),
      withRemittance,
    ]);
    deps.invoices.recordRemittance.mockResolvedValueOnce({
      outcome: 'already_sent',
    });
    const view = await deps.service.recordRemittance('inv-1', {}, actor);
    expect(view.status).toBe('REMITTED');
    expect(view.remittance?.amount).toBe('120000.000');
  });
});

describe('CollectionService in instalments (module 7 items 5 to 8)', () => {
  const first = (over?: Partial<InstalmentFixture>) =>
    instalmentFixture({
      amount: d('60000.000'),
      premiumAmount: d('55000.000'),
      ...over,
    });
  const second = instalmentFixture({
    id: 'inst-2',
    sequence: 2,
    amount: d('69750.000'),
    premiumAmount: d('65000.000'),
  });
  const paid = new Date('2026-09-22T00:00:00.000Z');

  it('asks which instalment rather than guessing the next', async () => {
    const deps = makeDeps([invoiceFixture({ instalments: [first(), second] })]);
    const receipt = { amount: '60000.000', reference: 'R-1' };
    await expect(
      deps.service.recordReceipt('inv-1', receipt, actor),
    ).rejects.toMatchObject({ response: { code: 'INSTALMENT_NEEDED' } });
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        { ...receipt, instalmentId: 'of-another-invoice' },
        actor,
      ),
    ).rejects.toMatchObject({
      response: { code: 'INSTALMENT_NOT_ON_THIS_INVOICE' },
    });
    expect(deps.invoices.recordReceipt).not.toHaveBeenCalled();
  });

  it('sends the first instalment to the insurer while the invoice is still INVOICED', async () => {
    const open = invoiceFixture({
      receipts: [receiptFixture({ amount: d('60000.000') })],
      instalments: [first({ collectedAt: paid, reconciledAt: paid }), second],
    });
    const deps = makeDeps([open]);
    deps.invoices.recordRemittance.mockResolvedValueOnce({
      outcome: 'recorded',
      allRemitted: false,
      remittance: { ...SENT, amount: d('55000.000') },
      movement: MOVEMENT,
    });
    await deps.service.recordRemittance(
      'inv-1',
      { instalmentId: 'inst-1' },
      actor,
    );
    const sent = deps.invoices.recordRemittance.mock.calls[0]?.[0] as {
      instalmentId: string;
      moved: { amount: Prisma.Decimal };
    };
    expect(sent.instalmentId).toBe('inst-1');
    expect(sent.moved.amount.toFixed(3)).toBe('55000.000');
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });

  it('a foreign payment keeps its currency, rate, day and source, and credits dinars', async () => {
    const deps = makeDeps([invoiceFixture()]);
    await deps.service.recordReceipt(
      'inv-1',
      {
        amount: '1000.000',
        currency: 'USD',
        exchangeRate: '0.709',
        rateDate: '2026-09-20',
        rateSource: 'البنك المركزي الأردني',
        reference: 'R-USD',
      },
      actor,
    );
    const written = deps.invoices.recordReceipt.mock.calls[0]?.[0] as {
      amount: Prisma.Decimal;
      moved: Record<string, unknown> & {
        amount: Prisma.Decimal;
        exchangeRate: Prisma.Decimal;
      };
    };
    expect(written.amount.toFixed(3)).toBe('709.000');
    expect(written.moved.amount.toFixed(3)).toBe('1000.000');
    expect(written.moved.exchangeRate.toString()).toBe('0.709');
    expect(written.moved).toMatchObject({
      currency: 'USD',
      rateDate: new Date('2026-09-20T00:00:00.000Z'),
      rateSource: 'البنك المركزي الأردني',
    });
  });

  it('refuses a foreign payment without its rate, and a rate on dinars', async () => {
    const deps = makeDeps([invoiceFixture()]);
    const base = { amount: '10.000', reference: 'R-2' };
    await expect(
      deps.service.recordReceipt('inv-1', { ...base, currency: 'USD' }, actor),
    ).rejects.toMatchObject({
      response: { code: 'FOREIGN_PAYMENT_NEEDS_ITS_RATE' },
    });
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        { ...base, exchangeRate: '0.709' },
        actor,
      ),
    ).rejects.toMatchObject({
      response: { code: 'DINAR_HAS_NO_EXCHANGE_RATE' },
    });
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        {
          ...base,
          currency: 'USD',
          exchangeRate: '0.709',
          rateDate: '2999-01-01',
          rateSource: 'x',
        },
        actor,
      ),
    ).rejects.toMatchObject({ response: { code: 'RATE_DAY_NOT_VALID' } });
    expect(deps.invoices.recordReceipt).not.toHaveBeenCalled();
  });
});

describe('CollectionService — Process 38 payment channels', () => {
  it('records a receipt against an approved customer channel and DERIVES method from it', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'INVOICED' }),
      invoiceFixture({ status: 'COLLECTED' }),
      invoiceFixture({
        status: 'COLLECTED',
        receipts: [receiptFixture({ paymentChannelId: 'pc-1' })],
      }),
    ]);
    deps.channels.findById.mockResolvedValue(channelFixture());
    deps.invoices.recordReceipt.mockResolvedValueOnce({
      outcome: 'recorded',
      allCollected: true,
      receipt: receiptFixture({ paymentChannelId: 'pc-1' }),
      movement: MOVEMENT,
    });
    await deps.service.recordReceipt(
      'inv-1',
      { amount: '129750.000', paymentChannelId: 'pc-1', reference: 'REF-AUTO' },
      actor,
    );
    const arg = deps.invoices.recordReceipt.mock.calls[0]?.[0] as {
      paymentChannelId: string | null;
      method: string | null;
    };
    expect(arg.paymentChannelId).toBe('pc-1');
    expect(arg.method).toBe('bank_transfer'); // derived from the channel
  });

  it('422s a receipt whose channel is disabled', async () => {
    const deps = makeDeps([invoiceFixture({ status: 'INVOICED' })]);
    deps.channels.findById.mockResolvedValue(
      channelFixture({ status: 'disabled' }),
    );
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        {
          amount: '129750.000',
          paymentChannelId: 'pc-1',
          reference: 'REF-AUTO',
        },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });

  it('resumes an idempotent retry even after the channel was later disabled (ordering)', async () => {
    const deps = makeDeps([
      invoiceFixture({
        status: 'COLLECTED',
        receipts: [
          receiptFixture({
            paymentChannelId: 'pc-1',
            method: 'bank_transfer',
            reference: 'BANK-REF-9',
          }),
        ],
      }),
    ]);
    // the channel that recorded the receipt has since been disabled
    deps.channels.findById.mockResolvedValue(
      channelFixture({ status: 'disabled' }),
    );
    const v = await deps.service.recordReceipt(
      'inv-1',
      {
        amount: '129750.000',
        paymentChannelId: 'pc-1',
        reference: 'BANK-REF-9',
      },
      actor,
    );
    expect(v.status).toBe('COLLECTED'); // resumed, not 422
    expect(deps.invoices.recordReceipt).not.toHaveBeenCalled();
  });

  it('422s a receipt whose channel currency differs from the invoice currency', async () => {
    const deps = makeDeps([invoiceFixture({ status: 'INVOICED' })]);
    deps.channels.findById.mockResolvedValue(
      channelFixture({ currency: 'USD' }), // invoice is JOD
    );
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        {
          amount: '129750.000',
          paymentChannelId: 'pc-1',
          reference: 'REF-AUTO',
        },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422s a receipt whose channel belongs to another customer', async () => {
    const deps = makeDeps([invoiceFixture({ status: 'INVOICED' })]);
    deps.channels.findById.mockResolvedValue(
      channelFixture({ customerId: 'someone-else' }),
    );
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        {
          amount: '129750.000',
          paymentChannelId: 'pc-1',
          reference: 'REF-AUTO',
        },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422s a receipt whose explicit method conflicts with the channel type', async () => {
    const deps = makeDeps([invoiceFixture({ status: 'INVOICED' })]);
    deps.channels.findById.mockResolvedValue(channelFixture()); // bank_transfer
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        {
          amount: '129750.000',
          method: 'cheque',
          paymentChannelId: 'pc-1',
          reference: 'REF-AUTO',
        },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('404s a receipt referencing an unknown channel', async () => {
    const deps = makeDeps([invoiceFixture({ status: 'INVOICED' })]);
    deps.channels.findById.mockResolvedValue(null);
    await expect(
      deps.service.recordReceipt(
        'inv-1',
        {
          amount: '129750.000',
          paymentChannelId: 'pc-x',
          reference: 'REF-AUTO',
        },
        actor,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('records a remittance against an approved insurer channel', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'RECONCILED', receipts: [receiptFixture()] }),
      invoiceFixture({ status: 'REMITTED', receipts: [receiptFixture()] }),
      invoiceFixture({
        status: 'REMITTED',
        receipts: [
          receiptFixture({
            remittance: {
              id: 'rem-1',
              organizationId: 'org-1',
              receiptId: 'rcpt-1',
              insurerId: 'ins-1',
              amount: d('120000.000'),
              paymentChannelId: 'pc-ins',
              remittedAt: new Date('2026-09-25T00:00:00.000Z'),
            },
          }),
        ],
      }),
    ]);
    deps.channels.findById.mockResolvedValue(
      channelFixture({
        id: 'pc-ins',
        ownerType: 'insurer',
        customerId: null,
        insurerId: 'ins-1',
      }),
    );
    deps.invoices.recordRemittance.mockResolvedValueOnce({
      outcome: 'recorded',
      allRemitted: true,
      remittance: {
        id: 'rem-1',
        receiptId: 'rcpt-1',
        insurerId: 'ins-1',
        amount: d('120000.000'),
        paymentChannelId: 'pc-ins',
        remittedAt: new Date('2026-09-25T00:00:00.000Z'),
      },
      movement: MOVEMENT,
    });
    await deps.service.recordRemittance(
      'inv-1',
      { paymentChannelId: 'pc-ins' },
      actor,
    );
    const arg = deps.invoices.recordRemittance.mock.calls[0]?.[0] as {
      paymentChannelId: string | null;
    };
    expect(arg.paymentChannelId).toBe('pc-ins');
  });

  it('422s a remittance whose channel belongs to another insurer', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'RECONCILED', receipts: [receiptFixture()] }),
    ]);
    deps.channels.findById.mockResolvedValue(
      channelFixture({
        ownerType: 'insurer',
        customerId: null,
        insurerId: 'other-insurer',
      }),
    );
    await expect(
      deps.service.recordRemittance(
        'inv-1',
        { paymentChannelId: 'pc-x' },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });

  it('409s when a remittance landed concurrently with a different channel ', async () => {
    // transition succeeds, but on reload a remittance with a DIFFERENT channel
    // is already present (a concurrent caller won the race).
    const landed = receiptFixture({
      remittance: {
        id: 'rem-1',
        organizationId: 'org-1',
        receiptId: 'rcpt-1',
        insurerId: 'ins-1',
        amount: d('120000.000'),
        paymentChannelId: 'pc-other',
        remittedAt: new Date('2026-09-25T00:00:00.000Z'),
      },
    });
    const deps = makeDeps([
      invoiceFixture({ status: 'RECONCILED', receipts: [receiptFixture()] }),
      invoiceFixture({ status: 'REMITTED', receipts: [landed] }),
    ]);
    deps.channels.findById.mockResolvedValue(
      channelFixture({
        id: 'pc-ins',
        ownerType: 'insurer',
        customerId: null,
        insurerId: 'ins-1',
      }),
    );
    deps.invoices.recordRemittance.mockResolvedValueOnce({
      outcome: 'already_sent',
    });
    await expect(
      deps.service.recordRemittance(
        'inv-1',
        { paymentChannelId: 'pc-ins' },
        actor,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
