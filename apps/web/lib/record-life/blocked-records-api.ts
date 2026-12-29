import { apiGet, apiPost } from '../auth/api-client';

// MODULE 11 item 4 — the files whose relationship ended: a list, one file opened for one day with a
// written reason, and «عاد إلينا».

export interface BlockedRecord {
  customerId: string;
  customerNumber: number;
  /** Null once his identity is erased. */
  customerName: string | null;
  blockedOn: string | null;
  identityErasedOn: string | null;
  openedByYouToday: boolean;
}

export interface BlockedRecordPage {
  items: BlockedRecord[];
  total: number;
  page: number;
  pageSize: number;
}

export function listBlockedRecords(query: {
  page: number;
  pageSize: number;
  search: string;
}): Promise<BlockedRecordPage> {
  const params = new URLSearchParams({
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.search) params.set('search', query.search);
  return apiGet(`/blocked-records?${params.toString()}`);
}

export function openBlockedRecord(
  customerId: string,
  body: { basis: string; reason: string },
): Promise<{ customerId: string; customerNumber: number }> {
  return apiPost(`/blocked-records/${customerId}/open`, body);
}

export function recordCustomerReturn(
  customerId: string,
  reason: string,
): Promise<{ customerId: string; customerNumber: number }> {
  return apiPost(`/blocked-records/${customerId}/return`, { reason });
}
