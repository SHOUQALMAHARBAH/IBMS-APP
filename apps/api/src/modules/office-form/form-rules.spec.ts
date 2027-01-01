import { describe, expect, it } from 'vitest';
import type { HttpException } from '@nestjs/common';
import { printedAnswer, storedAnswer } from './answer-value';
import { isLooser, proposeGrade } from './field-grade.config';
import { factInBox } from './form-facts.service';
import { editedItems, type ItemEdit, type KeptItem } from './form-items';
import { proposeMeaning } from './meaning.config';

const code = (act: () => unknown): string => {
  try {
    act();
  } catch (err) {
    return ((err as HttpException).getResponse() as { code: string }).code;
  }
  return 'nothing was refused';
};
const box = (
  dataType: Parameters<typeof storedAnswer>[0]['dataType'],
  options: string[] = [],
) => ({ label: 'خانة', dataType, options });

describe('the grade the system proposes', () => {
  const graded = (label: string, over: object = {}) =>
    proposeGrade({ label, kind: 'FIELD', dataType: 'TEXT', ...over });

  it.each([
    'هل تتناول أدوية؟',
    'هل سبق استثناء أي حالة مرضية؟',
    'أمراض مزمنة، إن وجدت',
    'الطول / الوزن',
    'Previous surgeries',
  ])('«%s» is about his health, and the office may not grade it lower', (l) =>
    expect(graded(l)).toEqual({
      grade: 'HIGHLY_CONFIDENTIAL',
      floor: 'HIGHLY_CONFIDENTIAL',
    }),
  );

  it.each([
    'تصحيح العنوان',
    'الحملة التسويقية',
    'هل يوجد تأمين صحي حالي؟',
    'هل يشمل النشاط بيانات حساسة (صحية، مالية)؟',
    'طول مدة التغطية',
  ])('«%s» is not', (l) =>
    expect(graded(l).floor).not.toBe('HIGHLY_CONFIDENTIAL'),
  );

  it('takes a plain question under a health heading for a health question', () =>
    expect(graded('التفاصيل', { section: 'الإقرار الصحي' }).floor).toBe(
      'HIGHLY_CONFIDENTIAL',
    ));

  it('keeps a national number confidential at the least', () => {
    const { floor } = graded('الرقم الوطني');
    expect(floor).toBe('CONFIDENTIAL');
    expect(isLooser('INTERNAL', floor!)).toBe(true);
    expect(isLooser('HIGHLY_CONFIDENTIAL', floor!)).toBe(false);
  });
});

describe('what a box of each kind holds', () => {
  it('reads the digits a person types, and stores one way of writing a number', () => {
    expect(storedAnswer(box('NUMBER'), '١٢٬٥٠٠٫٥')).toBe('12500.5');
    expect(storedAnswer(box('NUMBER'), ' 1,200 ')).toBe('1200');
    expect(code(() => storedAnswer(box('NUMBER'), '12 سنة'))).toBe(
      'FORM_ANSWER_NOT_A_NUMBER',
    );
  });
  it('takes a day that exists, and prints it as Jordan writes one', () => {
    expect(storedAnswer(box('DATE'), '2026-02-28')).toBe('2026-02-28');
    for (const wrong of ['2026-02-30', '28/02/2026', 'أمس'])
      expect(
        code(() => storedAnswer(box('DATE'), wrong)),
        wrong,
      ).toBe('FORM_ANSWER_NOT_A_DAY');
    expect(printedAnswer('DATE', '2026-02-28')).toBe('28/02/2026');
  });
  it('keeps several choices in the order of the paper, and refuses one it does not offer', () => {
    const three = box('CHOICES', ['سرقة', 'حريق', 'زلازل']);
    const stored = storedAnswer(three, ['زلازل', 'سرقة']);
    expect(printedAnswer('CHOICES', stored)).toEqual(['سرقة', 'زلازل']);
    expect(code(() => storedAnswer(three, ['غرق']))).toBe(
      'FORM_ANSWER_NOT_A_CHOICE',
    );
  });
  it('takes an empty answer away, whatever the box', () => {
    for (const kind of ['TEXT', 'NUMBER', 'DATE', 'CHOICE', 'CHOICES'] as const)
      expect(storedAnswer(box(kind), '  '.trim()), kind).toBe('');
  });
});

