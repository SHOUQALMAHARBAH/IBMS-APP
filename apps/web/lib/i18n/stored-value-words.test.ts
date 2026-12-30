import { describe, expect, it } from 'vitest';

import { ENDORSEMENT_CHANGE_TYPE_OPTIONS } from '../endorsement/endorsement-api';
import { endorsementChangeTypeWord } from './stored-value-words';

describe('what an endorsement changed is a word, never the stored code', () => {
  it('every change that is chosen, and the cancellation that never is', () => {
    for (const code of [...ENDORSEMENT_CHANGE_TYPE_OPTIONS, 'cancellation']) {
      expect(endorsementChangeTypeWord(code, 'AR')).toMatch(
        /^[\u0600-\u06FF\s]+$/u,
      );
    }
    expect(endorsementChangeTypeWord('cancellation', 'AR')).toBe('إلغاء');
  });
});
