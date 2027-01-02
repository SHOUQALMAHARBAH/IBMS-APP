import { describe, expect, it } from 'vitest';
import { movedQuestion, type EditableQuestion } from './questionnaire-api';

const q = (id: string, over: Partial<EditableQuestion> = {}) =>
  ({
    id,
    source: 'SYSTEM',
    prompt: id,
    promptAr: id,
    type: 'boolean',
    stopped: false,
    ...over,
  }) as EditableQuestion;
const ids = (list: EditableQuestion[] | null) => list?.map((x) => x.id);

describe('moving a question of the questionnaire', () => {
  const wants = q('wants');
  const vehicle = q('vehicle', {
    showWhen: { questionId: 'wants', answer: 'vehicle' },
  });
  const current = q('current');
  const company = q('company', { partOf: 'current' });
  const stopped = q('office_1', { source: 'OFFICE', stopped: true });
  const list = [wants, vehicle, current, company, stopped];

  it('takes its follow-up boxes with it, and leaves the stopped ones at the end', () => {
    expect(ids(movedQuestion(list, current, -1))).toEqual([
      'wants',
      'current',
      'company',
      'vehicle',
      'office_1',
    ]);
  });
  it('has no place past either end, nor above the question that opens it', () => {
    expect(movedQuestion(list, wants, -1)).toBeNull();
    expect(movedQuestion(list, current, 1)).toBeNull();
    expect(movedQuestion(list, vehicle, -1)).toBeNull();
    expect(movedQuestion(list, wants, 1)).toBeNull();
  });
});
