import { UnprocessableEntityException } from '@nestjs/common';

/**
 * Part III §7 — the legacy customer bulk import, pure half.
 *
 * Everything here is deterministic and side-effect free: CSV parsing, the
 * per-office column mapping, and the row-level validation. The service does
 * the writing, the screening and the audit.
 */

/** Hard ceiling on the uploaded file. The whole file is parsed in memory —
 * there is no object storage in this system and this importer does not
 * introduce one — so the cap is what keeps a single request from becoming a
 * memory-pressure event on a host that already runs close to the line. */
export const LEGACY_IMPORT_MAX_BYTES = 5 * 1024 * 1024;

/** And a ceiling on rows, which the byte cap alone does not give: a file of
 * very short rows can be small and still enormous. Both are checked. */
export const LEGACY_IMPORT_MAX_ROWS = 5_000;

/**
 * The fields an office's legacy file can be mapped onto. Deliberately a small
 * set: this importer exists to get a back-book INTO the system in a reviewable
 * state, not to reconstruct a complete KYC file from a spreadsheet. Anything
 * not here is captured properly later, through the intake flow, by a human.
 */
export const LEGACY_IMPORT_FIELDS = [
  'legalName',
  'customerType',
  'registrationNumber',
  'nationality',
  'contactEmail',
  'contactPhone',
  'registeredAddress',
  /*
   * 🔴 NINE MORE, ADDED FOR WALK FINDING A26 — «القالب سبعة أعمدة فقط (جملة المشية ٢٣ طلبت كل
   * معلومات العميل)».
   *
   * The seven above were what the importer understood; `customers.create` — the same entry point
   * the intake wizard uses — accepts twenty properties. An office doing a bulk import of its
   * existing book therefore had to go back and re-enter nine fields per customer BY HAND, which
   * is the one thing a bulk import exists to prevent.
   *
   * ## ⚠️ THE FOUR-PART NAME IS FOUR COLUMNS, NOT ONE
   *
   * `resolveDisplayName` composes an individual's name from the four parts server-side; a single
   * «full name» column would be a second home for a name the product already assembles, and the
   * first Jordanian name with a two-word family part would split wrongly.
   *
   * ## ⛔ AND `nationalId` IS DELIBERATELY NOT HERE
   *
   * `meta/lex/sensitive-data-handling.md` classes a national ID as Highly Confidential and
   * forbids it leaving the system unencrypted. A template an office fills in a spreadsheet and
   * e-mails to itself is exactly that, in bulk — so whether a national ID may travel that way is
   * the owner's decision and not an engineering one. ⟶ REPORTED in
   * `docs/questions-for-owner-after-77.md`, not quietly added.
   */
  'givenName',
  'fatherName',
  'grandfatherName',
  'familyName',
  'dateOfBirth',
  'taxRegistrationNumber',
  'natureOfBusiness',
  'languagePreference',
  /* 🔴 OWNER DECISION 214, ANSWER 11 — «وسيلة التواصل المفضّلة»: «the column is added». */
  'preferredContactChannel',
] as const;

export type LegacyImportField = (typeof LEGACY_IMPORT_FIELDS)[number];

import { refusal } from '../../common/domain-refusal-codes';
/** `legalName` is the only one without which a row is not a customer at all —
 * and it is also the only field the sanctions screen can work from, so a row
 * missing it could not be screened even if it were written. */
export const LEGACY_IMPORT_REQUIRED_FIELDS: LegacyImportField[] = [
  'legalName',
  'customerType',
];

/**
 * The channels a customer may prefer — owner decision 214, answer 11.
 *
 * ⚠️ A SUBSET OF `InteractionChannel`, declared rather than taken whole: that enum also carries
 * `PROPOSAL`, `RENEWAL`, `CLAIM`, `COMPLAINT` and `MEETING`, which are things that HAPPEN rather
 * than ways to reach somebody. ⛔ Offering them as a preference would be the import inventing a
 * meaning the column does not have.
 */
export const CONTACT_CHANNELS: readonly string[] = [
  'CALL',
  'EMAIL',
  'WHATSAPP',
  'VISIT',
  'PORTAL',
];

export interface LegacyImportRow {
  /** 1-based, counting the header as line 1, so a rejection can name the line
   * the office will see in their own spreadsheet. */
  lineNumber: number;
  legalName: string;
  customerType: 'INDIVIDUAL' | 'CORPORATE';
  registrationNumber?: string;
  nationality?: string;
  contactEmail?: string;
  contactPhone?: string;
  registeredAddress?: string;
  /*
   * Walk finding A26's nine. ⚠️ EVERY ONE OPTIONAL: a legacy book rarely carries all of them, and
   * a row that omits one is a customer the office still has — refusing it would make the bulk
   * import useless for the file it exists to take.
   */
  givenName?: string;
  fatherName?: string;
  grandfatherName?: string;
  familyName?: string;
  dateOfBirth?: string;
  taxRegistrationNumber?: string;
  natureOfBusiness?: string;
  languagePreference?: string;
  /**
   * 🔴 OWNER DECISION 214, ANSWER 11. Optional like its nine neighbours: a legacy book
   * rarely records how a customer prefers to be reached, and refusing the row for it would
   * make the bulk import useless for the file it exists to take.
   */
  preferredContactChannel?: string;
}

