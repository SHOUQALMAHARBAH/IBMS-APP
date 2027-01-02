import type { CombinedDutyActOnRecord } from "../../components/ui/CombinedDutyOnRecord";
// Process 5 — Needs Assessment. Talks to apps/api's needs-assessment module
// (needs-assessment.controller.ts). Mirrors lib/prospect/prospect-api.ts's
// conventions (thin typed wrappers over apiGet/apiPost/apiPatch).

import { apiFetchBlob, apiGet, apiPatch, apiPost } from "../auth/api-client";

export type NeedsAssessmentStatus =
  "DRAFT" | "PENDING_REVIEW" | "REVIEWED" | "APPROVED" | "REJECTED";

export type QuestionType =
  "boolean" | "number" | "choice" | "choices" | "text" | "date" | "money";

/** `choices` is an array, `date` is YYYY-MM-DD, `money` is a decimal string in dinars. */
export type QuestionnaireAnswer = boolean | number | string | string[];
export type QuestionnaireAnswers = Record<string, QuestionnaireAnswer>;

export interface NeedsAssessmentQuestion {
  id: string;
  prompt: string;
  /**
   * The same question in Arabic, from the api. REQUIRED rather than optional, and that is what
   * makes the fix hold: this file's interfaces are hand-copied over HTTP and nothing
   * type-checks them against the api, so an optional field would let a render site fall back to
   * the English prompt silently — which is the defect, not a degraded state. The form rendered
   * `{q.prompt}` unconditionally and an Arabic officer read English questions to a Jordanian
   * client; `hardcoded-ui-english.py` could never see it, because these strings arrive at
   * runtime and that scanner reads SOURCE.
   */
  promptAr: string;
  type: QuestionType;
  /** Which kind of customer is asked this. */
  appliesTo?: ("INDIVIDUAL" | "CORPORATE")[];
  options?: { value: string; label: string; labelAr: string }[];
  /** Asked only when the named question was answered with this. */
  showWhen?: { questionId: string; answer: string | boolean };
  /** Drawn under the question it belongs to. */
  partOf?: string;
  optional?: boolean;
  /** The office's own question, or one of the system's. */
  source?: 'SYSTEM' | 'OFFICE';
}

export interface Questionnaire {
  questions: NeedsAssessmentQuestion[];
  /** The version these questions are, sent back on saving: a newer one never changes what was asked. */
  versionId: string | null;
  coverageLines: string[];
  /** What his last insurance application already answered of these; offered, never saved by itself. */
  fromApplication?: {
    applicationId: string;
    number: string;
    answers: QuestionnaireAnswers;
  } | null;
}

export interface NeedsAssessment {
  id: string;
  riskProfileId: string;
  questionnaireAnswers: QuestionnaireAnswers;
  recommendedCoverageLines: string[];
  /**
   * The Arabic name of each recommended coverage line that has one — contents §ج row ٢١.
   *
   * ⚠️ A MAP, not a parallel array, so a name cannot be paired with the wrong line by index. A
   * line ABSENT from it has no known Arabic name and renders as the English string it stored.
   * ⛔ That is an empty cell, never a cue to invent a name on the screen.
   */
  recommendedCoverageLineNamesAr: Record<string, string>;
  status: NeedsAssessmentStatus;
  createdByUserId: string;
  reviewedByUserId: string | null;
  approvedByUserId: string | null;
  // WHO, BY NAME — decision 48, resolved by the api through
  // `UserRepository.displayNamesForUserIds`. The screen rendered the two ids above
  // under «راجعه» and «اعتمده», which is where the owner read them.
  //
  // NULL MEANS NO NAME AND MUST NEVER BE FILLED FROM THE ID BESIDE IT. The ids stay on
  // the wire because the screen keys other things on them; what may not reach a reader
  // is the id in place of a name.
  reviewedByName: string | null;
  approvedByName: string | null;
  /**
   * Part 4 step 5 — TWO acts, because this is the only one of the sixteen pairs' tables carrying two of
   * them: `NeedsAssessment_reviewer_maker_checker_distinct` (the capturer is not the reviewer) and
   * `NeedsAssessment_approver_maker_checker_distinct` (the capturer is not the approver).
   *
   * Deliberately NOT one field. One would say "somebody doubled up here" without saying whether it was
   * the review or the approval — which is the distinction the two database columns exist to keep, and
   * without which a declared combined REVIEW would read as excusing a self-APPROVAL.
   */
  reviewerCombinedDutyAct: CombinedDutyActOnRecord | null;
  approverCombinedDutyAct: CombinedDutyActOnRecord | null;
  /**
   * Decision 193 ruling 1 — the reviewer and the approver being ONE person, declared.
   *
   * ⛔ A third field rather than a third state of one: the record has to say WHICH two halves
   * were doubled up, and «somebody doubled up here» is the sentence the three columns exist to
   * replace.
   */
  reviewerApproverCombinedDutyAct: CombinedDutyActOnRecord | null;
  createdAt: string;
  updatedAt: string;
  /** Resolved off the parent Risk Profile — Part D §5.1 touchpoint #3
   * (needs & risk assessment) needs it for the detail page's
   * consent-capture control. */
  customerId: string;
  /** §W4 — identity only, so a list card can say WHICH client. Never the Customer row. */
  customer: { id: string; legalName: string } | null;
}

