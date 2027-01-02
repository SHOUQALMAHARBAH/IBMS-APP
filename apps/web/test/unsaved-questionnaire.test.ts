import { describe, expect, it } from 'vitest';
import type { EditableQuestion } from '../lib/needs-assessment/questionnaire-api';
import {
  dropUnsaved,
  keepUnsaved,
  takeUnsaved,
} from '../lib/needs-assessment/unsaved-questionnaire';

const questions = [{ id: 'q-1' } as EditableQuestion];

describe('what was changed in the questionnaire and not saved', () => {
  it('comes back to whoever changed it, and to nobody who signs in after him', () => {
    keepUnsaved('INDIVIDUAL', { userId: 'u-1', basedOn: 3, questions });
    expect(takeUnsaved('INDIVIDUAL', { userId: 'u-1', current: 3 })).toEqual({
      questions,
      newerVersion: false,
    });
    expect(takeUnsaved('CORPORATE', { userId: 'u-1', current: 3 })).toEqual({
      questions: null,
      newerVersion: false,
    });
    expect(takeUnsaved('INDIVIDUAL', { userId: 'u-2', current: 3 })).toEqual({
      questions: null,
      newerVersion: false,
    });
  });

  it('a colleague’s newer version drops it, and he is told', () => {
    keepUnsaved('INDIVIDUAL', { userId: 'u-1', basedOn: 3, questions });
    expect(takeUnsaved('INDIVIDUAL', { userId: 'u-1', current: 4 })).toEqual({
      questions: null,
      newerVersion: true,
    });
    dropUnsaved('INDIVIDUAL');
  });
});
