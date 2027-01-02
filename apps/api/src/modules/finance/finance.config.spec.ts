import { Prisma } from '@ibms/db';
import { describe, expect, it } from 'vitest';
import {
  ageingBucketFor,
  buildCommissionRollup,
  buildInsurerPayables,
  buildProfitability,
  buildReceivablesAgeing,
  computeInvoiceFigures,
  computeVariance,
  daysOverdue,
  derivePaymentChannelView,
  deriveInvoiceView,
  deriveReconExceptionView,
  invoiceAuditSnapshot,
  invoiceFiguresMatch,
  isReconExceptionTransition,
  NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
  paymentChannelAuditSnapshot,
  reconExceptionAuditSnapshot,
  reconExceptionUpdateAuditSnapshot,
  type CommissionRollupEntryRow,
  type CommissionRollupInsurerRow,
  type InsurerObligationRow,
  type InsurerPayableRow,
  type InsurerRemittanceRow,
  type InvoiceInstalmentRow,
  type InvoiceRow,
  type OutstandingInvoiceRow,
  type PaymentChannelRow,
  type ProfitabilityPolicyRow,
  type ProfitabilityRow,
  type ReconExceptionRow,
} from './finance.config';

const d = (v: string) => new Prisma.Decimal(v);

describe('computeInvoiceFigures (Process 31)', () => {
  it('derives commission from the rate and totals premium + tax + fees, the commission beside it', () => {
    const f = computeInvoiceFigures({
      premiumAmount: '1000.000',
      commissionRatePercent: '12.5',
      taxAmount: '160.000',
      feesAmount: '25.000',
    });
    expect(f.premiumAmount.toFixed(3)).toBe('1000.000');
    expect(f.commissionAmount?.toFixed(3)).toBe('125.000'); // 1000 * 12.5%
    expect(f.taxAmount.toFixed(3)).toBe('160.000');
    expect(f.feesAmount.toFixed(3)).toBe('25.000');
    // 1000 + 160 + 25 — ⛔ the commission is not in it
    expect(f.totalAmount.toFixed(3)).toBe('1185.000');
  });

  it('defaults fees / tax to zero contributions and still does not net the commission', () => {
    const f = computeInvoiceFigures({
      premiumAmount: '2500.500',
      commissionRatePercent: '15',
      taxAmount: '0',
      feesAmount: '0',
    });
    expect(f.commissionAmount?.toFixed(3)).toBe('375.075'); // 2500.5 * 15%
    expect(f.totalAmount.toFixed(3)).toBe('2500.500');
  });

  it('quantizes the commission half-up at the third decimal place', () => {
    // 333.335 * 12.5% = 41.666875 -> HALF_UP at 3dp -> 41.667
    const f = computeInvoiceFigures({
      premiumAmount: '333.335',
      commissionRatePercent: '12.5',
      taxAmount: '0',
      feesAmount: '0',
    });
    expect(f.commissionAmount?.toFixed(3)).toBe('41.667');
    expect(f.totalAmount.toFixed(3)).toBe('333.335');
  });

  it('a zero commission rate leaves the total gross', () => {
    const f = computeInvoiceFigures({
      premiumAmount: '900.000',
      commissionRatePercent: '0',
      taxAmount: '50.000',
      feesAmount: '10.000',
    });
    expect(f.commissionAmount?.toFixed(3)).toBe('0.000');
    expect(f.totalAmount.toFixed(3)).toBe('960.000');
  });
});

describe('invoiceFiguresMatch', () => {
  const base = {
    premiumAmount: d('1000.000'),
    taxAmount: d('160.000'),
    feesAmount: d('25.000'),
    commissionAmount: d('125.000'),
    totalAmount: d('1185.000'),
    dueDate: new Date('2026-10-01T00:00:00.000Z'),
  };

  it('is true for byte-identical figures + due date', () => {
    expect(invoiceFiguresMatch(base, { ...base })).toBe(true);
  });

  it('is false when any figure differs', () => {
    expect(
      invoiceFiguresMatch(base, { ...base, feesAmount: d('30.000') }),
    ).toBe(false);
  });

  it('is false when only the due date differs', () => {
    expect(
      invoiceFiguresMatch(base, {
        ...base,
        dueDate: new Date('2026-10-02T00:00:00.000Z'),
      }),
    ).toBe(false);
  });

  it('treats differently-scaled equal amounts as equal', () => {
    expect(
      invoiceFiguresMatch(
        { ...base, premiumAmount: d('1000') },
        { ...base, premiumAmount: d('1000.000') },
      ),
    ).toBe(true);
  });
});

