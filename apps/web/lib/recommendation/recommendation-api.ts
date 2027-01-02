import type { CombinedDutyActOnRecord } from "../../components/ui/CombinedDutyOnRecord";
// Process 16 — Broker Recommendation (backlog Part C #16, Domain B). Talks to
// apps/api's recommendation module (recommendation.controller.ts): draft the
// documented recommendation, clear the senior-officer approval gate and the
// mandatory conflict-of-interest disclosure, then send it to the client.

import { apiFetchBlob, apiGet, apiPost } from "../auth/api-client";
import type { DiscardBlock } from "../discard/discard-api";

/** OWNER DECISION 178/180 — why a recommendation cannot be sent yet. Mirrors
 *  `RECOMMENDATION_SEND_BLOCKERS` in
 *  `apps/api/src/modules/recommendation/recommendation.service.ts`. */
export const RECOMMENDATION_SEND_BLOCKERS = [
  'APPROVAL_REQUIRED',
  'COI_DISCLOSURE_REQUIRED',
] as const;
export type RecommendationSendBlocker =
  (typeof RECOMMENDATION_SEND_BLOCKERS)[number];

export interface RecommendationInsurer {
  id: string;
  name: string;
  nameAr: string | null;
  financialStrengthRating: string | null;
  /** FALSE when the office has stopped dealing with this insurer.
   *
   *  Every surface that lets someone CHOOSE an insurer has to show this, because
   *  capturing a quotation from a deactivated insurer stays deliberately legal — a
   *  recorded premium is a factual event. So such a quote reaches the comparison
   *  and can be recommended, and without a marker a broker could present it and a
   *  client choose it, with nobody finding out until placement refused. */
  isActive: boolean;
}

/**
 * 🔴 OWNER DECISION 167 RULING 12 — six answers, each a chosen reason and an optional note.
 *
 * ⚠️ THE READ SIDE IS `unknown` AND THE WRITE SIDE IS THIS. A recommendation drafted before the
 * ruling stores six STRINGS in the same `Json` column, so a type that promised objects on the
 * read path would be a lie about every old row; `rationaleFactorText` resolves both.
 */
export interface RationaleFactors {
  coverage: RationaleFactorAnswer;
  price: RationaleFactorAnswer;
  financialStrength: RationaleFactorAnswer;
  claimsService: RationaleFactorAnswer;
  deductible: RationaleFactorAnswer;
  policyConditions: RationaleFactorAnswer;
}

/**
 * 🔴 OWNER DECISION 167 RULING 12 — one factor's answer: a reason from that factor's ready list,
 * and an optional note. Message 74 row 7k.
 */
export interface RationaleFactorAnswer {
  code: string;
  note?: string;
}

/** One reason on a factor's ready list, as the api sends it. */
export interface RationaleReason {
  code: string;
  en: string;
  ar: string;
}

/**
 * `GET /recommendations/rationale-reasons` — the six lists, keyed by factor.
 *
 * ⛔ READ FROM THE API RATHER THAN MIRRORED IN THE DICTIONARY: the api renders these same words
 * on the document a CLIENT is sent, and a second copy here would send a client a reason the
 * broker did not see when they picked it.
 */
export function listRationaleReasons(): Promise<
  Record<string, RationaleReason[]>
> {
  return apiGet('/recommendations/rationale-reasons');
}

export const RATIONALE_FACTOR_FIELDS: {
  key: keyof RationaleFactors;
  label: string;
}[] = [
  { key: "coverage", label: "Coverage" },
  { key: "price", label: "Price" },
  { key: "financialStrength", label: "Insurer financial strength" },
  { key: "claimsService", label: "Claims service" },
  { key: "deductible", label: "Deductible" },
  { key: "policyConditions", label: "Policy conditions" },
];

export interface ConflictOfInterestDisclosure {
  id: string;
  competingQuotationId: string | null;
  commissionDifferencePercent: string | null;
  disclosureText: string;
  acknowledgedByUserId: string;
  acknowledgedAt: string;
}

