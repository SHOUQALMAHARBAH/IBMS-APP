import type {
  AnswerType,
  FormGrade,
  FormItem,
  ItemKind,
  SentItem,
} from './office-form-api';

/** THE REVIEW OF A FORM, as a list of lines: everything the screen does to it, with no screen in it. */
export const GRADES: readonly FormGrade[] = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
];
const GRADED: readonly ItemKind[] = ['FIELD', 'ATTACHMENT', 'SIGNATURE'];
const WITH_CHOICES: readonly (AnswerType | null)[] = ['CHOICE', 'CHOICES'];

const rank = (grade: FormGrade): number => GRADES.indexOf(grade);
export const isGraded = (kind: ItemKind): boolean => GRADED.includes(kind);
export const hasChoices = (type: AnswerType | null): boolean =>
  WITH_CHOICES.includes(type);
/** What the office may choose: nothing looser than what the system fixed for it. */
export const gradesAllowed = (floor: FormGrade | null): readonly FormGrade[] =>
  floor === null ? GRADES : GRADES.slice(rank(floor));

export const isOpenMark = (item: FormItem): boolean =>
  item.doubt !== null && !item.doubtAnswered;
export const openMarks = (items: readonly FormItem[]): FormItem[] =>
  items.filter(isOpenMark);
/** The next one after where the reader stands, and round to the first again. */
export function nextMark(
  items: readonly FormItem[],
  from: string | null,
): FormItem | null {
  const at = items.findIndex((i) => i.key === from);
  return items.slice(at + 1).find(isOpenMark) ?? items.find(isOpenMark) ?? null;
}

export interface FormLine {
  item: FormItem;
  columns: FormItem[];
}
export interface FormSection {
  /** The section's own line; null for what stands above the first one. */
  head: FormItem | null;
  key: string;
  lines: FormLine[];
}
export function sectionsOf(items: readonly FormItem[]): FormSection[] {
  const columns = new Map<string, FormItem[]>();
  for (const item of items) {
    if (item.groupKey === null) continue;
    const held = columns.get(item.groupKey);
    if (held) held.push(item);
    else columns.set(item.groupKey, [item]);
  }
  const sections: FormSection[] = [];
  for (const item of items) {
    if (item.kind === 'SECTION') {
      sections.push({ head: item, key: item.key, lines: [] });
      continue;
    }
    if (item.groupKey !== null) continue;
    if (sections.length === 0)
      sections.push({ head: null, key: 'top', lines: [] });
    sections[sections.length - 1].lines.push({
      item,
      columns: columns.get(item.key) ?? [],
    });
  }
  return sections;
}
export const sectionOf = (
  items: readonly FormItem[],
  key: string,
): FormItem | null =>
  items
    .slice(0, items.findIndex((i) => i.key === key) + 1)
    .findLast((i) => i.kind === 'SECTION') ?? null;

/** What the office wrote may be moved and taken out; what the paper holds is hidden and stays. */
export const isAdded = (item: FormItem): boolean => !item.onPaper;

function newKey(items: readonly FormItem[]): string {
  const used = items
    .filter((i) => i.key.startsWith('a'))
    .map((i) => Number(i.key.slice(1)));
  return `a${String(Math.max(0, ...used) + 1).padStart(3, '0')}`;
}

/** The last line that goes with this one: a table ends after its columns. */
const endOf = (items: readonly FormItem[], key: string): number =>
  items.findLastIndex((i) => i.key === key || i.groupKey === key);

export function addAfter(
  items: readonly FormItem[],
  after: string | null,
  kind: ItemKind,
  groupKey: string | null = null,
): { items: FormItem[]; added: FormItem } {
  const added: FormItem = {
    id: '',
    key: newKey(items),
    kind,
    label: '',
    hint: null,
    dataType: kind === 'FIELD' ? 'TEXT' : null,
    options: [],
    required: false,
    hidden: false,
    groupKey,
    grade: null,
    gradeFloor: null,
    meaning: null,
    doubt: null,
    doubtAnswered: false,
    onPaper: false,
    optionsOnPaper: false,
    hasPlace: false,
    places: [],
  };
  const at = after === null ? items.length : endOf(items, after) + 1;
  return { items: items.toSpliced(at, 0, added), added };
}

export const removeAdded = (
  items: readonly FormItem[],
  key: string,
): FormItem[] =>
  items.flatMap((i) => {
    if (i.key === key) return [];
    if (i.groupKey !== key) return [i];
    // A column of the paper outlives the table it was put in.
    return isAdded(i) ? [] : [{ ...i, groupKey: null, meaning: null }];
  });

