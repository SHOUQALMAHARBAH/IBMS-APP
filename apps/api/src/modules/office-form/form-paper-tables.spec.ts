import type { OfficeFormItem } from '@ibms/db';
import { describe, expect, it } from 'vitest';
import type { DocumentRepository } from '../../repositories/document.repository';
import type { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { inspectWordForm } from '../insurer/word-form/word-form-reader';
import { builtFormDocx } from './built-form-docx';
import { definitionItems } from './default-forms.config';
import { readPaper } from '../insurer/word-form/word-paper-reader';
import { FormPaperService, type PaperVersion } from './form-paper.service';

/** WHAT THE OFFICE ADDS TO ITS OWN PAPER IS PRINTED ON IT, a whole table with its lines included. */
const PAPER = builtFormDocx({
  title: 'طلب تأمين مركبة',
  subtitle: null,
  headerText: null,
  footerText: null,
  letterhead: [],
  values: new Map(),
  rows: new Map(),
  items: [
    ['s', 'SECTION', 'أولاً: المركبة', null],
    ['f', 'FIELD', 'لون المركبة', null],
    ['g', 'GROUP', 'السائقون', null],
    ['c', 'FIELD', 'اسم السائق', 'g'],
    ['d', 'FIELD', 'عمر السائق', 'g'],
    ['e', 'SECTION', 'ثانياً: الختام', null],
    ['h', 'FIELD', 'مكان التسليم', null],
  ].map(([key, kind, label, groupKey]) => ({
    key: key!,
    kind: kind as 'FIELD',
    label: label!,
    hint: null,
    dataType: kind === 'FIELD' ? 'TEXT' : null,
    options: [],
    groupKey,
  })),
});

const row = (over: Partial<OfficeFormItem>): OfficeFormItem =>
  ({
    kind: 'FIELD',
    hint: null,
    dataType: over.kind === 'GROUP' ? null : 'TEXT',
    options: [],
    hidden: false,
    groupKey: null,
    anchor: null,
    ...over,
    id: over.key,
  }) as OfficeFormItem;
const ofPaper = definitionItems(readPaper(PAPER)).map((i) =>
  row({ ...i, anchor: i.anchor as OfficeFormItem['anchor'] }),
);
const named = (label: string) => ofPaper.find((i) => i.label === label)!;

let drawn = '';
const service = new FormPaperService(
  {
    findById: () => Promise.resolve({ fileName: 'form.docx' }),
    findStoredContent: () =>
      Promise.resolve({ bytes: PAPER, contentType: 'docx' }),
  } as unknown as DocumentRepository,
  {
    renderHtmlToPdf: (html: string) => {
      drawn = html;
      return Promise.resolve(Buffer.from('%PDF-'));
    },
  } as unknown as PdfRendererService,
);
const version = (items: OfficeFormItem[]): PaperVersion => ({
  id: 'v',
  title: 'طلب تأمين مركبة',
  subtitle: null,
  headerText: null,
  footerText: null,
  builtInPaper: null,
  sourceDocumentId: 'd',
  items,
});
const answers = (given: Record<string, string[]>) =>
  new Map(
    Object.entries(given).map(([key, lines]) => [
      key,
      new Map(lines.map((value, i) => [i, value])),
    ]),
  );
async function both(items: OfficeFormItem[], given: Record<string, string[]>) {
  const docx = await service.docx(version(items), answers(given), []);
  await service.pdfOf(version(items), answers(given), []);
  const lines = (html: string, cell: RegExp, end: RegExp) =>
    html
      .replace(cell, '|')
      .replace(end, '\n')
      .split(/<[^>]+>|&nbsp;/u)
      .join('');
  return [
    lines(
      inspectWordForm(docx).get('word/document.xml')!.toString('utf8'),
      /<\/w:tc>/gu,
      /<\/w:tr>|<\/w:p>(?=<w:(tbl|p)\b)/gu,
    ),
    lines(drawn, /<\/t[dh]>/gu, /<\/tr>|<\/p>(?=<(table|p)\b)/gu),
  ];
}

describe('a table the office added to its paper', () => {
  const added = [
    row({ key: 'a001', kind: 'GROUP', label: 'السائقون الإضافيون' }),
    row({ key: 'a002', label: 'اسم السائق الإضافي', groupKey: 'a001' }),
    row({ key: 'a003', label: 'رقم رخصته', groupKey: 'a001' }),
    row({ key: 'a004', label: 'مخفي', groupKey: 'a001', hidden: true }),
  ];
  const at = ofPaper.indexOf(named('لون المركبة')) + 1;

  it('is printed where it was added, every line of it, in Word and in PDF', async () => {
    const papers = await both(ofPaper.toSpliced(at, 0, ...added), {
      a002: ['سالم', 'ليلى', 'عمر'],
      a003: ['11', '22', '33'],
      a004: ['سر'],
      [named('اسم السائق').key]: ['هند'],
    });
    for (const text of papers) {
      for (const line of [
        'اسم السائق الإضافي|رقم رخصته|',
        'سالم|11|',
        'ليلى|22|',
        'عمر|33|',
        'هند||',
      ])
        expect(text).toContain(line);
      expect(text.indexOf('السائقون الإضافيون')).toBeGreaterThan(
        text.indexOf('لون المركبة'),
      );
      expect(text.indexOf('عمر|33|')).toBeLessThan(text.indexOf('هند'));
      expect(text).not.toContain('مخفي');
      expect(text).not.toContain('سر|');
    }
  });

  it('stands empty on the paper that is filled by hand, and leaves it when it is hidden', async () => {
    const [word] = await both(ofPaper.toSpliced(at, 0, ...added), {});
    expect(word).toContain('رقم رخصته|\n||');
    for (const text of await both(
      [...ofPaper, { ...added[0], hidden: true }, ...added.slice(1)],
      { a002: ['سالم'] },
    ))
      expect(text).not.toContain('سالم');
  });

  it('prints a column added to a table of the paper beside whose line it is', async () => {
    const group = named('عمر السائق').groupKey;
    for (const text of await both(
      [...ofPaper, row({ key: 'a005', label: 'خبرته', groupKey: group })],
      {
        [named('اسم السائق').key]: ['هند', 'رامي'],
        a005: ['5 سنوات', '9 سنوات'],
      },
    )) {
      expect(text).toContain('اسم السائق|خبرته|');
      expect(text).toContain('رامي|9 سنوات|');
    }
  });

  it('prints the answer of a column that was taken out of its table', async () => {
    const age = named('عمر السائق');
    for (const text of await both(
      ofPaper.map((i) => (i === age ? { ...i, groupKey: null } : i)),
      { [age.key]: ['41'] },
    ))
      expect(text).toMatch(/عمر السائق:?\|41\|/u);
  });
});