describe('what a box is in the system', () => {
  const means = (label: string, inTable = false) =>
    proposeMeaning('APPLICATION', {
      kind: 'FIELD',
      label,
      dataType: 'TEXT',
      inTable,
    });
  it('knows the same question under other words, and never by likeness', () => {
    expect(means('اسم المؤمَّن له')).toBe('customer.name');
    expect(means('الرقم الوطنى:')).toBe('customer.nationalNumber');
    expect(means('اسم الشركة السابقة للعميل')).toBeNull();
  });
  it('leaves a name inside a table open: it does not say whose it is', () =>
    expect(means('الاسم', true)).toBeNull());
  it('writes a fact only where the box has a place for it', () => {
    const yesNo = { dataType: 'YES_NO' as const, options: ['نعم', 'لا'] };
    expect(factInBox({ ...yesNo, meaning: null }, 'NO')).toBe('لا');
    expect(
      factInBox(
        {
          dataType: 'CHOICE',
          options: ['فرد', 'شركة', 'مؤسسة'],
          meaning: 'customer.kind',
        },
        'CORPORATE',
      ),
    ).toBe('شركة');
    expect(factInBox({ ...yesNo, meaning: null }, 'ربما')).toBe('');
  });
});

describe('the review of a form', () => {
  const held = (over: Partial<KeptItem> = {}): KeptItem => ({
    key: 'f001',
    position: 0,
    kind: 'FIELD',
    label: 'الرقم الوطني',
    hint: null,
    dataType: 'TEXT',
    options: [],
    required: false,
    hidden: false,
    groupKey: null,
    grade: 'CONFIDENTIAL',
    gradeFloor: 'CONFIDENTIAL',
    meaning: null,
    doubt: null,
    doubtAnsweredAt: null,
    doubtAnsweredByUserId: null,
    anchor: {},
    ...over,
  });
  const by = { userId: 'u1', at: new Date('2026-12-31T09:00:00Z') };
  const edit = (over: Partial<ItemEdit> = {}): ItemEdit => ({
    key: 'f001',
    kind: 'FIELD',
    label: 'الرقم الوطني',
    dataType: 'TEXT',
    grade: 'CONFIDENTIAL',
    ...over,
  });
  const reviewed = (edits: ItemEdit[], items = [held()]) =>
    editedItems('APPLICATION', items, edits, by);

  it.each([
    ['OFFICE_FORM_ITEM_DROPPED', []],
    ['OFFICE_FORM_ITEM_TWICE', [edit(), edit()]],
    ['OFFICE_FORM_ITEM_HAS_NO_NAME', [edit({ label: '  ' })]],
    ['OFFICE_FORM_FIELD_HAS_NO_GRADE', [edit({ grade: null })]],
    ['OFFICE_FORM_GRADE_TOO_LOOSE', [edit({ grade: 'INTERNAL' })]],
    [
      'OFFICE_FORM_CHOICE_NEEDS_OPTIONS',
      [edit({ dataType: 'CHOICE', options: ['واحد', 'واحد'] })],
    ],
    ['OFFICE_FORM_COLUMN_HAS_NO_TABLE', [edit({ groupKey: 'g9' })]],
    ['OFFICE_FORM_MEANING_UNKNOWN', [edit({ meaning: 'customer.shoes' })]],
    [
      'OFFICE_FORM_MEANING_TWICE',
      [
        edit({ meaning: 'customer.nationalNumber' }),
        edit({
          key: 'a001',
          label: 'رقمه الوطني',
          meaning: 'customer.nationalNumber',
        }),
      ],
    ],
  ])('refuses by %s', (expected, edits) =>
    expect(code(() => reviewed(edits))).toBe(expected),
  );

  it('keeps the floor of a question whose words were changed', () => {
    const health = held({
      label: 'هل تتناول أدوية؟',
      grade: 'HIGHLY_CONFIDENTIAL',
      gradeFloor: 'HIGHLY_CONFIDENTIAL',
    });
    expect(code(() => reviewed([edit({ label: 'سؤال آخر' })], [health]))).toBe(
      'OFFICE_FORM_GRADE_TOO_LOOSE',
    );
  });
  it('remembers who answered a mark first', () => {
    const marked = held({ doubt: 'KIND_OF_FIELD' });
    const [first] = reviewed([edit({ doubtAnswered: true })], [marked]);
    expect(first.doubtAnsweredByUserId).toBe('u1');
    const [again] = editedItems(
      'APPLICATION',
      [first],
      [edit({ doubtAnswered: true })],
      { userId: 'u2', at: new Date() },
    );
    expect(again.doubtAnsweredByUserId).toBe('u1');
  });
});
