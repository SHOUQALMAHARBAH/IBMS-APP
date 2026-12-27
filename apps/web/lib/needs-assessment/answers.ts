import type { TranslationKey } from '../i18n/translations';
import { formatDate, formatMoney } from '../i18n/format';
import type {
  NeedsAssessmentQuestion,
  QuestionnaireAnswer,
  QuestionnaireAnswers,
} from './needs-assessment-api';

/** Is this question asked, given the answers so far? The api applies the same rule on saving. */
export function isAsked(
  question: NeedsAssessmentQuestion,
  answers: QuestionnaireAnswers,
): boolean {
  if (!question.showWhen) return true;
  const given = answers[question.showWhen.questionId];
  return Array.isArray(given)
    ? given.includes(String(question.showWhen.answer))
    : given === question.showWhen.answer;
}

export function isBlank(value: QuestionnaireAnswer | undefined): boolean {
  return (
    value === undefined ||
    (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** What is sent: the questions that are asked and answered, and nothing left from a hidden one. */
export function answersToSend(
  questions: readonly NeedsAssessmentQuestion[],
  answers: QuestionnaireAnswers,
): QuestionnaireAnswers {
  const out: QuestionnaireAnswers = {};
  for (const q of questions) {
    const value = answers[q.id];
    if (isAsked(q, answers) && value !== undefined && !isBlank(value))
      out[q.id] = value;
  }
  return out;
}

/** One stored answer as a reader reads it. */
export function answerInWords(
  question: NeedsAssessmentQuestion,
  value: QuestionnaireAnswer | undefined,
  language: 'AR' | 'EN',
  t: (key: TranslationKey) => string,
): string {
  if (value === undefined || isBlank(value)) return t('m3NotAnswered');
  if (typeof value === 'boolean') return t(value ? 'commonYes' : 'commonNo');
  const label = (chosen: string): string => {
    const option = question.options?.find((o) => o.value === chosen);
    if (!option) return chosen;
    return language === 'AR' ? option.labelAr : option.label;
  };
  if (Array.isArray(value))
    return value.map(label).join(language === 'AR' ? '، ' : ', ');
  if (typeof value === 'number') return String(value);
  if (question.type === 'date') return formatDate(value, language);
  if (question.type === 'money') return formatMoney(value, language);
  return label(value);
}
