// Process 17 — Client Decision Handling (backlog Part C #17, Domain B). Talks
// to apps/api's client-decision module (client-decision.controller.ts):
// records the client's single decision on a sent recommendation and reports
// which of the three Opportunity routes it takes.

import { apiGet, apiPost } from '../auth/api-client';

export type ClientDecisionType =
  | 'ACCEPT'
  | 'REJECT'
  | 'REQUEST_FURTHER_NEGOTIATION'
  | 'REQUEST_ALTERNATIVE_OPTIONS'
  | 'REQUEST_PRICE_REDUCTION'
  | 'REQUEST_COVERAGE_INCREASE';

export type ClientDecisionRoute = 'PLACEMENT' | 'CLOSED_LOST' | 'RENEGOTIATE';

export type EvidenceType = 'signature' | 'e-signature' | 'email_confirmation';

/*
 * 🔴 CLOSURE B ITEM 31 — THESE LABELS WERE DEAD ENGLISH, AND REMOVING THEM BEATS TRANSLATING THEM.
 *
 * `hardcoded-ui-english.py` lists them under its `lib-label` mode, and the obvious repair is to
 * give each a dictionary key. MEASURED FIRST: both consumers already translate. The screen reads
 * `t(DECISION_TYPE_LABEL_KEY[o.value])` and `t(EVIDENCE_TYPE_LABEL_KEY[o.value])`, so NOTHING has
 * rendered these strings — `grep` for a reader of `.label` on either array returns zero.
 *
 * ⟶ So the honest fix is deletion. Translating a field no screen reads would have put nine more
 *   Arabic strings in the dictionary, left the English standing beside them, and made the guard
 *   green while the dead copy stayed — which is the shape of a repair that fixes a report rather
 *   than a product.
 *
 * ⛔ THE `value` SIDE STAYS, and it is the half that matters: it is the contract with the api, and
 *   `ClientDecisionType` is declared from this array's own members.
 */
export const DECISION_TYPE_OPTIONS: {
  value: ClientDecisionType;
}[] = [
  { value: 'ACCEPT' },
  { value: 'REJECT' },
  { value: 'REQUEST_FURTHER_NEGOTIATION' },
  { value: 'REQUEST_ALTERNATIVE_OPTIONS' },
  { value: 'REQUEST_PRICE_REDUCTION' },
  { value: 'REQUEST_COVERAGE_INCREASE' },
];

export const EVIDENCE_TYPE_OPTIONS: { value: EvidenceType }[] = [
  { value: 'e-signature' },
  { value: 'signature' },
  { value: 'email_confirmation' },
];

export interface ClientDecision {
  id: string;
  opportunityId: string;
  customerId: string;
  decision: ClientDecisionType;
  route: ClientDecisionRoute;
  routeLabel: string;
  evidenceType: string | null;
  evidenceRef: string | null;
  notes: string | null;
  capturedByUserId: string | null;
  decidedAt: string;
  opportunityStatus: string;
  routingComplete: boolean;
}

export interface CaptureClientDecisionInput {
  opportunityId: string;
  decision: ClientDecisionType;
  evidenceType: EvidenceType;
  evidenceRef: string;
  notes?: string;
}

export function listClientDecisionsForOpportunity(
  opportunityId: string,
): Promise<ClientDecision[]> {
  return apiGet(
    `/client-decisions?opportunityId=${encodeURIComponent(opportunityId)}`,
  );
}

export function captureClientDecision(
  input: CaptureClientDecisionInput,
): Promise<ClientDecision> {
  return apiPost('/client-decisions', input);
}
