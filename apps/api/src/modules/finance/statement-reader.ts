import type { Prisma } from '@ibms/db';
import { quantizeMoney, sumMoney } from '../../common/money.util';
import {
  foldWord,
  latinDigits,
} from '../customer/import/import-template.config';
import {
  ImportFileRefused,
  readPlainWorkbook,
  serialToIsoDate,
} from '../customer/import/import-workbook.reader';

/**
 * MODULE 8 items 1 and 14 — THE LINES OF A BANK'S STATEMENT, out of the file the bank gives.
 *
 * An Excel or a CSV file is read by its own headings, whatever the bank calls them (`HEADINGS`). A PDF
 * or a picture is kept as the office's record and is not read: its lines are typed by the employee.
 *
 * ⛔ Nothing is guessed. A line whose day or amount cannot be read refuses the file and names the line,
 * and the service then checks that the lines come from the opening balance to the closing one.
 */
export interface ReadStatementLine {
  /** Its place in the statement, from 1. */
  lineNumber: number;
  /** `yyyy-mm-dd`. */
  bookedOn: string;
  /** What came in is above zero, what went out below it. */
  amount: Prisma.Decimal;
  reference: string | null;
  description: string | null;
}

export type StatementProblem =
  | 'STATEMENT_FILE_NOT_READABLE'
  | 'STATEMENT_HEADINGS_NOT_FOUND'
  | 'STATEMENT_LINE_NOT_READABLE'
  | 'STATEMENT_HAS_NO_LINES';

export class StatementRefused extends Error {
  constructor(
    readonly code: StatementProblem,
    readonly line?: number,
  ) {
    super(code);
  }
}

/** More than this in one statement is another file. */
export const MAX_STATEMENT_LINES = 5000;

type Column = 'day' | 'reference' | 'description' | 'in' | 'out' | 'amount';

const HEADINGS: Record<Column, readonly string[]> = {
  day: [
    'التاريخ',
    'تاريخ الحركة',
    'تاريخ القيد',
    'تاريخ العملية',
    'date',
    'transaction date',
    'posting date',
    'booking date',
  ],
  reference: [
    'المرجع',
    'رقم المرجع',
    'رقم الحركة',
    'رقم العملية',
    'reference',
    'ref',
    'reference no',
    'reference number',
    'transaction id',
  ],
  description: [
    'البيان',
    'الوصف',
    'التفاصيل',
    'description',
    'details',
    'narrative',
    'particulars',
  ],
  in: ['دائن', 'ايداع', 'له', 'وارد', 'credit', 'deposit', 'credit amount'],
  out: ['مدين', 'سحب', 'عليه', 'صادر', 'debit', 'withdrawal', 'debit amount'],
  amount: ['المبلغ', 'القيمة', 'amount', 'transaction amount'],
};

const COLUMN_OF = new Map<string, Column>(
  (Object.entries(HEADINGS) as [Column, readonly string[]][]).flatMap(
    ([column, names]) =>
      names.map((name) => [foldHeading(name), column] as const),
  ),
);

function foldHeading(text: string): string {
  return foldWord(text.replace(/[.:*]/g, ' '));
}

interface Cell {
  text: string;
  value?: number;
}
interface Row {
  line: number;
  cells: ReadonlyMap<number, Cell>;
}

/** The lines of an Excel workbook or a CSV text. `null` for a file that is neither: it is kept, and its
 * lines are typed. */
export function readStatementFile(file: Buffer): ReadStatementLine[] | null {
  const kind = statementFileKind(file);
  if (kind === 'PAPER') return null;
  if (kind === 'EXCEL') {
    let sheets: ReturnType<typeof readPlainWorkbook>;
    try {
      sheets = readPlainWorkbook(file);
    } catch (err) {
      if (err instanceof ImportFileRefused) {
        throw new StatementRefused('STATEMENT_FILE_NOT_READABLE');
      }
      throw err;
    }
    for (const sheet of sheets) {
      const lines = linesOf(sheet.rows, sheet.date1904);
      if (lines !== null) return lines;
    }
    throw new StatementRefused('STATEMENT_HEADINGS_NOT_FOUND');
  }
  const lines = linesOf(csvRows(decoded(file)), false);
  if (lines === null) {
    throw new StatementRefused('STATEMENT_HEADINGS_NOT_FOUND');
  }
  return lines;
}

/** By its content, never by its name. */
export function statementFileKind(file: Buffer): 'EXCEL' | 'PAPER' | 'TEXT' {
  if (file.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4]))) {
    return 'EXCEL';
  }
  const isPdf = file.subarray(0, 5).toString('latin1') === '%PDF-';
  const isPng = file
    .subarray(0, 4)
    .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const isJpeg = file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (isPdf || isPng || isJpeg) return 'PAPER';
  // A text file has no zero byte; anything else is not a statement this reads.
  if (file.includes(0)) {
    throw new StatementRefused('STATEMENT_FILE_NOT_READABLE');
  }
  return 'TEXT';
}

/** UTF-8, or the Arabic Windows encoding older bank systems still write. */
function decoded(file: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(file);
  } catch {
    return new TextDecoder('windows-1256').decode(file);
  }
}

