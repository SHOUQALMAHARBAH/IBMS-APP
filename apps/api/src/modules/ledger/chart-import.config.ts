import type { LedgerAccountKind } from '@ibms/db';
import type { PlainSheet } from '../../common/plain-workbook';
import { foldWord } from '../customer/import/import-template.config';
import type { readPlainWorkbook } from '../customer/import/import-workbook.reader';

/**
 * MODULE 14 item 1 — the office's chart of accounts out of an Excel file. All of it is taken or none: a file
 * with one line refused adds nothing, and every refused line says all that is wrong with it at once.
 */
export const CHART_COLUMNS = [
  { key: 'code', heading: 'رقم الحساب' },
  { key: 'nameAr', heading: 'الاسم بالعربية' },
  { key: 'nameEn', heading: 'الاسم بالإنجليزية' },
  { key: 'kind', heading: 'النوع' },
  { key: 'parentCode', heading: 'رقم الحساب الأعلى' },
] as const;
type Column = (typeof CHART_COLUMNS)[number]['key'];

export const ACCOUNT_KIND_WORD: Record<LedgerAccountKind, string> = {
  ASSET: 'أصول',
  LIABILITY: 'التزامات',
  EQUITY: 'حقوق ملكية',
  INCOME: 'إيرادات',
  EXPENSE: 'مصروفات',
};

export const CHART_CODE_MAX = 20;
export const CHART_NAME_MAX = 200;
export const CHART_ROWS_MAX = 2000;

export type ChartRowProblem =
  | 'CODE_MISSING'
  | 'CODE_TOO_LONG'
  | 'CODE_TWICE_IN_THE_FILE'
  | 'CODE_TAKEN'
  | 'NAME_MISSING'
  | 'NAME_TOO_LONG'
  | 'KIND_MISSING'
  | 'KIND_UNKNOWN'
  | 'PARENT_UNKNOWN'
  | 'PARENT_KIND_DIFFERS'
  | 'PARENT_HAS_ENTRIES'
  | 'PARENT_RETIRED'
  | 'UNDER_ITSELF';

export interface ChartRow {
  line: number;
  code: string;
  nameAr: string;
  nameEn: string | null;
  kind: LedgerAccountKind | null;
  /** What the office wrote where the kind belongs. */
  kindWord: string;
  parentCode: string | null;
}

/** An account the office has already, as the check needs it. */
export interface KnownAccount {
  code: string;
  kind: LedgerAccountKind;
  retired: boolean;
  takesEntriesAlready: boolean;
}

/** The headings and no example row: an example that is not wiped out would be an account of the office. */
export function chartTemplate(): PlainSheet {
  return {
    name: 'دليل الحسابات',
    header: CHART_COLUMNS.map((c) => c.heading),
    rows: [],
    widths: [16, 36, 36, 16, 20],
  };
}

const KINDS = new Map<string, LedgerAccountKind>(
  (Object.entries(ACCOUNT_KIND_WORD) as [LedgerAccountKind, string][]).map(
    ([kind, word]) => [foldWord(word), kind],
  ),
);

/** The rows of the first sheet that has the headings, or null where none has them. */
export function chartRows(
  sheets: ReturnType<typeof readPlainWorkbook>,
): ChartRow[] | null {
  for (const sheet of sheets) {
    const [head, ...body] = sheet.rows;
    if (!head) continue;
    const at = new Map<Column, number>();
    for (const [index, cell] of head.cells) {
      const column = CHART_COLUMNS.find(
        (c) => foldWord(c.heading) === foldWord(cell.text),
      );
      if (column) at.set(column.key, index);
    }
    if (at.size !== CHART_COLUMNS.length) continue;
    return body
      .map((row) => {
        const text = (key: Column) =>
          (row.cells.get(at.get(key)!)?.text ?? '').trim();
        return {
          line: row.line,
          code: text('code'),
          nameAr: text('nameAr'),
          nameEn: text('nameEn') || null,
          kind: KINDS.get(foldWord(text('kind'))) ?? null,
          kindWord: text('kind'),
          parentCode: text('parentCode') || null,
        };
      })
      .filter(
        (r) => r.code || r.nameAr || r.nameEn || r.kindWord || r.parentCode,
      );
  }
  return null;
}

/** Everything wrong with each line, by its line in the file. An empty map is a file that may be taken. */
export function chartProblems(
  rows: readonly ChartRow[],
  known: readonly KnownAccount[],
): Map<number, ChartRowProblem[]> {
  const out = new Map<number, ChartRowProblem[]>();
  const taken = new Map(known.map((k) => [k.code, k]));
  const inFile = new Map<string, ChartRow>();
  for (const r of rows) if (!inFile.has(r.code)) inFile.set(r.code, r);
  for (const r of rows) {
    const problems: ChartRowProblem[] = [];
    if (r.code === '') problems.push('CODE_MISSING');
    else if (r.code.length > CHART_CODE_MAX) problems.push('CODE_TOO_LONG');
    else if (taken.has(r.code)) problems.push('CODE_TAKEN');
    else if (inFile.get(r.code) !== r) problems.push('CODE_TWICE_IN_THE_FILE');
    if (r.nameAr === '') problems.push('NAME_MISSING');
    if (Math.max(r.nameAr.length, r.nameEn?.length ?? 0) > CHART_NAME_MAX) {
      problems.push('NAME_TOO_LONG');
    }
    if (r.kindWord === '') problems.push('KIND_MISSING');
    else if (r.kind === null) problems.push('KIND_UNKNOWN');
    if (r.parentCode !== null) {
      const above = taken.get(r.parentCode);
      const beside = inFile.get(r.parentCode);
      const parentKind = above?.kind ?? beside?.kind ?? null;
      if (!above && !beside) problems.push('PARENT_UNKNOWN');
      else if (r.kind !== null && parentKind !== null && parentKind !== r.kind)
        problems.push('PARENT_KIND_DIFFERS');
      if (above?.retired) problems.push('PARENT_RETIRED');
      else if (above?.takesEntriesAlready) problems.push('PARENT_HAS_ENTRIES');
      if (!above && standsUnderItself(r, inFile)) problems.push('UNDER_ITSELF');
    }
    if (problems.length > 0) out.set(r.line, problems);
  }
  return out;
}

function standsUnderItself(
  row: ChartRow,
  inFile: ReadonlyMap<string, ChartRow>,
): boolean {
  const seen = new Set<string>();
  let at: ChartRow | undefined = row;
  while (at?.parentCode) {
    if (seen.has(at.code)) return at.code === row.code || seen.has(row.code);
    seen.add(at.code);
    at = inFile.get(at.parentCode);
  }
  return false;
}

/** Parents first, so each is written before what stands under it. */
export function parentsFirst(rows: readonly ChartRow[]): ChartRow[] {
  const inFile = new Map(rows.map((r) => [r.code, r]));
  const depth = (r: ChartRow): number => {
    const parent = r.parentCode ? inFile.get(r.parentCode) : undefined;
    return parent ? depth(parent) + 1 : 0;
  };
  return [...rows].sort((a, b) => depth(a) - depth(b));
}
