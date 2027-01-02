import { describe, expect, it } from 'vitest';
import type { FilledAnswer, FilledFormItem } from './application-forms-api';
import {
  afterSave,
  columnsOf,
  editsOf,
  EMPTY_DRAFT,
  linesOf,
  openedAfterSave,
  openedAnswers,
  overNewest,
  savedLines,
  sectionOfBox,
  sectionsOf,
  setTable,
  typeBox,
  typeInLine,
  type TableLine,
} from './form-draft';

const answer = (
  rowIndex: number,
  value: string | null,
  over: Partial<FilledAnswer> = {},
): FilledAnswer => ({
  id: `a${rowIndex}`,
  rowIndex,
  value,
  masked: false,
  sealed: false,
  fileName: null,
  source: 'TYPED',
  filledByName: 'رنا',
  filledAt: '2027-01-01T08:00:00.000Z',
  ...over,
});
const item = (
  id: string,
  over: Partial<FilledFormItem> = {},
): FilledFormItem => ({
  id,
  key: id,
  kind: 'FIELD',
  label: id,
  hint: null,
  dataType: 'TEXT',
  options: [],
  required: false,
  groupKey: null,
  grade: 'INTERNAL',
  meaning: null,
  answers: [],
  ...over,
});
const added = (typed: Record<string, string>, lineId = 'n1'): TableLine => ({
  lineId,
  from: null,
  typed,
});

const NUMBER = item('number', {
  answers: [answer(0, '******9921', { masked: true })],
});
const HEALTH = item('health', {
  grade: 'HIGHLY_CONFIDENTIAL',
  answers: [answer(0, null, { sealed: true })],
});
const NAME = item('name', {
  groupKey: 'drivers',
  answers: [answer(0, 'محمود'), answer(1, 'ريما')],
});
const DRIVER_NUMBER = item('driver-number', {
  groupKey: 'drivers',
  answers: [
    answer(0, '******4411', { masked: true }),
    answer(1, '******4412', { masked: true }),
  ],
});
const ITEMS = [
  item('date'),
  item('first', { kind: 'SECTION' }),
  NUMBER,
  HEALTH,
  item('extras', { dataType: 'CHOICES', options: ['سرقة', 'حريق'] }),
  item('second', { kind: 'SECTION' }),
  item('drivers', { kind: 'GROUP' }),
  NAME,
  DRIVER_NUMBER,
];
const COLUMNS = columnsOf(ITEMS, 'drivers');

describe('what goes to the api', () => {
  it('sends nothing for a box nobody touched, or typed back to what it was', () => {
    expect(editsOf(ITEMS, EMPTY_DRAFT, {})).toEqual([]);
    const typed = typeBox(EMPTY_DRAFT, NAME, 'محمود', {});
    expect(typed.boxes).toEqual({});
  });

  it('replaces a masked or a sealed answer only by another one', () => {
    for (const box of [NUMBER, HEALTH]) {
      const begun = typeBox(EMPTY_DRAFT, box, '', {});
      expect(editsOf(ITEMS, begun, {})).toEqual([]);
      const written = typeBox(begun, box, '9871234567', {});
      expect(editsOf(ITEMS, written, {})).toEqual([
        { itemId: box.id, rows: [{ value: '9871234567' }] },
      ]);
    }
  });

  it('takes away an answer that was opened and emptied', () => {
    const opened = openedAnswers([
      { itemId: 'health', rowIndex: 0, value: 'نعم' },
    ]);
    const emptied = typeBox(EMPTY_DRAFT, HEALTH, '', opened);
    expect(editsOf(ITEMS, emptied, opened)).toEqual([
      { itemId: 'health', rows: [{ value: null }] },
    ]);
  });

  it('sends several choices as a list', () => {
    const chosen = typeBox(EMPTY_DRAFT, ITEMS[4], 'سرقة\nحريق', {});
    expect(editsOf(ITEMS, chosen, {})).toEqual([
      { itemId: 'extras', rows: [{ value: ['سرقة', 'حريق'] }] },
    ]);
  });

  it('keeps the hidden numbers of the lines that stay when one is taken out and one is added', () => {
    const [, second] = linesOf(EMPTY_DRAFT, 'drivers', COLUMNS);
    const draft = setTable(EMPTY_DRAFT, 'drivers', [
      second,
      added({ name: 'ليان' }),
      added({}, 'n2'),
    ]);
    expect(editsOf(ITEMS, draft, {})).toEqual([
      { itemId: 'name', rows: [{ keepFrom: 1 }, { value: 'ليان' }] },
      { itemId: 'driver-number', rows: [{ keepFrom: 1 }, { value: null }] },
    ]);
  });

  it('does not count an empty line he added as a change', () => {
    const draft = setTable(EMPTY_DRAFT, 'drivers', [
      ...savedLines(COLUMNS),
      added({}),
    ]);
    expect(editsOf(ITEMS, draft, {})).toEqual([]);
  });
});

describe('after a save', () => {
  it('keeps what was typed while it was on its way, at the line’s new place', () => {
    const [, second] = savedLines(COLUMNS);
    const sent = setTable(typeBox(EMPTY_DRAFT, NUMBER, '111', {}), 'drivers', [
      second,
      added({ name: 'ليان' }),
    ]);
    const now = setTable(typeBox(sent, NUMBER, '1112', {}), 'drivers', [
      second,
      typeInLine(added({ name: 'ليان' }), DRIVER_NUMBER, '9', {}),
    ]);
    const left = afterSave(now, sent);
    expect(left.boxes).toEqual({ number: '1112' });
    expect(left.tables.drivers).toEqual([
      { ...second, from: 0 },
      { lineId: 'n1', from: 1, typed: { 'driver-number': '9' } },
    ]);
    expect(afterSave(sent, sent)).toEqual(EMPTY_DRAFT);
  });

  it('leaves what was opened with a reason open, with what was typed over it', () => {
    const opened = openedAnswers([
      { itemId: 'health', rowIndex: 0, value: 'نعم' },
    ]);
    const sent = typeBox(EMPTY_DRAFT, HEALTH, 'لا', opened);
    expect(openedAfterSave(ITEMS, sent, opened)).toMatchObject({
      'health:0': 'لا',
    });
  });
});

it('the newest copy brings in a colleague’s line, and loses nothing typed here', () => {
  const [first, second] = savedLines(COLUMNS);
  const draft = setTable(EMPTY_DRAFT, 'drivers', [
    first,
    typeInLine(second, NAME, 'ريما عادل', {}),
  ]);
  const newest = ITEMS.map((i) =>
    i.id === 'name'
      ? {
          ...i,
          answers: [
            answer(0, 'محمود'),
            answer(1, 'ريما الحديد', { filledAt: '2027-01-01T09:00:00.000Z' }),
          ],
        }
      : i,
  );
  expect(overNewest(draft, ITEMS, newest).tables.drivers).toEqual([
    first,
    { lineId: second.lineId, from: null, typed: { name: 'ريما عادل' } },
    { lineId: 'newest-1', from: 1, typed: {} },
  ]);
});

it('the sections are the paper’s own, and a column is filled where its table stands', () => {
  expect(sectionsOf(ITEMS).map((s) => [s.title, s.items.length])).toEqual([
    [null, 1],
    ['first', 3],
    ['second', 1],
  ]);
  expect(sectionOfBox(ITEMS, 'driver-number')).toBe('second');
  expect(sectionOfBox(ITEMS, 'date')).toBe('top');
});
