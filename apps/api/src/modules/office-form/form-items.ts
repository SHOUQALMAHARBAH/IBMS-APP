import { UnprocessableEntityException } from '@nestjs/common';
import type {
  DataClassification,
  OfficeFormFieldType,
  OfficeFormItem,
  OfficeFormItemKind,
  OfficeFormPurpose,
} from '@ibms/db';
import {
  refusal,
  type DomainRefusalBody,
} from '../../common/domain-refusal-codes';
import type { PaperAnchor } from '../insurer/word-form/word-paper-reader';
import { isLooser, proposeGrade, stricter } from './field-grade.config';
import {
  isSaidAboutHealth,
  saidByWords,
  saysAboutHealth,
} from './health-marks';
import { knownMeanings, sameWords, TABLE_MEANING } from './meaning.config';

/** One thing of a form as the review screen sends it back. */
export interface ItemEdit {
  key: string;
  kind: OfficeFormItemKind;
  label: string;
  hint?: string | null;
  dataType?: OfficeFormFieldType | null;
  options?: string[];
  required?: boolean;
  hidden?: boolean;
  groupKey?: string | null;
  grade?: DataClassification | null;
  meaning?: string | null;
  /** «Yes, this is right»: the mark the reader left is answered. */
  doubtAnswered?: boolean;
  /** What was answered, where the mark asked whether the question is about somebody's health. */
  aboutHealth?: boolean;
}

export type KeptItem = Pick<
  OfficeFormItem,
  | 'key'
  | 'kind'
  | 'label'
  | 'hint'
  | 'dataType'
  | 'options'
  | 'required'
  | 'hidden'
  | 'groupKey'
  | 'grade'
  | 'gradeFloor'
  | 'meaning'
  | 'doubt'
  | 'doubtAnsweredAt'
  | 'doubtAnsweredByUserId'
> & { position: number; anchor: PaperAnchor | null };

export const ANSWERED_KINDS: readonly OfficeFormItemKind[] = [
  'FIELD',
  'ATTACHMENT',
  'SIGNATURE',
];
const WITH_OPTIONS: readonly (OfficeFormFieldType | null)[] = [
  'CHOICE',
  'CHOICES',
];

const refused = (body: DomainRefusalBody) =>
  new UnprocessableEntityException(body);

/** What is written on a place of the paper, whatever the office calls it. */
export const hasPlace = (anchor: PaperAnchor | null): boolean =>
  anchor !== null &&
  (anchor.cell !== undefined ||
    anchor.blank !== undefined ||
    anchor.boxes !== undefined ||
    anchor.column !== undefined);

/**
 * The form as the office left it on the review. Nothing read from the paper may be missing from it:
 * what is not wanted is hidden, so that nothing is dropped in silence.
 */
