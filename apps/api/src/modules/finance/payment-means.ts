/**
 * MODULE 8 item 3 — THE MEANS OF PAYMENT of a Jordanian office, in one place.
 *
 * Each asks only for what it needs (`needs`); an office switches off what it does not use
 * (`PaymentMeansSwitchedOff`). The four oldest names are kept as they were stored
 * (`bank_transfer`, `cheque`, `card`, `cash`): a receipt from before reads as it was written.
 *
 * `cheque` is a cheque that can be cashed today and `post_dated_cheque` one that cannot yet. ⛔
 * Neither is money until the bank has collected it (item 5): a cheque is recorded on the cheques
 * screen, and its receipt is written the day it is collected.
 */
export const PAYMENT_MEANS = [
  'cash',
  'cheque',
  'post_dated_cheque',
  'bank_transfer',
  'cliq',
  'wallet',
  'card',
  'efawateercom',
  'salary_deduction',
  'financing',
] as const;
export type PaymentMeans = (typeof PAYMENT_MEANS)[number];

/** What a means asks for beside the amount and the day. */
export interface PaymentMeansNeeds {
  /** The bank's, the wallet's or the biller's own reference of the payment. */
  reference: boolean;
  /** Who stands behind it: the employer that deducts, the company that finances, the wallet. */
  party: boolean;
  /** It is a cheque: recorded on the cheques screen, with its number, bank, due date and holder. */
  cheque: boolean;
  /** It reaches the trust account's bank statement, so it can be matched there. */
  throughBank: boolean;
}

export const PAYMENT_MEANS_NEEDS: Record<PaymentMeans, PaymentMeansNeeds> = {
  cash: { reference: false, party: false, cheque: false, throughBank: false },
  cheque: { reference: false, party: false, cheque: true, throughBank: true },
  post_dated_cheque: {
    reference: false,
    party: false,
    cheque: true,
    throughBank: true,
  },
  bank_transfer: {
    reference: true,
    party: false,
    cheque: false,
    throughBank: true,
  },
  cliq: { reference: true, party: false, cheque: false, throughBank: true },
  wallet: { reference: true, party: true, cheque: false, throughBank: true },
  card: { reference: true, party: false, cheque: false, throughBank: true },
  efawateercom: {
    reference: true,
    party: false,
    cheque: false,
    throughBank: true,
  },
  salary_deduction: {
    reference: false,
    party: true,
    cheque: false,
    throughBank: true,
  },
  financing: { reference: true, party: true, cheque: false, throughBank: true },
};

/** The means an office may send money OUT by. */
export const OUTGOING_PAYMENT_MEANS = [
  'bank_transfer',
  'cliq',
  'cheque',
  'cash',
  'efawateercom',
] as const satisfies readonly PaymentMeans[];