export interface ListNeedsAssessmentsFilter {
  riskProfileId?: string;
  status?: NeedsAssessmentStatus;
}

/**
 * The questions one customer is asked, resolved by the api from the record that is sent: the risk
 * profile on the intake form, the assessment on its own page. The kind of customer is never sent.
 */
export function getQuestionnaire(
  of: { riskProfileId?: string; needsAssessmentId?: string } = {},
): Promise<Questionnaire> {
  const query = new URLSearchParams();
  if (of.riskProfileId) query.set("riskProfileId", of.riskProfileId);
  if (of.needsAssessmentId)
    query.set("needsAssessmentId", of.needsAssessmentId);
  const qs = query.toString();
  return apiGet(`/needs-assessments/questionnaire${qs ? `?${qs}` : ""}`);
}

export function createNeedsAssessment(input: {
  riskProfileId: string;
  questionnaireVersionId?: string;
  questionnaireAnswers: QuestionnaireAnswers;
}): Promise<NeedsAssessment> {
  return apiPost("/needs-assessments", input);
}

export function listNeedsAssessments(
  filter: ListNeedsAssessmentsFilter = {},
): Promise<NeedsAssessment[]> {
  const params = new URLSearchParams();
  if (filter.riskProfileId) params.set("riskProfileId", filter.riskProfileId);
  if (filter.status) params.set("status", filter.status);
  const qs = params.toString();
  return apiGet(`/needs-assessments${qs ? `?${qs}` : ""}`);
}

export function getNeedsAssessment(id: string): Promise<NeedsAssessment> {
  return apiGet(`/needs-assessments/${id}`);
}

export function updateNeedsAssessment(
  id: string,
  questionnaireAnswers: QuestionnaireAnswers,
): Promise<NeedsAssessment> {
  return apiPatch(`/needs-assessments/${id}`, { questionnaireAnswers });
}

/** Every question with its answer, to print or to file. */
export function needsAssessmentPaper(id: string): Promise<Blob> {
  return apiFetchBlob(`/needs-assessments/${id}/paper`);
}

export function submitNeedsAssessment(id: string): Promise<NeedsAssessment> {
  return apiPost(`/needs-assessments/${id}/submit`);
}

export function reviewNeedsAssessment(
  id: string,
  /**
   * Part 4 — sent only when the approver IS the maker and the office has declared COMBINED mode. Omitted on
   * every ordinary two-person approval, which sends the same body it always did.
   */
  combinedDutyReason?: string,
): Promise<NeedsAssessment> {
  return apiPost(
    `/needs-assessments/${id}/review`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );
}

export function approveNeedsAssessment(
  id: string,
  /**
   * Part 4 — sent only when the approver IS the maker and the office has declared COMBINED mode. Omitted on
   * every ordinary two-person approval, which sends the same body it always did.
   */
  combinedDutyReason?: string,
): Promise<NeedsAssessment> {
  return apiPost(
    `/needs-assessments/${id}/approve`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );
}

export function returnNeedsAssessment(
  id: string,
  reason: string,
): Promise<NeedsAssessment> {
  return apiPost(`/needs-assessments/${id}/return`, { reason });
}

export function rejectNeedsAssessment(
  id: string,
  reason: string,
): Promise<NeedsAssessment> {
  return apiPost(`/needs-assessments/${id}/reject`, { reason });
}
