import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  inspectWordForm,
  readWordForm,
  WordFormRefused,
  WORD_FORM_MAX_BYTES,
  type WordFormRefusal,
} from './word-form-reader';

/*
 * The files are the COMMITTED ones under docs/samples/word-forms — the same bytes the live acts
 * upload through the real screen and the coordinator is handed for her walk. What is in each is
 * readable in `scripts/make-word-form-samples.mjs`.
 */
const SAMPLES = join(__dirname, '../../../../../../docs/samples/word-forms');
const sample = (name: string): Buffer => readFileSync(join(SAMPLES, name));
const hostile = (name: string): Buffer =>
  readFileSync(join(SAMPLES, 'hostile', name));

function refusalOf(file: Buffer): WordFormRefusal | 'ACCEPTED' {
  try {
    inspectWordForm(file);
    return 'ACCEPTED';
  } catch (err) {
    if (err instanceof WordFormRefused) return err.code;
    throw err;
  }
}

describe('the three sample forms — what is proposed', () => {
  it('a TABLE: each label beside an empty cell is a field, typed from its words, in order', () => {
    const { fields, unrecognised } = readWordForm(
      sample('sample-1-table.docx'),
    );
    expect(fields.map((f) => [f.labelAr, f.dataType])).toEqual([
      ['اسم طالب التأمين', 'TEXT'],
      ['الرقم الوطني', 'TEXT'],
      ['تاريخ الميلاد', 'DATE'],
      ['رقم الهاتف', 'TEXT'],
      ['نوع المركبة', 'TEXT'],
      ['سنة الصنع', 'TEXT'],
      ['قيمة المركبة بالدينار', 'NUMBER'],
      ['تاريخ بدء التأمين', 'DATE'],
      ['اسم السائق', 'TEXT'],
      ['رقم رخصة القيادة', 'TEXT'],
      ['تاريخ إصدار الرخصة', 'DATE'],
    ]);
    expect(fields.map((f) => f.displayOrder)).toEqual(
      fields.map((_, index) => index),
    );
    expect(new Set(fields.map((f) => f.fieldKey)).size).toBe(fields.length);
    expect(fields.every((f) => f.source === 'TABLE')).toBe(true);
    // ⚠️ The drivers grid has three empty lines; a flat form cannot hold «one line per driver»,
    // so its columns are proposed ONCE and the reader is told the table repeats.
    expect(unrecognised).toEqual([
      {
        kind: 'REPEATING_TABLE',
        text: 'اسم السائق · رقم رخصة القيادة · تاريخ إصدار الرخصة',
        count: 1,
      },
    ]);
  });

  it('UNDERLINED BLANKS: underscores, dots and an underlined gap each make a field', () => {
    const { fields, unrecognised } = readWordForm(
      sample('sample-2-underlined-blanks.docx'),
    );
    expect(fields.map((f) => [f.labelAr, f.dataType])).toEqual([
      ['اسم المؤمَّن له', 'TEXT'],
      ['عنوان العقار المراد تأمينه', 'TEXT'],
      ['نوع البناء', 'TEXT'],
      ['مساحة البناء بالمتر المربّع', 'NUMBER'],
      ['عدد الطوابق', 'NUMBER'],
      ['مبلغ التأمين المطلوب', 'NUMBER'],
      // ONE field, although the line draws three blanks: «____ / ____ / ________».
      ['تاريخ بدء التأمين', 'DATE'],
      // The blank is on the line BELOW its label.
      ['طبيعة الأعمال التي تُمارَس في العقار', 'TEXT'],
    ]);
    expect(fields.every((f) => f.source === 'BLANK')).toBe(true);
    // A line that asks and leaves nowhere to answer is SAID, not guessed at.
    expect(unrecognised).toEqual([
      {
        kind: 'LABEL_WITHOUT_ANSWER_SPACE',
        text: 'اسم المرتهن إن وُجد',
        count: 1,
      },
    ]);
  });

  it('CHECKBOXES: yes/no is a yes-or-no field, several boxes a choice with its options', () => {
    const { fields, unrecognised } = readWordForm(
      sample('sample-3-checkboxes.docx'),
    );
    expect(
      fields.map((f) => [f.labelAr, f.dataType, f.options, f.source]),
    ).toEqual([
      ['اسم المشترك', 'TEXT', [], 'BLANK'],
      ['هل سبق أن رُفض لك طلب تأمين؟', 'BOOLEAN', [], 'CHECKBOX'],
      ['هل تتناول أدوية بصورة دائمة؟', 'BOOLEAN', [], 'CHECKBOX'],
      ['الحالة الاجتماعية', 'ENUM', ['أعزب', 'متزوّج', 'غير ذلك'], 'CHECKBOX'],
      // One box per line, under a line ending in a colon.
      [
        'درجة التغطية المطلوبة',
        'ENUM',
        ['الدرجة الأولى', 'الدرجة الثانية', 'الدرجة الثالثة'],
        'CHECKBOX',
      ],
      // A lone box is a yes-or-no named by its own sentence — not a fourth «درجة».
      [
        'أوافق على مشاركة بياناتي الطبّية مع شركة التأمين لغايات دراسة الطلب',
        'BOOLEAN',
        [],
        'CHECKBOX',
      ],
      ['تاريخ تعبئة النموذج', 'DATE', [], 'BLANK'],
    ]);
    expect(unrecognised).toEqual([]);
  });

  it('a Word document with NO field is an empty proposal, never a refusal', () => {
    expect(readWordForm(sample('sample-4-no-fields.docx'))).toEqual({
      fields: [],
      unrecognised: [],
    });
  });
});

