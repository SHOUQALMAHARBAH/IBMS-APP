import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lookupOptional } from '../i18n/translations';
import { meaningGroup } from './form-words';
import type { FormItem, FormVersion } from './office-form-api';
import {
  addAfter,
  canMove,
  gradesAllowed,
  itemAt,
  move,
  nextMark,
  openMarks,
  problemsOf,
  removeAdded,
  sameForm,
  sectionOf,
  sectionsOf,
  withKind,
  withProposedGrade,
} from './review-model';

/** What the api itself answered for a paper: see `e2e/fixtures/office-forms`. */
const read = (name: string): FormVersion =>
  JSON.parse(
    readFileSync(
      join(__dirname, `../../e2e/fixtures/office-forms/${name}-version.json`),
      'utf8',
    ),
  ) as FormVersion;
const bad = read('bad').items;
const motor = read('motor').items;
const keys = (items: readonly FormItem[]) => items.map((i) => i.key);
const change = (
  items: readonly FormItem[],
  key: string,
  over: Partial<FormItem>,
) => items.map((i) => (i.key === key ? { ...i, ...over } : i));
/** A table of the office’s own with two columns, after the paper’s last line. */
function withTable() {
  const table = addAfter(bad, null, 'GROUP');
  const first = addAfter(table.items, table.added.key, 'FIELD', 'a001');
  return addAfter(first.items, table.added.key, 'FIELD', 'a001').items;
}

describe('the form as sections', () => {
  it('holds every line once, a table’s columns under the table', () => {
    for (const items of [bad, motor]) {
      const sections = sectionsOf(items);
      const shown = sections.flatMap((s) => [
        ...(s.head ? [s.head] : []),
        ...s.lines.flatMap((l) => [l.item, ...l.columns]),
      ]);
      expect(keys(shown).sort()).toEqual(keys(items).sort());
      for (const { item, columns } of sections.flatMap((s) => s.lines))
        for (const column of columns) expect(column.groupKey).toBe(item.key);
    }
  });

  it('puts what stands above the first title in a section of its own', () => {
    expect(sectionsOf(bad)[0].head).toBeNull();
    expect(sectionOf(bad, 'f001')).toBeNull();
    expect(sectionOf(bad, 'f010')?.key).toBe('f009');
  });
});

describe('what the reader was not sure of', () => {
  it('is walked one after the other, and round to the first', () => {
    const marks = keys(openMarks(bad));
    expect(marks).toEqual(['f004', 'f005', 'f006', 'f007', 'f015']);
    let at: string | null = null;
    const walked = marks.map(() => (at = nextMark(bad, at)?.key ?? null));
    expect(walked).toEqual(marks);
    expect(nextMark(bad, at)?.key).toBe('f004');
    expect(nextMark(motor, null)).toBeNull();
  });
});

describe('what the office adds', () => {
  it('takes a key of its own, and a table moves with its columns', () => {
    const items = withTable();
    expect(keys(items).slice(-3)).toEqual(['a001', 'a002', 'a003']);
    const up = move(items, 'a001', -1);
    expect(keys(up).slice(-4)).toEqual(['a001', 'a002', 'a003', 'f015']);
    expect(keys(move(up, 'a001', 1))).toEqual(keys(items));
    // A line steps over a whole table, and a column never leaves it.
    expect(keys(move(up, 'f015', -1)).slice(-4)).toEqual([
      'f015',
      'a001',
      'a002',
      'a003',
    ]);
    expect(canMove(items, 'a002', -1)).toBe(false);
    expect(keys(move(items, 'a002', 1)).slice(-3)).toEqual([
      'a001',
      'a003',
      'a002',
    ]);
  });

  it('is taken out whole, and nothing of the paper with it', () => {
    const items = change(withTable(), 'f002', { groupKey: 'a001' });
    const left = removeAdded(items, 'a001');
    expect(keys(left)).toEqual(keys(bad));
    expect(left.find((i) => i.key === 'f002')?.groupKey).toBeNull();
  });
});

