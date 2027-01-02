import type { ImportSheet } from '@ibms/db';
import { readZip, ZipRefused } from '../../insurer/word-form/zip-reader';
import {
  allElements,
  isRelsPart,
  localName,
  looseAttribute,
  parseXml,
  walkXml,
  XmlUnreadable,
} from '../../insurer/word-form/word-xml';
import {
  EXAMPLE_PREFIX,
  foldWord,
  headingOf,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  IMPORT_SHEETS,
  INSTRUCTIONS_SHEET,
  LISTS_SHEET,
  REASON_HEADING,
  REFERENCE_HEADING,
  type ImportColumn,
  type ImportSheetDefinition,
} from './import-template.config';
import { columnLetters } from './import-workbook.writer';

/**
 * READING THE TEMPLATE AN OFFICE SENDS BACK (module 3 items 7 and 12).
 *
 * It answers one question — what is written in each cell — and decides nothing about a customer: the
 * rules are `import-row.config.ts`. What it does decide is whether the FILE may be read at all, by its
 * content and never by its name.
 *
 * ⛔ A FORMULA IS REFUSED, NOT EVALUATED AND NOT READ FROM ITS SAVED RESULT. A saved result is what the
 * sender's Excel last computed, and nobody here can say from what.
 *
 * ⛔ COLUMNS ARE FOUND BY THEIR HEADING, NEVER BY POSITION, and nothing written in the file is passed
 * over in silence: a cell under no heading, a heading this template does not have and a sheet it does
 * not have each refuse the file by name.
 */
export const IMPORT_MAX_UNPACKED_BYTES = 40 * 1024 * 1024;
export const IMPORT_MAX_PARTS = 500;

export type ImportFileProblem =
  | 'IMPORT_FILE_TOO_LARGE'
  | 'IMPORT_NOT_EXCEL'
  | 'IMPORT_HAS_MACROS'
  | 'IMPORT_HAS_EXTERNAL_CONTENT'
  | 'IMPORT_HAS_FORMULA'
  | 'IMPORT_SHEET_MISSING'
  | 'IMPORT_SHEET_UNKNOWN'
  | 'IMPORT_COLUMN_MISSING'
  | 'IMPORT_COLUMN_UNKNOWN'
  | 'IMPORT_FILE_TOO_MANY_ROWS'
  | 'IMPORT_FILE_HAS_NO_DATA_ROWS';

export class ImportFileRefused extends Error {
  constructor(
    readonly code: ImportFileProblem,
    readonly params: Readonly<Record<string, string>> = {},
  ) {
    super(code);
  }
}

export interface ImportedRow {
  sheet: ImportSheet;
  /** The line the office sees in its own sheet; the headings are line 1. */
  line: number;
  /** One entry per column of the sheet; `''` is an empty cell. A date is already `yyyy-mm-dd`. */
  cells: Record<string, string>;
  /** The template's own example, written over but still opening with «مثال:». */
  startsAsExample?: true;
  /** The refused row this one was, when the file is the one of refused rows sent back. */
  reference?: string;
}

const WORKBOOK_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';

interface RawCell {
  text: string;
  /** Set when the cell holds a number, as a number. */
  value?: number;
  percent?: boolean;
}

interface Raw {
  /** Column index → cell, blank cells left out. */
  cells: Map<number, RawCell>;
  line: number;
}

/** Excel escapes a character XML cannot hold as `_x000D_`. */
function unescapeExcel(value: string): string {
  return value.includes('_x')
    ? value.replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) =>
        String.fromCharCode(parseInt(hex, 16)),
      )
    : value;
}

function partText(parts: Map<string, Buffer>, name: string): string | null {
  const bytes = parts.get(name.toLowerCase());
  return bytes ? bytes.toString('utf8') : null;
}

