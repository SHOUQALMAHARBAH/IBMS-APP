import { describe, expect, it } from 'vitest';
import type { OfficeVacancy } from '../../lib/staff/office-staff-api';
import { nextVacancyAct, uncoveredCount } from './office-staff-words';

const vacancy = (part: Partial<OfficeVacancy>): OfficeVacancy =>
  ({
    covers: true,
    filled: null,
    notice: {
      clock: { dueOn: '2026-12-15', state: 'RUNNING' },
      on: null,
      documentId: null,
    },
    ...part,
  }) as OfficeVacancy;
const told = {
  clock: { dueOn: '2026-12-15', state: 'DONE' as const },
  on: '2026-12-10',
  documentId: 'd',
};

describe('the next act of a vacancy', () => {
  it('is the substitute while nobody covers the post, told or not', () => {
    expect(nextVacancyAct(vacancy({ covers: false }))).toBe('substitute');
    expect(nextVacancyAct(vacancy({ covers: false, notice: told }))).toBe(
      'substitute',
    );
  });
  it('then the notice, then the filling', () => {
    expect(nextVacancyAct(vacancy({}))).toBe('notice');
    expect(nextVacancyAct(vacancy({ notice: told }))).toBe('fill');
  });
  it('an employee’s post asks nobody to cover it', () => {
    expect(nextVacancyAct(vacancy({ covers: null }))).toBe('notice');
  });
});

describe('posts nobody covers', () => {
  it('counts the open ones only, and never an employee’s post', () => {
    expect(
      uncoveredCount([
        vacancy({ covers: false }),
        vacancy({
          covers: false,
          filled: { on: '2026-12-01', by: null, documentId: null },
        }),
        vacancy({ covers: null }),
        vacancy({ covers: true }),
      ]),
    ).toBe(1);
  });
});
