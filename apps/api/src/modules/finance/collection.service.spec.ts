import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '@ibms/db';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { OtherCurrencyService } from './other-currency.service';
import type { PremiumToOfficeRepository } from '../../repositories/premium-to-office.repository';
import { CollectionService } from './collection.service';
import type { MoneySettingsService } from './money-settings.service';
import type { CommissionAccrualService } from '../commission/commission-accrual.service';
import type { MoneyDeclarationService } from './money-declaration.service';
import type { MoneyDeadlineService } from './money-deadline.service';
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
  InstalmentFixture['remittances'][number],
  'instalmentId' | 'moneyMovement' | 'voucher'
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
    policy: null,
    // One instalment for the whole invoice, unless a test says otherwise.
    instalments: over?.instalments ?? [
      instalmentFixture({
        collectedAt: paid.equals('129750.000') ? at : null,
        reconciledAt:
          status === 'RECONCILED' || status === 'REMITTED' ? at : null,
        remittedAt: remittance?.remittedAt ?? null,
        remittedPremium: remittance?.premiumPart ?? d('0'),
        remittedTax: remittance?.taxPart ?? d('0'),
        remittedFees: remittance?.feesPart ?? d('0'),
        remittances: remittance
          ? [
              {
                ...remittance,
                instalmentId: 'inst-1',
                moneyMovement: null,
                voucher: { year: 2026, number: 1, reference: 'TRF-1' },
              },
            ]
          : [],
      }),
    ],
    id: 'inv-1',
    organizationId: 'org-1',
    policyId: over?.policyId === undefined ? 'pol-1' : over.policyId,
    customerId: 'cust-1',
    invoiceType: 'new_business_premium',
    endorsementId: null,
    endorsement: null,
    premiumAmount: d('120000.000'),
    taxAmount: d('9600.000'),
    feesAmount: d('150.000'),
    commissionAmount: d('14400.000'),
    insurerShareRule: 'PREMIUM_TAX_FEES',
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
    taxAmount: d('9600.000'),
    feesAmount: d('150.000'),
    remittedPremium: d('0'),
    remittedTax: d('0'),
    remittedFees: d('0'),
    closedUncollectedAt: null,
    directPayments: [],
    carriedByOffice: null,
    moneyMovements: [],
    cheques: [],
    dueDate: new Date('2026-10-01T00:00:00.000Z'),
    collectedAt: null,
    reconciledAt: null,
    remittedAt: null,
    createdAt: new Date('2026-09-16T00:00:00.000Z'),
    remittances: [],
    ...over,
  };
}

/** The insurer's whole share — premium, tax and fees — already sent (module 8, decision 241/1). */
const SENT: RemittanceFixture = {
  id: 'rem-1',
  organizationId: 'org-1',
  receiptId: 'rcpt-1',
  insurerId: 'ins-1',
  amount: d('129750.000'),
  premiumPart: d('120000.000'),
  taxPart: d('9600.000'),
  feesPart: d('150.000'),
  voucherId: 'v-1',
  paymentChannelId: null,
  returnsRemittanceId: null,
  remittedAt: new Date('2026-09-25T00:00:00.000Z'),
};

/** A transfer as the repository answers it: one line, the whole invoice gone. */
const WRITTEN = {
  outcome: 'recorded' as const,
  voucher: { id: 'v-1', year: 2026, number: 1, totalAmount: d('129750.000') },
  insurerId: 'ins-1',
  allRemitted: { 'inv-1': true },
  lines: [
    {
      remittance: SENT,
      movement: null as unknown,
      invoiceId: 'inv-1',
      instalmentId: 'inst-1',
      customerId: 'cust-1',
    },
  ],
};

