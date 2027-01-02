import { describe, expect, it } from 'vitest';
import { paperBody } from './word-paper-html';
import { readPaperParts, type PaperItem } from './word-paper-reader';
import {
  fillPaperParts,
  inItsOwnOrder,
  type PaperFill,
} from './word-paper-writer';

/**
 * PAPERS DRAWN IN OTHER WAYS than the owner's fourteen: nothing that stands on one is dropped in silence, and
 * nothing it holds writes itself into the page.
 */
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const p = (text: string) =>
  `<w:p><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
type Cell = string | string[] | { raw: string; look?: string };
const tc = (cell: Cell) =>
  typeof cell === 'object' && !Array.isArray(cell)
    ? `<w:tc><w:tcPr>${cell.look ?? ''}</w:tcPr>${cell.raw}</w:tc>`
    : `<w:tc>${[cell].flat().map(p).join('')}</w:tc>`;
const table = (...rows: Cell[][]) =>
  `<w:tbl>${rows.map((r) => `<w:tr>${r.map(tc).join('')}</w:tr>`).join('')}</w:tbl>`;
const paper = (...blocks: string[]) =>
  new Map([
    [
      'word/document.xml',
      Buffer.from(
        `<w:document xmlns:w="${W_NS}"><w:body>${p('طلب تأمين')}${p('أولاً: البيانات')}${blocks.join('')}</w:body></w:document>`,
      ),
    ],
  ]);
const read = (...blocks: string[]): PaperItem[] =>
  readPaperParts(paper(...blocks)).items.slice(1);
const short = (items: PaperItem[]) =>
  items.map((i) => [i.kind, i.label, i.doubt]);
const fill = (blocks: string[], input: Partial<PaperFill>) =>
  fillPaperParts(paper(...blocks), { entries: [], ...input })
    .get('word/document.xml')!
    .toString('utf8')
    .replace(/<\/w:tc>/gu, '|')
    .replace(/<\/w:tr>/gu, '\n')
    .split(/<[^>]+>/u)
    .join('');

describe('a table whose words stand after the place to write in', () => {
  it('gives each name the cell before it, and asks a person to check', () => {
    const rows = [
      ['', 'الاسم الكامل'],
      ['', 'المهنة'],
    ];
    const items = read(table(...rows));
    expect(short(items)).toEqual([
      ['FIELD', 'الاسم الكامل', 'TABLE_SHAPE'],
      ['FIELD', 'المهنة', 'TABLE_SHAPE'],
    ]);
    const filled = fill([table(...rows)], {
      entries: items.map((i, n) => ({
        anchor: i.anchor,
        options: [],
        value: `جواب ${n}`,
      })),
    });
    expect(filled).toContain('جواب 0|الاسم الكامل|');
    expect(filled).toContain('جواب 1|المهنة|');
  });

  it('pairs four cells of a row backwards, each with its own', () => {
    const items = read(table(['', 'المدينة', '', 'الاسم']));
    expect(short(items)).toEqual([
      ['FIELD', 'الاسم', 'TABLE_SHAPE'],
      ['FIELD', 'المدينة', 'TABLE_SHAPE'],
    ]);
    expect(items.map((i) => i.anchor.cell?.at(-1))).toEqual([2, 0]);
  });

  it('reads the yes and the no before their question, and a box before its name', () => {
    const items = read(
      table(['☐ نعم ☐ لا', 'هل سبق التأمين؟'], ['☐', 'أوافق على الشروط']),
    );
    expect(items.map((i) => [i.label, i.dataType, i.doubt])).toEqual([
      ['هل سبق التأمين؟', 'YES_NO', 'TABLE_SHAPE'],
      ['أوافق على الشروط', 'TICK', null],
    ]);
  });

  it('keeps a table of lines whose numbers stand last', () => {
    const items = read(
      table(['العلاقة', 'الاسم', 'م'], ['', '', '1'], ['', '', '2']),
    );
    expect(short(items)).toEqual([
      ['GROUP', 'البيانات', 'TABLE_SHAPE'],
      ['FIELD', 'م', null],
      ['FIELD', 'الاسم', null],
      ['FIELD', 'العلاقة', null],
    ]);
    expect(items.slice(1).map((i) => i.anchor.column)).toEqual([2, 1, 0]);
  });

  it('says over a table of names and titles what its names are', () =>
    expect(
      read(
        table(
          ['مكان العمل', 'النوع', 'العدد'],
          ['عمّان', '', ''],
          ['إربد', '', ''],
        ),
      ).map((i) => [i.label, i.hint]),
    ).toEqual([
      ['عمّان — النوع', 'مكان العمل'],
      ['عمّان — العدد', 'مكان العمل'],
      ['إربد — النوع', 'مكان العمل'],
      ['إربد — العدد', 'مكان العمل'],
    ]));

  it('marks a row that only begins with an empty cell, and room left under words', () => {
    expect(short(read(table(['', 'الاسم', ''])))).toEqual([
      ['FIELD', 'الاسم', 'TABLE_SHAPE'],
    ]);
    expect(short(read(table(['ملاحظات'], [''], [''])))).toEqual([
      ['TEXT', 'ملاحظات', null],
      ['FIELD', '', 'NO_LABEL'],
    ]);
  });

  it('takes the rest of a cell drawn over two rows for no place to write', () => {
    const merged = (value: string): string =>
      `<w:vMerge${value && ` w:val="${value}"`}/>`;
    expect(
      short(
        read(
          table(
            [{ raw: p('المالك'), look: merged('restart') }, 'الاسم', ''],
            [{ raw: p(''), look: merged('') }, 'الهاتف', ''],
          ),
        ),
      ),
    ).toEqual([
      ['TEXT', 'المالك', 'TABLE_SHAPE'],
      ['FIELD', 'الاسم', null],
      ['FIELD', 'الهاتف', null],
    ]);
  });

  it('reads a numbered question with its boxes, and loses neither', () => {
    const items = read(
      table(
        ['١', 'هل يوجد حارس؟', '☐ نعم ☐ لا'],
        ['٢', 'اسم الحارس', ''],
        ['البند', 'هل يوجد إنذار؟', '☐ نعم ☐ لا'],
      ),
    );
    expect(items.map((i) => [i.label, i.dataType])).toEqual([
      ['هل يوجد حارس؟', 'YES_NO'],
      ['اسم الحارس', 'TEXT'],
      ['البند', null],
      ['هل يوجد إنذار؟', 'YES_NO'],
    ]);
  });
});

describe('a number on an Arabic line', () => {
  it.each([
    ['+962790000071', true],
    ['06 500 0000', true],
    ['******4292', true],
    ['2027-01-02', false],
    ['14500', false],
    ['شارع 12 +3', false],
    ['24-00000', false],
  ])('%s keeps its own order: marked %s', (value, marked) => {
    expect(inItsOwnOrder(value)).toBe(marked ? `\u200E${value}` : value);
  });
});

describe('what stands beside a box', () => {
  const other = '☐ سرقة ☐ حريق ☐ أخرى (حدّد): ______';

  it('is a field of its own, on a line and in a cell', () => {
    for (const block of [
      p(`التغطيات المطلوبة: ${other}`),
      table(['التغطيات المطلوبة', other]),
    ]) {
      const [choice, blank, ...rest] = read(block);
      expect(rest).toEqual([]);
      expect(choice).toMatchObject({
        dataType: 'CHOICES',
        options: ['سرقة', 'حريق', expect.stringContaining('أخرى')],
      });
      expect(blank).toMatchObject({
        kind: 'FIELD',
        label: 'التغطيات المطلوبة — أخرى (حدّد)',
      });
      const filled = fill([block], {
        entries: [
          { anchor: choice.anchor, options: choice.options, value: ['حريق'] },
          { anchor: blank.anchor, options: [], value: 'زلازل' },
        ],
      });
      expect(filled).toContain('☐ سرقة ☒ حريق ☐ أخرى (حدّد):  زلازل ');
    }
  });

  it('reads the line of a box that stands alone', () =>
    expect(short(read(p('☐ وكيل معتمد، اسمه: ____')))).toEqual([
      ['FIELD', 'وكيل معتمد، اسمه:', null],
      ['FIELD', 'وكيل معتمد، اسمه', null],
    ]));

  it('keeps the words, the lines and the table that share the cell', () => {
    const items = read(
      table([
        'هل سبق رفض الطلب؟',
        {
          raw:
            p('يرجى اختيار جواب واحد') +
            p('☐ نعم ☐ لا') +
            p('اسم الشركة: ____') +
            table(['السنة', '']),
        },
      ]),
    );
    expect(short(items)).toEqual([
      ['FIELD', 'هل سبق رفض الطلب؟', null],
      ['TEXT', 'يرجى اختيار جواب واحد', null],
      ['FIELD', 'هل سبق رفض الطلب؟ — اسم الشركة', null],
      ['FIELD', 'السنة', null],
    ]);
  });

  it('keeps the words of an answer cell that have no line of their own', () =>
    expect(
      short(read(table(['العنوان', ['كما في الهوية', '______']]))),
    ).toEqual([
      ['TEXT', 'كما في الهوية', null],
      ['FIELD', 'العنوان', null],
    ]));

  it('is not taken off the paper with what the office hid beside it', () => {
    const block = table(['الحالة', ['☐ جديد ☐ مستعمل', 'تاريخ الشراء: ____']]);
    const [choice, blank] = read(block);
    const filled = fill([block], {
      entries: [{ anchor: blank.anchor, options: [], value: '2026' }],
      hidden: [choice.anchor],
      shown: [blank.anchor],
    });
    expect(filled).toContain('تاريخ الشراء:  2026 ');
    expect(filled).not.toContain('الحالة');
  });

  it('ticks a single box for a yes, where the cell beside it asks', () => {
    const items = read(table(['صورة الرخصة', '☐ مرفقة'], ['عقد البيع', '☐']));
    expect(items.map((i) => [i.label, i.dataType, i.options])).toEqual([
      ['صورة الرخصة — مرفقة', 'TICK', []],
      ['عقد البيع', 'TICK', []],
    ]);
  });
});

describe('the page drawn from a file somebody sent', () => {
  const evil =
    'top&quot;&gt;&lt;script&gt;document.body.textContent=1&lt;/script&gt;';

  it('writes no word of the file inside a tag', () => {
    const attributes = (value: string) =>
      `<w:tcW w:w="${value}"/><w:gridSpan w:val="${value}"/><w:vMerge w:val="${value}"/><w:shd w:fill="${value}"/>` +
      `<w:tcBorders><w:top w:val="${value}" w:sz="${value}" w:color="${value}"/></w:tcBorders><w:vAlign w:val="${value}"/>`;
    const html = paperBody(
      paper(
        `<w:p><w:pPr><w:pStyle w:val="${evil}"/><w:jc w:val="${evil}"/><w:spacing w:before="${evil}" w:after="${evil}"/><w:shd w:fill="${evil}"/></w:pPr>` +
          `<w:r><w:rPr><w:color w:val="${evil}"/><w:sz w:val="${evil}"/><w:shd w:fill="${evil}"/></w:rPr><w:t>${evil}</w:t></w:r></w:p>`,
        table([{ raw: p('خلية'), look: attributes(evil) }]),
      ),
      { withPlaces: true },
    );
    expect(html).toContain('خلية');
    expect(html).not.toContain('<script');
    for (const tag of html.match(/<[^>]*>/gu) ?? [])
      expect(tag).not.toMatch(/script|textContent/u);
  });

  it('still puts a cell’s words in its middle or at its foot', () => {
    const at = (value: string) =>
      paperBody(
        paper(
          table([{ raw: p('خلية'), look: `<w:vAlign w:val="${value}"/>` }]),
        ),
      );
    expect(at('center')).toContain('vertical-align:middle');
    expect(at('bottom')).toContain('vertical-align:bottom');
    expect(at('constructor')).toContain('vertical-align:top');
  });
});
