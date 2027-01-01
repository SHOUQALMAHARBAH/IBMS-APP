import { Prisma } from '@ibms/db';
import { describe, expect, it } from 'vitest';
import {
  type InvoiceRow,
  statementFacts,
  type StatementRows,
} from './statement-facts';

const day = (text: string) => new Date(`${text}T00:00:00.000Z`);
const at = (text: string) => new Date(`${text}T09:00:00.000Z`);
const jod = (amount: string) => new Prisma.Decimal(amount);
const december = { from: day('2026-12-01'), to: day('2026-12-31') };

const invoice = (over: Partial<InvoiceRow> = {}): InvoiceRow => ({
  id: 'i-1',
  number: null,
  isOpeningBalance: false,
  isEndorsement: false,
  currency: 'JOD',
  createdAt: at('2026-12-10'),
  policyId: null,
  instalments: [
    {
      id: 'n-1',
      sequence: 1,
      amount: jod('300.000'),
      premiumAmount: jod('300.000'),
      taxAmount: jod('0.000'),
      feesAmount: jod('0.000'),
      dueDate: day('2025-06-01'),
      directPayments: [],
      chequesInHand: [],
    },
  ],
  ...over,
});
const rows = (over: Partial<StatementRows>): StatementRows => ({
  policies: [],
  invoices: [],
  movements: [],
  refunds: [],
  ...over,
});

describe('what a statement says of money that was not moved yet', () => {
  const refund = {
    id: 'r-1',
    amount: jod('900.000'),
    createdAt: at('2026-12-05'),
    keptAsBalanceAt: null,
    policyId: 'p-1',
  };

  it('⛔ a refund whose change was not applied is not promised to him', () => {
    const waiting = statementFacts(
      rows({ refunds: [{ ...refund, appliedAt: null }] }),
      december,
    );
    expect(waiting).toMatchObject({ refunds: [], toBePaidToHim: '0.000' });

    const applied = { ...refund, appliedAt: at('2026-12-20') };
    expect(
      statementFacts(rows({ refunds: [applied] }), december).toBePaidToHim,
    ).toBe('900.000');
    // Nor in a period that ended before it was.
    expect(
      statementFacts(rows({ refunds: [applied] }), {
        from: day('2026-12-01'),
        to: day('2026-12-19'),
      }).toBePaidToHim,
    ).toBe('0.000');
  });

  it('an opening balance stands from the day it was owed, not from the day it was typed', () => {
    const old = rows({ invoices: [invoice({ isOpeningBalance: true })] });
    expect(statementFacts(old, december).totals[0]).toMatchObject({
      leftAtStart: '300.000',
      invoiced: '0.000',
      leftAtEnd: '300.000',
    });
    // An ordinary invoice, planted with the same dates, stands from the day it was issued.
    expect(
      statementFacts(rows({ invoices: [invoice()] }), december).totals[0],
    ).toMatchObject({ leftAtStart: '0.000', invoiced: '300.000' });
  });

  it('what he paid the insurer in parts is paid by its parts, each on its day, and the rest stays', () => {
    const [n] = invoice().instalments;
    const facts = statementFacts(
      rows({
        invoices: [
          invoice({
            instalments: [
              {
                ...n,
                directPayments: [
                  {
                    paidOn: day('2026-12-12'),
                    amount: jod('100.000'),
                    reference: 'A',
                  },
                  {
                    paidOn: day('2026-12-20'),
                    amount: jod('50.000'),
                    reference: null,
                  },
                  {
                    paidOn: day('2027-01-05'),
                    amount: jod('150.000'),
                    reference: null,
                  },
                ],
              },
            ],
          }),
        ],
      }),
      december,
    );
    expect(facts.payments.map((p) => [p.on, p.amount, p.way])).toEqual([
      ['2026-12-12', '100.000', 'INSURER'],
      ['2026-12-20', '50.000', 'INSURER'],
    ]);
    expect(facts.totals[0]).toMatchObject({
      paidToOffice: '0.000',
      paidToInsurer: '150.000',
      leftAtEnd: '150.000',
    });
    expect(facts.otherParts[0].state).toBe('PART_PAID');
  });

  it('🔴 a refund whose cheque came back is owed to him again, and both days are said', () => {
    const voucher = {
      book: 'PAYMENT',
      series: 'GENERAL' as const,
      year: 2026,
      number: 9,
      occurredOn: day('2026-12-08'),
      means: 'cheque',
      reference: '100204',
      nonBank: false,
      cancelledOn: null,
    };
    const movement = {
      amount: jod('900.000'),
      currency: 'JOD',
      amountInJod: null,
      instalmentId: null,
      refundId: 'r-1',
      voucher,
    };
    const money = rows({
      refunds: [{ ...refund, appliedAt: at('2026-12-06') }],
      movements: [
        {
          ...movement,
          id: 'm-1',
          kind: 'REFUND',
          occurredAt: day('2026-12-08'),
        },
        {
          ...movement,
          id: 'm-2',
          kind: 'REFUND_RETURNED',
          occurredAt: day('2026-12-15'),
        },
      ],
    });
    const whole = statementFacts(money, december);
    expect(whole.refunds.map((r) => [r.on, r.state, r.amount])).toEqual([
      ['2026-12-08', 'PAID_TO_HIM', '900.000'],
      ['2026-12-15', 'CAME_BACK', '900.000'],
      [null, 'TO_BE_PAID', '900.000'],
    ]);
    expect(whole.toBePaidToHim).toBe('900.000');
    // Before the bank returned it, it was paid and nothing was owed.
    expect(
      statementFacts(money, { from: day('2026-12-01'), to: day('2026-12-14') }),
    ).toMatchObject({
      toBePaidToHim: '0.000',
      refunds: [{ state: 'PAID_TO_HIM' }],
    });
    // Paid again after it, by a transfer: nothing is owed.
    expect(
      statementFacts(
        {
          ...money,
          movements: [
            ...money.movements,
            {
              ...movement,
              id: 'm-3',
              kind: 'REFUND',
              occurredAt: day('2026-12-18'),
              voucher: {
                ...voucher,
                number: 11,
                occurredOn: day('2026-12-18'),
              },
            },
          ],
        },
        december,
      ).toBePaidToHim,
    ).toBe('0.000');
  });

  it('names every cheque the office holds for one instalment', () => {
    const [n] = invoice().instalments;
    const facts = statementFacts(
      rows({
        invoices: [
          invoice({
            instalments: [
              {
                ...n,
                chequesInHand: ['701', '702'].map((number) => ({
                  number,
                  dueOn: day('2027-01-10'),
                  receivedAt: at('2026-12-11'),
                })),
              },
            ],
          }),
        ],
      }),
      december,
    );
    expect(facts.otherParts[0].cheques.map((c) => c.number)).toEqual([
      '701',
      '702',
    ]);
  });
});
