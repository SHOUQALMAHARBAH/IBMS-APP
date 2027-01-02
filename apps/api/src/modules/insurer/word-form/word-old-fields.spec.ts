import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inspectWordForm } from './word-form-reader';
import { paperBody } from './word-paper-html';
import { readPaper, readPaperParts } from './word-paper-reader';
import { fillPaper, fillPaperParts, type PaperFill } from './word-paper-writer';

/**
 * THE BOXES OF WORD'S OLDER FORMS (`w:ffData`). The file is an invented one saved by a word processor: one
 * line of it mixes old boxes with a dotted line, an underlined gap and the newer controls.
 */
const file = readFileSync(
  join(
    __dirname,
    '../../../../test/fixtures/invented-forms/old-word-boxes.docx',
  ),
);
const words = (html: string) =>
  html
    .replace(/<\/p>/gu, '\n')
    .split(/<[^>]+>/u)
    .join('')
    .replace(/&[a-z]+;/gu, ' ')
    .replace(/[ \u00a0]+/gu, ' ')
    .split('\n')
    .map((line) => line.trim());
const printed = (bytes: Buffer) => words(paperBody(inspectWordForm(bytes)));
const answer = (value: Record<string, string>): PaperFill => ({
  entries: readPaper(file)
    .items.filter((i) => value[i.label] !== undefined)
    .map((i) => ({
      anchor: i.anchor,
      options: i.options,
      value: value[i.label],
    })),
});

describe('a real Word file that mixes old boxes, controls and dotted lines in one line', () => {
  it('reads every place, and never the hint inside a box as a name', () => {
    expect(
      readPaper(file)
        .items.filter((i) => i.kind === 'FIELD')
        .map((i) => i.label),
    ).toEqual([
      'الاسم',
      'المهنة',
      'المدينة',
      'اللون',
      'رقم اللوحة',
      'نوع الوقود',
      'سنة الصنع',
      'وسيلة التواصل',
      'ملاحظات',
    ]);
  });

  it('writes each answer beside its own name', () => {
    const lines = printed(
      fillPaper(
        file,
        answer({
          الاسم: 'ريم',
          المهنة: 'مهندسة',
          المدينة: 'إربد',
          اللون: 'أزرق',
          'رقم اللوحة': '12-345',
          'نوع الوقود': 'ديزل',
          'سنة الصنع': '2020',
          ملاحظات: 'لا شيء',
        }),
      ),
    );
    expect(lines).toContain(
      'الاسم: ريم المهنة: مهندسة المدينة: إربد اللون: أزرق رقم اللوحة: 12-345 نوع الوقود: ديزل سنة الصنع: 2020',
    );
    expect(lines).toContain('ملاحظات: لا شيء');
  });

  it.each([
    ['الاسم', 'ريم', 'الاسم: ريم المهنة: ________'],
    ['المهنة', 'مهندسة', 'المهنة: مهندسة المدينة:'],
    ['المدينة', 'إربد', 'المدينة: إربد اللون:'],
    ['اللون', 'أزرق', 'اللون: أزرق رقم اللوحة: ............'],
    ['رقم اللوحة', '12-345', 'رقم اللوحة: 12-345 نوع الوقود:'],
    ['نوع الوقود', 'كهرباء', 'نوع الوقود: كهرباء سنة الصنع:'],
    ['سنة الصنع', '2020', 'سنة الصنع: 2020'],
  ])('writes «%s» alone without moving it', (label, value, expected) => {
    const filled = printed(fillPaper(file, answer({ [label]: value }))).join(
      '\n',
    );
    expect(filled).toContain(expected);
    expect(filled.split(value)).toHaveLength(2);
  });

  it.each([
    ['الهاتف', '☒ الهاتف ☐ البريد ☐ الرسائل ☐ الزيارة'],
    ['البريد', '☐ الهاتف ☒ البريد ☐ الرسائل ☐ الزيارة'],
    ['الرسائل', '☐ الهاتف ☐ البريد ☒ الرسائل ☐ الزيارة'],
    ['الزيارة', '☐ الهاتف ☐ البريد ☐ الرسائل ☒ الزيارة'],
  ])('ticks the box of «%s» and no other', (option, expected) => {
    const filled = fillPaper(file, answer({ 'وسيلة التواصل': option }));
    expect(printed(filled)).toContain(`وسيلة التواصل: ${expected}`);
    // Word itself draws an old box from what the file says of it.
    const xml = inspectWordForm(filled).get('word/document.xml')!.toString();
    const old = [...xml.matchAll(/<w:checkBox>.*?<\/w:checkBox>/gu)];
    expect(old.map((m) => m[0].includes('<w:checked w:val="1"/>'))).toEqual([
      option === 'الهاتف',
      option === 'الزيارة',
    ]);
  });

  it('leaves no half of a field behind', () => {
    const xml = inspectWordForm(
      fillPaper(
        file,
        answer({ الاسم: 'ريم', 'نوع الوقود': 'ديزل', ملاحظات: 'لا' }),
      ),
    )
      .get('word/document.xml')!
      .toString();
    const count = (type: string) =>
      xml.split(`w:fldCharType="${type}"`).length - 1;
    expect(count('begin')).toBe(3);
    expect(count('end')).toBe(3);
    expect(xml).not.toContain('اكتب الاسم هنا</w:t>');
  });
});