/** Rows of a CSV: a comma, a semicolon or a tab, whichever its first full line uses most. */
export function csvRows(text: string): Row[] {
  const sample = text.slice(0, 4000);
  const separator = [',', ';', '\t'].reduce((best, mark) =>
    sample.split(mark).length > sample.split(best).length ? mark : best,
  );
  const rows: Row[] = [];
  let cells = new Map<number, Cell>();
  let column = 0;
  let value = '';
  let quoted = false;
  let line = 1;
  const endCell = () => {
    if (value.trim() !== '') cells.set(column, { text: value.trim() });
    value = '';
    column += 1;
  };
  const endRow = () => {
    endCell();
    if (cells.size > 0) rows.push({ line, cells });
    cells = new Map();
    column = 0;
    line += 1;
  };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        value += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else value += c;
    } else if (c === '"' && value.trim() === '') {
      quoted = true;
      value = '';
    } else if (c === separator) endCell();
    else if (c === '\n') endRow();
    else if (c !== '\r' && c !== '\uFEFF') value += c;
  }
  endRow();
  return rows;
}

/** `null` where the sheet has no row of headings this can read. */
function linesOf(
  rows: readonly Row[],
  date1904: boolean,
): ReadStatementLine[] | null {
  for (const [at, row] of rows.entries()) {
    const columns = new Map<Column, number>();
    for (const [index, cell] of row.cells) {
      const column = COLUMN_OF.get(foldHeading(cell.text));
      if (column !== undefined && !columns.has(column)) {
        columns.set(column, index);
      }
    }
    if (
      columns.has('day') &&
      (columns.has('amount') || (columns.has('in') && columns.has('out')))
    ) {
      return readUnder(rows.slice(at + 1), columns, date1904);
    }
  }
  return null;
}

function readUnder(
  rows: readonly Row[],
  columns: ReadonlyMap<Column, number>,
  date1904: boolean,
): ReadStatementLine[] {
  const lines: ReadStatementLine[] = [];
  const cellOf = (row: Row, column: Column) => {
    const at = columns.get(column);
    return at === undefined ? undefined : row.cells.get(at);
  };
  for (const row of rows) {
    const day = cellOf(row, 'day');
    const amounts = (['in', 'out', 'amount'] as const).map((c) =>
      cellOf(row, c),
    );
    // A total, an opening balance or a note under the table names no day: it is not a movement.
    if (day === undefined) continue;
    const bookedOn = dayOf(day, date1904);
    if (bookedOn === null) {
      if (amounts.every((cell) => cell === undefined)) continue;
      throw new StatementRefused('STATEMENT_LINE_NOT_READABLE', row.line);
    }
    // «الرصيد الافتتاحي» carries a day and only a balance.
    if (amounts.every((cell) => cell === undefined)) continue;
    const [into, out, signed] = amounts.map((cell) =>
      cell === undefined ? null : amountOf(cell, row.line),
    );
    const amount =
      signed ??
      sumMoney([into?.abs() ?? '0', (out?.abs() ?? quantizeMoney('0')).neg()]);
    if (amount.isZero()) continue;
    lines.push({
      lineNumber: lines.length + 1,
      bookedOn,
      amount,
      reference: textOf(cellOf(row, 'reference'), 120),
      description: textOf(cellOf(row, 'description'), 500),
    });
    if (lines.length > MAX_STATEMENT_LINES) {
      throw new StatementRefused('STATEMENT_FILE_NOT_READABLE');
    }
  }
  if (lines.length === 0) throw new StatementRefused('STATEMENT_HAS_NO_LINES');
  return lines;
}

function textOf(cell: Cell | undefined, max: number): string | null {
  const text = cell?.text.trim() ?? '';
  return text === '' ? null : text.slice(0, max);
}

/** A day as Excel keeps it, `2026-12-30`, or `30/12/2026` — the day first, as it is written here. */
export function dayOf(cell: Cell, date1904 = false): string | null {
  if (cell.value !== undefined) return serialToIsoDate(cell.value, date1904);
  const text = latinDigits(cell.text.trim());
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ].*)?$/.exec(text);
  const local = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[ ].*)?$/.exec(text);
  const [year, month, day] = iso
    ? [iso[1], iso[2], iso[3]]
    : local
      ? [local[3], local[2], local[1]]
      : ['', '', ''];
  if (year === '') return null;
  const written = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const parsed = new Date(`${written}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === written
    ? written
    : null;
}

/** «1,250.500», «(1,250.500)», «-1250.5», «1250.500 DR». Never rounded: a fourth decimal is refused. */
export function amountOf(cell: Cell, line: number): Prisma.Decimal {
  const refused = () =>
    new StatementRefused('STATEMENT_LINE_NOT_READABLE', line);
  let text = latinDigits(cell.text.trim())
    .replace(/\u066B/g, '.')
    .replace(/[\u066C,\s\u00A0\u200E\u200F]/g, '');
  let below = false;
  if (/^\(.*\)$/.test(text)) {
    below = true;
    text = text.slice(1, -1);
  }
  const side = /(dr|cr)\.?$/i.exec(text);
  if (side) {
    below = side[1].toLowerCase() === 'dr';
    text = text.slice(0, side.index);
  }
  if (/^[-\u2212]/.test(text) || /-$/.test(text)) {
    below = true;
    text = text.replace(/^[-\u2212]|-$/g, '');
  }
  if (!/^\+?\d{1,15}(\.\d+)?$/.test(text)) throw refused();
  const [, decimals = ''] = text.split('.');
  if (/[^0]/.test(decimals.slice(3))) throw refused();
  const amount = quantizeMoney(text.replace('+', ''));
  return below ? amount.neg() : amount;
}