/** Opens the archive and refuses what must never be read. Part names are compared folded. */
function openParts(file: Buffer): {
  parts: Map<string, Buffer>;
  workbook: string;
} {
  if (file.length > IMPORT_MAX_BYTES) {
    throw new ImportFileRefused('IMPORT_FILE_TOO_LARGE', {
      limit: String(IMPORT_MAX_BYTES / 1024 / 1024),
    });
  }
  let raw: Map<string, Buffer>;
  try {
    raw = readZip(file, {
      maxEntries: IMPORT_MAX_PARTS,
      maxUnpackedBytes: IMPORT_MAX_UNPACKED_BYTES,
    });
  } catch (err) {
    if (err instanceof ZipRefused && err.reason === 'UNPACKS_TOO_LARGE') {
      throw new ImportFileRefused('IMPORT_FILE_TOO_LARGE', {
        limit: String(IMPORT_MAX_BYTES / 1024 / 1024),
      });
    }
    throw new ImportFileRefused('IMPORT_NOT_EXCEL');
  }
  const parts = new Map<string, Buffer>();
  for (const [name, bytes] of raw) parts.set(name.toLowerCase(), bytes);

  const types = partText(parts, '[Content_Types].xml');
  if (!types) throw new ImportFileRefused('IMPORT_NOT_EXCEL');
  const declared = allElements(parseXml(types)).map((element) => ({
    type: looseAttribute(element, 'contenttype').trim().toLowerCase(),
    part: looseAttribute(element, 'partname').trim(),
  }));
  const names = [...parts.keys()];
  if (
    names.some(
      (name) =>
        name.endsWith('vbaproject.bin') ||
        name.startsWith('xl/macrosheets/') ||
        name.startsWith('xl/activex/'),
    ) ||
    declared.some(
      ({ type }) =>
        type.includes('macroenabled') ||
        type.includes('macrosheet') ||
        type.includes('vbaproject') ||
        type.includes('ms-office.activex'),
    )
  ) {
    throw new ImportFileRefused('IMPORT_HAS_MACROS');
  }
  const main = declared.find(({ type }) => type === WORKBOOK_TYPE);
  if (!main) throw new ImportFileRefused('IMPORT_NOT_EXCEL');

  if (
    names.some(
      (name) =>
        name.startsWith('xl/externallinks/') ||
        name.startsWith('xl/embeddings/') ||
        name.startsWith('xl/querytables/') ||
        name === 'xl/connections.xml',
    )
  ) {
    throw new ImportFileRefused('IMPORT_HAS_EXTERNAL_CONTENT');
  }
  for (const [name, bytes] of parts) {
    if (!isRelsPart(name)) continue;
    for (const rel of allElements(parseXml(bytes.toString('utf8')))) {
      if (
        looseAttribute(rel, 'targetmode').trim().toLowerCase() === 'external' &&
        !looseAttribute(rel, 'type').trim().endsWith('/hyperlink')
      ) {
        throw new ImportFileRefused('IMPORT_HAS_EXTERNAL_CONTENT');
      }
    }
  }
  return { parts, workbook: withoutSlash(main.part || '/xl/workbook.xml') };
}

function withoutSlash(path: string): string {
  return path.startsWith('/') ? path.slice(1) : path;
}

/** `../x` and `./x` against a folder, inside the archive only. */
function resolvePath(folder: string, target: string): string {
  if (target.startsWith('/')) return withoutSlash(target);
  const out = folder === '' ? [] : folder.split('/');
  for (const step of target.split('/')) {
    if (step === '..') out.pop();
    else if (step !== '.' && step !== '') out.push(step);
  }
  return out.join('/');
}

function sheetParts(
  parts: Map<string, Buffer>,
  workbook: string,
): { sheets: { name: string; part: string }[]; date1904: boolean } {
  const text = partText(parts, workbook);
  if (!text) throw new ImportFileRefused('IMPORT_NOT_EXCEL');
  const slash = workbook.lastIndexOf('/');
  const folder = slash < 0 ? '' : workbook.slice(0, slash);
  const rels = partText(
    parts,
    `${folder}/_rels/${workbook.slice(slash + 1)}.rels`,
  );
  const targets = new Map<string, string>();
  if (rels) {
    for (const rel of allElements(parseXml(rels))) {
      targets.set(looseAttribute(rel, 'id'), looseAttribute(rel, 'target'));
    }
  }
  const sheets: { name: string; part: string }[] = [];
  let date1904 = false;
  walkXml(text, {
    open(name, attributes) {
      const local = localName(name);
      if (local === 'workbookPr') {
        date1904 = ['1', 'true'].includes(attributes.date1904 ?? '');
      }
      if (local !== 'sheet') return;
      // `sheetId` is not the relationship: that one is prefixed (`r:id`), whatever the prefix is.
      const id = Object.keys(attributes).find(
        (key) => key.includes(':') && localName(key) === 'id',
      );
      const target = id ? targets.get(attributes[id]) : undefined;
      if (target === undefined) throw new ImportFileRefused('IMPORT_NOT_EXCEL');
      sheets.push({
        name: (attributes.name ?? '').trim(),
        part: resolvePath(folder, target),
      });
    },
    close: () => undefined,
    text: () => undefined,
  });
  return { sheets, date1904 };
}