describe('the grade', () => {
  it('offers nothing looser than what the system fixed', () => {
    expect(gradesAllowed(null)).toHaveLength(4);
    expect(gradesAllowed('CONFIDENTIAL')).toEqual([
      'CONFIDENTIAL',
      'HIGHLY_CONFIDENTIAL',
    ]);
  });

  it('is raised by new words and never loosened by them', () => {
    const [field] = bad;
    const top = {
      grade: 'HIGHLY_CONFIDENTIAL',
      floor: 'HIGHLY_CONFIDENTIAL',
    } as const;
    expect(withProposedGrade(field, top)).toMatchObject({
      grade: 'HIGHLY_CONFIDENTIAL',
      gradeFloor: 'HIGHLY_CONFIDENTIAL',
    });
    expect(
      withProposedGrade(field, { grade: 'PUBLIC', floor: null }).grade,
    ).toBe(field.grade);
    expect(
      withProposedGrade(
        { ...field, grade: null },
        { grade: 'INTERNAL', floor: null },
      ).grade,
    ).toBe('INTERNAL');
  });
});

describe('what stands in the way of a save', () => {
  it('is nothing in a paper as it was read', () => {
    for (const name of ['bad', 'many', 'motor'])
      expect(problemsOf(read(name).items).size, name).toBe(0);
  });

  it('is named beside its own line', () => {
    const items = withTable().filter((i) => i.groupKey !== 'a001');
    expect(problemsOf(items).get('a001')).toBe('NO_NAME');
    const wrong = [
      ['TABLE_WITHOUT_COLUMNS', 'a001', { label: 'جدول' }],
      ['TOO_FEW_CHOICES', 'f001', { dataType: 'CHOICE', options: ['أ', ' أ'] }],
      ['NO_GRADE', 'f001', { grade: null }],
      ['SAME_MEANING', 'f014', {}],
    ] as const;
    for (const [problem, key, over] of wrong) {
      const now = change(
        change(items, 'f001', { meaning: 'signed.date' }),
        key,
        over as Partial<FormItem>,
      );
      expect(problemsOf(now).get(key), problem).toBe(problem);
    }
  });

  it('lets a place nobody named wait for its name, or be hidden without one', () => {
    const open = change(bad, 'f002', { label: '', doubt: 'NO_LABEL' });
    expect(problemsOf(open).size).toBe(0);
    const answered = change(open, 'f002', { doubtAnswered: true });
    expect(problemsOf(answered).get('f002')).toBe('NO_NAME');
    expect(problemsOf(change(answered, 'f002', { hidden: true })).size).toBe(0);
  });
});

describe('what a line is', () => {
  it('leaves behind what the new kind cannot carry', () => {
    const text = withKind(bad, 'f014', 'TEXT').find((i) => i.key === 'f014');
    expect(text).toMatchObject({ dataType: null, meaning: null, grade: null });
    const field = withKind(bad, 'f004', 'FIELD').find((i) => i.key === 'f004');
    expect(field).toMatchObject({ dataType: 'TEXT', grade: null });
    const loose = withKind(withTable(), 'a001', 'TEXT');
    expect(loose.filter((i) => i.groupKey === 'a001')).toEqual([]);
  });
});

describe('a press on the paper', () => {
  it('opens the line that stands there, its cell, or what is inside it', () => {
    expect(itemAt(bad, '3')?.key).toBe('f001');
    expect(itemAt(bad, '8.3.2')?.key).toBe('f007');
    expect(itemAt(bad, '8.3.2.0')?.key).toBe('f007');
    expect(itemAt(bad, '8')?.key).toBe('f006');
    expect(itemAt(bad, '99')).toBeNull();
  });
});

describe('what was changed', () => {
  it('is read from what would be sent, and not from how it got there', () => {
    const form = { title: 'ط', subtitle: '', items: bad };
    expect(sameForm(form, { ...form, items: [...bad] })).toBe(true);
    expect(sameForm(form, { ...form, title: 'ك' })).toBe(false);
    expect(
      sameForm(form, { ...form, items: change(bad, 'f001', { label: 'x' }) }),
    ).toBe(false);
  });
});

describe('what fills a field', () => {
  it('has a name and a group of its own in both languages, whatever the api offers', () => {
    for (const name of ['motor', 'priv-frm-01'])
      for (const { meaning } of read(name).meanings) {
        for (const language of ['AR', 'EN'] as const)
          expect(
            lookupOptional(language, `c1fm:${meaning}`),
            `${language} ${meaning}`,
          ).toBeTruthy();
        expect(meaningGroup(meaning), meaning).toBeTruthy();
      }
  });
});
