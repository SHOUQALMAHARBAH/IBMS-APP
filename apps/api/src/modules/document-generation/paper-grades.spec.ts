import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPlainWorkbook } from '../../common/plain-workbook';
import { readZip } from '../insurer/word-form/zip-reader';
import {
  gradeLine,
  gradeOf,
  PAPER_GRADES,
  withGradeLine,
} from './paper-grades.config';

const SRC = join(__dirname, '..', '..');
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))
  .map((f) => ({
    name: relative(SRC, join(SRC, f)).split(sep).join('/'),
    text: readFileSync(join(SRC, f), 'utf8'),
  }));
const filesWith = (what: RegExp) =>
  files
    .filter((f) => what.test(f.text))
    .map((f) => f.name)
    .sort();

describe('every file that leaves the system says its grade', () => {
  /*
   * The two engines cannot be called without a kind: the compiler asks for it. What is left is a file made
   * by another way, and that is a new name in one of these lists.
   */
  it('has one way to a PDF', () => {
    expect(filesWith(/\.pdf\(/)).toEqual([
      'modules/document-generation/pdf-renderer.service.ts',
    ]);
  });

  it('has two writers of Excel sheets, and both write the line', () => {
    const writers = filesWith(/<worksheet /);
    expect(writers).toEqual([
      'common/plain-workbook.ts',
      'modules/customer/import/import-workbook.writer.ts',
    ]);
    for (const name of writers)
      expect(files.find((f) => f.name === name)?.text).toContain(
        'gradeFooterXml(',
      );
  });

  it('packs files of its own in the office’s export and in the Word papers, and nowhere else', () => {
    expect(filesWith(/\bwriteZip\(/)).toEqual([
      'common/plain-workbook.ts',
      'modules/customer/import/import-workbook.writer.ts',
      'modules/insurer/word-form/word-form-writer.ts',
      'modules/insurer/word-form/word-paper-writer.ts',
      // A Word copy of a form: it is for the office to change, so it carries no line of ours.
      'modules/office-form/built-form-docx.ts',
      'modules/office-form/form-paper.service.ts',
      'modules/office-export/office-export-writer.ts',
      'modules/office-export/office-export.service.ts',
    ]);
  });

  it('keeps no kind that no paper uses', () => {
    const all = files
      .filter((f) => !f.name.endsWith('paper-grades.config.ts'))
      .map((f) => f.text)
      .join('\n');
    expect(
      Object.keys(PAPER_GRADES).filter((kind) => !all.includes(`'${kind}'`)),
    ).toEqual([]);
  });
});

describe('the line itself', () => {
  const page = (lang: string) =>
    `<!doctype html><html lang="${lang}"><head><title>t</title></head><body><main>كما هو</main></body></html>`;

  it('stands in the margin of the page and leaves the paper as it was', () => {
    const out = withGradeLine(page('ar'), 'INVOICE');
    expect(out).toContain('content: "مستوى التصنيف: سرّي"');
    expect(out.replace(/<style>[^<]*<\/style>/, '')).toBe(page('ar'));
  });

  it('is in the language of its paper', () => {
    expect(withGradeLine(page('en'), 'INVOICE')).toContain(
      'Classification: Confidential',
    );
  });

  it('takes a grade where it depends on what was written', () => {
    expect(gradeOf('HIGHLY_CONFIDENTIAL')).toBe('HIGHLY_CONFIDENTIAL');
    expect(gradeLine('HIGHLY_CONFIDENTIAL')).toBe('مستوى التصنيف: سرّي جداً');
  });

  it('is under every printed sheet, and above the table where there are lines above it', () => {
    const rows = { header: ['أ'], rows: [['ب']] };
    const parts = readZip(
      buildPlainWorkbook(
        [
          { name: '1', notes: ['المكتب'], ...rows },
          { name: '2', ...rows },
        ],
        'LEDGER_STATEMENT',
      ),
      { maxEntries: 20, maxUnpackedBytes: 1_000_000 },
    );
    const sheet = (n: number) =>
      String(parts.get(`xl/worksheets/sheet${n}.xml`));
    const line = 'مستوى التصنيف: سرّي';
    expect(sheet(1).split(line)).toHaveLength(3);
    expect(sheet(2).split(line)).toHaveLength(2);
    expect(sheet(2)).toContain(`<oddFooter>&amp;C${line}</oddFooter>`);
  });
});
