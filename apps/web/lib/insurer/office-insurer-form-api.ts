import {
  apiFetchBlob,
  apiGet,
  apiPost,
  apiPostFormData,
} from '../auth/api-client';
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
  /**
   * 🔴 NULLABLE SINCE 2026-12-22 (walk finding A9). `OfficeInsurerFormField.labelEn` stopped
   * being NOT NULL when the panel started asking for the ARABIC name: an office administrator
   * typing into an Arabic UI has an Arabic name and may have no English one, and inventing one
   * is what the column's own comment has forbidden since it was written.
   */
  labelEn: string | null;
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
  /** OWNER DECISION 215 — the insurer's own Word file this version was read from, or `null` for
   *  a version typed by hand. A NAME and a SIZE: the bytes are fetched only when asked for. */
  /**
   * OPTIONAL ON THE WIRE, deliberately. An api that predates this field sends none, and a pane
   * that tests `!== null` then reads a property of `undefined` and takes the whole tab down —
   * the fixture suite found exactly that on the first push. Read it as `?? null`.
   */
  sourceFile?: { fileName: string; byteSize: number } | null;
  fields: InsurerFormFieldView[];
}

export type MapOfficeFormField = {
  /**
   * ⚠️ DERIVED, NEVER TYPED — walk finding A9. The panel asks for the field's NAME and
   * `deriveFieldKeys` turns the list of names into stable keys at save time. ⛔ Still sent on
   * the wire rather than defaulted by the server: the key is what a stored submission points
   * at, and a server inventing one would be choosing the identity of a field whose name it
   * cannot read.
   */
  fieldKey: string;
  labelEn?: string;
  labelAr?: string;
  dataType: InsurerFormFieldType;
  isRequired?: boolean;
  options?: string[];
  /**
   * 🔴 THE ORDER THE FIELDS ARE READ IN — AND ITS ABSENCE WAS WALK FINDING A8's SECOND HALF.
   *
   * `MapInsurerFormFieldDto.displayOrder` is `@IsInt() @Min(0)` with no `@IsOptional()`, and this
   * type did not carry it at all — so **every save from this panel answered 400**, from the day
   * the pane shipped. Measured 2026-12-22 against a running api: the panel stayed open with its
   * own error and the mapping was never written.
   *
   * ⚠️ THE CRASH HID IT. `InsurerFormTemplatesPane.tsx:380` took the page down the moment a line
   * was CHOSEN, which is before anybody could press save — so the walk reported «الصفحة كلها
   * تنهار» and the 400 behind it was never reached. ⛔ Fixing only the crash would have moved the
   * defect one click later and left «والنموذج لم يُحفَظ» exactly as true.
   *
   * ⛔ NOT MADE OPTIONAL ON THE SERVER INSTEAD. The order of the fields on an insurer's paper
   * form is a fact the office is copying; a server that defaulted it would be choosing the order
   * a reader then sees.
   */
  displayOrder: number;
};

/**
 * 🔴 THE MACHINE KEYS FOR A LIST OF FIELDS — WALK FINDING A9.
 *
 * ## WHY A DERIVATION AND NOT A BOX
 *
 * «مفتاح الحقل» asked an office administrator for a programmer's identifier, and nothing on the
 * screen could tell them what one is or what makes a good one. The key is not a fact about the
 * insurer's form; it is how this system points at a field, which is the system's own business.
 *
 * ## WHAT IT DERIVES FROM, AND IN WHICH ORDER
 *
 *   1. the ENGLISH name where there is one — `Sum insured` becomes `sum_insured`, which is
 *      readable in the stored row and in an export;
 *   2. otherwise `field_<n>`, numbered by POSITION.
 *
 * ⛔ IT DOES NOT TRANSLITERATE THE ARABIC. A transliteration is a guess at letters that reads as
 * a word and is not one, and it would put a near-English string in a column other code compares.
 * ⚠️ A positional key is honest about what it is: an identifier with no meaning, which is exactly
 * what a machine key should be when the only name is in a script the key cannot carry.
 *
 * ## ⚠️ AND IT DE-DUPLICATES, BECAUSE THE SERVER REFUSES A REPEAT
 *
 * `FORM_MAPPING_DUPLICATE_KEYS` is a real refusal and two fields called «Sum insured» would hit
 * it — a reader would meet «أكثر من خانة بالمفتاح نفسه» having never seen a key. The second one
 * becomes `sum_insured_2`.
 */
export function deriveFieldKeys(
  fields: readonly { labelEn?: string; labelAr?: string }[],
): string[] {
  const used = new Set<string>();
  return fields.map((field, index) => {
    const base =
      (field.labelEn ?? '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 90) || `field_${index + 1}`;
    let key = base;
    let n = 2;
    while (used.has(key)) {
      key = `${base}_${n}`;
      n += 1;
    }
    used.add(key);
    return key;
  });
}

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


/* ─────────────────────────── OWNER DECISION 215 — a form from a Word file ─────────────────────────── */

/** The store's own ceiling (`DocumentContent_byteSize_within_limit`). Checked HERE as well so a
 *  reader on a slow line is told before the upload rather than after it; the server refuses the
 *  same file with the same sentence, which is the one that counts. */
export const WORD_FORM_MAX_BYTES = 2 * 1024 * 1024;

export type UnrecognisedKind =
  | 'LABEL_WITHOUT_ANSWER_SPACE'
  | 'REPEATING_TABLE'
  | 'PICTURE'
  | 'TEXT_BOX';

export const UNRECOGNISED_LABEL_KEY = {
  LABEL_WITHOUT_ANSWER_SPACE: 'insWordUnrecLabelNoSpace',
  REPEATING_TABLE: 'insWordUnrecRepeatingTable',
  PICTURE: 'insWordUnrecPicture',
  TEXT_BOX: 'insWordUnrecTextBox',
} as const satisfies Record<UnrecognisedKind, TranslationKey>;

export interface WordFormProposal {
  fileName: string;
  byteSize: number;
  fields: {
    fieldKey: string;
    labelAr: string | null;
    labelEn: string | null;
    dataType: InsurerFormFieldType;
    options: string[];
    displayOrder: number;
  }[];
  unrecognised: { kind: UnrecognisedKind; text: string | null; count: number }[];
  /** How many fields the file holds; more than `fields.length` when the proposal was cut. */
  fieldsFound?: number;
}

/** READS the file and proposes. ⛔ Saves nothing — «Nothing is saved without that review». */
export function proposeFormFromWord(
  insurerId: string,
  file: File,
): Promise<WordFormProposal> {
  const form = new FormData();
  form.append('file', file);
  return apiPostFormData<WordFormProposal>(
    `/insurers/${insurerId}/form-templates/word/propose`,
    form,
  );
}

/** Saves the REVIEWED fields as an ordinary next version, with the file linked to it. */
export function mapOfficeInsurerFormFromWord(
  insurerId: string,
  body: MapOfficeFormInput,
  file: File,
): Promise<OfficeInsurerFormTemplate> {
  const form = new FormData();
  form.append('payload', JSON.stringify(body));
  form.append('file', file);
  return apiPostFormData<OfficeInsurerFormTemplate>(
    `/insurers/${insurerId}/form-templates/word`,
    form,
  );
}

export function downloadFormSourceFile(
  insurerId: string,
  templateId: string,
): Promise<Blob> {
  return apiFetchBlob(
    `/insurers/${insurerId}/form-templates/${templateId}/source`,
  );
}
