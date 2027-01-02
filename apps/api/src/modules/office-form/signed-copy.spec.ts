import { describe, expect, it } from 'vitest';
import { gradeOfSignedCopy, mayHoldTopGrade } from './signed-copy';

describe('what the signed copy of a form may say', () => {
  const box = (
    grade: 'INTERNAL' | 'HIGHLY_CONFIDENTIAL',
    over: {
      kind?: 'FIELD' | 'SIGNATURE' | 'ATTACHMENT';
      hidden?: boolean;
    } = {},
  ) => ({ kind: 'FIELD' as const, hidden: false, grade, ...over });
  const form = (...items: ReturnType<typeof box>[]) => ({
    paperOnly: false,
    items,
  });

  it('a form kept as a paper names no boxes, and is taken at the strictest', () => {
    expect(mayHoldTopGrade({ paperOnly: true, items: [] })).toBe(true);
  });

  it('a health box left empty here may be filled by hand on the print', () => {
    const health = form(box('INTERNAL'), box('HIGHLY_CONFIDENTIAL'));
    expect(mayHoldTopGrade(health, [])).toBe(true);
    expect(gradeOfSignedCopy(health)).toBe('HIGHLY_CONFIDENTIAL');
    expect(gradeOfSignedCopy(form(box('INTERNAL')))).toBe('CONFIDENTIAL');
  });

  it('an answer of the top grade is enough, whatever its box says now', () => {
    expect(
      mayHoldTopGrade(form(box('INTERNAL')), [
        { grade: 'HIGHLY_CONFIDENTIAL' },
      ]),
    ).toBe(true);
  });

  it('a hidden box is not on the paper, and neither is a paper asked for beside it', () => {
    expect(
      mayHoldTopGrade(
        form(
          box('HIGHLY_CONFIDENTIAL', { hidden: true }),
          box('HIGHLY_CONFIDENTIAL', { kind: 'ATTACHMENT' }),
        ),
      ),
    ).toBe(false);
  });
});