export function editedItems(
  purpose: OfficeFormPurpose,
  held: readonly KeptItem[],
  edits: readonly ItemEdit[],
  by: { userId: string; at: Date },
  /** The version in use: what was said of its questions holds on the one being written. */
  inUse: readonly KeptItem[] = [],
): KeptItem[] {
  const before = new Map(held.map((i) => [i.key, i]));
  const sent = new Set(edits.map((e) => e.key));
  if (sent.size !== edits.length)
    throw refused(refusal('OFFICE_FORM_ITEM_TWICE', 'One item is sent twice.'));
  for (const item of held) {
    if (item.anchor !== null && !sent.has(item.key))
      throw refused(
        refusal(
          'OFFICE_FORM_ITEM_DROPPED',
          `"${item.label}" is on the paper and not in the form: hide it instead.`,
          { الخانة: item.label },
        ),
      );
  }
  const meanings = knownMeanings(purpose);
  const groups = new Set(
    edits.filter((e) => e.kind === 'GROUP').map((e) => e.key),
  );
  const used = new Map<string, string>();
  const said = saidByWords([...inUse, ...held]);
  let section: string | null = null;
  return edits.map((edit, position) => {
    const old = before.get(edit.key) ?? null;
    const label = edit.label.trim();
    // What the reader found no name for waits for one until its mark is answered; a picture or a hidden box never gets one.
    const waits =
      old?.label === '' &&
      old.doubt !== null &&
      (edit.kind === 'NOT_READ' ||
        edit.hidden === true ||
        edit.doubtAnswered !== true);
    if (label === '' && !waits)
      throw refused(
        refusal('OFFICE_FORM_ITEM_HAS_NO_NAME', 'An item has no words.', {
          الترتيب: position + 1,
        }),
      );
    if (edit.kind === 'SECTION') section = label;
    const isField = edit.kind === 'FIELD';
    const dataType = isField ? (edit.dataType ?? 'TEXT') : null;
    const boxes = old?.anchor?.boxes !== undefined;
    const options = !isField
      ? []
      : boxes && old !== null && old.options.length > 0
        ? old.options
        : dataType === 'YES_NO'
          ? ['نعم', 'لا']
          : WITH_OPTIONS.includes(dataType)
            ? [...new Set((edit.options ?? []).map((o) => o.trim()))].filter(
                (o) => o !== '',
              )
            : [];
    if (WITH_OPTIONS.includes(dataType) && options.length < 2)
      throw refused(
        refusal(
          'OFFICE_FORM_CHOICE_NEEDS_OPTIONS',
          `"${label}" is a choice and has fewer than two.`,
          { الخانة: label },
        ),
      );
    const groupKey = isField ? (edit.groupKey ?? null) : null;
    if (groupKey !== null && !groups.has(groupKey))
      throw refused(
        refusal(
          'OFFICE_FORM_COLUMN_HAS_NO_TABLE',
          `"${label}" is a column of a table that is not in the form.`,
          { الخانة: label },
        ),
      );
    const meaning = isField ? (edit.meaning ?? null) : null;
    if (meaning !== null) {
      if (
        !meanings.has(meaning) ||
        TABLE_MEANING.test(meaning) !== (groupKey !== null)
      )
        throw refused(
          refusal(
            'OFFICE_FORM_MEANING_UNKNOWN',
            `"${meaning}" is not something "${label}" can be filled from.`,
            { الخانة: label },
          ),
        );
      const other = used.get(meaning);
      if (other !== undefined && !edit.hidden)
        throw refused(
          refusal(
            'OFFICE_FORM_MEANING_TWICE',
            `"${label}" and "${other}" are filled from the same thing.`,
            { الخانة: label, الأخرى: other },
          ),
        );
      if (!edit.hidden) used.set(meaning, label);
    }
    const graded = ANSWERED_KINDS.includes(edit.kind);
    let grade: DataClassification | null = null;
    const isYes = saysAboutHealth(old, edit);
    const wasSaid = old !== null && isSaidAboutHealth(old);
    // Taken out and written again in the same words, it is the same question.
    const about =
      old !== null && old.label === label
        ? wasSaid
          ? old
          : null
        : (said.get(sameWords(label)) ?? null);
    const isReasked = wasSaid && !isYes && about === null;
    let floor: DataClassification | null =
      about !== null || isYes ? 'HIGHLY_CONFIDENTIAL' : null;
    if (graded) {
      const proposed = proposeGrade({
        label,
        hint: edit.hint ?? old?.hint,
        section,
        kind: edit.kind,
        dataType,
      });
      for (const least of [
        isReasked ? null : (old?.gradeFloor ?? null),
        proposed.floor,
      ])
        floor = floor && least ? stricter(floor, least) : (floor ?? least);
      grade = edit.grade ?? null;
      if (grade === null)
        throw refused(
          refusal(
            'OFFICE_FORM_FIELD_HAS_NO_GRADE',
            `"${label}" has no confidentiality grade.`,
            { الخانة: label },
          ),
        );
      if (floor !== null && isLooser(grade, floor))
        throw refused(
          refusal(
            'OFFICE_FORM_GRADE_TOO_LOOSE',
            `"${label}" is graded below what the system allows for it.`,
            { الخانة: label },
          ),
        );
    }
    const from = old?.doubt ? old : (about ?? old);
    const doubt = from?.doubt ?? null;
    const answered =
      doubt !== null &&
      !isReasked &&
      (from !== old || edit.doubtAnswered === true);
    return {
      key: edit.key,
      position,
      kind: edit.kind,
      label,
      hint: edit.hint?.trim() || null,
      dataType,
      options,
      required:
        (edit.required ?? false) && (isField || edit.kind === 'ATTACHMENT'),
      hidden: edit.hidden ?? false,
      groupKey,
      grade,
      gradeFloor: floor,
      meaning,
      doubt,
      doubtAnsweredByUserId: answered
        ? (from?.doubtAnsweredByUserId ?? by.userId)
        : null,
      doubtAnsweredAt: answered ? (from?.doubtAnsweredAt ?? by.at) : null,
      anchor: old?.anchor ?? null,
    };
  });
}
