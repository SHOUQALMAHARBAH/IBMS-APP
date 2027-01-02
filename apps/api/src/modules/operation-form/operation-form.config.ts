import type { OfficeFormFieldType, OfficeFormItem } from '@ibms/db';

export const OPERATION_ANSWER_MAX_LENGTH = 2000;
export const YES = 'نعم';
export const NO = 'لا';

/** The two or three people a paper ends with: the system knows who they are and on which day. */
const PARTY =
  /^(vendor\.owner|officer|sharing\.requester|destruction\.(executorSigner|manager))\.(name|date)$/;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A box a person fills on the screen. The rest of the paper is filled by the system or by hand. */
export interface OperationFormBox {
  key: string;
  section: string | null;
  label: string;
  hint: string | null;
  dataType: OfficeFormFieldType;
  options: string[];
  required: boolean;
  meaning: string | null;
}

/** What the system writes on the paper, by what the field is. An empty one takes the answer away. */
export type KnownAnswers = Readonly<Record<string, string>>;

export const optionsOf = (
  item: Pick<OfficeFormItem, 'dataType' | 'options'>,
): string[] =>
  item.dataType === 'YES_NO' && item.options.length === 0
    ? [YES, NO]
    : item.options;

/** What is filled here: a field that stands alone, that is shown, and that the system does not know. */
export function boxesOf(
  items: readonly OfficeFormItem[],
  knownMeanings: ReadonlySet<string>,
): { boxes: OperationFormBox[]; byHand: string[] } {
  const boxes: OperationFormBox[] = [];
  const byHand: string[] = [];
  let section: string | null = null;
  for (const item of items) {
    if (item.kind === 'SECTION') section = item.label;
    if (item.hidden) continue;
    if (
      item.kind === 'ATTACHMENT' ||
      item.kind === 'GROUP' ||
      item.kind === 'NOT_READ'
    ) {
      byHand.push(item.label);
      continue;
    }
    if (item.kind !== 'FIELD' || item.groupKey !== null) continue;
    if (
      item.meaning !== null &&
      (PARTY.test(item.meaning) || knownMeanings.has(item.meaning))
    )
      continue;
    boxes.push({
      key: item.key,
      section,
      label: item.label,
      hint: item.hint,
      dataType: item.dataType ?? 'TEXT',
      options: optionsOf(item),
      required: item.required,
      meaning: item.meaning,
    });
  }
  return { boxes, byHand };
}

/**
 * What a box holds, as it is stored: a day as `2027-01-31`, several choices one per line in the order
 * of the paper, a tick as `true`. `null` is an answer this box does not take.
 */
export function storedValue(
  item: Pick<OfficeFormItem, 'dataType' | 'options'>,
  given: string,
): string | null {
  const text = given.trim();
  if (text === '') return '';
  if (text.length > OPERATION_ANSWER_MAX_LENGTH) return null;
  const options = optionsOf(item);
  switch (item.dataType) {
    case 'CHOICE':
    case 'YES_NO':
      return options.includes(text) ? text : null;
    case 'CHOICES': {
      const chosen = text.split('\n');
      return chosen.every((c) => options.includes(c))
        ? options.filter((o) => chosen.includes(o)).join('\n')
        : null;
    }
    case 'DATE':
      return DAY.test(text) && !Number.isNaN(Date.parse(text)) ? text : null;
    case 'NUMBER':
      return /^-?\d+(\.\d+)?$/.test(text) ? text : null;
    case 'TICK':
      return text === 'true' ? 'true' : '';
    default:
      return text;
  }
}
