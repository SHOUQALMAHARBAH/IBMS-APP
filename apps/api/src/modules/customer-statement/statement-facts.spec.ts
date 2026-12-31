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
      directPayment: null,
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