describe('deriveInvoiceView', () => {
  const row: InvoiceRow = {
    id: 'inv-1',
    policyId: 'pol-1',
    customerId: 'cust-1',
    invoiceType: NEW_BUSINESS_PREMIUM_INVOICE_TYPE,
    endorsementId: null,
    premiumAmount: d('1000'),
    taxAmount: d('160'),
    feesAmount: d('25'),
    commissionAmount: d('125'),
    totalAmount: d('1185'),
    currency: 'JOD',
    dueDate: new Date('2026-10-01T00:00:00.000Z'),
    status: 'INVOICED',
    createdAt: new Date('2026-09-02T10:00:00.000Z'),
    numberSeries: 'GENERAL',
    numberYear: 2026,
    numberInSeries: 14,
    totalBeforeGrossCorrection: null,
    commissionBeforeGrossCorrection: null,
    grossCorrectedAt: null,
    cancelledAt: null,
    cancelReason: null,
    splitReason: null,
    insurerShareRule: 'PREMIUM_TAX_FEES',
  };

  /** The whole invoice in one instalment. */
  const whole: InvoiceInstalmentRow = {
    id: 'inst-1',
    sequence: 1,
    amount: d('1185'),
    premiumAmount: d('1000'),
    taxAmount: d('160'),
    feesAmount: d('25'),
    remittedPremium: d('0'),
    remittedTax: d('0'),
    remittedFees: d('0'),
    dueDate: new Date('2026-10-01T00:00:00.000Z'),
    collectedAt: new Date('2026-10-03T09:00:00.000Z'),
    reconciledAt: null,
    remittedAt: null,
    remittances: [],
  };

  it('one of two instalments sent is not the invoice sent; what went so far is said (module 7 item 5)', () => {
    const v = deriveInvoiceView({
      ...row,
      receipts: [
        {
          id: 'rcpt-1',
          instalmentId: 'inst-1',
          amount: d('600'),
          method: null,
          paymentChannelId: null,
          receivedAt: new Date('2026-10-03T09:00:00.000Z'),
        },
      ],
      instalments: [
        {
          ...whole,
          amount: d('600'),
          premiumAmount: d('506.329'),
          taxAmount: d('81.013'),
          feesAmount: d('12.658'),
          remittedPremium: d('506.329'),
          remittedTax: d('81.013'),
          remittedFees: d('12.658'),
          remittedAt: new Date('2026-10-05T00:00:00.000Z'),
          remittances: [
            {
              id: 'rem-1',
              amount: d('600'),
              premiumPart: d('506.329'),
              taxPart: d('81.013'),
              feesPart: d('12.658'),
              insurerId: 'ins-1',
              paymentChannelId: null,
              remittedAt: new Date('2026-10-05T00:00:00.000Z'),
            },
          ],
        },
        {
          ...whole,
          id: 'inst-2',
          sequence: 2,
          amount: d('585'),
          premiumAmount: d('493.671'),
          taxAmount: d('78.987'),
          feesAmount: d('12.342'),
          collectedAt: null,
        },
      ],
    });
    expect(v.remittance).toBeNull();
    // Module 8: the whole instalment went — its premium, its tax and its fees.
    expect(v.remittedAmount).toBe('600.000');
    expect(v.insurerShare).toMatchObject({
      total: '1185.000',
      sent: '600.000',
      left: '585.000',
    });
    expect(v.instalments.map((n) => n.insurerShare.left)).toEqual([
      '0.000',
      '585.000',
    ]);
    expect(
      v.instalments.map((n) => [n.collectedAmount, n.outstandingAmount]),
    ).toEqual([
      ['600.000', '0.000'],
      ['0.000', '585.000'],
    ]);
  });

  it('renders every money field as a fixed 3dp string and the dates as ISO; no receipt / remittance yet', () => {
    const v = deriveInvoiceView(row);
    expect(v).toEqual({
      id: 'inv-1',
      policyId: 'pol-1',
      customerId: 'cust-1',
      invoiceType: 'new_business_premium',
      endorsement: null,
      premiumAmount: '1000.000',
      taxAmount: '160.000',
      feesAmount: '25.000',
      commissionAmount: '125.000',
      totalAmount: '1185.000',
      currency: 'JOD',
      dueDate: '2026-10-01T00:00:00.000Z',
      status: 'INVOICED',
      createdAt: '2026-09-02T10:00:00.000Z',
      invoiceNumber: { series: 'GENERAL', year: 2026, sequence: 14 },
      // Module 8 (owner decision 241/1): the premium with its tax and its fees.
      insurerShare: {
        premium: '1000.000',
        tax: '160.000',
        fees: '25.000',
        total: '1185.000',
        sent: '0.000',
        left: '1185.000',
        leftPremium: '1000.000',
        leftTax: '160.000',
        leftFees: '25.000',
      },
      insurerShareRule: 'PREMIUM_TAX_FEES',
      grossCorrection: null,
      cancellation: null,
      receipts: [],
      receipt: null,
      collectedAmount: '0.000',
      outstandingAmount: '1185.000',
      fullyCollected: false,
      remittance: null,
      remittedAmount: '0.000',
      paidDirectAmount: '0.000',
      closedUncollectedAmount: '0.000',
      instalments: [],
      movements: [],
      openingBalance: null,
      splitReason: null,
    });
  });

  it('surfaces the collection receipt and its remittance once present (Process 32)', () => {
    const v = deriveInvoiceView({
      ...row,
      status: 'REMITTED',
      receipts: [
        {
          id: 'rcpt-1',
          instalmentId: 'inst-1',
          amount: d('1185'),
          method: 'bank_transfer',
          paymentChannelId: 'pc-cust-1',
          receivedAt: new Date('2026-10-03T09:00:00.000Z'),
        },
      ],
      instalments: [
        {
          ...whole,
          remittedPremium: d('1000'),
          remittedTax: d('160'),
          remittedFees: d('25'),
          remittedAt: new Date('2026-10-05T00:00:00.000Z'),
          remittances: [
            {
              id: 'rem-1',
              amount: d('1185'),
              premiumPart: d('1000'),
              taxPart: d('160'),
              feesPart: d('25'),
              insurerId: 'ins-1',
              paymentChannelId: 'pc-ins-1',
              remittedAt: new Date('2026-10-05T00:00:00.000Z'),
              voucher: { year: 2026, number: 3, reference: 'TRF-77' },
            },
          ],
        },
      ],
    });
    expect(v.receipt).toEqual({
      id: 'rcpt-1',
      instalmentId: 'inst-1',
      amount: '1185.000',
      method: 'bank_transfer',
      paymentChannelId: 'pc-cust-1',
      receivedAt: '2026-10-03T09:00:00.000Z',
      cancelledAt: null,
      takesBack: false,
    });
    expect(v.remittance).toEqual({
      id: 'rem-1',
      amount: '1185.000',
      premiumPart: '1000.000',
      taxPart: '160.000',
      feesPart: '25.000',
      insurerId: 'ins-1',
      paymentChannelId: 'pc-ins-1',
      // The real day of the transfer, the paper it is on and its own reference (241/3).
      remittedAt: '2026-10-05T00:00:00.000Z',
      voucherNumber: '2026/3',
      reference: 'TRF-77',
      returned: false,
    });
    expect(v.insurerShare.left).toBe('0.000');
  });

  it('a receipt with no remittance yet leaves remittance null', () => {
    const v = deriveInvoiceView({
      ...row,
      status: 'COLLECTED',
      receipts: [
        {
          id: 'rcpt-1',
          instalmentId: 'inst-1',
          amount: d('1185'),
          method: null,
          paymentChannelId: null,
          receivedAt: new Date('2026-10-03T09:00:00.000Z'),
        },
      ],
      instalments: [whole],
    });
    expect(v.receipt?.method).toBeNull();
    expect(v.receipt?.paymentChannelId).toBeNull();
    expect(v.remittance).toBeNull();
  });
});

describe('daysOverdue / ageingBucketFor (Process 33)', () => {
  const asOf = new Date('2026-09-03T00:00:00.000Z');
  const DAY = 24 * 60 * 60 * 1000;
  const due = (offsetDays: number) =>
    new Date(Date.UTC(2026, 8, 3) + offsetDays * DAY);

  it('counts whole calendar days past the reference date, negative when not yet due', () => {
    expect(daysOverdue(due(0), asOf)).toBe(0); // due exactly today
    expect(daysOverdue(due(-1), asOf)).toBe(1);
    expect(daysOverdue(due(-45), asOf)).toBe(45);
    expect(daysOverdue(due(10), asOf)).toBe(-10); // due in 10 days
  });

  it('ignores the wall-clock time the reference instant carries', () => {
    const asOfLate = new Date('2026-09-03T23:30:00.000Z');
    expect(daysOverdue(due(-1), asOfLate)).toBe(1);
  });

  it('maps a days-overdue count to the 30 / 60 / 90 bucket', () => {
    expect(ageingBucketFor(-10)).toBe('current');
    expect(ageingBucketFor(0)).toBe('current');
    expect(ageingBucketFor(1)).toBe('d1_30');
    expect(ageingBucketFor(30)).toBe('d1_30');
    expect(ageingBucketFor(31)).toBe('d31_60');
    expect(ageingBucketFor(60)).toBe('d31_60');
    expect(ageingBucketFor(61)).toBe('d61_90');
    expect(ageingBucketFor(90)).toBe('d61_90');
    expect(ageingBucketFor(91)).toBe('d90_plus');
  });
});

