/** Fills the parts an invoice view carries, the way the api derives them, for an invoice paid at once. */
interface InvoiceLike {
  id: string;
  status: string;
  totalAmount: string;
  premiumAmount: string;
  collectedAmount: string;
  outstandingAmount: string;
  dueDate: string;
  remittance?: { amount: string; remittedAt: string | null } | null;
}

const DAY = '2026-12-20T00:00:00.000Z';

export function paidAtOnce<T extends object>(row: T) {
  const invoice = row as unknown as InvoiceLike;
  const past = (...states: string[]) =>
    states.includes(invoice.status) ? DAY : null;
  return {
    remittedAmount: invoice.remittance?.amount ?? '0.000',
    movements: [],
    splitReason: null,
    instalments: [
      {
        id: `${invoice.id}-1`,
        sequence: 1,
        amount: invoice.totalAmount,
        premiumAmount: invoice.premiumAmount,
        dueDate: invoice.dueDate,
        collectedAmount: invoice.collectedAmount,
        outstandingAmount: invoice.outstandingAmount,
        collectedAt: past('COLLECTED', 'RECONCILED', 'REMITTED'),
        reconciledAt: past('RECONCILED', 'REMITTED'),
        remittedAt: past('REMITTED'),
      },
    ],
    ...row,
  };
}