/** The shared strings, phonetic guides left out. */
function sharedStrings(parts: Map<string, Buffer>, folder: string): string[] {
  const text = partText(parts, `${folder}/sharedStrings.xml`);
  if (!text) return [];
  const out: string[] = [];
  let current = '';
  let inText = false;
  let phonetic = 0;
  walkXml(text, {
    open(name) {
      const local = localName(name);
      if (local === 'si') current = '';
      else if (local === 'rPh') phonetic += 1;
      else if (local === 't') inText = phonetic === 0;
    },
    close(name) {
      const local = localName(name);
      if (local === 'si') out.push(unescapeExcel(current));
      else if (local === 'rPh') phonetic -= 1;
      else if (local === 't') inText = false;
    },
    text(value) {
      if (inText) current += value;
    },
  });
  return out;
}

/** Which cell styles show a percentage: 60% is stored as 0.6. */
function percentStyles(parts: Map<string, Buffer>, folder: string): boolean[] {
  const text = partText(parts, `${folder}/styles.xml`);
  if (!text) return [];
  const custom = new Set<string>();
  const out: boolean[] = [];
  let inCellXfs = false;
  walkXml(text, {
    open(name, attributes) {
      const local = localName(name);
      if (local === 'numFmt' && (attributes.formatCode ?? '').includes('%')) {
        custom.add(attributes.numFmtId ?? '');
      } else if (local === 'cellXfs') inCellXfs = true;
      else if (local === 'xf' && inCellXfs) {
        const id = attributes.numFmtId ?? '0';
        out.push(id === '9' || id === '10' || custom.has(id));
      }
    },
    close(name) {
      if (localName(name) === 'cellXfs') inCellXfs = false;
    },
    text: () => undefined,
  });
  return out;
}

/** «AB12» → column 27. -1 when it is not a cell reference. */
function columnOf(ref: string): number {
  let n = 0;
  let i = 0;
  while (i < ref.length) {
    const code = ref.charCodeAt(i) & ~32;
    if (code < 65 || code > 90) break;
    n = n * 26 + (code - 64);
    i += 1;
  }
  return i === 0 || i > 3 ? -1 : n - 1;
}

function readSheet(input: {
  xml: string;
  name: string;
  strings: readonly string[];
  percent: readonly boolean[];
  /** A bank's own file works out its balances: what is shown is read, and the formula is not. */
  formulas?: 'READ_WHAT_IS_SHOWN';
}): Raw[] {
  const rows: Raw[] = [];
  let line = 0;
  let column = -1;
  let row: Raw | null = null;
  let type = '';
  let style = 0;
  let value = '';
  let inValue = false;
  let phonetic = 0;

  walkXml(input.xml, {
    open(name, attributes) {
      const local = localName(name);
      if (local === 'row') {
        const given = Number(attributes.r);
        line = Number.isInteger(given) && given > 0 ? given : line + 1;
        column = -1;
        row = { cells: new Map(), line };
      } else if (local === 'c' && row) {
        const at = columnOf(attributes.r ?? '');
        column = at >= 0 ? at : column + 1;
        type = attributes.t ?? 'n';
        style = Number(attributes.s ?? 0);
        value = '';
      } else if (local === 'f' && row && !input.formulas) {
        throw new ImportFileRefused('IMPORT_HAS_FORMULA', {
          sheet: input.name,
          cell: `${columnLetters(Math.max(0, column))}${line}`,
        });
      } else if (local === 'rPh') phonetic += 1;
      else if (local === 'v' || local === 't') {
        inValue = row !== null && phonetic === 0;
      }
    },
    close(name) {
      const local = localName(name);
      if (local === 'v' || local === 't') inValue = false;
      else if (local === 'rPh') phonetic -= 1;
      else if (local === 'c' && row) {
        const cell = cellOf(type, value, input, style);
        if (cell.text.trim() !== '') row.cells.set(column, cell);
      } else if (local === 'row' && row) {
        if (row.cells.size > 0) rows.push(row);
        row = null;
      }
    },
    text(chunk) {
      if (inValue) value += chunk;
    },
  });
  return rows;
}

