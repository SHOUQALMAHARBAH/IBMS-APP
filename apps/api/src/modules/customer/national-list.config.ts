import { createHash } from 'node:crypto';
import type { ParsedWatchlistRecord } from '../compliance-risk/watchlist-sync.config';

/**
 * MODULE 15 item 4 — READING THE NATIONAL LIST'S FILE.
 *
 * ⛔ No scraping and no commercial provider: the list reaches the office as a file, and a person
 * who holds `watchlist.national.import` uploads it with the date it was issued.
 *
 * The file is a plain table saved as text (CSV, UTF-8): one person or body per row. The name is
 * the only box that must be there; a reference number and a note are read when present. A first
 * row that NAMES its columns is recognised and used; otherwise the first column is the name, the
 * second the reference and the third the note.
 *
 * ⚠️ Whether the official list is published in this shape is a question for the owner — the
 * default built is this one, and the screen offers the template.
 *
 * Every loop here is a single pass over the text with no regular expression, because the file
 * is uploaded: a size limit on a file is not a time limit on its reader.
 */
export const NATIONAL_LIST_MAX_BYTES = 2 * 1024 * 1024;
export const NATIONAL_LIST_MAX_ROWS = 50_000;
export const NATIONAL_LIST_PREVIEW_ROWS = 25;

const NAME_HEADERS = [
  'الاسم',
  'الاسم الكامل',
  'اسم',
  'name',
  'full name',
  'fullname',
];
const REFERENCE_HEADERS = [
  'الرقم',
  'الرقم المرجعي',
  'المرجع',
  'reference',
  'ref',
  'id',
  'number',
];
const NOTE_HEADERS = ['ملاحظات', 'ملاحظة', 'remarks', 'notes', 'note'];

export interface NationalListParse {
  records: ParsedWatchlistRecord[];
  /** Rows with no name in them. */
  skippedEmpty: number;
  /** Rows whose reference (or name, when there is no reference) repeats an earlier row. */
  skippedDuplicate: number;
  /** True when the first row named its columns. */
  hadHeader: boolean;
  /** True when rows past the limit were not read. */
  truncated: boolean;
}

function detectSeparator(firstLine: string): string {
  let best = ',';
  let bestCount = -1;
  for (const candidate of ['\t', ';', ',']) {
    let count = 0;
    for (const ch of firstLine) if (ch === candidate) count += 1;
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

/** One pass, quotes honoured (`""` is a quote inside a quoted cell). */
export function splitDelimited(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === separator) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function clean(cell: string | undefined): string {
  return (cell ?? '').trim();
}

function headerIndex(row: string[], names: readonly string[]): number {
  return row.findIndex((cell) => names.includes(clean(cell).toLowerCase()));
}

/** Decodes the upload as UTF-8, refusing bytes that are not text. Null when it is not. */
export function decodeNationalListFile(bytes: Buffer): string | null {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    // A NUL is never in a text table and always in a binary file that happens to decode.
    if (text.includes('\u0000')) return null;
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  } catch {
    return null;
  }
}

export function parseNationalList(text: string): NationalListParse {
  const firstBreak = text.indexOf('\n');
  const firstLine = firstBreak === -1 ? text : text.slice(0, firstBreak);
  const rows = splitDelimited(text, detectSeparator(firstLine));

  let nameAt = 0;
  let referenceAt = 1;
  let noteAt = 2;
  let hadHeader = false;
  const head = rows[0] ?? [];
  const namedAt = headerIndex(head, NAME_HEADERS);
  if (namedAt !== -1) {
    hadHeader = true;
    nameAt = namedAt;
    referenceAt = headerIndex(head, REFERENCE_HEADERS);
    noteAt = headerIndex(head, NOTE_HEADERS);
  }

  const body = hadHeader ? rows.slice(1) : rows;
  const truncated = body.length > NATIONAL_LIST_MAX_ROWS;
  const records: ParsedWatchlistRecord[] = [];
  const seen = new Set<string>();
  let skippedEmpty = 0;
  let skippedDuplicate = 0;
  for (const row of body.slice(0, NATIONAL_LIST_MAX_ROWS)) {
    const fullName = clean(row[nameAt]).slice(0, 500);
    if (fullName === '') {
      // A wholly blank line is not a row of the list; it is not counted as skipped.
      if (row.some((cell) => clean(cell) !== '')) skippedEmpty += 1;
      continue;
    }
    const reference = referenceAt === -1 ? '' : clean(row[referenceAt]);
    const sourceRecordId =
      reference !== ''
        ? reference.slice(0, 200)
        : `name-${createHash('sha256').update(fullName).digest('hex').slice(0, 24)}`;
    if (seen.has(sourceRecordId)) {
      skippedDuplicate += 1;
      continue;
    }
    seen.add(sourceRecordId);
    const note = noteAt === -1 ? '' : clean(row[noteAt]);
    records.push({
      sourceRecordId,
      fullName,
      listProgram: null,
      remarks: note === '' ? null : note.slice(0, 2000),
    });
  }
  return { records, skippedEmpty, skippedDuplicate, hadHeader, truncated };
}
