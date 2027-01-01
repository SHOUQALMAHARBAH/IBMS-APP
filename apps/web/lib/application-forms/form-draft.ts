import type {
  AnswerEdit,
  FilledAnswer,
  FilledFormItem,
  OpenedAnswer,
} from './application-forms-api';

// What is typed on an application and not saved yet, kept apart from what the api holds: a box
// nobody touched is not sent, so an answer of which only the last digits are shown is never lost.

/** A line of a table. `from` is its place in the saved table, `null` for one that was added. */
export interface TableLine {
  lineId: string;
  from: number | null;
  typed: Readonly<Record<string, string>>;
}
export interface FormDraft {
  boxes: Readonly<Record<string, string>>;
  /** By the table's own key, and only for a table that was touched. */
  tables: Readonly<Record<string, readonly TableLine[]>>;
}
export const EMPTY_DRAFT: FormDraft = { boxes: {}, tables: {} };

/** What was opened with a reason, by box and line. Held on the screen only. */
export type OpenedAnswers = Readonly<Record<string, string>>;
const openedAt = (itemId: string, row: number) => `${itemId}:${row}`;
export const openedAnswers = (rows: readonly OpenedAnswer[]): OpenedAnswers =>
  Object.fromEntries(
    rows.map((r) => [openedAt(r.itemId, r.rowIndex), r.value]),
  );

export const answerAt = (
  item: FilledFormItem,
  row: number | null,
): FilledAnswer | null =>
  row === null ? null : (item.answers.find((a) => a.rowIndex === row) ?? null);

/** The saved text a box may show whole, or `null` where it may not. */
export function savedText(
  item: FilledFormItem,
  row: number | null,
  opened: OpenedAnswers,
): string | null {
  const answer = answerAt(item, row);
  if (answer === null) return '';
  if (answer.masked) return null;
  if (answer.sealed) return opened[openedAt(item.id, answer.rowIndex)] ?? null;
  return answer.value ?? '';
}

export const columnsOf = (items: readonly FilledFormItem[], tableKey: string) =>
  items.filter((i) => i.kind === 'FIELD' && i.groupKey === tableKey);

export function savedLines(columns: readonly FilledFormItem[]): TableLine[] {
  const rows = new Set(
    columns.flatMap((c) => c.answers.map((a) => a.rowIndex)),
  );
  return [...rows]
    .sort((a, b) => a - b)
    .map((row) => ({ lineId: `saved-${row}`, from: row, typed: {} }));
}
export const linesOf = (
  draft: FormDraft,
  tableKey: string,
  columns: readonly FilledFormItem[],
): readonly TableLine[] => draft.tables[tableKey] ?? savedLines(columns);

const without = (values: Readonly<Record<string, string>>, id: string) =>
  Object.fromEntries(Object.entries(values).filter(([at]) => at !== id));

/** Typed back to what was saved is not a change. */
export function typeBox(
  draft: FormDraft,
  item: FilledFormItem,
  value: string,
  opened: OpenedAnswers,
): FormDraft {
  const rest = without(draft.boxes, item.id);
  return {
    ...draft,
    boxes:
      savedText(item, 0, opened) === value
        ? rest
        : { ...rest, [item.id]: value },
  };
}
/** The box as it was saved: what was typed over it is dropped. */
export const untypeBox = (draft: FormDraft, itemId: string): FormDraft => ({
  ...draft,
  boxes: without(draft.boxes, itemId),
});

export const setTable = (
  draft: FormDraft,
  tableKey: string,
  lines: readonly TableLine[],
): FormDraft => ({ ...draft, tables: { ...draft.tables, [tableKey]: lines } });

export function typeInLine(
  line: TableLine,
  column: FilledFormItem,
  value: string,
  opened: OpenedAnswers,
): TableLine {
  const rest = without(line.typed, column.id);
  return {
    ...line,
    typed:
      savedText(column, line.from, opened) === value
        ? rest
        : { ...rest, [column.id]: value },
  };
}
export const untypeInLine = (line: TableLine, columnId: string): TableLine => ({
  ...line,
  typed: without(line.typed, columnId),
});

const hasContent = (line: TableLine) =>
  line.from !== null || Object.values(line.typed).some((v) => v.trim() !== '');

function isChanged(
  lines: readonly TableLine[],
  columns: readonly FilledFormItem[],
): boolean {
  const saved = savedLines(columns);
  const kept = lines.filter(hasContent);
  return (
    kept.length !== saved.length ||
    kept.some(
      (line, i) =>
        line.from !== saved[i].from || Object.keys(line.typed).length > 0,
    )
  );
}

const sent = (item: FilledFormItem, text: string) =>
  item.dataType === 'CHOICES'
    ? text.split('\n').filter((t) => t !== '')
    : text.trim() === ''
      ? null
      : text;

/**
 * What goes to the api: a touched box, and every column of a touched table, line by line. An answer
 * that is not shown whole is replaced by writing another, and never by leaving the box empty.
 */
