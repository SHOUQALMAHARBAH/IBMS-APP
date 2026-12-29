// Process 72-73 — Business Continuity & Disaster Recovery (backlog Part C
// #72-73, Domain H). Calls apps/api's /bcp-dr-plans routes. bcp-dr.manage
// (already pre-seeded).

import { apiFetchBlob, apiGet, apiPatch, apiPost } from '../auth/api-client';

export const BCP_DR_SCENARIOS = [
  'system_outage',
  'office_site_loss',
  'cyberattack_ransomware',
  'key_staff_unavailability',
  'insurer_service_interruption',
] as const;
export type BcpDrScenario = (typeof BCP_DR_SCENARIOS)[number];

export interface BcpDrPlan {
  id: string;
  scenario: BcpDrScenario;
  planDocumentId: string | null;
  /**
   * OWNER DECISION 242 — the plan's document by NAME, with `storageRef`: how the screen tells a
   * file this system holds from a reference recorded before uploading was possible. `null` where
   * the plan has no document.
   */
  planDocument: { id: string; fileName: string; storageRef: string } | null;
  rtoHours: number | null;
  rpoHours: number | null;
  lastTestedAt: string | null;
  nextTestDueAt: string | null;
}

export interface ScenarioCoverage {
  scenario: BcpDrScenario;
  hasPlan: boolean;
  plans: BcpDrPlan[];
}

export function listBcpDrPlans(scenario?: string): Promise<BcpDrPlan[]> {
  return apiGet(
    scenario ? `/bcp-dr-plans?scenario=${encodeURIComponent(scenario)}` : '/bcp-dr-plans',
  );
}

export function getBcpDrPlanCoverage(): Promise<ScenarioCoverage[]> {
  return apiGet('/bcp-dr-plans/coverage');
}

export function createBcpDrPlan(input: {
  scenario: BcpDrScenario;
  /** The id `POST /papers` answered with for the plan's document (owner decision 242). */
  planPaperId?: string;
  rtoHours?: number;
  rpoHours?: number;
}): Promise<BcpDrPlan> {
  return apiPost('/bcp-dr-plans', input);
}

export function updateBcpDrPlan(
  id: string,
  // Null empties a figure; leaving it out changes nothing.
  input: {
    /** A newly uploaded document, which takes the place of the one the plan has. */
    planPaperId?: string;
    rtoHours?: number | null;
    rpoHours?: number | null;
  },
): Promise<BcpDrPlan> {
  return apiPatch(`/bcp-dr-plans/${id}`, input);
}

export function recordBcpDrPlanTest(
  id: string,
  nextTestDueAt: string,
): Promise<BcpDrPlan> {
  return apiPost(`/bcp-dr-plans/${id}/record-test`, { nextTestDueAt });
}

/** OWNER DECISION 242 — the plan's own document, opened from the plan (`bcp-dr.manage`). */
export function openBcpDrPlanDocument(id: string): Promise<Blob> {
  return apiFetchBlob(`/bcp-dr-plans/${encodeURIComponent(id)}/document`);
}
