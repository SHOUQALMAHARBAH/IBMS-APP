import { apiGet, apiPost } from '../auth/api-client';
import type { TranslationKey } from '../i18n/translations';

/**
 * THIS OFFICE's own copy of an insurer's submission form, per insurance line.
 *
 * 🔴 OWNER DECISION 204 RULING 2, answering walk sentence 28 — *«a form per insurance line, held
 * by the office or by the insurer and filled during the quote process»*. Her answer: **the form is
 * the INSURER's, for a line, and the office enters it once from the insurer's record in the
 * office.**
 *
 * ## ⚠️ THE API WAS ALREADY BUILT, AND NO SCREEN HAD EVER OPENED IT
 *
 * Measured 2026-12-17: `insurers/:insurerId/form-templates` has carried three routes since the Q9
 * work — `GET` (list), `GET resolved` (which mapping to submit against) and `POST` (map a new
 * version) — `OfficeInsurerFormTemplate` carries `version`, `sourceDocumentRef` and its fields,
 * `insurer.office-form.map` is granted to the office administrator, and **`apps/web` referenced
 * none of it outside the permission fixtures**. That is decision 170's «built and hidden» exactly:
 * a capability whose every door is shut.
 *
 * ⛔ So nothing here is a new rule. This file is the door.
 *
 * ## the two sources are not interchangeable
 *
 * `resolve` answers with a `source`, and a screen must not flatten it. An OFFICE mapping is this
 * office's own and may be replaced by a new version from here; a SHARED one hangs off the global
 * `InsurerMaster` and changing it would change what **every office on the platform** submits — so
 * it is shown read-only, with its own word for where it came from. A caller that ignored the
 * discriminator would offer «new version» on the row it must not touch.
 */

export type InsurerFormFieldType =
  | 'TEXT'
  | 'NUMBER'
  | 'DATE'
  | 'ENUM'
  | 'BOOLEAN';

/**
 * The label key for each field type.
 *
 * ⛔ A TOTAL `Record`, not a lookup with a fallback: the union is closed, so a sixth type added to
 * the enum is a COMPILE error here rather than a blank cell on the screen — the defect message 74
 * row 7i records as «three invented members each rendered an empty cell that looked like a
 * product defect».
 *
 * ⚠️ AND THE VALUE IS `TranslationKey`, NOT `string`. Typed `string`, `t(MAP[type])` does not
 * compile — `t` takes the closed key union — and the obvious way past that is a cast, which
 * would then accept a key that does not exist and render the key itself at a reader.
 */
export const FORM_FIELD_TYPE_LABEL_KEY: Record<
  InsurerFormFieldType,
  TranslationKey
> = {
  TEXT: 'insFormsTypeText',
  NUMBER: 'insFormsTypeNumber',
  DATE: 'insFormsTypeDate',
  ENUM: 'insFormsTypeEnum',
  BOOLEAN: 'insFormsTypeBoolean',
};

export interface InsurerFormFieldView {
  fieldKey: string;
  labelEn: string;
  labelAr: string | null;
  dataType: InsurerFormFieldType;
  isRequired: boolean;
  options: string[];
  displayOrder: number;
}

/**
 * The line a form is for.
 *
 * `code` is `null` for a line this office added itself — the same convention the directory uses,
 * and the absence IS the fact rather than a second field saying which catalogue it came from.
 */
export interface OfficeFormLineView {
  id: string;
  code: string | null;
  nameEn: string;
  nameAr: string;
}

export interface OfficeInsurerFormTemplate {
  id: string;
  insurerId: string;
  insuranceLine: OfficeFormLineView;
  version: number;
  sourceDocumentRef: string | null;
  createdByUserId: string;
  fields: InsurerFormFieldView[];
}

export type MapOfficeFormField = {
  fieldKey: string;
  labelEn: string;
  labelAr?: string;
  dataType: InsurerFormFieldType;
  isRequired?: boolean;
  options?: string[];
};

export type MapOfficeFormInput = {
  lineId: string;
  sourceDocumentRef?: string;
  fields: MapOfficeFormField[];
};

/**
 * Which mapping a submission for this line would actually be written against.
 *
 * 🔴 OWNER DECISION 204 RULING 2's SECOND SENTENCE — «إن لم يكن للشركة نموذج، فللمكتب نموذج عام
 * لذلك الفرع يُستعمَل بدلاً منه». The office's own mapping wins; where there is none the SHARED
 * mapping off the global registry is used; where there is neither, the answer is `null` and that
 * is a real answer rather than an error.
 *
 * ⛔ THE `source` MUST NOT BE FLATTENED. An OFFICE mapping may be replaced by a new version from
 * this screen; a SHARED one hangs off `InsurerMaster` and changing it would change what EVERY
 * office on the platform submits. A screen that ignored the discriminator would offer «new
 * version» on the row it must not touch.
 */
export type ResolvedOfficeForm =
  | { source: 'OFFICE'; template: OfficeInsurerFormTemplate }
  | { source: 'SHARED'; template: { id: string; version: number } }
  | null;

export function resolveOfficeInsurerForm(
  insurerId: string,
  lineId: string,
): Promise<ResolvedOfficeForm> {
  return apiGet<ResolvedOfficeForm>(
    `/insurers/${insurerId}/form-templates/resolved?lineId=${encodeURIComponent(lineId)}`,
  );
}

/** Every version this office has mapped for this insurer, newest first per line. */
export function listOfficeInsurerForms(
  insurerId: string,
  lineId?: string,
): Promise<OfficeInsurerFormTemplate[]> {
  /*
   * ⚠️ TWO CALLS WITH A PATH LITERAL EACH, rather than one call over a composed string —
   * and `check:unreachable-routes-by-verb` is what asked, twice.
   *
   * The first draft appended `${query}`, which left the matcher reading
   * `/insurers/*​/form-templates${query}`: a path that answers to no route, so the gate reported
   * `GET /insurers/*​/form-templates` as addressed by PATH and NOT by METHOD. Hoisting the path
   * into a `const` and passing a ternary did not fix it either — the resolver reads path
   * LITERALS in the first argument, and a ternary over a local variable carries none.
   *
   * ⟶ So each branch calls with its own literal. ⛔ That pass exists because a sibling verb on a
   *   called path hides a missing one from the by-path pass — which is how `PATCH /customers/:id`
   *   shipped with no caller and made a statutory correction request impossible to close.
   */
  if (lineId) {
    return apiGet<OfficeInsurerFormTemplate[]>(
      `/insurers/${insurerId}/form-templates?lineId=${encodeURIComponent(lineId)}`,
    );
  }
  return apiGet<OfficeInsurerFormTemplate[]>(
    `/insurers/${insurerId}/form-templates`,
  );
}

/**
 * Map a form for a line — which is also how a NEW VERSION is made.
 *
 * ⚠️ THERE IS NO `PATCH`, AND THAT IS THE DESIGN RATHER THAN A GAP. A mapping is the shape of a
 * paper form an insurer actually sends; correcting it in place would silently change what a
 * submission already written against it meant. The server bumps `version` and the old rows stay,
 * which is why the screen's control says «نسخة جديدة» and not «تعديل».
 */
export function mapOfficeInsurerForm(
  insurerId: string,
  body: MapOfficeFormInput,
): Promise<OfficeInsurerFormTemplate> {
  return apiPost<OfficeInsurerFormTemplate>(
    `/insurers/${insurerId}/form-templates`,
    body,
  );
}