describe('a line whose other parts are no place to write', () => {
  const t = (text: string) =>
    `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`;
  const paper = (line: string) =>
    new Map([
      [
        'word/document.xml',
        Buffer.from(
          `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p>${t('طلب')}</w:p><w:p>${line}</w:p></w:body></w:document>`,
        ),
      ],
    ]);
  const filled = (line: string, label: string, value: string) => {
    const parts = paper(line);
    const item = readPaperParts(parts).items.find((i) => i.label === label)!;
    return fillPaperParts(parts, {
      entries: [{ anchor: item.anchor, options: item.options, value }],
    });
  };
  const box = (words: string) =>
    `<w:r><w:pict><w:txbxContent><w:p>${t(words)}</w:p></w:txbxContent></w:pict></w:r>`;

  it('counts neither what a text box holds nor what was struck out', () => {
    const line = `${box('ملصق ______')}<w:del><w:r><w:t>______</w:t></w:r></w:del>${t('الاسم: ______')}`;
    expect(
      filled(line, 'الاسم', 'ريم').get('word/document.xml')!.toString(),
    ).toContain('الاسم:  ريم ');
  });

  it('does not take an arrow for a box', () => {
    const line = `<w:r><w:sym w:font="Wingdings" w:char="F0E0"/></w:r>${t(' هل سبق التأمين؟ ')}<w:r><w:sym w:font="Wingdings" w:char="F06F"/></w:r>${t(' نعم ')}<w:r><w:sym w:font="Wingdings" w:char="F06F"/></w:r>${t(' لا')}`;
    expect(
      filled(line, 'هل سبق التأمين؟', 'نعم')
        .get('word/document.xml')!
        .toString(),
    ).toMatch(/F0E0.*☒<\/w:t><\/w:r><w:r><w:t[^>]*> نعم .*F06F.* لا/u);
  });

  it('writes before a box that ends on another line, and breaks nothing', () => {
    const line = `${t('الاسم: ')}<w:r><w:fldChar w:fldCharType="begin"><w:ffData><w:textInput/></w:ffData></w:fldChar></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${t('سطر')}`;
    const xml = filled(line, 'الاسم', 'ريم')
      .get('word/document.xml')!
      .toString();
    expect(xml).toMatch(/ ريم <\/w:t><w:fldChar w:fldCharType="begin"/u);
    expect(xml).toContain('سطر');
  });

  it('takes an old box away with the question it was hidden with', () => {
    const line = `${t('أوافق ')}<w:r><w:fldChar w:fldCharType="begin"><w:ffData><w:checkBox/></w:ffData></w:fldChar></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
    const parts = paper(line);
    const { anchor } = readPaperParts(parts).items.at(-1)!;
    expect(
      words(
        paperBody(fillPaperParts(parts, { entries: [], hidden: [anchor] })),
      ).join(''),
    ).toBe('طلب');
  });
});