/** One place up or down, past a whole table, and never out of its own one. */
export function move(
  items: readonly FormItem[],
  key: string,
  step: -1 | 1,
): FormItem[] {
  const start = items.findIndex((i) => i.key === key);
  if (start < 0) return [...items];
  const inBlock = (i: FormItem) => i.key === key || i.groupKey === key;
  const block = items.filter(inBlock);
  const rest = items.filter((i) => !inBlock(i));
  const peer = (i: FormItem) =>
    !inBlock(i) && i.groupKey === items[start].groupKey;
  const neighbour =
    step === -1
      ? items.slice(0, start).findLast(peer)
      : items.slice(start).find(peer);
  if (!neighbour) return [...items];
  const at =
    step === -1 ? rest.indexOf(neighbour) : endOf(rest, neighbour.key) + 1;
  return rest.toSpliced(at, 0, ...block);
}
export const canMove = (
  items: readonly FormItem[],
  key: string,
  step: -1 | 1,
): boolean => move(items, key, step).some((i, at) => i.key !== items[at].key);

/** What it is changes what may be said of it: a text has no grade, and only a field an answer. */
export function withKind(
  items: readonly FormItem[],
  key: string,
  kind: ItemKind,
): FormItem[] {
  return items.map((i) => {
    // The columns of what is no longer a table stand on their own.
    if (i.groupKey === key && kind !== 'GROUP')
      return { ...i, groupKey: null, meaning: null };
    if (i.key !== key) return i;
    const field = kind === 'FIELD';
    return {
      ...i,
      kind,
      dataType: field ? (i.dataType ?? 'TEXT') : null,
      options: field ? i.options : [],
      required: (field || kind === 'ATTACHMENT') && i.required,
      groupKey: field ? i.groupKey : null,
      meaning: field ? i.meaning : null,
      grade: isGraded(kind) ? i.grade : null,
    };
  });
}

/** What the system says of the words: taken whole for a line nobody graded, and never loosened otherwise. */
export function withProposedGrade(
  item: FormItem,
  proposed: { grade: FormGrade; floor: FormGrade | null },
): FormItem {
  const floors = [item.gradeFloor, proposed.floor].filter((f) => f !== null);
  const floor =
    floors.length === 0 ? null : GRADES[Math.max(...floors.map(rank))];
  const grade = item.grade ?? proposed.grade;
  return {
    ...item,
    gradeFloor: floor,
    grade: floor !== null && rank(grade) < rank(floor) ? floor : grade,
  };
}

export type Problem =
  | 'NO_NAME'
  | 'TOO_FEW_CHOICES'
  | 'NO_GRADE'
  | 'TABLE_WITHOUT_COLUMNS'
  | 'SAME_MEANING';

const choicesOf = (item: FormItem): number =>
  new Set(item.options.map((o) => o.trim()).filter((o) => o !== '')).size;
/** A picture has no words, and what the reader found no name for waits for one with its mark, or is hidden. */
const mayBeUnnamed = (item: FormItem): boolean =>
  item.kind === 'NOT_READ' ||
  (item.doubt !== null && (isOpenMark(item) || item.hidden));

/** What would be refused at the save, found beside the line itself. */
export function problemsOf(items: readonly FormItem[]): Map<string, Problem> {
  const meanings = new Set<string>();
  const problemOf = (item: FormItem): Problem | null => {
    if (item.label.trim() === '' && !mayBeUnnamed(item)) return 'NO_NAME';
    if (hasChoices(item.dataType) && choicesOf(item) < 2)
      return 'TOO_FEW_CHOICES';
    if (isGraded(item.kind) && item.grade === null) return 'NO_GRADE';
    if (
      item.kind === 'GROUP' &&
      isAdded(item) &&
      !items.some((i) => i.groupKey === item.key)
    )
      return 'TABLE_WITHOUT_COLUMNS';
    if (item.meaning === null || item.hidden) return null;
    if (meanings.has(item.meaning)) return 'SAME_MEANING';
    meanings.add(item.meaning);
    return null;
  };
  return new Map(
    items.flatMap((item) => {
      const problem = problemOf(item);
      return problem === null ? [] : [[item.key, problem] as const];
    }),
  );
}

export const sentItem = (item: FormItem): SentItem => ({
  key: item.key,
  kind: item.kind,
  label: item.label,
  hint: item.hint,
  dataType: item.dataType,
  options: item.options,
  required: item.required,
  hidden: item.hidden,
  groupKey: item.groupKey,
  grade: item.grade,
  meaning: item.meaning,
  doubtAnswered: item.doubtAnswered,
  ...(item.aboutHealth === undefined ? {} : { aboutHealth: item.aboutHealth }),
});

export interface WrittenForm {
  title: string;
  subtitle: string;
  items: readonly FormItem[];
}
const written = (form: WrittenForm) =>
  JSON.stringify([form.title, form.subtitle, form.items.map(sentItem)]);
export const sameForm = (a: WrittenForm, b: WrittenForm): boolean =>
  a === b || written(a) === written(b);

/** The line a press on the paper means: the one that stands there, or else the first one inside it. */
export function itemAt(
  items: readonly FormItem[],
  place: string,
): FormItem | null {
  const within = (inner: string, outer: string) =>
    inner === outer || inner.startsWith(`${outer}.`);
  let around: { item: FormItem; depth: number } | null = null;
  for (const item of items)
    for (const at of item.places)
      if (within(place, at) && at.length > (around?.depth ?? -1))
        around = { item, depth: at.length };
  return (
    around?.item ??
    items.find((i) => i.places.some((at) => within(at, place))) ??
    null
  );
}