describe('buildReceivablesAgeing (Process 33)', () => {
  const asOf = new Date('2026-09-03T00:00:00.000Z');
  const DAY = 24 * 60 * 60 * 1000;
  const due = (offsetDays: number) =>
    new Date(Date.UTC(2026, 8, 3) + offsetDays * DAY);

  const inv = (
    over: Partial<OutstandingInvoiceRow> &
      Pick<
        OutstandingInvoiceRow,
        'id' | 'customerId' | 'totalAmount' | 'dueDate'
      >,
  ): OutstandingInvoiceRow => ({
    customerLegalName: `Cust ${over.customerId}`,
    isOpeningBalance: false,
    currency: 'JOD',
    // Ageing buckets the OUTSTANDING balance; unless a case is exercising a
    // part payment it equals the invoiced total.
    outstandingAmount: over.totalAmount,
    ...over,
  });

  it('keeps an opening balance apart from new business (module 7 item 16)', () => {
    const one = { customerId: 'A', dueDate: due(-40) };
    const report = buildReceivablesAgeing({
      closedUncollected: new Prisma.Decimal(0),
      asOf,
      invoices: [
        inv({ ...one, id: 'new', totalAmount: '100.000' }),
        inv({
          ...one,
          id: 'old',
          totalAmount: '700.000',
          isOpeningBalance: true,
        }),
      ],
    });
    expect(report.totals).toMatchObject({
      outstandingTotal: '100.000',
      d31_60: '100.000',
      invoiceCount: 1,
    });
    expect(report.openingBalances.totals).toMatchObject({
      outstandingTotal: '700.000',
      d31_60: '700.000',
      invoiceCount: 1,
    });
  });

  it('groups by customer, buckets each invoice, and pools the totals', () => {
    const report = buildReceivablesAgeing({
      closedUncollected: new Prisma.Decimal(0),
      asOf,
      invoices: [
        inv({
          id: 'a1',
          customerId: 'A',
          totalAmount: '1000.000',
          dueDate: due(-91),
        }),
        inv({
          id: 'a2',
          customerId: 'A',
          totalAmount: '500.000',
          dueDate: due(5),
        }),
        inv({
          id: 'b1',
          customerId: 'B',
          totalAmount: '2000.000',
          dueDate: due(-5),
        }),
      ],
    });

    expect(report.asOf).toBe('2026-09-03T00:00:00.000Z');
    expect(report.currency).toBe('JOD');

    // worst-first: A (91 days overdue) before B (5 days)
    expect(report.rows.map((r) => r.customerId)).toEqual(['A', 'B']);

    const a = report.rows[0];
    expect(a).toMatchObject({
      customerId: 'A',
      current: '500.000',
      d1_30: '0.000',
      d31_60: '0.000',
      d61_90: '0.000',
      d90_plus: '1000.000',
      outstandingTotal: '1500.000',
      invoiceCount: 2,
      oldestDaysOverdue: 91,
      oldestDueDate: due(-91).toISOString(),
    });

    expect(report.rows[1]).toMatchObject({
      customerId: 'B',
      d1_30: '2000.000',
      outstandingTotal: '2000.000',
      invoiceCount: 1,
      oldestDaysOverdue: 5,
    });

    expect(report.totals).toEqual({
      current: '500.000',
      d1_30: '2000.000',
      d31_60: '0.000',
      d61_90: '0.000',
      d90_plus: '1000.000',
      outstandingTotal: '3500.000',
      invoiceCount: 3,
      customerCount: 2,
    });
  });

  it('breaks an equal-age tie by outstanding balance, then by name', () => {
    const report = buildReceivablesAgeing({
      closedUncollected: new Prisma.Decimal(0),
      asOf,
      invoices: [
        inv({
          id: 'c',
          customerId: 'C',
          totalAmount: '1000.000',
          dueDate: due(-10),
        }),
        inv({
          id: 'd',
          customerId: 'D',
          totalAmount: '3000.000',
          dueDate: due(-10),
        }),
        inv({
          id: 'e',
          customerId: 'E',
          totalAmount: '3000.000',
          dueDate: due(-10),
        }),
      ],
    });
    // same age → larger balance first (D, E), then name asc among equal balances
    expect(report.rows.map((r) => r.customerId)).toEqual(['D', 'E', 'C']);
  });

  it('breaks a fully-tied age/balance by Arabic-locale name order, not a naive one (Part F item #4)', () => {
    // "إبراهيم" (Ibrahim) sorts BEFORE "أحمد" (Ahmad) under a genuine 'ar'
    // collation, but AFTER it under 'en' (or an unspecified/codepoint-order
    // comparison) — a real, empirically-verified divergence (Node's ICU),
    // not an artificial fixture. Proves the code actually passes 'ar', not
    // just that customer names happen to render correctly either way.
    const report = buildReceivablesAgeing({
      closedUncollected: new Prisma.Decimal(0),
      asOf,
      invoices: [
        inv({
          id: 'f',
          customerId: 'F',
          customerLegalName: 'أحمد للتجارة',
          totalAmount: '1000.000',
          dueDate: due(-10),
        }),
        inv({
          id: 'g',
          customerId: 'G',
          customerLegalName: 'إبراهيم للتأمين',
          totalAmount: '1000.000',
          dueDate: due(-10),
        }),
      ],
    });
    expect(report.rows.map((r) => r.customerId)).toEqual(['G', 'F']);
  });

  it('is empty (zeroed totals) when nothing is outstanding', () => {
    const report = buildReceivablesAgeing({
      closedUncollected: new Prisma.Decimal(0),
      asOf,
      invoices: [],
    });
    expect(report.rows).toEqual([]);
    expect(report.totals).toEqual({
      current: '0.000',
      d1_30: '0.000',
      d31_60: '0.000',
      d61_90: '0.000',
      d90_plus: '0.000',
      outstandingTotal: '0.000',
      invoiceCount: 0,
      customerCount: 0,
    });
  });

  it('normalises the asOf output to UTC midnight', () => {
    const report = buildReceivablesAgeing({
      closedUncollected: new Prisma.Decimal(0),
      asOf: new Date('2026-09-03T14:22:00.000Z'),
      invoices: [],
    });
    expect(report.asOf).toBe('2026-09-03T00:00:00.000Z');
  });
});

