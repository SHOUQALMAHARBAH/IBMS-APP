import { IMPORT_FIELDS, IMPORT_REQUIRED_FIELDS, type ImportField } from './legacy-import-api';

/**
 * THE TEMPLATE THE OFFICE FILLS IN — generated from the importer's own field list.
 *
 * ## Why this exists
 *
 * The owner's walk: «لما أجيت أضيف ملف ما عندي واحد بصيغة csv، و أصلاً احنا احكينا
 * مش رح يطلع من النظام زي قالب عشان المكتب يعبّيه بمعلومات عملائه كاملين و يرفعهم
 * مرة وحدة… الحكمة من هاي الحركة ما نخلي الموظف يدخل العملاء واحد واحد» — she
 * opened the import screen with no CSV to give it, and the whole point of a bulk
 * import is that nobody enters customers one at a time.
 *
 * ## GENERATED, never written down
 *
 * The columns ARE `IMPORT_FIELDS`, in that order, and the mandatory ones ARE
 * `IMPORT_REQUIRED_FIELDS`. A hand-written template would drift from the parser
 * the first time a field was added — and the parity guard in
 * `packages/db/prisma/legacy-import-shape-parity.spec.ts` now holds those two
 * lists against the api's own, IN ORDER, because this file turns them into a
 * spreadsheet an office fills in before anything can refuse it.
 *
 * ## The same function returns the HEADINGS, and that is the design
 *
 * `/settings/customer-import` maps each field to a heading in the office's own
 * file, and the api matches on `header.indexOf(heading.trim())` — an exact match.
 * So a template whose headers nobody mapped is a template that imports nothing.
 * `buildImportTemplate` returns the csv AND the heading per field, the screen
 * pre-fills the mapping from the second, and the two cannot disagree because
 * there is one source. That is what makes the round trip — download, fill one
 * row, upload — work with no mapping step, which is what `customer-import.spec.ts`
 * asserts end to end.
 *
 * ## A BOM, deliberately
 *
 * Excel on Windows reads a UTF-8 CSV with no BOM as mojibake, and every heading
 * here is Arabic — so without it the office opens the template and sees nothing
 * it can read. `parseCsv` already strips a leading BOM, with a comment saying it
 * survives an Excel "Save as CSV", so emitting one is both necessary and safe.
 * Without that, the first heading would arrive as `﻿…` and match nothing.
 *
 * ## No Arabic is written here
 *
 * The headings are the labels already on that screen. The mandatory marker is
 * `commonRequired` («إلزامي» / "Required"), which has shipped in both languages
 * and been rendered by nothing. The example word is sliced from an existing
 * placeholder. All three are passed in by the caller, so this module holds no
 * copy at all and cannot be the place a word gets invented.
 */

/**
 * The values an office cannot guess — and since walk finding A26, in the READER'S OWN WORDS.
 *
 * ## 🔴 WHAT SHE READ, AND WHY BOTH VALUES WERE CORRECT
 *
 *   > «وسطر المثال يكتب «CORPORATE» والعنوان يقول «فرد / شركة»، والجنسية رمز «JO».»
 *
 * The api accepts `INDIVIDUAL|CORPORATE` and nothing else, and `Customer_nationality_iso3166`
 * enforces an alpha-2 code — so both were the right answer to «what must this cell contain» and
 * the wrong answer to «what is a clerk meant to type». A column headed «فرد / شركة» whose example
 * says `CORPORATE` is a template that explains itself in two languages and helps in neither.
 *
 * ⟶ THE EXAMPLE IS ARABIC NOW, and `translateImportValues` below turns it back into what the api
 *   takes, at upload. ⛔ The api is NOT loosened: the database constraint is what it is, and a
 *   second copy of this vocabulary on the api would be the one-fact-two-homes defect.
 *
 * ⛔ AND NO WORD IS WRITTEN HERE EITHER. The two type words are the ones the screen's own heading
 * already uses, and the country name is the register's own `nameAr` — both passed in by the
 * caller, so this module still holds no copy and still cannot be where a word gets invented.
 */
