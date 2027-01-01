import { describe, expect, it } from 'vitest';
import { gradeOfForm } from './form-paper.service';

/** PRIV-STD-02, 6.4 (c): a printed form carries the strictest grade of what is written on it. */
describe('the grade a printed form says', () => {
  const items = [
    { id: 'a', grade: 'INTERNAL' as const },
    { id: 'b', grade: 'CONFIDENTIAL' as const },
    { id: 'c', grade: 'HIGHLY_CONFIDENTIAL' as const },
  ];
  const of = (...ids: string[]) =>
    gradeOfForm(items, new Map(ids.map((id) => [id, new Map([[0, 'x']])])));

  it('an empty form is internal', () => expect(of()).toBe('INTERNAL'));
  it('follows what is written, not what it asks for', () => {
    expect(of('a')).toBe('INTERNAL');
    expect(of('a', 'b')).toBe('CONFIDENTIAL');
    expect(of('a', 'c')).toBe('HIGHLY_CONFIDENTIAL');
  });
});
