import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import {
  deriveRecommendedCoverageLines,
  parseQuestionnaireAnswers,
  questionsFor,
  questionsOfItsDay,
} from './needs-assessment.config';
import {
  itemsToStore,
  questionsOf,
  systemItems,
  withNewSystemQuestions,
  type QuestionInput,
} from './questionnaire.config';

/** Owner decision 252 item 1 — what an office may do to its questionnaire, and what it may not. */
const mine = (over: QuestionInput = {}): QuestionInput => ({
  source: 'OFFICE',
  promptAr: 'كيف وصلت إلى مكتبنا؟',
  type: 'text',
  ...over,
});
const codeOf = (act: () => unknown): string | undefined => {
  try {
    act();
  } catch (err) {
    return ((err as BadRequestException).getResponse() as { code?: string })
      .code;
  }
  return undefined;
};

describe("the office's questionnaire", () => {
  it('until the office touches it, it is the system’s, word for word and in its order', () => {
    for (const kind of ['INDIVIDUAL', 'CORPORATE'] as const) {
      expect(questionsOf(kind, systemItems(kind))).toEqual(
        questionsFor(kind).map((q) => ({ ...q, source: 'SYSTEM' })),
      );
    }
  });

  it('asks an office question where the office put it, and no answer to it suggests a cover', () => {
    const items = itemsToStore('CORPORATE', [
      mine({ type: 'boolean', promptAr: 'هل لديه فروع في العقبة؟' }),
      ...systemItems('CORPORATE'),
    ]);
    const questions = questionsOf('CORPORATE', items);
    expect(questions[0]).toMatchObject({
      source: 'OFFICE',
      promptAr: 'هل لديه فروع في العقبة؟',
      prompt: 'هل لديه فروع في العقبة؟',
    });
    const answers = Object.fromEntries(
      questions.map((q) => [q.id, q.type === 'number' ? 0 : false]),
    );
    answers[questions[0].id] = true;
    const parsed = parseQuestionnaireAnswers(answers, questions);
    expect(parsed[questions[0].id]).toBe(true);
    expect(deriveRecommendedCoverageLines(parsed)).toEqual([]);
  });

  it('rewords a question of the system and keeps what it means; its own words again are no change', () => {
    const own = questionsFor('CORPORATE')[0];
    const [first, ...rest] = systemItems('CORPORATE');
    const items = itemsToStore('CORPORATE', [
      { ...first, promptAr: 'هل للشركة محلّ تملكه أو تستأجره؟' },
      ...rest.map((i) => ({
        ...i,
        promptAr: questionsFor('CORPORATE').find((q) => q.id === i.id)!
          .promptAr,
      })),
    ]);
    expect(items[0].promptAr).toBe('هل للشركة محلّ تملكه أو تستأجره؟');
    expect(items.slice(1).every((i) => i.promptAr === null)).toBe(true);
    expect(questionsOf('CORPORATE', items)[0]).toMatchObject({
      id: own.id,
      type: own.type,
      prompt: own.prompt,
    });
  });

  it('⛔ never loses a question of the system, and takes none it does not know', () => {
    const [, ...rest] = systemItems('CORPORATE');
    expect(codeOf(() => itemsToStore('CORPORATE', rest))).toBe(
      'SYSTEM_QUESTION_CANNOT_BE_REMOVED',
    );
    for (const wrong of [
      { ...mine(), id: 'notOurs' },
      { ...mine(), source: 'SYSTEM' as const, id: 'wantsToInsure' },
      mine({ promptAr: '  ' }),
    ]) {
      expect(
        codeOf(() =>
          itemsToStore('CORPORATE', [...systemItems('CORPORATE'), wrong]),
        ),
      ).toBe('QUESTIONNAIRE_NOT_READABLE');
    }
  });

  it('keeps a box beside the question it belongs to, and a question below the one that opens it', () => {
    const items = systemItems('INDIVIDUAL');
    const moved = [
      items.find((i) => i.id === 'hasCurrentInsurance')!,
      ...items.filter((i) => i.id !== 'hasCurrentInsurance'),
    ];
    expect(
      itemsToStore('INDIVIDUAL', moved)
        .slice(0, 3)
        .map((i) => i.id),
    ).toEqual([
      'hasCurrentInsurance',
      'currentInsurerName',
      'currentInsuranceEndsOn',
    ]);
    const wrong = [
      items.find((i) => i.id === 'vehicleTypeAndYear')!,
      ...items.filter((i) => i.id !== 'vehicleTypeAndYear'),
    ];
    expect(codeOf(() => itemsToStore('INDIVIDUAL', wrong))).toBe(
      'QUESTION_COMES_BEFORE_WHAT_OPENS_IT',
    );
  });

  it('a question with options has two of them, and no two alike', () => {
    const withOptions = (...labels: string[]) =>
      itemsToStore('CORPORATE', [
        ...systemItems('CORPORATE'),
        mine({
          type: 'choice',
          options: labels.map((labelAr) => ({ labelAr })),
        }),
      ]);
    expect(codeOf(() => withOptions('إعلان'))).toBe(
      'QUESTION_NEEDS_TWO_DIFFERENT_OPTIONS',
    );
    expect(codeOf(() => withOptions('إعلان', ' إعلان '))).toBe(
      'QUESTION_NEEDS_TWO_DIFFERENT_OPTIONS',
    );
    expect(withOptions('إعلان', 'صديق').at(-1)!.options).toHaveLength(2);
  });

  it('a stopped question is not asked, and stays to be asked again', () => {
    const items = itemsToStore('CORPORATE', [
      ...systemItems('CORPORATE'),
      mine({ stopped: true }),
    ]);
    const asked = questionsFor('CORPORATE').length;
    expect(questionsOf('CORPORATE', items)).toHaveLength(asked);
    expect(questionsOf('CORPORATE', items, { withStopped: true })).toHaveLength(
      asked + 1,
    );
  });

  it('a question the system gains later is asked at the end of a version that lacks it', () => {
    const before = systemItems('INDIVIDUAL').filter(
      (i) => i.id !== 'wantsRegularIncome',
    );
    expect(withNewSystemQuestions('INDIVIDUAL', before)?.at(-1)?.id).toBe(
      'wantsRegularIncome',
    );
    expect(
      withNewSystemQuestions('INDIVIDUAL', systemItems('INDIVIDUAL')),
    ).toBeNull();
  });
});

describe('a regular income later in life (owner decision 252 item 10)', () => {
  it('leads to an annuity, and an assessment from before it is read without it', () => {
    expect(
      deriveRecommendedCoverageLines({ wantsRegularIncome: true }),
    ).toEqual(['Pension / Annuity']);
    expect(
      deriveRecommendedCoverageLines({ wantsRegularIncome: false }),
    ).toEqual([]);
    const ids = questionsOfItsDay('INDIVIDUAL').map((q) => q.id);
    expect(ids).not.toContain('wantsRegularIncome');
    expect(ids).toHaveLength(questionsFor('INDIVIDUAL').length - 1);
  });
});