export interface Recommendation {
  /**
   * 🔴 OWNER DECISION 124 / 173 ROW 23 — «فرع المكتب عند الإصدار: {الاسم}».
   *
   * The branch this RECOMMENDATION was drafted from, by name. ⛔ Never the id.
   *
   * ⚠️ AND IT IS ON THE RECOMMENDATION, NOT ON `recommendedQuotation` — which is where the first
   * version of this field landed, because the anchor it was inserted after sat inside the nested
   * quotation shape. `tsc` caught it at the render site («Property 'issuedFromBranch' does not
   * exist on type 'Recommendation'»), and it matters: a quotation comes from an INSURER, and
   * stamping an insurer's quote with our branch would be a fact about the wrong party.
   *
   * ⚠️ NULL IS THE UNIVERSAL ANSWER TODAY — measured, 0 of 41 employees carry a branch.
   */
  issuedFromBranch: { name: string; nameAr: string | null } | null;
  /** Decision 128 — issued while the licence renewal was under study. Optional: an older fixture has none. */
  issuedUnderRenewalStudy?: boolean;
  id: string;
  opportunityId: string;
  customerId: string;
  recommendedQuotation: {
    id: string;
    insurerId: string;
    insurer: RecommendationInsurer;
    insuranceLine: string;
    /** THE FINAL WALK §ب-٧ — the line's Arabic name, resolved by the api from the catalogue
     *  row the RFQ points at. `null` when no Arabic name is known, and the screen then shows
     *  the stored English through `lineDisplayName`. */
    insuranceLineAr: string | null;
    premium: string;
    currency: string;
    commissionRatePercent: string | null;
  };
  rationale: string;
  rationaleFactors: RationaleFactors;
  approvalRequired: boolean;
  approvedByUserId: string | null;
  /**
   * Part 4 step 5 — present when ONE person both drafted this recommendation and approved it for sending,
   * in an office that declared COMBINED. This is the advice the client acts on when buying insurance, and
   * the approval line reads "Approved" either way.
   */
  combinedDutyAct: CombinedDutyActOnRecord | null;
  approvedAt: string | null;
  conflictOfInterestFlagged: boolean;
  coiCompetingQuotationId: string | null;
  coiCommissionDiffPercent: string | null;
  conflictOfInterestDisclosure: ConflictOfInterestDisclosure | null;
  sentToClientAt: string | null;
  sentByUserId: string | null;
  draftedByUserId: string;
  createdAt: string;
  /**
   * 🔴 OWNER DECISION 178/180 — CODES, never prose.
   *
   * These were ENGLISH SENTENCES the api composed, rendered one per bullet on the screen an
   * underwriter sends a recommendation from. ⚠️ Both of this repository's prose censuses missed
   * them: `raw-server-text.py` because they ride a 200 BODY, and `server-prose-in-body.py`'s
   * first version because they are rendered by a `.map(` into `<li>` rather than a `.join(`.
   *
   * ⚠️ Mirrored rather than imported — `apps/web` does not depend on `apps/api` — and compared
   * at test time by `recommendation-blocker-codes.test.ts`.
   */
  blockedFromSend: RecommendationSendBlocker[];
  /**
   * Set once this record was withdrawn as raised in error — null on every live one. The record STAYS in every
   * list; a surface that showed one without this block would read as a live record.
   */
  discard: DiscardBlock | null;
}

export interface DraftRecommendationInput {
  opportunityId: string;
  recommendedQuotationId: string;
  rationale: string;
  rationaleFactors: RationaleFactors;
}

export function listRecommendationsForOpportunity(
  opportunityId: string,
): Promise<Recommendation[]> {
  return apiGet(
    `/recommendations?opportunityId=${encodeURIComponent(opportunityId)}`,
  );
}

export function draftRecommendation(
  input: DraftRecommendationInput,
): Promise<Recommendation> {
  return apiPost("/recommendations", input);
}

export function approveRecommendation(
  id: string,
  /**
   * Part 4 — sent only when the approver IS the maker and the office has declared COMBINED mode. Omitted on
   * every ordinary two-person approval, which sends the same body it always did.
   */
  combinedDutyReason?: string,
): Promise<Recommendation> {
  return apiPost(
    `/recommendations/${id}/approve`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );
}

export function discloseConflictOfInterest(
  id: string,
  disclosureText: string,
  competingQuotationId?: string,
): Promise<Recommendation> {
  return apiPost(`/recommendations/${id}/conflict-of-interest-disclosure`, {
    disclosureText,
    ...(competingQuotationId ? { competingQuotationId } : {}),
  });
}

export function sendRecommendation(id: string): Promise<Recommendation> {
  return apiPost(`/recommendations/${id}/send`);
}

// Part F item #7 — bilingual recommendation-report PDF. Omitting
// `language` defaults server-side to the customer's own
// languagePreference; 'DUAL' renders both, Arabic section first. The api
// refuses (422) while a required approval or COI disclosure is still
// outstanding — mirrored here by only showing the button once
// `blockedFromSend` is empty (see RecommendationSection.tsx).
export function downloadRecommendationDocument(
  id: string,
  language?: "AR" | "EN" | "DUAL",
): Promise<Blob> {
  const qs = language ? `?language=${language}` : "";
  return apiFetchBlob(`/recommendations/${id}/document${qs}`);
}
