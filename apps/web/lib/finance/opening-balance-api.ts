import { apiPost } from '../auth/api-client';
import type { InvoiceListRow } from './invoice-api';

/** Module 7 item 16 (decision 198) — a debt from before the office worked on the system. */
export function recordOpeningBalance(input: {
  customerId: string;
  amount: string;
  /** YYYY-MM-DD, before today. */
  dueDate: string;
  insurerId?: string;
  oldReference?: string;
  reason: string;
}): Promise<InvoiceListRow> {
  return apiPost('/opening-balances', input);
}
