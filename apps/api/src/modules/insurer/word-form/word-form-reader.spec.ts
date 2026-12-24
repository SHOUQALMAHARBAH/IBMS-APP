import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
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

/*
 * WHAT A REVIEW FOUND BEFORE MERGE (24 December) — each a file built here, in the test, so the
 * exact bytes that got through are the bytes that are now refused.
 */
function zipOf(
  entries: [string, string | Buffer][],
  declaredCount = entries.length,
): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of entries) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content);
    const packed = deflateRawSync(data);
    const nameBytes = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc32(data), 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, packed);
    centrals.push(central, nameBytes);
    offset += 30 + nameBytes.length + packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(declaredCount, 8);
  end.writeUInt16LE(declaredCount, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** Sample 1's own parts, with some replaced or added — a real form, altered in one place. */
function sampleWith(changes: Record<string, string | null>): Buffer {
  const parts = new Map<string, string | Buffer>(
    inspectWordForm(sample('sample-1-table.docx')),
  );
  for (const [name, content] of Object.entries(changes)) {
    if (content === null) parts.delete(name);
    else parts.set(name, content);
  }
  return zipOf([...parts.entries()]);
}

const RELS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const TEMPLATE =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/attachedTemplate';
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function elapsed(run: () => unknown): number {
  const started = Date.now();
  try {
    run();
  } catch {
    // Refused or read — either is an answer. What is measured is that there IS one.
  }
  return Date.now() - started;
}

describe('🔴 found by review before merge — each was accepted, or never answered', () => {
  it('⚠️ non-vacuity: the altered-sample builder produces a file that is ACCEPTED unaltered', () => {
    expect(refusalOf(sampleWith({}))).toBe('ACCEPTED');
  });

  it('a tag that is megabytes of one word is answered at once, not in days', () => {
    // 4 MB of `x` inside one tag: about 4 KB compressed, inside every size limit. The attribute
    // regex this replaced took 10 s on 80 THOUSAND characters and grew with the square.
    const file = sampleWith({
      'word/_rels/document.xml.rels': `<a ${'x'.repeat(4_000_000)}>`,
    });
    expect(file.length).toBeLessThan(WORD_FORM_MAX_BYTES);
    expect(elapsed(() => inspectWordForm(file))).toBeLessThan(3000);
  });

  it('a label that is megabytes of punctuation is answered at once', () => {
    const body =
      `<w:document xmlns:w="${W_NS}"><w:body><w:p><w:r><w:t>` +
      `${':'.repeat(4_000_000)}ab_____</w:t></w:r></w:p></w:body></w:document>`;
    const file = sampleWith({ 'word/document.xml': body });
    expect(refusalOf(file)).toBe('ACCEPTED');
    expect(elapsed(() => readWordForm(file))).toBeLessThan(3000);
  });

  it('a relationships part that declares a PREFIX is read like any other', () => {
    const rels =
      `<r:Relationships xmlns:r="${RELS_NS}"><r:Relationship Id="rId9" ` +
      `Type="${TEMPLATE}" Target="http://example.invalid/t.dotm" ` +
      `TargetMode="External"/></r:Relationships>`;
    expect(
      refusalOf(sampleWith({ 'word/_rels/settings.xml.rels': rels })),
    ).toBe('WORD_FORM_HAS_EXTERNAL_CONTENT');
  });

  it('a `>` inside an earlier attribute does not hide the attributes after it', () => {
    const rels =
      `<Relationships xmlns="${RELS_NS}"><Relationship Id="a>" ` +
      `Type="${TEMPLATE}" Target="http://example.invalid/t.dotm" ` +
      `TargetMode="External"/></Relationships>`;
    expect(
      refusalOf(sampleWith({ 'word/_rels/settings.xml.rels': rels })),
    ).toBe('WORD_FORM_HAS_EXTERNAL_CONTENT');
  });

  it('a relationships part named in CAPITALS is still a relationships part', () => {
    const rels =
      `<Relationships xmlns="${RELS_NS}"><Relationship Id="rId9" ` +
      `Type="${TEMPLATE}" Target="http://example.invalid/t.dotm" ` +
      `TargetMode="EXTERNAL"/></Relationships>`;
    expect(
      refusalOf(sampleWith({ 'word/_rels/settings.xml.RELS': rels })),
    ).toBe('WORD_FORM_HAS_EXTERNAL_CONTENT');
  });

  it('a macro content type spelt with a character reference is the same content type', () => {
    const types = inspectWordForm(sample('sample-1-table.docx'))
      .get('[Content_Types].xml')!
      .toString('utf8');
    const spelt = types.replace(
      '</Types>',
      '<Override PartName="/word/x.bin" ContentType="application/vnd.ms-office.vba&#80;roject"/></Types>',
    );
    expect(spelt).not.toBe(types);
    expect(
      refusalOf(
        sampleWith({ '[Content_Types].xml': spelt, 'word/x.bin': 'x' }),
      ),
    ).toBe('WORD_FORM_HAS_MACROS');
  });

  it('the main document type inside a COMMENT declares nothing', () => {
    const types = inspectWordForm(sample('sample-1-table.docx'))
      .get('[Content_Types].xml')!
      .toString('utf8');
    const main =
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
    expect(types).toContain(main);
    const hidden = types
      .replace(main, 'application/xml')
      .replace('</Types>', `<!-- ${main} --></Types>`);
    expect(refusalOf(sampleWith({ '[Content_Types].xml': hidden }))).toBe(
      'WORD_FORM_NOT_A_WORD_DOCUMENT',
    );
  });

  it('a directory holding MORE entries than it declares is refused, not partly read', () => {
    const parts = [...inspectWordForm(sample('sample-1-table.docx')).entries()];
    const withExtra = zipOf(
      [...parts, ['word/vbaProject.bin', 'x']],
      parts.length,
    );
    expect(refusalOf(withExtra)).toBe('WORD_FORM_NOT_A_WORD_DOCUMENT');
  });
});
