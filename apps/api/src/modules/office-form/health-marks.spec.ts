import { describe, expect, it } from 'vitest';
import { defaultForms } from './default-forms.config';
import type { KeptItem } from './form-items';
import {
  asksAboutHealth,
  HEALTH_QUESTION,
  healthQuestionsLeft,
  isHealthOrLife,
  withHealthMarks,
  withWhatWasSaid,
} from './health-marks';

const item = (over: Partial<KeptItem>): KeptItem => ({
  key: 'f001',
  position: 0,
  kind: 'FIELD',
  label: 'هل راجعت جهة أخرى قبل الطلب؟',
  hint: null,
  dataType: 'TEXT',
  options: [],
  required: false,
  hidden: false,
  groupKey: null,
  grade: 'INTERNAL',
  gradeFloor: null,
  meaning: null,
  doubt: null,
  doubtAnsweredAt: null,
  doubtAnsweredByUserId: null,
  anchor: null,
  ...over,
});
const answered = { doubtAnsweredAt: new Date(), doubtAnsweredByUserId: 'u1' };
const doubtOf = (over: Partial<KeptItem>) =>
  withHealthMarks([item(over)])[0].doubt;

describe('a question the system does not know, on a form about health', () => {
  it('waits for a person, and what the system knows does not', () => {
    expect(doubtOf({})).toBe(HEALTH_QUESTION);
    for (const known of [
      { meaning: 'cover.start' },
      { label: 'مدة التغطية المطلوبة' },
      { label: 'اسم المدرسة', grade: 'CONFIDENTIAL' as const },
      { hidden: true },
      { kind: 'TEXT' as const, grade: null },
    ])
      expect(doubtOf(known), JSON.stringify(known)).toBeNull();
  });

  it('lets another mark be answered first, and then asks', () => {
    const marked = { doubt: 'ONE_OR_MANY' };
    expect(doubtOf(marked)).toBe('ONE_OR_MANY');
    expect(doubtOf({ ...marked, ...answered })).toBe(HEALTH_QUESTION);
  });

  it('holds an answer for the words it was given about, and no others', () => {
    const before = item({ doubt: HEALTH_QUESTION, ...answered });
    expect(healthQuestionsLeft([before])).toBe(0);
    expect(withHealthMarks([before], [before])).toEqual([before]);
    const reworded = { ...before, label: 'ما سبب زيارتك الأخيرة؟' };
    expect(withHealthMarks([reworded], [before])[0].doubtAnsweredAt).toBeNull();
  });
});

describe('what was said of a question, on another file of the same form', () => {
  const TOP = 'HIGHLY_CONFIDENTIAL';
  const said = item({
    doubt: HEALTH_QUESTION,
    ...answered,
    grade: TOP,
    gradeFloor: TOP,
  });
  const read = (over: Partial<KeptItem>, before = said) =>
    withWhatWasSaid([item({ key: 'f009', ...over })], [before])[0];

  it('goes with the same words, and with no others', () => {
    expect(read({})).toMatchObject({ ...said, key: 'f009' });
    expect(read({ label: 'ما اسم المدرسة؟' }).gradeFloor).toBeNull();
    const no = { ...said, grade: 'INTERNAL' as const, gradeFloor: null };
    expect(read({}, no).gradeFloor).toBeNull();
  });

  it('leaves the reader’s own mark waiting', () =>
    expect(read({ doubt: 'ONE_OR_MANY' })).toMatchObject({
      grade: TOP,
      gradeFloor: TOP,
      doubt: 'ONE_OR_MANY',
      doubtAnsweredAt: null,
    }));
});

describe('which forms and lines are about health', () => {
  it('by their name, by a section, or because they were asked before', () => {
    expect(asksAboutHealth(['طلب التأمين الصحي'], [])).toBe(true);
    expect(asksAboutHealth(['طلب تأمين على الحياة'], [])).toBe(true);
    expect(asksAboutHealth(['طلب تأمين مركبة', null], [])).toBe(false);
    expect(
      asksAboutHealth(
        ['طلب'],
        [item({ kind: 'SECTION', label: 'ثالثاً: الحالة الصحية' })],
      ),
    ).toBe(true);
    expect(asksAboutHealth(['طلب'], [item({ doubt: HEALTH_QUESTION })])).toBe(
      true,
    );
  });
  it('by what the line is', () => {
    expect(
      isHealthOrLife({ nameAr: 'التأمين الطبي', category: 'GENERAL' }),
    ).toBe(true);
    expect(isHealthOrLife({ nameAr: 'تأمين مختلط', category: 'LIFE' })).toBe(
      true,
    );
    expect(
      isHealthOrLife({ nameAr: 'تأمين المركبات الشامل', category: 'GENERAL' }),
    ).toBe(false);
  });
});

it('asks nothing of the owner’s own applications', () => {
  for (const form of defaultForms().filter((f) => f.purpose === 'APPLICATION'))
    expect(
      healthQuestionsLeft(
        form.items.map((i, position) =>
          item({ ...i, position, doubt: i.doubt }),
        ),
      ),
      form.defaultKey,
    ).toBe(0);
});
