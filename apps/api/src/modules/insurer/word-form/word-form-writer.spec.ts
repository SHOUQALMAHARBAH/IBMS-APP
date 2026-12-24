import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inspectWordForm, readWordForm } from './word-form-reader';
import {
  buildPlainDocx,
  fillWordForm,
  serializeXml,
  UNPLACED_ANSWERS_HEADING,
  writeZip,
} from './word-form-writer';
import { parseXml } from './word-xml';
import { readZip } from './zip-reader';

const SAMPLES = join(__dirname, '../../../../../../docs/samples/word-forms');
const sample = (name: string): Buffer => readFileSync(join(SAMPLES, name));

/** Every piece of text in the main document, joined — what a person would read. */
function textOf(file: Buffer): string {
  const xml = (
    inspectWordForm(file).get('word/document.xml') as Buffer
  ).toString('utf8');
  return [...xml.matchAll(/<w:t[^>]{0,200}>([^<]*)<\/w:t>/g)]
    .map((m) => m[1])
    .join('|');
}

describe('MODULE 6 ITEM 5 — the answers are written into the insurer’s own Word file', () => {
  it('the zip this writes is read back by the reader, part for part', () => {
    const parts = new Map([
      ['a.xml', Buffer.from('<a/>')],
      ['مجلد/ب.xml', Buffer.from('x'.repeat(5000))],
    ]);
    const back = readZip(writeZip(parts), {
      maxEntries: 10,
      maxUnpackedBytes: 1e6,
    });
    expect([...back.keys()]).toEqual([...parts.keys()]);
    expect(back.get('مجلد/ب.xml')?.toString()).toBe('x'.repeat(5000));
  });

  it('XML out and in again is the same tree, special characters included', () => {
    const source =
      '<w:p xmlns:w="x" a="1 &amp; 2 &quot;q&quot;"><w:t xml:space="preserve"> a &lt; b &amp; c </w:t><w:br/></w:p>';
    const once = parseXml(source);
    expect(parseXml(serializeXml(once))).toEqual(once);
  });

  it.each([
    'sample-1-table.docx',
    'sample-2-underlined-blanks.docx',
    'sample-3-checkboxes.docx',
    'sample-5-with-a-hyperlink.docx',
    'sample-6-saved-by-libreoffice-table.docx',
    'sample-7-saved-by-libreoffice-checkboxes.docx',
  ])(
    '%s — every proposed field is filled AT ITS PLACE, none appended, and it is still a form',
    (name) => {
      const proposal = readWordForm(sample(name));
      expect(proposal.fields.length).toBeGreaterThan(0);
      const answers = proposal.fields.map((field, index) => ({
        label: (field.labelAr ?? field.labelEn) as string,
        dataType: field.dataType,
        value:
          field.dataType === 'BOOLEAN'
            ? 'true'
            : field.dataType === 'ENUM'
              ? field.options[field.options.length - 1]
              : `جواب${index + 1}`,
      }));
      const filled = fillWordForm(sample(name), answers);
      expect({ placed: filled.placed, appended: filled.appended }).toEqual({
        placed: answers.length,
        appended: 0,
      });
      // Still a Word document by the reader's own checks, with nothing it refuses.
      const text = textOf(filled.file);
      for (const answer of answers) {
        if (
          answer.dataType === 'TEXT' ||
          answer.dataType === 'NUMBER' ||
          answer.dataType === 'DATE'
        ) {
          expect(text).toContain(answer.value);
        }
      }
      if (
        answers.some((a) => a.dataType === 'BOOLEAN' || a.dataType === 'ENUM')
      ) {
        expect(text).toContain('☒');
      }
      expect(text).not.toContain(UNPLACED_ANSWERS_HEADING);
    },
  );

  it('⛔ an answer whose label is NOT in the file is appended at the end, never dropped', () => {
    const filled = fillWordForm(sample('sample-1-table.docx'), [
      {
        label: 'خانة غير موجودة في الملف',
        dataType: 'TEXT',
        value: 'قيمة باقية',
      },
    ]);
    expect({ placed: filled.placed, appended: filled.appended }).toEqual({
      placed: 0,
      appended: 1,
    });
    const text = textOf(filled.file);
    expect(text).toContain(UNPLACED_ANSWERS_HEADING);
    expect(text).toContain('قيمة باقية');
    expect(text).toContain('خانة غير موجودة في الملف');
  });

  it('an empty answer writes nothing and counts as neither', () => {
    const before = textOf(sample('sample-1-table.docx'));
    const proposal = readWordForm(sample('sample-1-table.docx'));
    const filled = fillWordForm(sample('sample-1-table.docx'), [
      {
        label: proposal.fields[0].labelAr as string,
        dataType: 'TEXT',
        value: '   ',
      },
    ]);
    expect({ placed: filled.placed, appended: filled.appended }).toEqual({
      placed: 0,
      appended: 0,
    });
    expect(textOf(filled.file)).toBe(before);
  });

  it('a document built here — the office’s own form, a letter — is a Word document the reader accepts', () => {
    const file = buildPlainDocx({
      title: 'نموذج المكتب',
      paragraphs: ['سطر أول & <ثانٍ>'],
      rows: [['اسم العميل', 'شركة تجريبية']],
    });
    const text = textOf(file);
    expect(text).toContain('نموذج المكتب');
    expect(text).toContain('شركة تجريبية');
    expect(text).toContain('سطر أول &amp; &lt;ثانٍ&gt;');
  });
});
