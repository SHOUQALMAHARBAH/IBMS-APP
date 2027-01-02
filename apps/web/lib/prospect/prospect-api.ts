// Process 2 — Prospect Management. Talks to apps/api's prospect module
// (prospect.controller.ts). Mirrors lib/lead/lead-api.ts's conventions.

import { apiGet, apiPost } from '../auth/api-client';

export type ProspectStatus = 'qualifying';

export interface Prospect {
  id: string;
  leadId: string | null;
  companyName: string;
  sector: string | null;
  activity: string | null;
  employeeCount: number | null;
  businessSize: string | null;
  location: string | null;
  locationArea: string | null;
  contactPerson: string | null;
  productsOfInterest: string[];
  expectedPremium: string | null;
  salesOwnerUserId: string;
  /**
   * «الموظف المسؤول» — owner decision 183 ruling 1. ⛔ By NAME; the id beside it is what the owner
   * filter posts back and what «نقل العميل» (185/187) reads to keep the current owner out of its
   * pick-list. ⚠️ `GET /prospects/:id` ALONE carries it — the LIST does not, because resolving a
   * name per row is one query a row.
   */
  salesOwnerName?: string | null;
  /** The customer this file became; null while it has not. The single read alone carries it. */
  customerId?: string | null;
  status: ProspectStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ConvertLeadToProspectInput {
  leadId: string;
  companyName: string;
  sector?: string;
  activity?: string;
  employeeCount?: number;
  businessSize?: string;
  location?: string;
  /** Row 7c — the area beside the governorate. */
  locationArea?: string;
  contactPerson?: string;
  productsOfInterest?: string[];
  expectedPremium?: string;
}

export interface ListProspectsFilter {
  salesOwnerUserId?: string;
  /** Part F item #6 — bilingual full-text search over companyName +
   * contactPerson. */
  search?: string;
}

export function convertLeadToProspect(
  input: ConvertLeadToProspectInput,
): Promise<Prospect> {
  return apiPost('/prospects', input);
}

export function listProspects(filter: ListProspectsFilter = {}): Promise<Prospect[]> {
  const params = new URLSearchParams();
  if (filter.salesOwnerUserId) params.set('salesOwnerUserId', filter.salesOwnerUserId);
  if (filter.search) params.set('search', filter.search);
  const qs = params.toString();
  return apiGet(`/prospects${qs ? `?${qs}` : ''}`);
}

export function getProspect(id: string): Promise<Prospect> {
  return apiGet(`/prospects/${id}`);
}
