/** MODULE 8 — what the bell and the day home say about money that is not the office's. */
export const MONEY_ALERT_KINDS = [
  'remittance_due',
  'cheque_due',
  'cheque_returned',
  'claim_money_held',
  'refund_to_pay',
  'money_difference_open',
  'debt_closure_waiting',
  'voucher_cancellation_waiting',
  'claim_money_above',
  'carried_payment_waiting',
  'carried_payment_to_make',
  'ledger_request_waiting',
] as const;
export type MoneyAlertKind = (typeof MONEY_ALERT_KINDS)[number];
