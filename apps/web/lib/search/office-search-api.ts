import { apiPost } from '../auth/api-client';
import type { InvoiceNumber } from '../finance/invoice-api';

/** Owner decision 252 item 2 — what the one box above every screen finds. */
export const SEARCH_KIND_CODES = {
  CUSTOMER: ['customer.360-view.read'],
  POLICY: ['policy.read'],
  CLAIM: ['claim.read'],
  INVOICE: ['client-accounting.read'],
  REQUEST: ['rfq.read'],
  APPLICATION: ['insurance-application.read', 'insurance-application.manage'],
} as const;
export type SearchKind = keyof typeof SEARCH_KIND_CODES;

export interface FoundRow {
  id: string;
  customerName: string;
  reference: string | null;
  customerNumber: number | null;
  invoiceNumber: InvoiceNumber | null;
  lineAr: string | null;
  line: string | null;
  insurerAr: string | null;
  insurer: string | null;
  on: string | null;
  opportunityId: string | null;
}

export interface SearchAnswer {
  found: { kind: SearchKind; rows: FoundRow[]; more: boolean }[];
  nationalNumber: boolean;
}

/** ⛔ In the body, never in the address: what is typed is a customer's name. */
export const searchTheOffice = (term: string): Promise<SearchAnswer> =>
  apiPost('/office-search', { term });

/** The page that opens what was found. An application is worked on in its opportunity. */
export function foundHref(kind: SearchKind, row: FoundRow): string {
  switch (kind) {
    case 'CUSTOMER':
      return `/customers/${row.id}`;
    case 'POLICY':
      return `/policies/${row.id}`;
    case 'CLAIM':
      return `/claims/${row.id}`;
    case 'INVOICE':
      return `/invoices/${row.id}`;
    case 'REQUEST':
      return `/rfqs/${row.id}`;
    case 'APPLICATION':
      return `/opportunities/${row.opportunityId}`;
  }
}
