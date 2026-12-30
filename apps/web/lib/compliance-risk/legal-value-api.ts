// MODULE 1, OWNER DECISIONS 123 · 135 · 138 — the legal-values table's client.
//
// ⚠️ HAND-COPIED OVER AN HTTP RESPONSE, AND TYPESCRIPT CANNOT CHECK IT. When `LegalValue` changes
// in `packages/db`, this file changes in the SAME commit — the drift class that broke the
// customer-import result panel, and `legal-value.e2e-spec.ts` asserts these fields on the response
// body for exactly that reason.
//
// ## TWO SCREENS, TWO ROUTES, AND THE SPLIT IS DECISION 123's
//
//   * `/provider-legal-values` reads `GET /legal-values/instrument` on
//     `provider.legal-value.declare` — the figures Instructions No. 9 STATES, which the platform
//     operator enters once for every office (decision 135).
//   * `/office-legal-values` reads `GET /legal-values` on `legal-value.read` — and writes through
//     `POST /legal-values` on `legal-value.declare`: the figures the instrument DEFERS to a Central
//     Bank decision nobody has issued, which each office supplies for itself (decision 138).
//
// ⛔ Neither screen may reach the other's write, and the database is what enforces it: an office
// session is refused a provider row by `LegalValue_provider_rows_writable_by_the_provider`, proven
// inside migration `20270102110000` by attempting it as the api's own role.

import { apiGet, apiPost } from '../auth/api-client';

/** The kinds a figure can be. `TEXT_LIST` and `DATE` carry no `numericValue`. */
export type LegalValueKind =
  | 'MONEY_JOD'
  | 'COUNT'
  | 'CALENDAR_DAYS'
  /* 🔴 THE UNITS art. 15 USES — walk finding O5, 2026-12-22. «سبعة أيام عمل» could not be
     entered at all: the nearest kind was CALENDAR_DAYS, and seven working days stored as seven
     calendar days is a Thursday against a Sunday on a Jordanian week. */
  | 'WORKING_DAYS'
  | 'MONTHS'
  | 'HOURS'
  | 'YEARS'
  | 'PERCENT'
  | 'DATE'
  | 'TEXT_LIST';

export interface LegalValueRow {
  id: string;
  /** NULL means the row is the PROVIDER's — the instrument's own figure, in force for every
   *  office. A string means it is one office's declaration. */
  organizationId: string | null;
  code: string;
  /** English. The Arabic name is resolved from the API's own ratified map where one exists, and
   *  otherwise the row is identified by its ARTICLE — see `legalValueNameAr` on the api side for
   *  the measurement of which of the thirteen figures have an Arabic name at all. */
  name: string;
  /**
   * 🔴 THE ARABIC NAME — WALK FINDING O4, 2026-12-22. «الجدول بلا عمود اسم»: the table rendered
   * four bare figures told apart only by an article reference, printed in English.
   *
   * ⛔ RESOLVED BY THE API, never here. `legalValueNameAr` is the one home for «which name does
   * this code have» AND for the article fallback where nobody has named one; a second copy in
   * this file would be two answers to one question.
   */
  nameAr: string;
  kind: LegalValueKind;
  /** A STRING, because a JOD amount may never exist as a JS number in this codebase. */
  numericValue: string | null;
  dateValue: string | null;
  sourceType: 'INSTRUMENT' | 'OFFICE_DECLARATION';
  sourceInstrument: string | null;
  sourceArticle: string | null;
  sourcePrintedPage: number | null;
  sourceReference: string | null;
  effectiveFrom: string;
  /** NULL = this is the row in force. A replacement sets it on the row it supersedes. */
  effectiveTo: string | null;
  note: string | null;
  /**
   * 🔴 DECISION 135's CORRECTION — set when this row was entered in ERROR and replaced.
   *
   * ⚠️ IT IS NOT `effectiveTo`, and the screen must not treat it as one: `effectiveTo` means the
   * instrument changed and this figure stopped being the law that day; `correctedAt` means it was
   * never the law at all. Decision 173 row 4 renders «صُحِّح في {التاريخ}، صحّحه {الاسم}».
   */
  correctedAt: string | null;
  correctedByNameShown: string | null;
  /** The row this one REPLACES as a correction. NULL on every ordinary row. */
  correctsLegalValueId: string | null;
}

/** Every instrument row with its whole dated history — the provider screen's table. */
export function listInstrumentLegalValues(): Promise<LegalValueRow[]> {
  return apiGet('/legal-values/instrument');
}

/** Every value in force for this office — the provider's and its own together. */
export function listLegalValuesInForce(): Promise<LegalValueRow[]> {
  return apiGet('/legal-values');
}

/**
 * Everything declared for one code, newest window first — the provider's rows for it, where there
 * are any, beside this office's own.
 *
 * The office screen opens it from a figure's row (module 8). A client for this route was once
 * written with no control and removed for that reason; the control is what was missing: the list
 * reads only what is in force today, so a declaration dated ahead, and the value applied before the
 * present one, were on no screen.
 */
export function listLegalValueHistory(code: string): Promise<LegalValueRow[]> {
  return apiGet(`/legal-values/${code}/history`);
}

export interface DeclareInstrumentValueInput {
  code: string;
  name: string;
  kind: LegalValueKind;
  numericValue?: string;
  dateValue?: string;
  sourceInstrument: string;
  sourceArticle: string;
  sourcePrintedPage: number;
  effectiveFrom: string;
  note?: string;
}

/** ADD a figure the instrument states — «إضافة لا تعديل»: the old row is closed and KEPT. */
export function declareInstrumentLegalValue(
  input: DeclareInstrumentValueInput,
): Promise<LegalValueRow> {
  return apiPost('/legal-values/instrument', input);
}

export interface CorrectInstrumentValueInput {
  numericValue?: string;
  dateValue?: string;
  sourceInstrument: string;
  sourceArticle: string;
  sourcePrintedPage: number;
  note?: string;
}

/**
 * CORRECT one entered in error.
 *
 * ⛔ NO `code`, `name`, `kind` OR `effectiveFrom` — all four come from the row being corrected.
 * The right figure was owed from the moment the wrong one was entered, so the correction takes the
 * original day; a field for it would let somebody "correct" a figure into a different period.
 */
export function correctInstrumentLegalValue(
  id: string,
  input: CorrectInstrumentValueInput,
): Promise<LegalValueRow> {
  return apiPost(
    `/legal-values/instrument/${encodeURIComponent(id)}/correction`,
    input,
  );
}

export interface DeclareOfficeValueInput {
  code: string;
  name: string;
  kind: LegalValueKind;
  numericValue?: string;
  dateValue?: string;
  /** DECISION 123's SECOND CONDITION — the office's own reference. Mandatory, and a CHECK
   *  enforces it: without one the row asserts a legal value on nobody's authority. */
  sourceReference: string;
  effectiveFrom: string;
  note?: string;
}

/** DECLARE one of the figures the instrument defers to the office — decision 138's screen. */
export function declareOfficeLegalValue(
  input: DeclareOfficeValueInput,
): Promise<LegalValueRow> {
  return apiPost('/legal-values', input);
}
