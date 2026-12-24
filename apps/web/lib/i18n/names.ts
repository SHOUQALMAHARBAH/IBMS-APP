import type { Language } from './translations';

/**
 * 🔴 A NAME THAT EXISTS IN BOTH SCRIPTS IS PRINTED IN THE READER'S — ONE PLACE THAT DECIDES.
 *
 * ## Why this file exists, measured on the owner's demo-path walk of 2026-11-17 (§P4)
 *
 * The Arabic names were already there and the screens were printing the English ones. The API
 * sends `{ name, nameAr }` for every insurer — `INSURER_IDENTITY_SELECT` selects `legalNameAr`
 * and `insurerIdentity()` resolves the pair — `/insurers` and `/insurer-directory` rendered the
 * Arabic, and the RFQ, quotation, comparison, recommendation and policy blocks rendered the
 * English. Same data, two answers, on one screen in one language.
 *
 * ⟶ So this is NOT new behaviour. It is the behaviour three screens already had, made the
 *   behaviour all of them have, with one function instead of fifteen hand-written ternaries.
 *
 * ## ⛔ No Arabic is written here, and none can be
 *
 * Every string this returns came out of the database. There is no dictionary key, no fallback
 * phrase and no transliteration: an insurer with no Arabic name renders its Latin one, because
 * inventing an Arabic name for a real company is exactly the thing decision 125 forbids and this
 * file is not where that would be noticed.
 *
 * ## The fallback direction is deliberate and it is one-way
 *
 * Arabic missing -> show the Latin name. English requested -> show the Latin name, never the
 * Arabic one. A reader who has chosen English and is shown Arabic has been handed a string they
 * may not be able to read; a reader who has chosen Arabic and is shown a Latin company name has
 * been handed the name on that company's own licence. Those are not symmetric.
 */

/** The pair every insurer arrives with. `nameAr` is optional so a narrower row still fits. */
export interface BilingualName {
  name: string;
  nameAr?: string | null;
}

/**
 * The insurer's name in the reader's language.
 *
 * ⚠️ `nameAr` is checked for CONTENT, not merely for presence. A whitespace-only Arabic name is
 * a blank cell on screen, which is the silent failure shape this repository keeps meeting — an
 * empty string renders as nothing and nobody is told.
 */
export function insurerDisplayName(
  insurer: BilingualName,
  language: Language,
): string {
  if (language === 'AR') {
    const ar = insurer.nameAr?.trim();
    if (ar) return ar;
  }
  return insurer.name;
}

/** The same question for a row that carries its names as `nameEn` / `nameAr`, which is how the
 *  insurance-line catalogue and the other provider reference tables are shaped. */
export interface BilingualReferenceName {
  nameEn: string;
  nameAr?: string | null;
}

export function referenceDisplayName(
  row: BilingualReferenceName,
  language: Language,
): string {
  if (language === 'AR') {
    const ar = row.nameAr?.trim();
    if (ar) return ar;
  }
  return row.nameEn;
}

/**
 * THE INSURANCE LINE, in the reader's language.
 *
 * ⚠️ `insuranceLineAr` COMES FROM THE SERVER AND IS NEVER LOOKED UP HERE. The 32-row catalogue
 * that holds the Arabic names is behind `GET /insurance-lines`, which is gated on five
 * permissions — and `policy.read` is not one of them, so `CLAIMS_OFFICER` and
 * `POLICY_CHECKING_OFFICER` may read a policy and could not resolve its line name. Measured
 * 2026-11-17; ⛔ the answer was not to widen that gate or grant anybody a code.
 *
 * `null` means no Arabic name is known for that row, and the English string it stored is shown.
 * ⛔ That is not a cue to invent one.
 */
export interface BilingualLineName {
  insuranceLine: string;
  insuranceLineAr?: string | null;
}

export function lineDisplayName(
  row: BilingualLineName,
  language: Language,
): string {
  if (language === 'AR') {
    const ar = row.insuranceLineAr?.trim();
    if (ar) return ar;
  }
  return row.insuranceLine;
}

/**
 * THE LABEL OF AN AGGREGATE'S GROUP, in the reader's language — contents §أ row ١١.
 *
 * ⚠️ WHY THIS IS A FIFTH FUNCTION AND NOT A REUSE OF ONE ABOVE. The breakdown rows on the
 * claims dashboard, the financial dashboard and the financial report carry their display text
 * as `label`, and ONE field there holds FOUR vocabularies: a customer legal name, a policy
 * reference, an insurer name or an insurance line, depending on how the aggregate was grouped.
 * So the pair cannot be typed as an insurer or as a line — it is whichever the grouping chose,
 * and `/dashboards/financial`'s own header records that shape.
 *
 * Renaming `label` to `name` to fit `insurerDisplayName` would move a field every consumer and
 * every assertion is written against, to buy nothing.
 *
 * `labelAr` is populated by the server for the INSURER and LINE groupings only — the owner's
 * row names those two. `null` means render `label`, which is the stored English and the one
 * string true of every row in the group by construction. ⛔ No Arabic is invented here.
 */
export interface BilingualGroupLabel {
  label: string;
  labelAr?: string | null;
}