describe('what is refused, and WHICH refusal', () => {
  it.each<[string, WordFormRefusal]>([
    ['not-a-word-file.docx', 'WORD_FORM_NOT_A_WORD_DOCUMENT'],
    ['a-spreadsheet-renamed.docx', 'WORD_FORM_NOT_A_WORD_DOCUMENT'],
    ['with-doctype-entity.docx', 'WORD_FORM_NOT_A_WORD_DOCUMENT'],
    ['with-macros.docx', 'WORD_FORM_HAS_MACROS'],
    ['with-external-image.docx', 'WORD_FORM_HAS_EXTERNAL_CONTENT'],
    ['with-remote-template.docx', 'WORD_FORM_HAS_EXTERNAL_CONTENT'],
    ['unpacks-too-large.docx', 'WORD_FORM_UNPACKS_TOO_LARGE'],
    ['too-many-parts.docx', 'WORD_FORM_TOO_MANY_PARTS'],
  ])('%s → %s', (name, code) => {
    expect(refusalOf(hostile(name))).toBe(code);
  });

  it('a file one byte over the limit is refused for its SIZE, before anything is parsed', () => {
    expect(refusalOf(Buffer.alloc(WORD_FORM_MAX_BYTES + 1))).toBe(
      'WORD_FORM_FILE_TOO_LARGE',
    );
    // …and at the limit the size is not the reason (it is refused as not being a Word file).
    expect(refusalOf(Buffer.alloc(WORD_FORM_MAX_BYTES))).toBe(
      'WORD_FORM_NOT_A_WORD_DOCUMENT',
    );
  });

  it('⚠️ non-vacuity: the same checks ACCEPT every sample, so a refusal is about the file', () => {
    for (const name of [
      'sample-1-table.docx',
      'sample-2-underlined-blanks.docx',
      'sample-3-checkboxes.docx',
      'sample-4-no-fields.docx',
    ]) {
      expect(refusalOf(sample(name)), name).toBe('ACCEPTED');
    }
  });

  it('a plain hyperlink is NOT external content — nothing opens it for the reader', () => {
    expect(refusalOf(sample('sample-5-with-a-hyperlink.docx'))).toBe(
      'ACCEPTED',
    );
    expect(
      readWordForm(sample('sample-5-with-a-hyperlink.docx')).fields.map(
        (f) => f.labelAr,
      ),
    ).toEqual(['اسم المسافر', 'وجهة السفر']);
  });

  it('the name is never consulted: a real form under any name is read by its content', () => {
    // `inspectWordForm` takes bytes and nothing else — there is no name for it to trust.
    expect(inspectWordForm.length).toBe(1);
  });
});