describe('buildInsurerPayables (Process 34)', () => {
  const asOf = new Date('2026-09-03T00:00:00.000Z');
  const DAY = 24 * 60 * 60 * 1000;
  const collected = (offsetDays: number) =>
    new Date(Date.UTC(2026, 8, 3) + offsetDays * DAY);

  const obl = (
    over: Partial<InsurerObligationRow> &
      Pick<
        InsurerObligationRow,
        'invoiceId' | 'insurerId' | 'premiumAmount' | 'collectedAt'
      >,
  ): InsurerObligationRow => ({
    instalmentId: over.invoiceId,
    series: 'GENERAL',
    insurerName: `Insurer ${over.insurerId}`,
    isOpeningBalance: false,
    insurerNameAr: `شركة ${over.insurerId}`,
    taxAmount: '0.000',
    feesAmount: '0.000',
    remittedPremium: '0.000',
    remittedTax: '0.000',
    remittedFees: '0.000',
    insurerShareRule: 'PREMIUM_TAX_FEES',
    ...over,
  });

  const rem = (
    over: Partial<InsurerRemittanceRow> &
      Pick<
        InsurerRemittanceRow,
        'remittanceId' | 'insurerId' | 'amount' | 'remittedAt'
      >,
  ): InsurerRemittanceRow => ({
    insurerName: `Insurer ${over.insurerId}`,
    isOpeningBalance: false,
    insurerNameAr: `شركة ${over.insurerId}`,
    ...over,
  });

  it('keeps what is owed out of an opening balance apart (module 7 item 16)', () => {
    const report = buildInsurerPayables({
      asOf,
      obligations: [
        obl({
          invoiceId: 'new',
          insurerId: 'A',
          premiumAmount: '1000.000',
          collectedAt: collected(-3),
        }),
        obl({
          invoiceId: 'old',
          insurerId: 'A',
          premiumAmount: '250.000',
          collectedAt: collected(-9),
          isOpeningBalance: true,
        }),
      ],
      remittances: [],
    });
    expect(report.totals.outstandingAmount).toBe('1000.000');
    expect(report.openingBalances.totals.outstandingAmount).toBe('250.000');
    expect(report.openingBalances.rows).toHaveLength(1);
  });

  it('counts an invoice once, in the total as in its row, whatever number of its instalments waits', () => {
    const report = buildInsurerPayables({
      asOf,
      obligations: [-9, -3].map((day) =>
        obl({
          invoiceId: 'parts',
          insurerId: 'A',
          premiumAmount: '500.000',
          collectedAt: collected(day),
        }),
      ),
      remittances: [],
    });
    expect(report.rows[0]).toMatchObject({
      outstandingAmount: '1000.000',
      outstandingCount: 1,
    });
    expect(report.totals.outstandingCount).toBe(1);
  });

  it('groups by insurer, owes the whole premium, and pools both sides', () => {
    const report = buildInsurerPayables({
      asOf,
      obligations: [
        obl({
          invoiceId: 'a1',
          insurerId: 'A',
          premiumAmount: '100000.000',
          collectedAt: collected(-40),
        }),
        obl({
          invoiceId: 'a2',
          insurerId: 'A',
          premiumAmount: '50000.000',
          collectedAt: collected(-5),
        }),
      ],
      remittances: [
        rem({
          remittanceId: 'ra',
          insurerId: 'A',
          amount: '30000.000',
          remittedAt: collected(-30),
        }),
        rem({
          remittanceId: 'rb',
          insurerId: 'B',
          amount: '10000.000',
          remittedAt: collected(-2),
        }),
      ],
    });

    expect(report.asOf).toBe('2026-09-03T00:00:00.000Z');
    expect(report.currency).toBe('JOD');
    // worst-first: A has a 40-day-old obligation, B has none outstanding
    expect(report.rows.map((r) => r.insurerId)).toEqual(['A', 'B']);

    expect(report.rows[0]).toMatchObject({
      insurerId: 'A',
      outstandingAmount: '150000.000', // 100000 + 50000
      outstandingCount: 2,
      oldestCollectedAt: collected(-40).toISOString(),
      oldestDaysOutstanding: 40,
      remittedAmount: '30000.000',
      remittedCount: 1,
    });
    expect(report.rows[1]).toMatchObject({
      insurerId: 'B',
      outstandingAmount: '0.000',
      outstandingCount: 0,
      oldestCollectedAt: null,
      oldestDaysOutstanding: -1,
      remittedAmount: '10000.000',
      remittedCount: 1,
    });

    expect(report.totals).toEqual({
      outstandingAmount: '150000.000',
      outstandingCount: 2,
      remittedAmount: '40000.000',
      remittedCount: 2,
      insurerCount: 2,
    });
  });

  it('computes what is owed through money.util (quantized), never re-typed', () => {
    const report = buildInsurerPayables({
      asOf,
      obligations: [
        obl({
          invoiceId: 'x',
          insurerId: 'X',
          premiumAmount: '1000.5',
          collectedAt: collected(-1),
        }),
      ],
      remittances: [],
    });
    expect(report.rows[0]?.outstandingAmount).toBe('1000.500');
  });

  it('breaks an equal-age tie by amount owed, then by insurer name', () => {
    const report = buildInsurerPayables({
      asOf,
      obligations: [
        // Z: same age + same amount as X -> falls through to the name tie-break
        obl({
          invoiceId: 'z',
          insurerId: 'Z',
          premiumAmount: '1000.000',
          collectedAt: collected(-10),
        }),
        obl({
          invoiceId: 'x',
          insurerId: 'X',
          premiumAmount: '1000.000',
          collectedAt: collected(-10),
        }),
        obl({
          invoiceId: 'd',
          insurerId: 'D',
          premiumAmount: '3000.000',
          collectedAt: collected(-10),
        }),
      ],
      remittances: [],
    });
    // D first (larger amount), then X before Z (equal age + amount -> name asc)
    expect(report.rows.map((r) => r.insurerId)).toEqual(['D', 'X', 'Z']);
  });

  it('is empty (zeroed totals) when nothing is owed or remitted', () => {
    const report = buildInsurerPayables({
      asOf,
      obligations: [],
      remittances: [],
    });
    expect(report.rows).toEqual([]);
    expect(report.totals).toEqual({
      outstandingAmount: '0.000',
      outstandingCount: 0,
      remittedAmount: '0.000',
      remittedCount: 0,
      insurerCount: 0,
    });
  });

  it('normalises the asOf output to UTC midnight', () => {
    const report = buildInsurerPayables({
      asOf: new Date('2026-09-03T14:22:00.000Z'),
      obligations: [],
      remittances: [],
    });
    expect(report.asOf).toBe('2026-09-03T00:00:00.000Z');
  });
  /**
   * Contents §أ row ١١ — the insurer's Arabic name travels with the payables row.
   *
   * ⚠️ IT CANNOT DISAGREE HERE, and that is the point of asserting it: the group key IS
   * `insurerId`, so every obligation and every remittance in a row is the same insurer. The
   * `unanimousGroupName` rule is used anyway, uniformly with the by-line groupings, so there is
   * no second branch to get wrong — and this test says what the uniform rule yields here.
   */
  it('§أ-١١ — each payables row carries the insurer Arabic name', () => {
    const report = buildInsurerPayables({
      asOf,
      obligations: [
        obl({
          invoiceId: 'inv-1',
          insurerId: 'ins-1',
          premiumAmount: d('1000.000'),
          collectedAt: collected(-10),
        }),
      ],
      remittances: [
        rem({
          remittanceId: 'rem-1',
          insurerId: 'ins-1',
          amount: d('400.000'),
          remittedAt: collected(-5),
        }),
      ],
    });
    expect(report.rows).toHaveLength(1);
    expect(report.rows[0].insurerName).toBe('Insurer ins-1');
    expect(report.rows[0].insurerNameAr).toBe('شركة ins-1');
  });

  /**
   * 🔴 AND EVERY FIGURE READS EXACTLY AS BEFORE — asserted as an invariance over the whole
   * function rather than as a snapshot of this fixture. Every field but `insurerNameAr` must be
   * deeply equal with the Arabic names present and with them nulled, totals included.
   */
  it('§أ-١١ — the Arabic name cannot move any payables figure', () => {
    const obligations = [
      obl({
        invoiceId: 'inv-1',
        insurerId: 'ins-1',
        premiumAmount: d('1000.000'),
        collectedAt: collected(-10),
      }),
      obl({
        invoiceId: 'inv-2',
        insurerId: 'ins-2',
        premiumAmount: d('5000.000'),
        collectedAt: collected(-40),
      }),
    ];
    const remittances = [
      rem({
        remittanceId: 'rem-1',
        insurerId: 'ins-1',
        amount: d('400.000'),
        remittedAt: collected(-5),
      }),
    ];

    const withAr = buildInsurerPayables({ asOf, obligations, remittances });
    const withoutAr = buildInsurerPayables({
      asOf,
      obligations: obligations.map((o) => ({ ...o, insurerNameAr: null })),
      remittances: remittances.map((r) => ({ ...r, insurerNameAr: null })),
    });

    expect(withAr.totals).toEqual(withoutAr.totals);
    expect(withAr.asOf).toBe(withoutAr.asOf);
    expect(withAr.currency).toBe(withoutAr.currency);
    const figuresOnly = (r: InsurerPayableRow) => ({
      ...r,
      insurerNameAr: null,
    });
    expect(withAr.rows.map(figuresOnly)).toEqual(
      withoutAr.rows.map(figuresOnly),
    );
    // Non-vacuity: the two runs really do differ, or the comparison above proves nothing.
    expect(withAr.rows.map((r) => r.insurerNameAr)).not.toEqual(
      withoutAr.rows.map((r) => r.insurerNameAr),
    );
  });
});

