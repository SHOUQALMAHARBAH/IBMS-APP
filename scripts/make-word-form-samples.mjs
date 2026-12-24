#!/usr/bin/env node
/**
 * Writes the Word files module 5 is walked and tested with (owner decision 215).
 *
 *   docs/samples/word-forms/            three INVENTED Arabic insurer forms — a table, underlined
 *                                       blanks, checkboxes — plus one with nothing to recognise
 *   docs/samples/word-forms/hostile/    one file per refusal the upload makes
 *
 * Every word in them is invented for this repository; no insurer's real form is copied.
 * The files are committed, so nobody needs to run this — it exists so that what is in them can
 * be READ, and so a changed sample is a diff in this file rather than an opaque binary.
 * No dependency: the archive is written here with node's own zlib, with a fixed timestamp, so
 * two runs produce the same bytes.
 *
 *   node scripts/make-word-form-samples.mjs
 */
import { deflateRawSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'docs', 'samples', 'word-forms');
const hostile = join(out, 'hostile');
mkdirSync(hostile, { recursive: true });

// 1 January 2026, 00:00 — DOS date/time, fixed so the output is reproducible.
const DOS_TIME = 0;
const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1;

/** entries: [name, Buffer|string][] */
function zip(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, content] of entries) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const packed = deflateRawSync(data, { level: 9 });
    const nameBytes = Buffer.from(name, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(DOS_TIME, 12);
    central.writeUInt16LE(DOS_DATE, 14);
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
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const DOCX_MAIN =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';

const contentTypes = (main = DOCX_MAIN, extra = '') =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${main}"/>${extra}</Types>`;

const packageRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`;

const esc = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const run = (text, props = '') =>
  `<w:r><w:rPr><w:rtl/>${props}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
const p = (...runs) =>
  `<w:p><w:pPr><w:bidi/></w:pPr>${runs.join('')}</w:p>`;
const heading = (text) => p(run(text, '<w:b/><w:sz w:val="32"/>'));
const cell = (...paragraphs) =>
  `<w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/></w:tcPr>${paragraphs.length ? paragraphs.join('') : '<w:p/>'}</w:tc>`;
const row = (...cells) => `<w:tr>${cells.join('')}</w:tr>`;
const table = (...rows) =>
  `<w:tbl><w:tblPr><w:bidiVisual/><w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders></w:tblPr>${rows.join('')}</w:tbl>`;
const underlinedGap = () =>
  `<w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t xml:space="preserve">                    </w:t></w:r>`;

const documentXml = (body) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${body}<w:sectPr><w:bidi/></w:sectPr></w:body></w:document>`;

const docx = (body, { rels, types, more = [] } = {}) =>
  zip([
    ['[Content_Types].xml', types ?? contentTypes()],
    ['_rels/.rels', packageRels],
    ['word/document.xml', documentXml(body)],
    ...(rels ? [['word/_rels/document.xml.rels', rels]] : []),
    ...more,
  ]);

// ---------------------------------------------------------------------------------------------
// 1 — a TABLE: label in one cell, the answer's empty cell beside it; then a grid that repeats.
// ---------------------------------------------------------------------------------------------
const tableForm = docx(
  [
    heading('شركة الواحة للتأمين (نموذج تجريبي) — طلب تأمين مركبة'),
    p(run('يُعبّأ هذا النموذج بخطّ واضح ويُوقَّع من طالب التأمين.')),
    table(
      row(cell(p(run('اسم طالب التأمين'))), cell()),
      row(cell(p(run('الرقم الوطني'))), cell()),
      row(cell(p(run('تاريخ الميلاد'))), cell()),
      row(cell(p(run('رقم الهاتف'))), cell()),
      row(cell(p(run('نوع المركبة'))), cell()),
      row(cell(p(run('سنة الصنع'))), cell()),
      row(cell(p(run('قيمة المركبة بالدينار'))), cell()),
      row(cell(p(run('تاريخ بدء التأمين'))), cell()),
    ),
    p(run('السائقون المصرَّح لهم بقيادة المركبة')),
    table(
      row(
        cell(p(run('اسم السائق'))),
        cell(p(run('رقم رخصة القيادة'))),
        cell(p(run('تاريخ إصدار الرخصة'))),
      ),
      row(cell(), cell(), cell()),
      row(cell(), cell(), cell()),
      row(cell(), cell(), cell()),
    ),
  ].join(''),
);

// ---------------------------------------------------------------------------------------------
// 2 — UNDERLINED BLANKS: drawn with underscores, with dots, and with an underlined run of spaces.
// ---------------------------------------------------------------------------------------------
const blanksForm = docx(
  [
    heading('شركة النخيل للتأمين (نموذج تجريبي) — طلب تأمين ضدّ الحريق'),
    p(run('اسم المؤمَّن له: ______________________________')),
    p(run('عنوان العقار المراد تأمينه: ....................................................')),
    p(run('نوع البناء: '), underlinedGap()),
    p(run('مساحة البناء بالمتر المربّع: ____________'), run('    عدد الطوابق: ________')),
    p(run('مبلغ التأمين المطلوب: ________________ ديناراً')),
    p(run('تاريخ بدء التأمين: ____ / ____ / ________')),
    p(run('طبيعة الأعمال التي تُمارَس في العقار:')),
    p(run('____________________________________________________________')),
    p(run('اسم المرتهن إن وُجد:')),
    p(run('أُقرّ بأنّ البيانات أعلاه صحيحة.')),
  ].join(''),
);

// ---------------------------------------------------------------------------------------------
// 3 — CHECKBOXES: yes/no on one line, a choice of several, one box per line, and a lone box.
// ---------------------------------------------------------------------------------------------
const checkboxForm = docx(
  [
    heading('شركة الياسمين للتأمين (نموذج تجريبي) — استبيان التأمين الصحّي'),
    p(run('اسم المشترك: ______________________________')),
    p(run('هل سبق أن رُفض لك طلب تأمين؟  ☐ نعم   ☐ لا')),
    p(run('هل تتناول أدوية بصورة دائمة؟  ☐ نعم   ☐ لا')),
    p(run('الحالة الاجتماعية:  ☐ أعزب   ☐ متزوّج   ☐ غير ذلك')),
    p(run('درجة التغطية المطلوبة:')),
    p(run('☐ الدرجة الأولى')),
    p(run('☐ الدرجة الثانية')),
    p(run('☐ الدرجة الثالثة')),
    p(run('الإقرار')),
    p(run('☐ أوافق على مشاركة بياناتي الطبّية مع شركة التأمين لغايات دراسة الطلب')),
    p(run('تاريخ تعبئة النموذج: ____ / ____ / ________')),
  ].join(''),
);

// ---------------------------------------------------------------------------------------------
// 4 — NOTHING TO RECOGNISE: a real Word document that is a letter, not a form.
// ---------------------------------------------------------------------------------------------
const letterOnly = docx(
  [
    heading('شركة السنديان للتأمين (نموذج تجريبي) — تعميم إلى الوسطاء'),
    p(run('نودّ إعلامكم بأنّ دائرة الاكتتاب تستقبل الطلبات خلال أيام العمل الرسمية.')),
    p(run('نشكر لكم حسن تعاونكم.')),
  ].join(''),
);

writeFileSync(join(out, 'sample-1-table.docx'), tableForm);
writeFileSync(join(out, 'sample-2-underlined-blanks.docx'), blanksForm);
writeFileSync(join(out, 'sample-3-checkboxes.docx'), checkboxForm);
writeFileSync(join(out, 'sample-4-no-fields.docx'), letterOnly);

// ---------------------------------------------------------------------------------------------
// HOSTILE — one per refusal. None of them does anything: each merely has the SHAPE the upload
// refuses. (The over-size refusal needs no file: a test allocates 2 MiB + 1 byte.)
// ---------------------------------------------------------------------------------------------
const simpleBody = p(run('اسم طالب التأمين: ______________'));

// (a) not a Word document at all, named as one: a PDF header under a .docx name.
writeFileSync(
  join(hostile, 'not-a-word-file.docx'),
  Buffer.from('%PDF-1.4\n% an invented file that is not a Word document\n%%EOF\n', 'latin1'),
);

// (b) an archive, and not a Word document: a spreadsheet's parts.
writeFileSync(
  join(hostile, 'a-spreadsheet-renamed.docx'),
  zip([
    [
      '[Content_Types].xml',
      `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>`,
    ],
    ['xl/workbook.xml', '<workbook/>'],
  ]),
);

// (c) macros: the VBA project part and the macro-enabled main type. The «project» is four
// invented bytes — the refusal is decided by the part being there, not by what it holds.
writeFileSync(
  join(hostile, 'with-macros.docx'),
  docx(simpleBody, {
    types: contentTypes(
      'application/vnd.ms-word.document.macroEnabled.main+xml',
      '<Override PartName="/word/vbaProject.bin" ContentType="application/vnd.ms-office.vbaProject"/>',
    ),
    more: [['word/vbaProject.bin', Buffer.from([0, 1, 2, 3])]],
  }),
);

// (d) a picture linked from outside the file. `example.invalid` cannot resolve (RFC 2606).
writeFileSync(
  join(hostile, 'with-external-image.docx'),
  docx(simpleBody, {
    rels: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Type="${R}/image" Target="https://example.invalid/tracker.png" TargetMode="External"/></Relationships>`,
  }),
);