const FORMAT_EXAMPLE: Partial<Record<ImportField, string>> = {
  contactEmail: 'name@example.com',
  contactPhone: '+962790000000',
};

/**
 * What the api takes, for each value this template writes in the reader's own language.
 *
 * ⚠️ MATCHED CASE- AND WHITESPACE-INSENSITIVELY, and the api's own token is accepted too: an
 * office that has already filled a template the old way must not have its file refused.
 */
export interface ImportValueWords {
  /** The two customer-type words, as the screen's heading writes them. */
  individual: string;
  corporate: string;
  /** Country name (either script) -> alpha-2 code, from the ISO register. */
  countryCode: (name: string) => string | undefined;
}

/**
 * Turn one row's human values into what the api accepts — walk finding A26.
 *
 * ⛔ IT TOUCHES EXACTLY TWO COLUMNS. Everything else in this template is free text the office
 * writes as it pleases, and a translator that reached further would be rewriting an office's own
 * record of its own customers.
 */
export function translateImportValues(
  row: Partial<Record<ImportField, string>>,
  words: ImportValueWords,
): Partial<Record<ImportField, string>> {
  const out = { ...row };

  const type = row.customerType?.trim();
  if (type) {
    const fold = (s: string) => s.trim().toLowerCase();
    if (fold(type) === fold(words.individual)) out.customerType = 'INDIVIDUAL';
    else if (fold(type) === fold(words.corporate)) out.customerType = 'CORPORATE';
    // ⚠️ An unrecognised value is passed THROUGH, not blanked: the api's own refusal names the
    // field and the two members it takes, which is a better sentence than silence.
  }

  const country = row.nationality?.trim();
  if (country && !/^[A-Za-z]{2}$/.test(country)) {
    const code = words.countryCode(country);
    if (code) out.nationality = code;
  }

  return out;
}

/** RFC 4180: quote when the value could otherwise break a cell, and double any
 *  quote inside it. A generator that can emit a broken CSV will. */
function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export interface ImportTemplate {
  /** The file's bytes, BOM included. */
  csv: string;
  /** Field -> the exact heading in that file, for pre-filling the mapping. */
  headings: Record<ImportField, string>;
}

export function buildImportTemplate(opts: {
  /** The label already rendered beside that field's mapping input. */
  label: (field: ImportField) => string;
  /** `commonRequired` — appended to a mandatory column's heading. */
  requiredWord: string;
  /** «مثال» / "example" — the free-text columns' placeholder value. */
  exampleWord: string;
  /**
   * The example row's two coded values, in the reader's own language — walk finding A26.
   *
   * ⚠️ PASSED IN, like every other word here: `exampleCustomerType` is the screen's own heading
   * word and `exampleNationality` is the ISO register's `nameAr`, so this module holds no copy.
   */
  exampleCustomerType: string;
  exampleNationality: string;
}): ImportTemplate {
  const headings = {} as Record<ImportField, string>;
  for (const field of IMPORT_FIELDS) {
    const label = opts.label(field);
    // The marker lives IN the heading rather than beside it on the screen, so the
    // office can see which columns are mandatory with the file open and the screen
    // closed — which is where they will be while filling it in.
    headings[field] = IMPORT_REQUIRED_FIELDS.includes(field)
      ? `${label} (${opts.requiredWord})`
      : label;
  }

  const header = IMPORT_FIELDS.map((f) => csvCell(headings[f])).join(',');
  const example = IMPORT_FIELDS.map((f) => {
    if (f === 'customerType') return csvCell(opts.exampleCustomerType);
    if (f === 'nationality') return csvCell(opts.exampleNationality);
    return csvCell(FORMAT_EXAMPLE[f] ?? opts.exampleWord);
  }).join(',');

  // CRLF: Excel's own line ending, and `parseCsv` splits on both.
  return { csv: `﻿${header}\r\n${example}\r\n`, headings };
}