describe('invoiceAuditSnapshot', () => {
  it('carries ids + money as fixed strings + the rate applied, no free text', () => {
    const snap = invoiceAuditSnapshot({
      invoiceId: 'inv-1',
      policyId: 'pol-1',
      customerId: 'cust-1',
      invoiceType: 'new_business_premium',
      premiumAmount: d('1000'),
      taxAmount: d('160'),
      feesAmount: d('25'),
      commissionAmount: d('125'),
      totalAmount: d('1185'),
      commissionRatePercent: '12.50',
      currency: 'JOD',
      dueDate: new Date('2026-10-01T00:00:00.000Z'),
      status: 'INVOICED',
      instalments: [
        {
          sequence: 1,
          amount: d('1185'),
          dueDate: new Date('2026-10-01T00:00:00.000Z'),
        },
      ],
      splitReason: null,
    });
    expect(snap).toMatchObject({
      instalments: [
        {
          sequence: 1,
          amount: '1185.000',
          dueDate: '2026-10-01T00:00:00.000Z',
        },
      ],
      invoiceId: 'inv-1',
      policyId: 'pol-1',
      premiumAmount: '1000.000',
      commissionAmount: '125.000',
      totalAmount: '1185.000',
      commissionRatePercent: '12.50',
      dueDate: '2026-10-01T00:00:00.000Z',
      status: 'INVOICED',
    });
  });
});

