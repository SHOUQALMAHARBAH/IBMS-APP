import { apiGet, apiPost } from '../auth/api-client';
import type {
  NeedsAssessmentQuestion,
  QuestionType,
} from './needs-assessment-api';

/** Owner decision 252 item 1 — the office's own questionnaire. */
export type QuestionnaireKind = 'INDIVIDUAL' | 'CORPORATE';

export interface EditableQuestion extends Omit<NeedsAssessmentQuestion, 'id'> {
  /** Null on a question the office has just written and not saved. */
  id: string | null;
  source: 'SYSTEM' | 'OFFICE';
  stopped: boolean;
  systemPromptAr: string | null;
  systemPrompt: string | null;
}

export interface QuestionnaireVersion {
  id: string;
  number: number;
  publishedAt: string;
  publishedByName: string | null;
  bySystem: boolean;
  assessments: number;
}

export interface OfficeQuestionnaire {
  kind: QuestionnaireKind;
  current: QuestionnaireVersion;
  questions: EditableQuestion[];
  versions: QuestionnaireVersion[];
}

export const readQuestionnaire = (
  kind: QuestionnaireKind,
): Promise<OfficeQuestionnaire> => apiGet(`/needs-questionnaires/${kind}`);

export const readQuestionnaireVersion = (
  id: string,
): Promise<{ number: number; questions: NeedsAssessmentQuestion[] }> =>
  apiGet(`/needs-questionnaires/versions/${id}`);

export function publishQuestionnaire(
  kind: QuestionnaireKind,
  basedOn: number,
  questions: readonly EditableQuestion[],
): Promise<OfficeQuestionnaire> {
  return apiPost(`/needs-questionnaires/${kind}/versions`, {
    basedOn,
    questions: questions.map((q) => ({
      ...(q.id ? { id: q.id } : {}),
      source: q.source,
      promptAr: q.promptAr,
      prompt: q.prompt,
      ...(q.source === 'OFFICE'
        ? {
            type: q.type,
            options: q.options,
            optional: q.optional ?? false,
            stopped: q.stopped,
          }
        : {}),
    })),
  });
}

export const QUESTION_TYPES: readonly QuestionType[] = [
  'boolean',
  'choice',
  'choices',
  'text',
  'number',
  'date',
  'money',
];

/** Follow-up boxes move with their question, so a place in the list is a place among the main questions. */
export const mainQuestions = (questions: readonly EditableQuestion[]) =>
  questions.filter((q) => !q.partOf && !q.stopped);

/**
 * The list with one main question moved a place up or down, or null where it has no such place: at the end of the
 * list, or above the question whose answer opens it.
 */
export function movedQuestion(
  questions: readonly EditableQuestion[],
  question: EditableQuestion,
  by: -1 | 1,
): EditableQuestion[] | null {
  const main = mainQuestions(questions);
  const at = main.indexOf(question);
  const other = main[at + by];
  if (at < 0 || !other) return null;
  const [above, below] = by === 1 ? [other, question] : [question, other];
  if (above.showWhen && above.showWhen.questionId === below.id) return null;
  const order = main.map((q) =>
    q === question ? other : q === other ? question : q,
  );
  return [
    ...order.flatMap((q) => [
      q,
      ...questions.filter((f) => f.partOf && f.partOf === q.id),
    ]),
    ...questions.filter((q) => q.stopped),
  ];
}