/** The real day of a transfer and its own reference (owner decision 241/3). */
const TRANSFER = { transferredOn: '2026-09-25', reference: 'TRF-1' };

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
    voucherId: null,
    cancelledAt: null,
    cancelsReceiptId: null,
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
    policyIdOf: vi.fn().mockResolvedValue('pol-1'),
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
    recordInsurerTransfer: vi.fn().mockResolvedValue({
      ...WRITTEN,
      lines: [{ ...WRITTEN.lines[0], movement: MOVEMENT }],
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
  const commission = { bringQuietly: vi.fn().mockResolvedValue(undefined) };
  const service = new CollectionService(
    invoices as unknown as InvoiceRepository,
    policies as unknown as PolicyRepository,
    channels as unknown as PaymentChannelRepository,
    workflow as unknown as WorkflowTransitionService,
    audit as unknown as AuditService,
    {
      assertMeansUsable: ({ means }: { means: string }) =>
        Promise.resolve(means),
    } as unknown as MoneySettingsService,
    {
      forCollecting: () => Promise.resolve(null),
    } as unknown as MoneyDeclarationService,
    {} as unknown as MoneyDeadlineService,
    commission as unknown as CommissionAccrualService,
    {} as unknown as PremiumToOfficeRepository,
    new OtherCurrencyService(invoices as unknown as InvoiceRepository),
  );
  return { service, invoices, policies, channels, workflow, audit, commission };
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
      { amount: '100000.000', method: 'bank_transfer', reference: 'REF-AUTO' },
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
        {
          amount: '129750.000',
          method: 'bank_transfer',
          reference: 'BANK-REF-9',
        },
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
      { amount: '79750.000', method: 'bank_transfer', reference: 'REF-AUTO' },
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

describe('CollectionService.recordRemittance (Process 32; module 8, decision 241 points 1 and 3)', () => {
  const reconciled = () =>
    invoiceFixture({ status: 'RECONCILED', receipts: [receiptFixture()] });
  const gone = (status: string) =>
    invoiceFixture({
      status,
      receipts: [receiptFixture({ remittance: SENT })],
    });
  type Written = {
    instalmentIds: string[];
    transferredOn: Date;
    reference: string;
    paymentChannelId: string | null;
    assertChannelUsable?: (insurerId: string) => void;
  };
  const written = (deps: ReturnType<typeof makeDeps>) =>
    deps.invoices.recordInsurerTransfer.mock.calls[0]?.[0] as Written;

  it('sends the instalment with the real day of the transfer and its reference, and the status follows', async () => {
    const deps = makeDeps([reconciled(), gone('RECONCILED'), gone('REMITTED')]);
    const view = await deps.service.recordRemittance('inv-1', TRANSFER, actor);
    // The amount is not an input: what goes is what is left of the insurer's share.
    expect(written(deps)).toMatchObject({
      instalmentIds: ['inst-1'],
      transferredOn: new Date('2026-09-25T00:00:00.000Z'),
      reference: 'TRF-1',
    });
    expect(written(deps)).not.toHaveProperty('amount');
    expect(deps.workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({ entityId: 'inv-1', toStatus: 'REMITTED' }),
    );
    // The remittance and its movement of money, each with the customer it is about.
    const audited = deps.audit.record.mock.calls.map(
      ([row]) => row as { entityType: string; customerId?: string },
    );
    expect(audited.map((row) => row.entityType)).toEqual([
      'Remittance',
      'MoneyMovement',
    ]);
    expect(audited.every((row) => row.customerId === 'cust-1')).toBe(true);
    expect(view.remittance?.amount).toBe('129750.000');
    expect(view.insurerShare.left).toBe('0.000');
  });

  it('refuses a day still to come before anything is written', async () => {
    const deps = makeDeps([reconciled()]);
    await expect(
      deps.service.recordRemittance(
        'inv-1',
        { ...TRANSFER, transferredOn: '2999-01-01' },
        actor,
      ),
    ).rejects.toMatchObject({
      response: { code: 'REMITTANCE_DAY_STILL_TO_COME' },
    });
    expect(deps.invoices.recordInsurerTransfer).not.toHaveBeenCalled();
  });

  it.each([
    ['before_its_collection', 'REMITTANCE_BEFORE_ITS_COLLECTION'],
    ['already_sent', 'REMITTANCE_ALREADY_SENT'],
    ['not_collected_in_full', 'REMITTANCE_NEEDS_THE_WHOLE_COLLECTION'],
    ['not_reconciled', 'REMITTANCE_NEEDS_RECONCILIATION'],
    ['has_an_open_difference', 'REMITTANCE_WAITS_FOR_THE_DIFFERENCE'],
    ['no_receipt', 'REMITTANCE_NEEDS_A_COLLECTION'],
    ['another_insurer', 'TRANSFER_IS_TO_ONE_INSURER'],
    ['another_type_of_insurance', 'TRANSFER_IS_OF_ONE_TYPE_OF_INSURANCE'],
    ['no_insurer', 'INVOICE_HAS_NO_POLICY_TO_REMIT'],
    ['cancelled', 'INVOICE_IS_CANCELLED'],
  ])(
    'a transfer refused as %s says %s, and nothing is audited',
    async (why, code) => {
      const deps = makeDeps([reconciled()]);
      deps.invoices.recordInsurerTransfer.mockResolvedValueOnce({
        outcome: 'refused',
        why,
        instalmentId: 'inst-1',
        invoiceId: 'inv-1',
        sequence: 1,
      });
      await expect(
        deps.service.recordRemittance('inv-1', TRANSFER, actor),
      ).rejects.toMatchObject({ response: { code } });
      expect(deps.audit.record).not.toHaveBeenCalled();
      expect(deps.workflow.transition).not.toHaveBeenCalled();
    },
  );

  it('the same transfer sent again writes nothing and audits nothing', async () => {
    const deps = makeDeps([gone('REMITTED')]);
    deps.invoices.recordInsurerTransfer.mockResolvedValueOnce({
      outcome: 'same_transfer',
      voucherId: 'v-1',
    });
    const view = await deps.service.recordRemittance('inv-1', TRANSFER, actor);
    expect(view.remittance?.reference).toBe('TRF-1');
    expect(deps.audit.record).not.toHaveBeenCalled();
    expect(deps.workflow.transition).not.toHaveBeenCalled();
  });

  it('a reference this insurer already has, for other instalments, is refused', async () => {
    const deps = makeDeps([reconciled()]);
    deps.invoices.recordInsurerTransfer.mockResolvedValueOnce({
      outcome: 'reference_taken',
    });
    const refused = deps.service.recordRemittance('inv-1', TRANSFER, actor);
    await expect(refused).rejects.toBeInstanceOf(ConflictException);
    await expect(refused).rejects.toMatchObject({
      response: { code: 'REMITTANCE_REFERENCE_TAKEN' },
    });
  });

  it('applies a move to REMITTED that did not apply with the transfer, on the repeat', async () => {
    const deps = makeDeps([
      gone('RECONCILED'),
      gone('RECONCILED'),
      gone('REMITTED'),
    ]);
    deps.invoices.recordInsurerTransfer.mockResolvedValueOnce({
      outcome: 'same_transfer',
      voucherId: 'v-1',
    });
    const view = await deps.service.recordRemittance('inv-1', TRANSFER, actor);
    expect(deps.workflow.transition).toHaveBeenCalledWith(
      expect.objectContaining({ toStatus: 'REMITTED' }),
    );
    expect(view.status).toBe('REMITTED');
  });

  it('refuses an invoice that names neither a policy nor a company', async () => {
    const deps = makeDeps([
      invoiceFixture({
        status: 'RECONCILED',
        policyId: null,
        receipts: [receiptFixture()],
      }),
    ]);
    await expect(
      deps.service.recordRemittance('inv-1', TRANSFER, actor),
    ).rejects.toMatchObject({
      response: { code: 'INVOICE_HAS_NO_POLICY_TO_REMIT' },
    });
    expect(deps.invoices.recordInsurerTransfer).not.toHaveBeenCalled();
  });

  it('one transfer names every instalment it covers, each once (part 3 item 8)', async () => {
    const deps = makeDeps([gone('REMITTED')]);
    const answer = await deps.service.transferToInsurer(
      { ...TRANSFER, instalmentIds: ['inst-1', 'inst-9', 'inst-1'] },
      actor,
    );
    expect(written(deps).instalmentIds).toEqual(['inst-1', 'inst-9']);
    expect(answer).toMatchObject({
      voucherNumber: '2026/1',
      totalAmount: '129750.000',
      repeated: false,
    });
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
    deps.invoices.recordInsurerTransfer.mockResolvedValueOnce({
      ...WRITTEN,
      allRemitted: { 'inv-1': false },
      lines: [{ ...WRITTEN.lines[0], movement: MOVEMENT }],
    });
    await deps.service.recordRemittance(
      'inv-1',
      { ...TRANSFER, instalmentId: 'inst-1' },
      actor,
    );
    const sent = deps.invoices.recordInsurerTransfer.mock.calls[0]?.[0] as {
      instalmentIds: string[];
    };
    expect(sent.instalmentIds).toEqual(['inst-1']);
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
        method: 'bank_transfer',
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

  it('a transfer on an approved insurer channel names it, and the channel is asked about its insurer', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'RECONCILED', receipts: [receiptFixture()] }),
    ]);
    deps.channels.findById.mockResolvedValue(
      channelFixture({
        id: 'pc-ins',
        ownerType: 'insurer',
        customerId: null,
        insurerId: 'ins-1',
      }),
    );
    await deps.service.recordRemittance(
      'inv-1',
      { ...TRANSFER, paymentChannelId: 'pc-ins' },
      actor,
    );
    const arg = deps.invoices.recordInsurerTransfer.mock.calls[0]?.[0] as {
      paymentChannelId: string | null;
      assertChannelUsable: (insurerId: string) => void;
    };
    expect(arg.paymentChannelId).toBe('pc-ins');
    // Asked by the repository once the insurer is known, before anything is written.
    expect(() => arg.assertChannelUsable('ins-1')).not.toThrow();
    expect(() => arg.assertChannelUsable('other-insurer')).toThrow(
      UnprocessableEntityException,
    );
  });

  it('a channel that was closed refuses a new transfer', async () => {
    const deps = makeDeps([
      invoiceFixture({ status: 'RECONCILED', receipts: [receiptFixture()] }),
    ]);
    deps.channels.findById.mockResolvedValue(
      channelFixture({
        ownerType: 'insurer',
        customerId: null,
        insurerId: 'ins-1',
        status: 'disabled',
      }),
    );
    // The repository runs the question inside its transaction; here it is run the same way.
    deps.invoices.recordInsurerTransfer.mockImplementationOnce(
      (input: { assertChannelUsable?: (insurerId: string) => void }) => {
        input.assertChannelUsable?.('ins-1');
        return Promise.resolve(WRITTEN);
      },
    );
    await expect(
      deps.service.recordRemittance(
        'inv-1',
        { ...TRANSFER, paymentChannelId: 'pc-x' },
        actor,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.workflow.transition).not.toHaveBeenCalled();
    expect(deps.audit.record).not.toHaveBeenCalled();
  });
});