function cellOf(
  type: string,
  value: string,
  input: { strings: readonly string[]; percent: readonly boolean[] },
  style: number,
): RawCell {
  if (type === 's') return { text: input.strings[Number(value)] ?? '' };
  if (type === 'b') return { text: value.trim() === '1' ? 'نعم' : 'لا' };
  // `d` is an ISO date written as text; `e` is an error such as #N/A, read as what it shows.
  if (type !== 'n') return { text: unescapeExcel(value) };
  if (value.trim() === '') return { text: '' };
  const n = Number(value);
  if (!Number.isFinite(n)) return { text: value };
  return {
    text: plainNumber(n),
    value: n,
    percent: input.percent[style] === true,
  };
}

/** Excel keeps 15 significant digits: 350.10000000000002 is the 350.1 somebody typed. */
function plainNumber(n: number): string {
  const rounded = Number(n.toPrecision(15));
  return Math.abs(rounded) < 1e21 && Number.isInteger(rounded)
    ? BigInt(rounded).toString()
    : String(rounded);
}

/** A day count since Excel's own start → `yyyy-mm-dd`; null when it is not a day at all. */
export function serialToIsoDate(
  serial: number,
  date1904: boolean,
): string | null {
  const day = Math.floor(serial) + (date1904 ? 1462 : 0);
  // Day 60 is 29 February 1900, which never was; Excel counts it and nothing before it is a real case.
  if (!Number.isFinite(day) || day <= 60 || day > 2_958_465) return null;
  return new Date(Date.UTC(1899, 11, 30) + day * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

function headingFold(value: string): string {
  return foldWord(value.split('*').join(' '));
}

function cellText(
  cell: RawCell | undefined,
  column: ImportColumn,
  date1904: boolean,
): string {
  if (!cell) return '';
  if (cell.value !== undefined) {
    if (column.kind === 'date') {
      return serialToIsoDate(cell.value, date1904) ?? cell.text;
    }
    if (column.kind === 'percent' && cell.percent) {
      return plainNumber(cell.value * 100);
    }
  }
  return cell.text.normalize('NFC').trim();
}

/** Only a cell the office wrote over tells an edited example from the one the template ships. */
function isUntouchedExample(
  definition: ImportSheetDefinition,
  cells: Readonly<Record<string, string>>,
): boolean {
  return definition.columns.every((column, i) => {
    if (i === 0) {
      return (
        foldWord(cells[column.field]) ===
        foldWord(`${EXAMPLE_PREFIX} ${column.example}`)
      );
    }
    if (column.example === '') return true;
    return foldWord(cells[column.field]) === foldWord(column.example);
  });
}

/** A sheet as it is written, for a file that is nobody's template: the bank's own statement. */
export interface PlainSheet {
  name: string;
  date1904: boolean;
  rows: {
    line: number;
    /** By column, blank cells left out. `value` where the cell holds a number. */
    cells: ReadonlyMap<number, { text: string; value?: number }>;
  }[];
}

/** Every sheet of a workbook, cell by cell. The same refusals of macros and of content from outside. */
export function readPlainWorkbook(file: Buffer): PlainSheet[] {
  try {
    const { parts, workbook } = openParts(file);
    const slash = workbook.lastIndexOf('/');
    const folder = slash < 0 ? '' : workbook.slice(0, slash);
    const { sheets, date1904 } = sheetParts(parts, workbook);
    const strings = sharedStrings(parts, folder);
    const percent = percentStyles(parts, folder);
    return sheets.flatMap(({ name, part }) => {
      const xml = partText(parts, part);
      return xml === null
        ? []
        : [
            {
              name,
              date1904,
              rows: readSheet({
                xml,
                name,
                strings,
                percent,
                formulas: 'READ_WHAT_IS_SHOWN',
              }),
            },
          ];
    });
  } catch (err) {
    if (err instanceof XmlUnreadable) {
      throw new ImportFileRefused('IMPORT_NOT_EXCEL');
    }
    throw err;
  }
}

/** Every data row of the file, in the order of the sheets. Throws `ImportFileRefused` otherwise. */
export function readImportWorkbook(file: Buffer): ImportedRow[] {
  try {
    return readChecked(file);
  } catch (err) {
    if (err instanceof XmlUnreadable) {
      throw new ImportFileRefused('IMPORT_NOT_EXCEL');
    }
    throw err;
  }
}

function readChecked(file: Buffer): ImportedRow[] {
  const { parts, workbook } = openParts(file);
  const folder = workbook.includes('/')
    ? workbook.slice(0, workbook.lastIndexOf('/'))
    : '';
  const { sheets, date1904 } = sheetParts(parts, workbook);
  const strings = sharedStrings(parts, folder);
  const percent = percentStyles(parts, folder);

  const read = new Map<ImportSheet, Raw[]>();
  for (const { name, part } of sheets) {
    const xml = partText(parts, part);
    if (xml === null) throw new ImportFileRefused('IMPORT_NOT_EXCEL');
    const rows = readSheet({ xml, name, strings, percent });
    if (name === INSTRUCTIONS_SHEET || name === LISTS_SHEET) continue;
    const known = IMPORT_SHEETS.find((s) => foldWord(s.ar) === foldWord(name));
    if (known) read.set(known.sheet, rows);
    else if (rows.length > 0) {
      throw new ImportFileRefused('IMPORT_SHEET_UNKNOWN', { sheet: name });
    }
  }

  const out: ImportedRow[] = [];
  for (const definition of IMPORT_SHEETS) {
    const rows = read.get(definition.sheet);
    if (!rows) {
      throw new ImportFileRefused('IMPORT_SHEET_MISSING', {
        sheet: definition.ar,
      });
    }
    out.push(...rowsOf(definition, rows, date1904));
    if (out.length > IMPORT_MAX_ROWS) {
      throw new ImportFileRefused('IMPORT_FILE_TOO_MANY_ROWS', {
        limit: String(IMPORT_MAX_ROWS),
      });
    }
  }
  if (out.length === 0) {
    throw new ImportFileRefused('IMPORT_FILE_HAS_NO_DATA_ROWS');
  }
  return out;
}

function rowsOf(
  definition: ImportSheetDefinition,
  rows: readonly Raw[],
  date1904: boolean,
): ImportedRow[] {
  const header = rows.find((r) => r.line === 1);
  const at = new Map<number, ImportColumn | 'reason' | 'reference'>();
  const found = new Set<string>();
  for (const [index, cell] of header?.cells ?? []) {
    const heading = headingFold(cell.text);
    if (heading === headingFold(REASON_HEADING)) {
      at.set(index, 'reason');
      continue;
    }
    if (heading === headingFold(REFERENCE_HEADING)) {
      at.set(index, 'reference');
      continue;
    }
    const column = definition.columns.find(
      (c) => headingFold(headingOf(c)) === heading,
    );
    if (!column || found.has(column.field)) {
      throw new ImportFileRefused('IMPORT_COLUMN_UNKNOWN', {
        sheet: definition.ar,
        column: cell.text.trim(),
      });
    }
    found.add(column.field);
    at.set(index, column);
  }
  const missing = definition.columns.find(
    (c) => !found.has(c.field) && !c.addedLater,
  );
  if (missing) {
    throw new ImportFileRefused('IMPORT_COLUMN_MISSING', {
      sheet: definition.ar,
      column: missing.ar,
    });
  }

  const out: ImportedRow[] = [];
  for (const row of rows) {
    if (row.line === 1) continue;
    const cells: Record<string, string> = {};
    for (const column of definition.columns) cells[column.field] = '';
    let reference: string | undefined;
    for (const [index, cell] of row.cells) {
      const column = at.get(index);
      if (column === undefined) {
        throw new ImportFileRefused('IMPORT_COLUMN_UNKNOWN', {
          sheet: definition.ar,
          column: `${columnLetters(index)}${row.line}`,
        });
      }
      if (column === 'reference') reference = cell.text.trim();
      else if (column !== 'reason') {
        cells[column.field] = cellText(cell, column, date1904);
      }
    }
    if (Object.values(cells).every((value) => value === '')) continue;
    const first = cells[definition.columns[0].field];
    if (foldWord(first).startsWith(foldWord(EXAMPLE_PREFIX))) {
      if (isUntouchedExample(definition, cells)) continue;
      out.push({
        sheet: definition.sheet,
        line: row.line,
        cells,
        reference,
        startsAsExample: true,
      });
      continue;
    }
    out.push({ sheet: definition.sheet, line: row.line, cells, reference });
  }
  return out;
}
