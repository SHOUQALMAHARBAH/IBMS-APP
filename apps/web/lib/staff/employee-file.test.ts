import { describe, expect, it } from 'vitest';
import { titleOnRecord } from '../../components/employee/JobTitleField';
import {
  GAP,
  reachedClause,
  yearsAndMonths,
} from '../../components/employee/fitness-words';
import { MODULE16_EMPLOYEE } from '../i18n/translations/module16-employee';

describe('the words of an employee’s fitness file', () => {
  it('reads recorded months as whole years and what is left', () => {
    expect(yearsAndMonths(62)).toEqual({ years: 5, months: 2 });
    expect(yearsAndMonths(11)).toEqual({ years: 0, months: 11 });
    expect(yearsAndMonths(12)).toEqual({ years: 1, months: 0 });
  });

  it('names the first clause the record reaches, and none when it reaches none', () => {
    const steps = [
      { options: [{ clause: '٦/أ/١', reached: false }] },
      {
        options: [
          { clause: '٦/أ/٢/أ', reached: false },
          { clause: '٦/أ/٢/ب', reached: true },
        ],
      },
    ];
    expect(reachedClause(steps)).toBe('٦/أ/٢/ب');
    expect(reachedClause([steps[0]])).toBeNull();
  });

  it('offers no button for a missing paper: an entry is withdrawn and recorded again', () => {
    const papers = Object.entries(GAP).filter(([, gap]) => gap.act === 'PAPER');
    expect(papers.map(([code]) => code)).toEqual([
      'QUALIFICATION_PAPER',
      'EXPERIENCE_CERTIFIED_LETTER',
      'EXPERIENCE_JOB_DESCRIPTION',
      'EXPERIENCE_SOCIAL_SECURITY',
    ]);
  });

  it('never calls anybody fit, and carries no Latin letters into the Arabic but «PDF»', () => {
    for (const [key, sentence] of Object.entries(MODULE16_EMPLOYEE.AR)) {
      expect(sentence, key).not.toMatch(/لائق|مؤهَّل للاعتماد|مستوفٍ للشروط/);
      expect(sentence.replace('PDF', ''), key).not.toMatch(/[A-Za-z]/);
    }
  });

  it('finds the title a record carries by its words, retired or not', () => {
    const titles = [
      { id: '1', nameAr: 'وسيط', nameEn: null, retired: true, employees: 1 },
    ];
    expect(titleOnRecord(titles, 'وسيط')?.id).toBe('1');
    expect(titleOnRecord(titles, 'كاتب')).toBeUndefined();
    expect(titleOnRecord(null, 'وسيط')).toBeUndefined();
  });
});
