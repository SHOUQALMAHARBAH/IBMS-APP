/** Fills the parts an invoice view carries, the way the api derives them, for an invoice paid at once. */
interface InvoiceLike {
  id: string;
  status: string;
  totalAmount: string;
  premiumAmount: string;
  taxAmount?: string;
  feesAmount?: string;
  collectedAmount: string;
  outstandingAmount: string;
  dueDate: string;
  remittance?: { amount: string; remittedAt: string | null } | null;
}

const DAY = '2026-12-20T00:00:00.000Z';

const fils = (amount: string | undefined) =>
  Math.round(Number(amount ?? '0') * 1000);
const dinars = (n: number) => (n / 1000).toFixed(3);

/**
 * What belongs to the insurer of an invoice or of one instalment, as the api sends it (module 8): the
 * premium, the tax and the fees, what went and what is left. What went is read premium first.
 */
export function insurerShareOf(of: {
  premium: string;
  tax?: string;
  fees?: string;
  sent?: string;
}) {
  const [premium, tax, fees] = [fils(of.premium), fils(of.tax), fils(of.fees)];
  const total = premium + tax + fees;
  const sent = Math.min(fils(of.sent), total);
  const sentPremium = Math.min(sent, premium);
  const sentTax = Math.min(sent - sentPremium, tax);
  const sentFees = sent - sentPremium - sentTax;
  return {
    premium: dinars(premium),
    tax: dinars(tax),
    fees: dinars(fees),
    total: dinars(total),
    sent: dinars(sent),
    left: dinars(total - sent),
    leftPremium: dinars(premium - sentPremium),
    leftTax: dinars(tax - sentTax),
    leftFees: dinars(fees - sentFees),
  };
}

export function paidAtOnce<T extends object>(row: T) {
  const invoice = row as unknown as InvoiceLike;
  const past = (...states: string[]) =>
    states.includes(invoice.status) ? DAY : null;
  const share = insurerShareOf({
    premium: invoice.premiumAmount,
    tax: invoice.taxAmount,
    fees: invoice.feesAmount,
    sent:
      invoice.status === 'REMITTED'
        ? invoice.totalAmount
        : (invoice.remittance?.amount ?? '0.000'),
  });
  return {
    remittedAmount: share.sent,
    insurerShare: share,
    movements: [],
    splitReason: null,
    instalments: [
      {
        id: `${invoice.id}-1`,
        sequence: 1,
        amount: invoice.totalAmount,
        premiumAmount: invoice.premiumAmount,
        taxAmount: share.tax,
        feesAmount: share.fees,
        dueDate: invoice.dueDate,
        collectedAmount: invoice.collectedAmount,
        outstandingAmount: invoice.outstandingAmount,
        collectedAt: past('COLLECTED', 'RECONCILED', 'REMITTED'),
        reconciledAt: past('RECONCILED', 'REMITTED'),
        remittedAt: past('REMITTED'),
        remittances: [],
        insurerShare: share,
        partlyRemitted: fils(share.sent) > 0 && fils(share.left) > 0,
        paidDirect: null,
        carriedByOffice: null,
        closedUncollectedAt: null,
        chequesWaiting: [],
      },
    ],
    ...row,
  };
}