// (e) a template fetched from outside when the file is opened.
writeFileSync(
  join(hostile, 'with-remote-template.docx'),
  docx(simpleBody, {
    more: [
      ['word/settings.xml', `<w:settings xmlns:w="${W}" xmlns:r="${R}"><w:attachedTemplate r:id="rId1"/></w:settings>`],
      [
        'word/_rels/settings.xml.rels',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/attachedTemplate" Target="https://example.invalid/template.dotm" TargetMode="External"/></Relationships>`,
      ],
    ],
  }),
);

// (f) unpacks far beyond its size: 32 MiB of zeros that deflate to a few kilobytes.
writeFileSync(
  join(hostile, 'unpacks-too-large.docx'),
  docx(simpleBody, { more: [['word/media/padding.bin', Buffer.alloc(32 * 1024 * 1024)]] }),
);

// (g) too many parts: 600 empty ones.
writeFileSync(
  join(hostile, 'too-many-parts.docx'),
  docx(simpleBody, {
    more: Array.from({ length: 600 }, (_, i) => [`word/media/part-${i}.bin`, Buffer.from([0])]),
  }),
);

// (h) a DOCTYPE with an entity, which is where both XML entity attacks begin.
writeFileSync(
  join(hostile, 'with-doctype-entity.docx'),
  zip([
    ['[Content_Types].xml', contentTypes()],
    ['_rels/.rels', packageRels],
    [
      'word/document.xml',
      `<?xml version="1.0"?><!DOCTYPE w:document [<!ENTITY a "aaaaaaaaaa">]><w:document xmlns:w="${W}"><w:body><w:p><w:r><w:t>&a;</w:t></w:r></w:p></w:body></w:document>`,
    ],
  ]),
);

// (i) a hyperlink is NOT hostile — kept beside the others so the boundary has a file on each side.
writeFileSync(
  join(out, 'sample-5-with-a-hyperlink.docx'),
  docx(
    [
      heading('شركة الأرز للتأمين (نموذج تجريبي) — طلب تأمين سفر'),
      p(run('اسم المسافر: ______________________________')),
      p(run('وجهة السفر: ______________________________')),
      `<w:p><w:pPr><w:bidi/></w:pPr><w:hyperlink r:id="rId5">${run('موقع الشركة')}</w:hyperlink></w:p>`,
    ].join(''),
    {
      rels: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId5" Type="${R}/hyperlink" Target="https://example.invalid/" TargetMode="External"/></Relationships>`,
    },
  ),
);

console.log(`word-form samples written under ${out}`);