describe('PaymentChannel view + audit (Process 38)', () => {
  const base: PaymentChannelRow = {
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
  };

  it('derivePaymentChannelView renders isActive + ISO dates + the masked fragment', () => {
    expect(
      derivePaymentChannelView(
        base,
        /* ⚠️ A PAIR SINCE WALK FINDING F6 — the map carries both names now, and a CUSTOMER has no
           Arabic half (its `legalName` is what the office typed). */
        new Map([['cust-1', { name: 'شركة اليرموك للتأمين', nameAr: null }]]),
      ),
    ).toEqual({
      id: 'pc-1',
      ownerType: 'customer',
      customerId: 'cust-1',
      insurerId: null,
      ownerName: 'شركة اليرموك للتأمين',
      ownerNameAr: null,
      channelType: 'bank_transfer',
      label: 'Primary JOD',
      bankName: 'Cairo Amman Bank',
      accountLast4: '1234',
      currency: 'JOD',
      status: 'active',
      isActive: true,
      disabledAt: null,
      createdAt: '2026-09-01T00:00:00.000Z',
    });
  });

  it('a disabled channel is not active', () => {
    const v = derivePaymentChannelView(
      {
        ...base,
        status: 'disabled',
        disabledAt: new Date('2026-10-01T00:00:00.000Z'),
      },
      new Map(),
    );
    expect(v.isActive).toBe(false);
    expect(v.disabledAt).toBe('2026-10-01T00:00:00.000Z');
  });

  /* ITEM 1 — THE EITHER-OR, both ways round, because ONE Map keyed on whichever id is set is the
   * whole design and a test exercising only the customer side would pass against an implementation
   * that read `customerId` alone. */
  it('names an INSURER owner from the same map', () => {
    const v = derivePaymentChannelView(
      { ...base, ownerType: 'insurer', customerId: null, insurerId: 'ins-1' },
      new Map([
        ['ins-1', { name: 'Jordan Insurance Co', nameAr: 'الأردنية للتأمين' }],
      ]),
    );
    expect(v.ownerName).toBe('Jordan Insurance Co');
    /* ⟶ AND THE ARABIC HALF TRAVELS WITH IT — walk finding F6: the screen could not render
       an Arabic company name because this view had no field to carry one. */
    expect(v.ownerNameAr).toBe('الأردنية للتأمين');
  });

  /* `PaymentChannel` carries no foreign key to either owner — the service checks existence in
   * application code — so a dangling id is a REAL state. It reports no name, never the uuid. */
  it('reports NO owner name rather than the uuid when the owning row is gone', () => {
    const v = derivePaymentChannelView(base, new Map());
    expect(v.ownerName).toBeNull();
    expect(v.ownerName).not.toBe(base.customerId);
  });

  it('paymentChannelAuditSnapshot carries metadata but NEVER accountLast4', () => {
    const snap = paymentChannelAuditSnapshot({
      channelId: 'pc-1',
      ownerType: 'insurer',
      customerId: null,
      insurerId: 'ins-1',
      channelType: 'cheque',
      label: 'Insurer settlement account',
      bankName: 'Arab Bank',
      status: 'active',
    });
    expect(snap).toEqual({
      channelId: 'pc-1',
      ownerType: 'insurer',
      customerId: null,
      insurerId: 'ins-1',
      channelType: 'cheque',
      label: 'Insurer settlement account',
      bankName: 'Arab Bank',
      status: 'active',
    });
    expect(JSON.stringify(snap)).not.toContain('1234');
    expect(Object.keys(snap)).not.toContain('accountLast4');
  });
});

describe('computeVariance (Process 39)', () => {
  it('is insurerStatementAmount − brokerRecordAmount, exact to the fils', () => {
    // the money-decimal-jod.md example: statement 100000, broker 95000
    expect(computeVariance('100000.000', '95000.000').toFixed(3)).toBe(
      '5000.000',
    );
  });
  it('is negative when the insurer says less than the broker recorded', () => {
    expect(computeVariance('95000.000', '100000.000').toFixed(3)).toBe(
      '-5000.000',
    );
  });
  it('is exactly zero (not rounded away) when the figures agree', () => {
    expect(computeVariance('105600.000', '105600.000').toFixed(3)).toBe(
      '0.000',
    );
  });
  it('keeps a sub-fils-looking variance at full precision', () => {
    expect(computeVariance('105600.001', '105600.000').toFixed(3)).toBe(
      '0.001',
    );
  });
});

describe('isReconExceptionTransition (Process 39)', () => {
  it('allows open -> investigating | resolved and investigating -> resolved', () => {
    expect(isReconExceptionTransition('open', 'investigating')).toBe(true);
    expect(isReconExceptionTransition('open', 'resolved')).toBe(true);
    expect(isReconExceptionTransition('investigating', 'resolved')).toBe(true);
  });
  it('rejects resolved -> anything, investigating -> open, and an unknown from', () => {
    expect(isReconExceptionTransition('resolved', 'investigating')).toBe(false);
    expect(isReconExceptionTransition('resolved', 'resolved')).toBe(false);
    expect(isReconExceptionTransition('investigating', 'investigating')).toBe(
      false,
    );
    expect(isReconExceptionTransition('nonsense', 'resolved')).toBe(false);
  });
});

describe('ReconciliationException view + audit (Process 39)', () => {
  const base: ReconExceptionRow = {
    id: 're-1',
    invoiceId: 'inv-1',
    instalmentId: null,
    insurerStatementAmount: d('100000'),
    brokerRecordAmount: d('95000'),
    varianceAmount: d('5000'),
    status: 'open',
    raisedByUserId: 'fin-1',
    investigatedByUserId: null,
    resolvedByUserId: null,
    resolutionNote: null,
    resolvedAt: null,
    createdAt: new Date('2026-09-03T10:00:00.000Z'),
  };

  it('deriveReconExceptionView renders the three figures + isResolved + ISO dates', () => {
    expect(deriveReconExceptionView(base)).toEqual({
      id: 're-1',
      invoiceId: 'inv-1',
      instalmentId: null,
      insurerStatementAmount: '100000.000',
      brokerRecordAmount: '95000.000',
      varianceAmount: '5000.000',
      status: 'open',
      isResolved: false,
      raisedByUserId: 'fin-1',
      investigatedByUserId: null,
      resolvedByUserId: null,
      resolutionNote: null,
      resolvedAt: null,
      createdAt: '2026-09-03T10:00:00.000Z',
    });
  });

  it('a resolved exception surfaces isResolved + the note + resolvedAt', () => {
    const v = deriveReconExceptionView({
      ...base,
      status: 'resolved',
      resolvedByUserId: 'mgr-1',
      resolutionNote:
        'Insurer applied an FX rate we had not; broker figure stands.',
      resolvedAt: new Date('2026-09-10T00:00:00.000Z'),
    });
    expect(v.isResolved).toBe(true);
    expect(v.resolutionNote).toContain('FX rate');
    expect(v.resolvedAt).toBe('2026-09-10T00:00:00.000Z');
  });

  it('reconExceptionAuditSnapshot carries the three figures as fixed strings, no free text', () => {
    expect(
      reconExceptionAuditSnapshot({
        exceptionId: 're-1',
        invoiceId: 'inv-1',
        instalmentId: null,
        insurerStatementAmount: d('100000'),
        brokerRecordAmount: d('95000'),
        varianceAmount: d('5000'),
        status: 'open',
      }),
    ).toEqual({
      exceptionId: 're-1',
      invoiceId: 'inv-1',
      instalmentId: null,
      insurerStatementAmount: '100000.000',
      brokerRecordAmount: '95000.000',
      varianceAmount: '5000.000',
      status: 'open',
    });
  });

  it('reconExceptionUpdateAuditSnapshot carries the resolutionNote verbatim', () => {
    const snap = reconExceptionUpdateAuditSnapshot({
      exceptionId: 're-1',
      invoiceId: 'inv-1',
      varianceAmount: d('5000'),
      status: 'resolved',
      investigatedByUserId: 'fin-1',
      resolvedByUserId: 'mgr-1',
      resolutionNote: 'Statement double-counted a prior remittance.',
      resumeInvoiceAs: 'REMITTED',
    });
    expect(snap).toMatchObject({
      varianceAmount: '5000.000',
      status: 'resolved',
      resolutionNote: 'Statement double-counted a prior remittance.',
      resumeInvoiceAs: 'REMITTED',
    });
  });
});

