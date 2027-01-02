import { defaultForms } from './default-forms.config';
import {
  isLooser,
  namesHealthOrLife,
  proposeGrade,
} from './field-grade.config';
import type { ItemEdit, KeptItem } from './form-items';
import { sameWords } from './meaning.config';

/**
 * A question whose words say nothing the system knows is an ordinary one on a motor form, and may be about his
 * health on a medical or a life one: there it waits for a person, and is not graded in silence.
 */
export const HEALTH_QUESTION = 'HEALTH_QUESTION';

interface Line {
  nameAr: string;
  category: string;
}
export const isHealthOrLife = (line: Line | null): boolean =>
  line !== null && (line.category === 'LIFE' || namesHealthOrLife(line.nameAr));

/** What the owner's own applications ask was graded by a person already. */
let owners: ReadonlySet<string> | null = null;
const ownersAsk = (label: string): boolean =>
  (owners ??= new Set(
    defaultForms()
      .filter((f) => f.purpose === 'APPLICATION')
      .flatMap((f) => f.items)
      .filter((i) => i.kind === 'FIELD')
      .map((i) => sameWords(i.label)),
  )).has(sameWords(label));

const unknown = (item: KeptItem, section: string | null): boolean =>
  item.kind === 'FIELD' &&
  !item.hidden &&
  item.label !== '' &&
  item.grade !== null &&
  isLooser(item.grade, 'CONFIDENTIAL') &&
  item.meaning === null &&
  !ownersAsk(item.label) &&
  proposeGrade({ ...item, section }).grade === 'INTERNAL';

const TOP = 'HIGHLY_CONFIDENTIAL';

/**
 * «Yes, it is about health» is kept as the least its grade may be (`gradeFloor`): it goes with the question
 * into every later version. ⛔ Nothing releases it but other words, and then the question is asked again.
 */
export const isSaidAboutHealth = (item: KeptItem): boolean =>
  item.doubt === HEALTH_QUESTION &&
  item.gradeFloor === TOP &&
  // After a rewording the system itself may know the words, and then its own floor stays.
  proposeGrade({ ...item, kind: 'FIELD', section: null }).floor !== TOP;

/** Whether this save answers the question with a yes. Where the answer came with no word, its grade tells. */
export const saysAboutHealth = (
  old: KeptItem | null,
  edit: Pick<ItemEdit, 'doubtAnswered' | 'aboutHealth' | 'grade'>,
): boolean =>
  old?.doubt === HEALTH_QUESTION &&
  old.doubtAnsweredAt === null &&
  edit.doubtAnswered === true &&
  (edit.aboutHealth ?? edit.grade === TOP);

/** What was said of a question holds for the same words wherever they stand, in another file too. */
export const saidByWords = (
  items: readonly KeptItem[],
): ReadonlyMap<string, KeptItem> =>
  new Map(items.filter(isSaidAboutHealth).map((i) => [sameWords(i.label), i]));

export function withWhatWasSaid(
  items: KeptItem[],
  before: readonly KeptItem[],
): KeptItem[] {
  const said = saidByWords(before);
  return items.map((item) => {
    const old = said.get(sameWords(item.label));
    if (item.kind !== 'FIELD' || old === undefined) return item;
    const graded: KeptItem = { ...item, grade: TOP, gradeFloor: TOP };
    // The reader's own mark on the new file still waits for its answer.
    return item.doubt !== null
      ? graded
      : {
          ...graded,
          doubt: old.doubt,
          doubtAnsweredAt: old.doubtAnsweredAt,
          doubtAnsweredByUserId: old.doubtAnsweredByUserId,
        };
  });
}

const isAsked = (item: KeptItem): boolean =>
  item.doubt === HEALTH_QUESTION && item.doubtAnsweredAt !== null;

function eachUnknown(items: readonly KeptItem[]): ReadonlySet<string> {
  const found = new Set<string>();
  let section: string | null = null;
  for (const item of items) {
    if (item.kind === 'SECTION') section = item.label;
    else if (unknown(item, section)) found.add(item.key);
  }
  return found;
}

/** How many of its questions nobody was asked about yet. */
export const healthQuestionsLeft = (items: readonly KeptItem[]): number => {
  const open = eachUnknown(items);
  return items.filter((i) => open.has(i.key) && !isAsked(i)).length;
};

export function withHealthMarks(
  items: KeptItem[],
  before: readonly KeptItem[] = [],
): KeptItem[] {
  const open = eachUnknown(items);
  const was = new Map(before.map((i) => [i.key, i.label]));
  return items.map((item) => {
    // Another mark of the reader is answered first; an answer holds for the words it was given about.
    const waits = item.doubt !== null && item.doubtAnsweredAt === null;
    const stands =
      isAsked(item) && (was.get(item.key) ?? item.label) === item.label;
    return !open.has(item.key) || waits || stands
      ? item
      : {
          ...item,
          doubt: HEALTH_QUESTION,
          doubtAnsweredAt: null,
          doubtAnsweredByUserId: null,
        };
  });
}

/** Whether a form asks about health: by its name, by a section of it, or because it was asked before. */
export const asksAboutHealth = (
  names: readonly (string | null)[],
  items: readonly KeptItem[],
): boolean =>
  names.some((n) => n !== null && namesHealthOrLife(n)) ||
  items.some(
    (i) =>
      i.doubt === HEALTH_QUESTION ||
      (i.kind === 'SECTION' && namesHealthOrLife(i.label)),
  );