export interface LegacyImportRejection {
  lineNumber: number;
  reason: string;
}

export interface ParsedLegacyImport {
  rows: LegacyImportRow[];
  rejections: LegacyImportRejection[];
}

/**
 * Minimal RFC-4180 CSV reader: quoted fields, embedded commas, embedded
 * newlines, and `""` as an escaped quote.
 *
 * Hand-written rather than pulled in as a dependency. The format this has to
 * read is one an office exports from a spreadsheet, the rules above are the
 * whole of it, and a parser is a smaller thing to own than a supply-chain
 * entry on a path that ingests customer records.
 */
export function parseCsv(text: string): string[][] {
  // A BOM survives an Excel "Save as CSV" — and `/settings/customer-import`'s
  // downloadable template EMITS one deliberately, because Excel on Windows reads
  // a BOM-less UTF-8 CSV as mojibake and every heading in that file is Arabic.
  //
  // CORRECTED 2026-10-26: this comment used to say the BOM would otherwise
  // "become part of the first header name, silently breaking the mapping for that
  // one column". That is FALSE, and a plant proved it — removing this line left
  // the whole import e2e suite green. `mapRows` trims every header before
  // `indexOf`, and `String.prototype.trim()` strips U+FEFF, which is ECMAScript
  // whitespace. So the TRIM is what protects the mapping and this is defence in
  // depth — kept, because `parseCsv` is exported and hands out UNTRIMMED cells to
  // whatever calls it next. `legacy-import.config.spec.ts` has asserted it since it
  // was written, which the plant also established: a first attempt to add a second
  // test for it was a near-duplicate and was removed.
  const input = text.replace(/^\uFEFF/, '');

  // An explicit, LOCAL bound on the loop below.
  //
  // The size of this input is already capped twice — multer's
  // `limits.fileSize` on the controller and a `file.size` check in the service
  // — and the row count is capped in `mapRows()`. But all three are enforced
  // somewhere else, and `mapRows()` in particular only runs AFTER this
  // function has already walked the entire string. Nothing a reader of this
  // function can see stops it, which is also exactly what CodeQL reports
  // (`js/loop-bound-injection`: iteration over a user-controlled length).
  //
  // `String.length` counts UTF-16 code units, and for UTF-8 input that is
  // always <= the byte count: a 2- or 3-byte character is one unit, and a
  // 4-byte one is two. So this can never reject a file that legitimately
  // passed the byte cap — it is the same bound expressed where the loop lives,
  // not a second, stricter one.
  if (input.length > LEGACY_IMPORT_MAX_BYTES) {
    throw new UnprocessableEntityException(
      refusal(
        'IMPORT_FILE_TOO_LARGE',
        `The uploaded file is too large to read; the limit is ${LEGACY_IMPORT_MAX_BYTES} bytes. Split it and import in parts.`,
        { الأعلى: LEGACY_IMPORT_MAX_BYTES },
      ),
    );
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      // Accept CRLF, LF and a lone CR without emitting a phantom empty row.
      if (c === '\r' && input[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * Apply an office's column mapping and validate each row.
 *
 * A row that fails is REJECTED and reported by line number — never silently
 * dropped and never partially written. The caller imports the good rows and
 * hands back the rejections, because an office with 400 rows and 3 bad ones
 * needs the 397 loaded and the 3 named, not an all-or-nothing failure that
 * tells them to go and find the problem themselves.
 */
export function mapRows(
  table: string[][],
  mapping: Record<string, string>,
  /**
   * The two customer-type words in the uploader's own language — walk finding A26.
   *
   * ⛔ PASSED IN, NEVER STORED HERE: `ENUM_LABEL` and the i18n tree own that vocabulary, so the
   * words travel with the request exactly as the column headings do. ⚠️ Optional — a caller that
   * sends none gets the api's own tokens, which is what every existing file carries.
   */
  typeWords?: { individual: string; corporate: string },
  /* 🔴 OWNER DECISION 214, ANSWER 11 — the channel words, travelling like `typeWords`.
     ⚠️ AFTER the existing parameters, so every positional caller is unaffected. */
  channelWords?: Record<string, string>,
): ParsedLegacyImport {
  if (table.length === 0) {
    throw new UnprocessableEntityException(
      refusal('IMPORT_FILE_IS_EMPTY', 'The uploaded file is empty.'),
    );
  }

  const header = table[0].map((h) => h.trim());
  const body = table.slice(1).filter((r) => r.some((c) => c.trim() !== ''));

  if (body.length === 0) {
    throw new UnprocessableEntityException(
      refusal(
        'IMPORT_FILE_HAS_NO_DATA_ROWS',
        'The uploaded file has a header but no data rows.',
      ),
    );
  }
  if (body.length > LEGACY_IMPORT_MAX_ROWS) {
    throw new UnprocessableEntityException(
      refusal(
        'IMPORT_FILE_TOO_MANY_ROWS',
        `The uploaded file has ${body.length} data rows; the limit is ${LEGACY_IMPORT_MAX_ROWS}. Split it and import in parts.`,
        { العدد: body.length, الأعلى: LEGACY_IMPORT_MAX_ROWS },
      ),
    );
  }

  // mapping is { field -> that office's column heading }
  const columnIndex = new Map<LegacyImportField, number>();
  for (const field of LEGACY_IMPORT_FIELDS) {
    const heading = mapping[field];
    if (heading === undefined) continue;
    const index = header.indexOf(heading.trim());
    if (index === -1) {
      throw new UnprocessableEntityException(
        refusal(
          'IMPORT_MAPPING_COLUMN_NOT_IN_FILE',
          `The mapping points "${field}" at a column named "${heading}", which is not in the file. Its columns are: ${header.join(', ')}.`,
          /*
           * ⚠️ THE FILE'S OWN COLUMN HEADINGS GO IN THE SLOT, which is the one judgement here. They
           * are the OFFICE'S OWN WORDS from the file they just uploaded — not our vocabulary and
           * not an identifier — and they are the only thing that lets a reader see what they
           * mis-typed. `field` is a DTO field name, so the slot carries the heading they wrote
           * rather than our name for it.
           */
          {
            الخانة: field,
            العمود: heading,
            الأعمدة: header.join(', '),
          },
        ),
      );
    }
    columnIndex.set(field, index);
  }

  for (const required of LEGACY_IMPORT_REQUIRED_FIELDS) {
    if (!columnIndex.has(required)) {
      throw new UnprocessableEntityException(
        refusal(
          'IMPORT_MAPPING_MISSING_COLUMN',
          `The mapping must name a column for "${required}".`,
          { الخانة: required },
        ),
      );
    }
  }

  const cell = (r: string[], f: LegacyImportField): string | undefined => {
    const i = columnIndex.get(f);
    if (i === undefined) return undefined;
    const v = (r[i] ?? '').trim();
    return v === '' ? undefined : v;
  };

  const rows: LegacyImportRow[] = [];
  const rejections: LegacyImportRejection[] = [];

  body.forEach((raw, i) => {
    const lineNumber = i + 2; // +1 for the header, +1 for 1-based counting
    const legalName = cell(raw, 'legalName');
    const rawType = cell(raw, 'customerType');

    // THE TWO HAND-ROLLED CHECKS THAT USED TO LIVE HERE ARE GONE — "legalName is empty" and
    // "customerType must be INDIVIDUAL or CORPORATE". `CreateCustomerDto` expresses both and a dozen
    // more, and the gap between the two copies was measured: the field-shape rule had been copied
    // across and the required-field rule had not, so a corporate row with no registration number
    // imported cleanly. See `legacy-import.validation.ts`.
    //
    // ONE check survives here and is not a copy of anything: the TYPE has to be narrowed from free
    // text before a typed row can exist at all. It is a parse, not a validation — `LegacyImportRow`
    // cannot hold "Individuel", so there is no object for the DTO to judge.
    /*
     * 🔴 WALK FINDING A26 — THE READER'S OWN WORD IS ACCEPTED, AND IT IS NOT STORED HERE.
     *
     * Her sentence: «وسطر المثال يكتب «CORPORATE» والعنوان يقول «فرد / شركة»». The uppercase token
     * was the only thing this parse understood, and an Arabic-speaking clerk filling an Arabic
     * template had no way to know it.
     *
     * ⛔ THE WORDS ARE NOT IN THIS FILE. `ENUM_LABEL` and the i18n tree own that vocabulary, and a
     * copy here would be the one-fact-two-homes defect. ⟶ They travel WITH the request, exactly
     * as the column headings already do, and this parse simply folds them.
     *
     * ⚠️ AND THE API'S OWN TOKENS STILL WORK: a template an office has already filled the old way
     * must not start being refused, and `typeWords` is optional for exactly that reason.
     */
    const fold = (s: string) => s.trim().toLowerCase();
    const named =
      rawType === undefined || typeWords === undefined
        ? undefined
        : fold(rawType) === fold(typeWords.individual)
          ? 'INDIVIDUAL'
          : fold(rawType) === fold(typeWords.corporate)
            ? 'CORPORATE'
            : undefined;
    const customerType = named ?? rawType?.toUpperCase();
    /*
     * 🔴 OWNER DECISION 214, ANSWER 11 — THE PREFERRED CONTACT CHANNEL, FOLDED LIKE THE TYPE.
     *
     * ⚠️ THE SAME SHAPE AS `typeWords` AND FOR THE SAME REASON: the words belong to `ENUM_LABEL`
     * and the i18n tree, so they travel WITH the request rather than being copied here — the
     * one-fact-two-homes defect this file already refuses once above.
     *
     * ⛔ AN UNRECOGNISED VALUE IS DROPPED, NOT REFUSED. This column is optional, the customer is
     * real either way, and rejecting a whole book because one clerk wrote «جوال» instead of
     * «اتصال» would be the import refusing the file it exists to take. The api's own tokens
     * keep working, exactly as they do for the type.
     */
    const rawChannel = cell(raw, 'preferredContactChannel');
    const foldedChannel =
      rawChannel === undefined ? undefined : fold(rawChannel);
    const namedChannel =
      foldedChannel === undefined || channelWords === undefined
        ? undefined
        : Object.entries(channelWords).find(
            ([, word]) => fold(word) === foldedChannel,
          )?.[0];
    const upper = rawChannel?.trim().toUpperCase();
    const channel =
      namedChannel ??
      (upper !== undefined && CONTACT_CHANNELS.includes(upper)
        ? upper
        : undefined);

    if (customerType !== 'INDIVIDUAL' && customerType !== 'CORPORATE') {
      rejections.push({
        lineNumber,
        reason: `customerType must be INDIVIDUAL or CORPORATE, got ${rawType ? `"${rawType}"` : 'an empty value'}`,
      });
      return;
    }

    rows.push({
      lineNumber,
      // Empty is allowed THROUGH the parser deliberately: the DTO refuses it with its own message, and
      // a parser that rejected it first would be the copy this change removed.
      legalName: legalName ?? '',
      customerType,
      registrationNumber: cell(raw, 'registrationNumber'),
      nationality: cell(raw, 'nationality'),
      /* Walk finding A26's eight. ⚠️ Read exactly like the seven above — `cell` returns
         `undefined` for a column the file does not carry, which is what makes each optional. */
      givenName: cell(raw, 'givenName'),
      fatherName: cell(raw, 'fatherName'),
      grandfatherName: cell(raw, 'grandfatherName'),
      familyName: cell(raw, 'familyName'),
      dateOfBirth: cell(raw, 'dateOfBirth'),
      taxRegistrationNumber: cell(raw, 'taxRegistrationNumber'),
      natureOfBusiness: cell(raw, 'natureOfBusiness'),
      languagePreference: cell(raw, 'languagePreference'),
      preferredContactChannel: channel,
      contactEmail: cell(raw, 'contactEmail'),
      contactPhone: cell(raw, 'contactPhone'),
      registeredAddress: cell(raw, 'registeredAddress'),
    });
  });

  return { rows, rejections };
}

/** What the endpoint returns, and (minus the per-row detail) what the single
 * batch audit row records. */
export interface LegacyImportIssueView {
  lineNumber: number;
  /** Mirrors the `LegacyImportIssueKind` enum. The separation is a KIND rather than a wording,
   *  because as prose "a duplicate is reported differently from bad data" decays into two messages
   *  that read alike and a screen that lists them together. */
  kind: 'DUPLICATE' | 'BAD_DATA' | 'IMPORTED_NEEDS_REVIEW';
  detail: string;
  /** For a DUPLICATE: the customer the row collided with, so an officer can open it and decide. */
  collidedWithCustomerId?: string;
}

/** What the endpoint returns. The SAME content is persisted as a `LegacyImportBatch` and its issues —
 *  the response is a convenience, the batch is the report. `batchId` is what a screen reads it back by.
 *
 *  `rejections` and `failures` are GONE, replaced by one `issues` list carrying a `kind`. Two arrays
 *  distinguished only by their field name is the shape that let a reader treat an imported-but-
 *  unscreened row as a refusal. */
export interface LegacyImportResult {
  batchId: string;
  fileName: string;
  totalDataRows: number;
  imported: number;
  /** Rows that did NOT land: duplicates plus bad data. Excludes `IMPORTED_NEEDS_REVIEW`, which is in
   *  the book. */
  rejected: number;
  /** Of those, how many were refused as duplicates — reported apart from bad data because one needs an
   *  identity decision and the other a typo fixed. */
  refusedDuplicates: number;
  screened: number;
  screeningFlagged: number;
  issues: LegacyImportIssueView[];
}
