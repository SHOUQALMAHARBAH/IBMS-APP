import { randomBytes } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import {
  NEEDS_ASSESSMENT_QUESTIONS,
  questionsFor,
  type CustomerKind,
  type NeedsAssessmentQuestion,
  type QuestionType,
} from './needs-assessment.config';

/**
 * THE OFFICE'S OWN QUESTIONNAIRE — owner decision 252 item 1.
 *
 * What one version of it holds, in the order it is asked. A question of the SYSTEM keeps its kind, its options and
 * what it opens: the office rewords it and moves it, and the words it did not change are the system's own. A
 * question of the OFFICE is whole here. ⛔ No answer to one derives a cover: the rules of
 * `needs-assessment.config.ts` name the system's questions alone.
 */
export const OFFICE_QUESTION_TYPES = [
  'boolean',
  'choice',
  'choices',
  'text',
  'number',
  'date',
  'money',
] as const satisfies readonly QuestionType[];

export interface StoredQuestion {
  id: string;
  source: 'SYSTEM' | 'OFFICE';
  /** The office's own words, or null where it kept the system's. */
  promptAr: string | null;
  prompt: string | null;
  /** From here down: a question of the office only. */
  type?: QuestionType;
  options?: { value: string; labelAr: string; label: string | null }[];
  optional?: boolean;
  /** Not asked any more. What was answered to it stays on the assessments that were asked it. */
  stopped?: boolean;
}

/** What the office sends. A new question has no id yet. */
export type QuestionInput = Partial<Omit<StoredQuestion, 'options'>> & {
  options?: readonly {
    value?: string;
    labelAr?: string;
    label?: string | null;
  }[];
};

export interface AskedQuestion extends NeedsAssessmentQuestion {
  source: 'SYSTEM' | 'OFFICE';
}

const OFFICE_ID = /^office_[0-9a-f]{12}$/;

/** The system's questions as they are written, before the office touched any. */
export function systemItems(kind: CustomerKind): StoredQuestion[] {
  return questionsFor(kind).map((q) => ({
    id: q.id,
    source: 'SYSTEM',
    promptAr: null,
    prompt: null,
  }));
}

/** A version written before the system gained a question: it is asked at the end until the office moves it. */
export function withNewSystemQuestions(
  kind: CustomerKind,
  items: readonly StoredQuestion[],
): StoredQuestion[] | null {
  const known = new Set(items.map((i) => i.id));
  const added = systemItems(kind).filter((i) => !known.has(i.id));
  return added.length === 0 ? null : [...items, ...added];
}

/** The questions of one version, in its order and its words. */
export function questionsOf(
  kind: CustomerKind,
  items: readonly StoredQuestion[],
  { withStopped = false }: { withStopped?: boolean } = {},
): AskedQuestion[] {
  return items.flatMap((item): AskedQuestion[] => {
    if (item.stopped && !withStopped) return [];
    if (item.source === 'OFFICE') {
      return [
        {
          id: item.id,
          source: 'OFFICE',
          appliesTo: [kind],
          promptAr: item.promptAr!,
          prompt: item.prompt ?? item.promptAr!,
          type: item.type!,
          options: item.options?.map((o) => ({
            value: o.value,
            labelAr: o.labelAr,
            label: o.label ?? o.labelAr,
          })),
          optional: item.optional,
        },
      ];
    }
    const own = NEEDS_ASSESSMENT_QUESTIONS.find((q) => q.id === item.id);
    return own
      ? [
          {
            ...own,
            source: 'SYSTEM',
            promptAr: item.promptAr ?? own.promptAr,
            prompt: item.prompt ?? own.prompt,
          },
        ]
      : [];
  });
}

const words = (value: string | null | undefined) => value?.trim() || null;

/**
 * What the office sent, as a version is stored: every question of the system once, each box that belongs to a
 * question beside it, and each question that opens another before the one it opens.
 */
export function itemsToStore(
  kind: CustomerKind,
  sent: readonly QuestionInput[],
): StoredQuestion[] {
  const system = new Map(questionsFor(kind).map((q) => [q.id, q]));
  const seen = new Set<string>();
  const items = sent.map((input): StoredQuestion => {
    const own = input.source === 'SYSTEM' ? system.get(input.id ?? '') : null;
    if (input.source === 'SYSTEM' ? !own : input.id && !isOfficeId(input.id)) {
      throw broken('the list names a question that does not exist');
    }
    const id = input.id ?? `office_${randomBytes(6).toString('hex')}`;
    if (seen.has(id)) throw broken(`question ${id} is there twice`);
    seen.add(id);
    const promptAr = words(input.promptAr);
    const prompt = words(input.prompt);
    if (own) {
      return {
        id,
        source: 'SYSTEM',
        promptAr: promptAr === own.promptAr ? null : promptAr,
        prompt: prompt === own.prompt ? null : prompt,
      };
    }
    if (!promptAr || !input.type) throw broken('a question has no words');
    return {
      id,
      source: 'OFFICE',
      promptAr,
      prompt,
      type: input.type,
      ...(input.type === 'choice' || input.type === 'choices'
        ? { options: optionsToStore(input.options ?? []) }
        : {}),
      optional: input.optional === true,
      ...(input.stopped ? { stopped: true } : {}),
    };
  });
  for (const id of system.keys()) {
    if (!seen.has(id)) {
      throw new BadRequestException(
        refusal(
          'SYSTEM_QUESTION_CANNOT_BE_REMOVED',
          `The system's question ${id} is missing: the recommended cover is derived from it.`,
        ),
      );
    }
  }
  const byId = new Map(items.map((i) => [i.id, i]));
  const ordered = items.flatMap((item) =>
    system.get(item.id)?.partOf
      ? []
      : [
          item,
          ...[...system.values()]
            .filter((q) => q.partOf === item.id)
            .map((q) => byId.get(q.id)!),
        ],
  );
  const place = new Map(ordered.map((i, at) => [i.id, at]));
  for (const q of system.values()) {
    if (q.showWhen && place.get(q.showWhen.questionId)! > place.get(q.id)!) {
      throw new BadRequestException(
        refusal(
          'QUESTION_COMES_BEFORE_WHAT_OPENS_IT',
          `Question ${q.id} is asked only after ${q.showWhen.questionId}.`,
        ),
      );
    }
  }
  return ordered;
}

const isOfficeId = (id: string) => OFFICE_ID.test(id);
const broken = (why: string) =>
  new BadRequestException(refusal('QUESTIONNAIRE_NOT_READABLE', why));

function optionsToStore(sent: NonNullable<QuestionInput['options']>) {
  const options = sent
    .map((o) => ({
      value: o.value ?? `o${randomBytes(4).toString('hex')}`,
      labelAr: words(o.labelAr) ?? '',
      label: words(o.label),
    }))
    .filter((o) => o.labelAr !== '');
  const names = new Set(options.map((o) => o.labelAr));
  const values = new Set(options.map((o) => o.value));
  if (
    options.length < 2 ||
    names.size < options.length ||
    values.size < options.length
  ) {
    throw new BadRequestException(
      refusal(
        'QUESTION_NEEDS_TWO_DIFFERENT_OPTIONS',
        'A question with options has two of them at least, and no two alike.',
      ),
    );
  }
  return options;
}
