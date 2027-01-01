import {
  buildPlainWorkbook,
  XLSX_CONTENT_TYPE,
  type PlainCell,
} from '../../common/plain-workbook';
import { STORED_FILE_MAX_BYTES } from '../../repositories/document.repository';
import { gradeLine } from '../document-generation/paper-grades.config';
import { writeZip } from '../insurer/word-form/word-form-writer';

/** Some rows of one table. */
export interface TableChunk {
  table: string;
  header: readonly string[];
  rows: PlainCell[][];
}
export interface BuiltFile {
  bytes: Buffer;
  contentType: string;
  extension: 'xlsx' | 'zip';
}

/** Excel's own ceiling on one cell. A longer text is carried on, in order, on a sheet of its own. */
const CELL_MAX = 32_000;
const LONG_TEXTS = 'LongTexts';

function workbook(chunks: readonly TableChunk[]): BuiltFile {
  const long: PlainCell[][] = [];
  const sheets = merged(chunks).map((chunk) => ({
    name: chunk.table,
    header: chunk.header,
    rows: chunk.rows.map((row) =>
      row.map((cell, i) => {
        if (typeof cell !== 'string' || cell.length <= CELL_MAX) return cell;
        const id = row[0];
        for (let at = 0, piece = 1; at < cell.length; at += CELL_MAX, piece++) {
          long.push([
            chunk.table,
            typeof id === 'string' ? id : id.number,
            chunk.header[i],
            String(piece),
            cell.slice(at, at + CELL_MAX),
          ]);
        }
        return `[${LONG_TEXTS}]`;
      }),
    ),
  }));
  if (long.length > 0) {
    sheets.push({
      name: LONG_TEXTS,
      header: ['table', 'id', 'column', 'piece', 'text'],
      rows: long,
    });
  }
  return {
    bytes: buildPlainWorkbook(sheets, 'OFFICE_EXPORT'),
    contentType: XLSX_CONTENT_TYPE,
    extension: 'xlsx',
  };
}

/**
 * One value of a CSV line. A text that a spreadsheet would run as a formula gets a quote mark before
 * it, which is what the spreadsheet itself writes; a telephone's plus and a minus sign stay.
 */
export function csvCell(cell: PlainCell): string {
  const text = typeof cell === 'string' ? cell : cell.number;
  const safe = /^(?:[=@\t\r]|[+-](?!\d+(?:[.\s]\d+)*$))/.test(text)
    ? `'${text}`
    : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function csvs(chunks: readonly TableChunk[]): BuiltFile {
  const files = new Map<string, Buffer>();
  for (const chunk of merged(chunks)) {
    const lines = [chunk.header, ...chunk.rows].map((row) =>
      row.map(csvCell).join(','),
    );
    // The mark at the front is what makes Excel read the Arabic as Arabic.
    files.set(
      `${chunk.table}.csv`,
      Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8'),
    );
  }
  // A list of values has no footer, so the pack says it beside them.
  files.set(
    'مستوى التصنيف.txt',
    Buffer.from(`\uFEFF${gradeLine('OFFICE_EXPORT')}\r\n`, 'utf8'),
  );
  return {
    bytes: writeZip(files),
    contentType: 'application/zip',
    extension: 'zip',
  };
}

/** The chunks of one table that fell into one part, as one sheet. */
function merged(chunks: readonly TableChunk[]): TableChunk[] {
  const out: TableChunk[] = [];
  for (const chunk of chunks) {
    const last = out.at(-1);
    if (last?.table === chunk.table) last.rows.push(...chunk.rows);
    else out.push({ ...chunk, rows: [...chunk.rows] });
  }
  return out;
}

/**
 * The files these chunks make, none larger than the store takes. How far a file compresses is known
 * only once it is built, so one that came out too large is halved and built again.
 */
export function buildParts(
  chunks: readonly TableChunk[],
  format: 'EXCEL' | 'CSV',
  max = STORED_FILE_MAX_BYTES,
): BuiltFile[] {
  if (chunks.length === 0) return [];
  const built = format === 'EXCEL' ? workbook(chunks) : csvs(chunks);
  if (built.bytes.byteLength <= max) return [built];
  const [first, second] = halves(chunks);
  return [
    ...buildParts(first, format, max),
    ...buildParts(second, format, max),
  ];
}

function halves(chunks: readonly TableChunk[]): [TableChunk[], TableChunk[]] {
  if (chunks.length > 1) {
    const middle = Math.ceil(chunks.length / 2);
    return [chunks.slice(0, middle), chunks.slice(middle)];
  }
  const [only] = chunks;
  if (only.rows.length < 2) {
    // One record larger than the store's own file: refused aloud, never cut short.
    throw new Error(`One record of ${only.table} is larger than a part.`);
  }
  const middle = Math.ceil(only.rows.length / 2);
  return [
    [{ ...only, rows: only.rows.slice(0, middle) }],
    [{ ...only, rows: only.rows.slice(middle) }],
  ];
}