/**
 * A KNOWLEDGE-BASE ARTICLE'S TITLE IN THE READER'S OWN LANGUAGE — owner decision 195 rulings 1
 * and 6.
 *
 * ## 🔴 THE DEFECT IT REPLACES: TWO COLUMNS WITH THE SAME NAME
 *
 * `/knowledge-base` drew TWO title columns — `article.title` under `kbColTitle` and
 * `article.titleAr` under a heading written straight into the markup as «العنوان». Measured:
 * `kbColTitle`'s own Arabic value **is** «العنوان», so an Arabic reader met two adjacent columns
 * with the identical heading, and an English reader met «Title» beside an Arabic word. ⟶ Neither
 * reader could tell which column was which.
 *
 * ⚠️ AND THE SECOND COLUMN CARRIED A BARE EM DASH (`?? '—'`) when an article had no Arabic title,
 * which is the placeholder class `em-dash-placeholder.py` reports: a dash says nothing about
 * whether the value is absent, not applicable, or not yet decided.
 *
 * ⟶ ONE title column, in the reader's language. Both titles are still editable — they are in the
 *   row's own side panel, which is where the template puts a record's detail, and an editor
 *   checking whether the Arabic title exists sees both there with their own labels.
 *
 * ## THE FALLBACK IS ONE-WAY, LIKE EVERY SIBLING IN THIS FILE
 *
 * An Arabic reader gets the Arabic title when there is one and the English title otherwise —
 * because decision 146 ruling 8 ratifies the Arabic title as **optional** («العنوان بالعربية
 * (اختياري)»), so its absence is an ordinary state and not a gap to mark. ⛔ And an English reader
 * is never given the Arabic title in place of the English one: `title` is required by the DTO, so
 * there is always one to show.
 */
export function kbArticleDisplayTitle(
  row: { title: string; titleAr?: string | null },
  language: Language,
): string {
  if (language === 'AR') {
    const ar = row.titleAr?.trim();
    if (ar) return ar;
  }
  return row.title;
}

export function groupLabelDisplayName(
  row: BilingualGroupLabel,
  language: Language,
): string {
  if (language === 'AR') {
    const ar = row.labelAr?.trim();
    if (ar) return ar;
  }
  return row.label;
}

/** And for a row that has not been through `insurerIdentity()` — the global `InsurerMaster`
 *  catalogue, which the «register an insurer» picker reads directly and which carries its names
 *  under their database column names. Same rule, same one-way fallback. */
export interface BilingualLegalName {
  legalName: string;
  legalNameAr?: string | null;
}

export function legalDisplayName(
  row: BilingualLegalName,
  language: Language,
): string {
  if (language === 'AR') {
    const ar = row.legalNameAr?.trim();
    if (ar) return ar;
  }
  return row.legalName;
}

/**
 * AN INSURANCE COMPANY AS MODULE 6's VIEWS CARRY IT — both halves nullable, or no company at all.
 *
 * A cover note recorded before the module may have no quotation and so no company; the placement
 * views carry the name as two nullable strings. This adapts that shape to `legalDisplayName` and
 * adds no rule of its own. Empty string when there is no name, so the CALLER words the absence
 * — ⛔ never an id, and never a dash invented here.
 */
export function nullableLegalDisplayName(
  insurer: { legalName?: string | null; legalNameAr?: string | null } | null,
  language: Language,
): string {
  if (!insurer) return '';
  const latin = insurer.legalName?.trim() ?? '';
  const arabic = insurer.legalNameAr?.trim() ?? '';
  return legalDisplayName(
    { legalName: latin || arabic, legalNameAr: arabic || null },
    language,
  );
}

/**
 * AN OFFICE'S OWN DEPARTMENT OR BRANCH, in the reader's language — the shape where BOTH halves
 * are nullable, which no other helper in this file has to handle.
 *
 * ## Why it exists, measured
 *
 * Six render sites across four screens spelled this THREE different ways:
 *   - `/settings/org-units` and `/settings/users` wrote `isArabic ? (nameAr ?? name) : name`, so
 *     an Arabic reader got the Arabic name and an ENGLISH reader got nothing to fall back on;
 *   - `/employees` and `/employees/[id]` rendered `{d.name}` RAW in a `<select>` option, so an
 *     ARABIC reader read the English department name in a dropdown they have to choose from —
 *     closure B item 10's defect in the one place it is hardest to notice, because an option
 *     label looks like data rather than copy.
 *
 * Owner decision 151/3 then made `name` optional (closure B item 12), which turned both of those
 * into a BLANK label rather than a wrong one. Three spellings of one rule is how that happens.
 *
 * ## The fallback goes BOTH ways here, and that is the difference from `legalDisplayName`
 *
 * `legalDisplayName` falls back one way because `legalName` is NOT NULL — there is always
 * something to land on. Here either half may be absent: a unit created today has an Arabic name
 * and may have no English one, and a legacy row may be the reverse (measured 2026-10-28: db-test
 * held 25 of 47 branches and 8 of 31 departments with no Arabic name). So the reader's language
 * wins, the other half is better than nothing, and ⛔ `null` is returned only when there is
 * genuinely no name at all — the caller renders `commonNameNotResolved`, which is the house
 * sentence for exactly that and is never invented at a call site.
 */
export interface BilingualOrgUnitName {
  name: string | null;
  nameAr: string | null;
}

export function orgUnitDisplayName(
  unit: BilingualOrgUnitName,
  language: Language,
): string | null {
  // ⚠️ EMPTY BECOMES undefined BEFORE THE `??` CHAIN. `''` is not nullish, so a column holding a
  // blank string — which a legacy row can — would WIN over a real name on the other side and
  // render an empty label that looks like a missing row rather than a missing translation.
  const ar = unit.nameAr?.trim() || undefined;
  const en = unit.name?.trim() || undefined;
  const preferred = language === 'AR' ? ar : en;
  const other = language === 'AR' ? en : ar;
  return preferred ?? other ?? null;
}
