/**
 * MODULE 9 — what the bell and the day home say about the commission. Each kind is of ONE ledger, general or
 * life, because no figure of the two together is ever shown; and each counts exactly the rows its link opens.
 */
export const COMMISSION_ALERT_KINDS = [
  'commission_late',
  'commission_late_life',
  'commission_difference',
  'commission_difference_life',
  'commission_invoice_owed',
  'commission_invoice_owed_life',
  'commission_credit_note_owed',
  'commission_credit_note_owed_life',
  'commission_rate_missing',
  'partner_share_owed',
  'partner_share_owed_life',
] as const;
export type CommissionAlertKind = (typeof COMMISSION_ALERT_KINDS)[number];
