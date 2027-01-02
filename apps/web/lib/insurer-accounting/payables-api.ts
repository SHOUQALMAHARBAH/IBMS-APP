// Process 34 — Insurer Accounting (backlog Part C #34, Domain D). Reads apps/api's
// GET /insurer-accounting/payables: the accounts-payable / remittance-obligations
// report per insurer (premium collected but not yet remitted, plus remitted
// to date), computed on the fly from Invoice / Receipt / Remittance.
// `insurer-accounting.read`.

import { apiGet } from '../auth/api-client';
import type { InvoiceNumber } from '../finance/invoice-api';

export interface InsurerPayableRow {
  insurerId: string;
  insurerName: string;
  /** The insurer's Arabic name, or null — contents §أ row ١١. */
  insurerNameAr: string | null;
  outstandingAmount: string;
  outstandingCount: number;
  oldestCollectedAt: string | null;
  oldestDaysOutstanding: number;
  remittedAmount: string;
  remittedCount: number;
}

export interface InsurerPayablesTotals {
  outstandingAmount: string;
  outstandingCount: number;
  remittedAmount: string;
  remittedCount: number;
  insurerCount: number;
}

export interface InsurerPayablesReport {
  asOf: string;
  currency: string;
  rows: InsurerPayableRow[];
  totals: InsurerPayablesTotals;
  /** Module 7 item 16 — in none of the figures above. */
  openingBalances?: { rows: InsurerPayableRow[]; totals: InsurerPayablesTotals };
}

export function getInsurerPayables(
  opts: { insurerId?: string; asOf?: string } = {},
): Promise<InsurerPayablesReport> {
  const params = new URLSearchParams();
  if (opts.insurerId) params.set('insurerId', opts.insurerId);
  if (opts.asOf) params.set('asOf', opts.asOf);
  const qs = params.toString();
  return apiGet(`/insurer-accounting/payables${qs ? `?${qs}` : ''}`);
}

/** Why the insurer's statement counts an amount that this list does not (owner decision 252/14-ب). */
export type DifferenceCause =
  'PART_PAID' | 'OPENING_BALANCE' | 'FOR_THE_OFFICE' | 'INSURER_MONEY' | 'OTHER';

export interface InsurerDifference {
  insurer: { id: string; legalName: string; legalNameAr: string | null };
  inStatement: string;
  inList: string;
  difference: string;
  causes: {
    cause: DifferenceCause;
    amount: string;
    invoice: {
      id: string;
      /** Null on an opening balance. */
      number: InvoiceNumber | null;
      oldReference: string | null;
      instalment: number;
      instalments: number;
    } | null;
  }[];
}

export function getInsurerDifferences(opts: {
  insurerId?: string;
  series?: InvoiceNumber['series'];
  asOf?: string;
}): Promise<{ asOf: string; items: InsurerDifference[] }> {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(opts)) {
    if (value) params.set(name, value);
  }
  return apiGet(`/insurer-accounting/differences?${params.toString()}`);
}