export function editsOf(
  items: readonly FilledFormItem[],
  draft: FormDraft,
  opened: OpenedAnswers,
): AnswerEdit[] {
  const leftAsItWas = (
    item: FilledFormItem,
    row: number | null,
    text: string,
  ) => text.trim() === '' && savedText(item, row, opened) === null;
  const boxes = items
    .filter(
      (item) =>
        item.groupKey === null &&
        item.id in draft.boxes &&
        !leftAsItWas(item, 0, draft.boxes[item.id]),
    )
    .map((item) => ({
      itemId: item.id,
      rows: [{ value: sent(item, draft.boxes[item.id]) }],
    }));
  const tables = Object.entries(draft.tables).flatMap(([tableKey, lines]) => {
    const columns = columnsOf(items, tableKey);
    if (!isChanged(lines, columns)) return [];
    return columns.map((column) => ({
      itemId: column.id,
      rows: lines.filter(hasContent).map((line) => {
        const typed = line.typed[column.id];
        if (typed !== undefined && !leftAsItWas(column, line.from, typed))
          return { value: sent(column, typed) };
        return line.from !== null && answerAt(column, line.from) !== null
          ? { keepFrom: line.from }
          : { value: null };
      }),
    }));
  });
  return [...boxes, ...tables];
}

/** What was opened stays open after a save, at its new place, with what was typed over it. */
export function openedAfterSave(
  items: readonly FilledFormItem[],
  saved: FormDraft,
  opened: OpenedAnswers,
): OpenedAnswers {
  const out: Record<string, string> = {};
  for (const item of items.filter((i) => i.kind === 'FIELD')) {
    const lines =
      item.groupKey === null ? undefined : saved.tables[item.groupKey];
    if (lines === undefined) {
      for (const { rowIndex } of item.answers) {
        const text =
          item.groupKey === null && item.id in saved.boxes
            ? saved.boxes[item.id]
            : opened[openedAt(item.id, rowIndex)];
        if (text !== undefined) out[openedAt(item.id, rowIndex)] = text;
      }
      continue;
    }
    lines.filter(hasContent).forEach((line, row) => {
      const text =
        line.typed[item.id] ??
        (line.from === null ? undefined : opened[openedAt(item.id, line.from)]);
      if (text !== undefined) out[openedAt(item.id, row)] = text;
    });
  }
  return out;
}

/** What is still unsaved after a save: whatever was typed while it was on its way. */
export function afterSave(now: FormDraft, saved: FormDraft): FormDraft {
  const tables: Record<string, readonly TableLine[]> = {};
  for (const [tableKey, lines] of Object.entries(now.tables)) {
    const before = saved.tables[tableKey];
    if (before === lines) continue;
    const placed = (before ?? []).filter(hasContent);
    tables[tableKey] = lines.map((line) => {
      const at = placed.findIndex((l) => l.lineId === line.lineId);
      if (at === -1) return line;
      return {
        ...line,
        from: at,
        typed: Object.fromEntries(
          Object.entries(line.typed).filter(
            ([id, v]) => placed[at].typed[id] !== v,
          ),
        ),
      };
    });
  }
  return {
    boxes: Object.fromEntries(
      Object.entries(now.boxes).filter(([id, v]) => saved.boxes[id] !== v),
    ),
    tables,
  };
}

let taken = 0;
/**
 * The newest copy is taken after somebody else saved, and what was typed stays over it. A line of a
 * table that he changed comes in as he left it; what was typed on it here stays as a line of its own.
 */
export function overNewest(
  draft: FormDraft,
  before: readonly FilledFormItem[],
  after: readonly FilledFormItem[],
): FormDraft {
  const tables: Record<string, readonly TableLine[]> = {};
  for (const [tableKey, lines] of Object.entries(draft.tables)) {
    const was = columnsOf(before, tableKey);
    const now = columnsOf(after, tableKey);
    const words = (columns: readonly FilledFormItem[], row: number) =>
      columns
        .map((c) => {
          const a = answerAt(c, row);
          return a === null ? '' : `${a.filledAt} ${a.value ?? ''}`;
        })
        .join('|');
    const same = (row: number) => words(was, row) === words(now, row);
    tables[tableKey] = [
      ...lines.flatMap((line) => {
        if (line.from === null || same(line.from)) return [line];
        return Object.keys(line.typed).length > 0
          ? [{ ...line, from: null }]
          : [];
      }),
      // Its own name on the screen: a line here may carry the one it was saved under.
      ...savedLines(now)
        .filter((line) => line.from !== null && !same(line.from))
        .map((line) => ({ ...line, lineId: `newest-${++taken}` })),
    ];
  }
  return { boxes: draft.boxes, tables };
}

export interface FormSectionView {
  sectionId: string;
  /** `null` for what stands above the paper's first heading. */
  title: string | null;
  items: FilledFormItem[];
}
/** The paper's own sections, in its own order. A column stands with its table and nowhere else. */
export function sectionsOf(
  items: readonly FilledFormItem[],
): FormSectionView[] {
  const out: FormSectionView[] = [];
  for (const item of items) {
    if (item.kind === 'SECTION') {
      out.push({ sectionId: item.id, title: item.label, items: [] });
      continue;
    }
    if (out.length === 0)
      out.push({ sectionId: 'top', title: null, items: [] });
    if (item.groupKey === null) out[out.length - 1].items.push(item);
  }
  return out.filter((s) => s.items.length > 0);
}
/** The section a box is filled in; a column is filled where its table is. */
export function sectionOfBox(
  items: readonly FilledFormItem[],
  itemId: string,
): string | null {
  const box = items.find((i) => i.id === itemId);
  const tableKey = box?.groupKey ?? null;
  const shown =
    tableKey === null
      ? box
      : items.find(({ kind, key }) => kind === 'GROUP' && key === tableKey);
  return (
    sectionsOf(items).find((s) => s.items.some((i) => i.id === shown?.id))
      ?.sectionId ?? null
  );
}