describe('buildCommissionRollup (Process 40)', () => {
  const entry = (
    over: Partial<CommissionRollupEntryRow> = {},
  ): CommissionRollupEntryRow => ({
    entryId: 'cle-1',
    insurerId: 'ins-1',
    insurerName: 'Alpha Insurance',
    insurerNameAr: 'شركة ألفا للتأمين',
    amount: d('1000.000'),
    vatAmount: d('160.000'),
    paidAmount: null,
    reversedAmount: null,
    status: 'outstanding',
    ...over,
  });

  it('an outstanding entry contributes its full amount to earned + outstanding', () => {
    const r = buildCommissionRollup([entry()]);
    expect(r.earned).toBe('1000.000');
    expect(r.paid).toBe('0.000');
    expect(r.reversed).toBe('0.000');
    expect(r.outstanding).toBe('1000.000');
    expect(r.vat).toBe('160.000');
    expect(r.gross).toBe('1160.000');
    expect(r.entryCount).toBe(1);
  });

  it('earned == paid + outstanding + reversed across a book with no paid+reversed overlap', () => {
    const r = buildCommissionRollup([
      entry({ entryId: 'a', status: 'outstanding' }), // 1000 outstanding
      entry({
        entryId: 'b',
        status: 'paid',
        amount: d('2000.000'),
        paidAmount: d('2000.000'),
      }), // 2000 paid
      entry({
        entryId: 'c',
        status: 'reversed',
        amount: d('500.000'),
        reversedAmount: d('500.000'),
      }), // 500 reversed (was outstanding)
      entry({
        entryId: 'd',
        status: 'outstanding',
        amount: d('900.000'),
        reversedAmount: d('300.000'),
      }), // 600 still collectible
    ]);
    expect(r.earned).toBe('4400.000'); // 1000 + 2000 + 500 + 900
    expect(r.paid).toBe('2000.000');
    expect(r.reversed).toBe('800.000'); // 500 + 300
    expect(r.outstanding).toBe('1600.000'); // 1000 + 0 + 0 + 600
    expect(r.netEarned).toBe('3600.000'); // 4400 − 800
    // the invariant holds when no entry is both paid and reversed
    expect(
      new Prisma.Decimal(r.paid)
        .plus(r.outstanding)
        .plus(r.reversed)
        .toFixed(3),
    ).toBe(r.earned);
  });

  it('a reconciled-then-clawed-back entry never drives outstanding negative', () => {
    const r = buildCommissionRollup([
      // #36 settle stamps paidAmount == amount; a later Process 22 cancellation
      // claws back part of it while status is still `paid`
      entry({
        entryId: 'paid-partial-clawback',
        status: 'paid',
        amount: d('1000.000'),
        paidAmount: d('1000.000'),
        reversedAmount: d('300.000'),
      }),
      // fully clawed back after payment → status `reversed`, paidAmount kept
      entry({
        entryId: 'paid-full-clawback',
        insurerId: 'ins-2',
        insurerName: 'Beta',
        status: 'reversed',
        amount: d('2000.000'),
        paidAmount: d('2000.000'),
        reversedAmount: d('2000.000'),
      }),
      entry({ entryId: 'plain', amount: d('500.000') }), // 500 genuinely outstanding
    ]);
    // outstanding floored at 0 per entry — the 500 is NOT eaten by the two
    // paid+reversed entries' would-be negatives
    expect(r.outstanding).toBe('500.000');
    expect(Number(r.outstanding)).toBeGreaterThanOrEqual(0);
    for (const row of r.byInsurer) {
      expect(Number(row.outstanding)).toBeGreaterThanOrEqual(0);
    }
    // the genuinely-outstanding insurer sorts ahead of the two zeroed rows
    expect(r.byInsurer[0]?.outstanding).toBe('500.000');
    expect(r.paid).toBe('3000.000'); // 1000 + 2000
    expect(r.reversed).toBe('2300.000'); // 300 + 2000
    expect(r.netEarned).toBe('1200.000'); // 3500 earned − 2300 reversed
  });

  it('groups by insurer and orders rows worst-first (largest outstanding, then earned, then name)', () => {
    const r = buildCommissionRollup([
      entry({
        entryId: 'a',
        insurerId: 'ins-a',
        insurerName: 'Zeta',
        amount: d('100.000'),
      }),
      entry({
        entryId: 'b',
        insurerId: 'ins-b',
        insurerName: 'Beta',
        amount: d('900.000'),
      }),
      entry({
        entryId: 'c',
        insurerId: 'ins-b',
        insurerName: 'Beta',
        amount: d('100.000'),
      }),
    ]);
    expect(r.byInsurer.map((x) => x.insurerId)).toEqual(['ins-b', 'ins-a']);
    expect(r.byInsurer[0]?.outstanding).toBe('1000.000');
    expect(r.byInsurer[0]?.entryCount).toBe(2);
  });

  it('is a clean zero for an empty book', () => {
    const r = buildCommissionRollup([]);
    expect(r).toMatchObject({
      earned: '0.000',
      vat: '0.000',
      gross: '0.000',
      paid: '0.000',
      reversed: '0.000',
      outstanding: '0.000',
      entryCount: 0,
      byInsurer: [],
    });
  });
  /** Contents §أ row ١١ — the insurer's Arabic name on each commission roll-up row. */
  it('§أ-١١ — each by-insurer roll-up row carries the insurer Arabic name', () => {
    const r = buildCommissionRollup([entry()]);
    expect(r.byInsurer).toHaveLength(1);
    expect(r.byInsurer[0].insurerName).toBe('Alpha Insurance');
    expect(r.byInsurer[0].insurerNameAr).toBe('شركة ألفا للتأمين');
  });

  /**
   * 🔴 And no figure moves — the invariance, over the whole function rather than a snapshot.
   *
   * ⚠️ The book totals are compared too, and they are the half most worth checking: the book
   * accumulator carries an EMPTY `insurerNamesAr` and an empty `insurerName`, so a change that
   * made the Arabic name reach `rollupFigures` would show up here first.
   */
  it('§أ-١١ — the Arabic name cannot move any commission figure', () => {
    const entries = [
      entry({ entryId: 'cle-1', insurerId: 'ins-1', paidAmount: d('400.000') }),
      entry({
        entryId: 'cle-2',
        insurerId: 'ins-2',
        insurerName: 'Beta Insurance',
        insurerNameAr: 'شركة بيتا للتأمين',
        amount: d('2000.000'),
        reversedAmount: d('500.000'),
      }),
    ];
    const withAr = buildCommissionRollup(entries);
    const withoutAr = buildCommissionRollup(
      entries.map((e) => ({ ...e, insurerNameAr: null })),
    );

    const { byInsurer: a, ...aTotals } = withAr;
    const { byInsurer: b, ...bTotals } = withoutAr;
    const figuresOnly = (r: CommissionRollupInsurerRow) => ({
      ...r,
      insurerNameAr: null,
    });
    expect(aTotals).toEqual(bTotals);
    expect(a.map(figuresOnly)).toEqual(b.map(figuresOnly));
    expect(a.map((r) => r.insurerNameAr)).not.toEqual(
      b.map((r) => r.insurerNameAr),
    );
  });
});

