import type { TranslationKey } from '../i18n/translations';
import type { InvoiceStatus, ReceiptMethod } from './invoice-api';

/**
 * The invoice states, each with its label key. ONE map, because two screens now render it.
 *
 * It lived privately inside `components/policy/FinanceSection.tsx`, whose own comment records
 * why it was written: *the invoice status rendered as the raw enum token (`INVOICED`)*. **The
 * KPI dashboard does exactly that today** — `/kpi-dashboard`'s finance card prints
 * `invoicesByStatus`, and the words to fix it already shipped one directory away. Decision 153
 * §M1 is that sighting, and it is this repository's own recurring finding: the labels exist and
 * the screens do not use them.
 *
 * ⛔ PROMOTED, NEVER COPIED, for the reason `lib/opportunity/opportunity-status.ts` states.
 *
 * A TOTAL `Record`: a new member without a label is a compile error rather than a token on
 * screen.
 */
export const INVOICE_STATUS_LABEL_KEY: Record<InvoiceStatus, TranslationKey> = {
  INVOICED: 'financeInvoiceStatusInvoiced',
  COLLECTED: 'financeInvoiceStatusCollected',
  RECONCILED: 'financeInvoiceStatusReconciled',
  REMITTED: 'financeInvoiceStatusRemitted',
  EXCEPTION_RAISED: 'financeInvoiceStatusExceptionRaised',
  EXCEPTION_RESOLVED: 'financeInvoiceStatusExceptionResolved',
  CANCELLED: 'm7InvStatusCancelled',
};

/** An opening balance never had an invoice issued for it, so its first state is worded as the debt it is. */
export function invoiceStatusKey(invoice: {
  status: InvoiceStatus;
  openingBalance?: object | null;
}): TranslationKey {
  return invoice.openingBalance && invoice.status === 'INVOICED'
    ? 'm7ObStatusOwed'
    : INVOICE_STATUS_LABEL_KEY[invoice.status];
}

/**
 * 🔴 THE RECEIPT METHOD's four words — PROMOTED here with decision 167/13, not copied.
 *
 * It was a private const in `FinanceSection.tsx`, and the invoice screen renders the same select.
 * ⛔ A second copy would be a second home for one vocabulary — the `CASE_STATUS_KEY` lesson from
 * message 49 §23 — so it moved, and `FinanceSection` imports it from here.
 *
 * Its own original note stands: the select used to render the raw snake_case token
 * (`bank_transfer`) as its option text, and these four keys were written for exactly this and
 * never referenced.
 */
export const RECEIPT_METHOD_LABEL_KEY: Record<ReceiptMethod, TranslationKey> = {
  bank_transfer: 'financeMethodBank',
  cheque: 'financeMethodCheque',
  card: 'financeMethodCard',
  cash: 'financeMethodCash',
};
