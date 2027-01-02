import { Prisma } from '@ibms/db';
import type { PlainSheet } from '../../common/plain-workbook';
import { formatMoney } from '../../common/money.util';
import {
  foldWord,
  latinDigits,
} from '../customer/import/import-template.config';
import type { readPlainWorkbook } from '../customer/import/import-workbook.reader';

/**
 * OWNER DECISION 252/9 — the balances the office begins with, out of Excel. The file is the office's own chart
 * with two empty columns, so nobody types an account's number. All of it is taken or none, and every refused line
 * says all that is wrong with it at once.
 */
export const OPENING_COLUMNS = [
  { key: 'code', heading: 'رقم الحساب' },
  { key: 'name', heading: 'اسم الحساب' },
  { key: 'debit', heading: 'مدين' },
  { key: 'credit', heading: 'دائن' },
] as const;
type Column = (typeof OPENING_COLUMNS)[number]['key'];

export type OpeningRowProblem =
  | 'CODE_MISSING'
  | 'CODE_UNKNOWN'
  | 'CODE_TWICE_IN_THE_FILE'
  | 'ACCOUNT_RETIRED'
  | 'ACCOUNT_GATHERS'
  | 'BOTH_SIDES'
  | 'AMOUNT_WRONG';

export interface OpeningAccount {
  id: string;
  code: string;
  nameAr: string;
  retired: boolean;
  gathers: boolean;
}
export interface OpeningRow {
  line: number;
  code: string;
  name: string;
  /** Null where the cell is empty; `'WRONG'` where what it holds is not an amount in dinars. */
  debit: string | null;
  credit: string | null;
}
const WRONG = 'WRONG';

/** The accounts that take entries, each on its line. An account with nothing to begin with is left as it is. */
export function openingTemplate(
  accounts: readonly OpeningAccount[],
): PlainSheet {
  return {
    name: 'أرصدة البداية',
    header: OPENING_COLUMNS.map((c) => c.heading),
    rows: accounts
      .filter((a) => !a.retired && !a.gathers)
      .map((a) => [a.code, a.nameAr, '', '']),
    widths: [16, 40, 18, 18],
  };
}

/** «1,250.500», «١٢٥٠٫٥» or a number cell, to the fils. A zero is an empty cell. */
function amount(
  cell: { text: string; value?: number } | undefined,
): string | null {
  const text = (cell?.text ?? '').trim();
  if (text === '') return null;
  // Excel keeps fifteen figures; what it adds after them is its own rounding and not the office's.
  const written =
    cell?.value === undefined
      ? latinDigits(text)
          .replace(/٫/g, '.')
          .replace(/[,٬\s]/g, '')
      : new Prisma.Decimal(cell.value.toPrecision(15)).toFixed();
  if (!/^\d{1,15}(\.\d+)?$/.test(written)) return WRONG;
  const exact = new Prisma.Decimal(written);
  if (exact.decimalPlaces() > 3) return WRONG;
  return exact.isZero() ? null : formatMoney(exact);
}

/** The rows of the first sheet that has the headings, or null where none has them. */
export function openingRows(
  sheets: ReturnType<typeof readPlainWorkbook>,
): OpeningRow[] | null {
  for (const sheet of sheets) {
    const [head, ...body] = sheet.rows;
    if (!head) continue;
    const at = new Map<Column, number>();
    for (const [index, cell] of head.cells) {
      const column = OPENING_COLUMNS.find(
        (c) => foldWord(c.heading) === foldWord(cell.text),
      );
      if (column) at.set(column.key, index);
    }
    if (at.size !== OPENING_COLUMNS.length) continue;
    return body
      .map((row) => {
        const cell = (key: Column) => row.cells.get(at.get(key)!);
        return {
          line: row.line,
          code: latinDigits((cell('code')?.text ?? '').trim()),
          name: (cell('name')?.text ?? '').trim(),
          debit: amount(cell('debit')),
          credit: amount(cell('credit')),
        };
      })
      .filter((r) => r.debit !== null || r.credit !== null);
  }
  return null;
}

/** Everything wrong with each line, by its line in the file. An empty map is a file that may be taken. */
export function openingProblems(
  rows: readonly OpeningRow[],
  accounts: readonly OpeningAccount[],
): Map<number, OpeningRowProblem[]> {
  const out = new Map<number, OpeningRowProblem[]>();
  const byCode = new Map(accounts.map((a) => [latinDigits(a.code), a]));
  const seen = new Set<string>();
  for (const r of rows) {
    const problems: OpeningRowProblem[] = [];
    const account = byCode.get(r.code);
    if (r.code === '') problems.push('CODE_MISSING');
    else if (seen.has(r.code)) problems.push('CODE_TWICE_IN_THE_FILE');
    else if (!account) problems.push('CODE_UNKNOWN');
    else if (account.retired) problems.push('ACCOUNT_RETIRED');
    else if (account.gathers) problems.push('ACCOUNT_GATHERS');
    seen.add(r.code);
    if (r.debit === WRONG || r.credit === WRONG) problems.push('AMOUNT_WRONG');
    if (r.debit !== null && r.credit !== null) problems.push('BOTH_SIDES');
    if (problems.length > 0) out.set(r.line, problems);
  }
  return out;
}