describe('buildProfitability (Process 40)', () => {
  const pol = (
    over: Partial<ProfitabilityPolicyRow> = {},
  ): ProfitabilityPolicyRow => ({
    policyId: 'pol-1',
    insuranceLine: 'Property All Risks',
    insuranceLineAr: 'تأمين جميع أخطار الممتلكات',
    customerType: 'CORPORATE',
    premium: d('120000.000'),
    claimNetSettlements: [],
    commissionAmount: d('14400.000'),
    commissionReversedAmount: null,
    ...over,
  });

  it('netPosition = premiumWritten - claimsPaid - commissionEarned per group', () => {
    const s = buildProfitability([
      pol({
        claimNetSettlements: [d('30000.000'), d('5000.000')],
        commissionAmount: d('14400.000'),
        commissionReversedAmount: d('400.000'), // net commission 14000
      }),
    ]);
    // 120000 - 35000 - 14000 = 71000
    expect(s.totals.premiumWritten).toBe('120000.000');
    expect(s.totals.claimsPaid).toBe('35000.000');
    expect(s.totals.commissionEarned).toBe('14000.000');
    expect(s.totals.netPosition).toBe('71000.000');
    expect(s.totals.policyCount).toBe(1);
    expect(s.totals.claimCount).toBe(2);
  });

  it('groups byLine and bySegment and sorts worst-first (most-negative netPosition)', () => {
    const s = buildProfitability([
      pol({
        policyId: 'a',
        insuranceLine: 'Motor Fleet',
        customerType: 'INDIVIDUAL',
        premium: d('10000.000'),
        claimNetSettlements: [d('90000.000')], // net -84400
        commissionAmount: d('1200.000'),
      }),
      pol({
        policyId: 'b',
        insuranceLine: 'Property All Risks',
        customerType: 'CORPORATE',
        premium: d('120000.000'),
        claimNetSettlements: [],
        commissionAmount: d('14400.000'), // net 105600
      }),
    ]);
    expect(s.byLine.map((r) => r.key)).toEqual([
      'Motor Fleet',
      'Property All Risks',
    ]);
    expect(s.byLine[0]?.netPosition).toBe('-81200.000'); // 10000 - 90000 - 1200
    expect(s.bySegment.map((r) => r.key)).toEqual(['INDIVIDUAL', 'CORPORATE']);
  });

  it('a null commission entry contributes zero commission', () => {
    const s = buildProfitability([
      pol({ commissionAmount: null, commissionReversedAmount: null }),
    ]);
    expect(s.totals.commissionEarned).toBe('0.000');
    expect(s.totals.netPosition).toBe('120000.000');
  });

  it('is a clean zero for an empty book', () => {
    const s = buildProfitability([]);
    expect(s.byLine).toEqual([]);
    expect(s.bySegment).toEqual([]);
    expect(s.totals).toMatchObject({
      premiumWritten: '0.000',
      claimsPaid: '0.000',
      commissionEarned: '0.000',
      netPosition: '0.000',
      policyCount: 0,
      claimCount: 0,
    });
  });
  /**
   * Contents §أ row ١١ — the line's Arabic name on `byLine`, and ⛔ NONE on `bySegment`.
   *
   * `bySegment`'s label is `customerType`, a fixed English enum the SCREEN maps through
   * `ENUM_LABEL.CustomerType`. Sending an Arabic name for it would be a second home for one
   * vocabulary. Non-vacuous: the fixture carries an Arabic LINE name, so a build that passed the
   * extractor to both groupings would fail the second assertion rather than pass over nothing.
   */
  it('§أ-١١ — byLine carries the line Arabic name and bySegment carries none', () => {
    const s = buildProfitability([pol({})]);
    expect(s.byLine).toHaveLength(1);
    expect(s.byLine[0].label).toBe('Property All Risks');
    expect(s.byLine[0].labelAr).toBe('تأمين جميع أخطار الممتلكات');
    expect(s.bySegment).toHaveLength(1);
    expect(s.bySegment[0].label).toBe('CORPORATE');
    expect(s.bySegment[0].labelAr).toBeNull();
  });

  /**
   * 🔴 ONE STORED LINE STRING, TWO ARABIC NAMES ⟶ THE ENGLISH. The `byLine` key is the stored
   * string while the name comes from the line FK, so a group can hold rows that disagree.
   */
  it('§أ-١١ — a byLine group whose rows disagree about the Arabic name takes none', () => {
    const s = buildProfitability([
      pol({ policyId: 'pol-1', insuranceLineAr: 'تأمين المركبات الشامل' }),
      pol({ policyId: 'pol-2', insuranceLineAr: 'تأمين الحياة الجماعي' }),
    ]);
    expect(s.byLine[0].label).toBe('Property All Risks');
    expect(s.byLine[0].labelAr).toBeNull();
  });

  /** 🔴 And no figure moves — the invariance, over the whole function. */
  it('§أ-١١ — the Arabic name cannot move any profitability figure', () => {
    const policies = [
      pol({ policyId: 'pol-1', claimNetSettlements: [d('30000.000')] }),
      pol({
        policyId: 'pol-2',
        insuranceLine: 'Motor Fleet',
        insuranceLineAr: 'تأمين المركبات الشامل',
        customerType: 'INDIVIDUAL',
        premium: d('8000.000'),
        commissionAmount: d('900.000'),
      }),
    ];
    const withAr = buildProfitability(policies);
    const withoutAr = buildProfitability(
      policies.map((p) => ({ ...p, insuranceLineAr: null })),
    );

    const figuresOnly = (r: ProfitabilityRow) => ({ ...r, labelAr: null });
    expect(withAr.totals).toEqual(withoutAr.totals);
    for (const key of ['byLine', 'bySegment'] as const) {
      expect(withAr[key].map(figuresOnly)).toEqual(
        withoutAr[key].map(figuresOnly),
      );
    }
    expect(withAr.byLine.map((r) => r.labelAr)).not.toEqual(
      withoutAr.byLine.map((r) => r.labelAr),
    );
  });
});
