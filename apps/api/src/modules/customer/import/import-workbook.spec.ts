import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { brokenImportRows } from '../../../../test/utils/broken-import-file';
import { COMMITTED_LISTS as LISTS } from '../../../../test/utils/broken-import-lists';
import { readZip } from '../../insurer/word-form/zip-reader';
import { writeZip } from '../../insurer/word-form/word-form-writer';
import {
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  IMPORT_SHEETS,
} from './import-template.config';
import { checkRow } from './import-row.config';
import {
  ImportFileRefused,
  readImportWorkbook,
  serialToIsoDate,
} from './import-workbook.reader';
import { buildImportWorkbook, type RowForFile } from './import-workbook.writer';

const LIMITS = { maxEntries: 200, maxUnpackedBytes: 60_000_000 };

const refusalOf = (file: Buffer): ImportFileRefused => {
  try {
    readImportWorkbook(file);
  } catch (err) {
    if (err instanceof ImportFileRefused) return err;
    throw err;
  }
  throw new Error('the file was read');
};
/** The template with one part changed: what an edited or a hostile file is. */
const edited = (part: string, change: (xml: string) => string, more = {}) => {
  const parts = readZip(buildImportWorkbook(LISTS, [PERSON]), LIMITS);
  const xml = parts.get(part);
  if (!xml) throw new Error(`no part ${part}`);
  parts.set(part, Buffer.from(change(xml.toString('utf8'))));
  for (const [name, text] of Object.entries(more)) {
    parts.set(name, Buffer.from(text as string));
  }
  return writeZip(parts);
};
const PERSON: RowForFile = {
  sheet: 'INDIVIDUALS',
  values: {
    givenName: 'ليلى',
    familyName: 'الخطيب',
    nationality: 'الأردن',
    dateOfBirth: '1990-05-17',
  },
};
const FIRST_SHEET = 'xl/worksheets/sheet1.xml';

describe('the template', () => {
  it('has the five sheets, the hidden list, and nothing to import', () => {
    const parts = readZip(buildImportWorkbook(LISTS), LIMITS);
    const workbook = (parts.get('xl/workbook.xml') as Buffer).toString('utf8');
    for (const name of [
      'الأفراد',
      'الشركات',
      'مالكو الشركات',
      'الوثائق السارية',
      'التعليمات',
    ]) {
      expect(workbook).toContain(`name="${name}"`);
    }
    expect(refusalOf(buildImportWorkbook(LISTS)).code).toBe(
      'IMPORT_FILE_HAS_NO_DATA_ROWS',
    );
  });

  it('offers a list under every column that has one, and shows no code', () => {
    const parts = readZip(buildImportWorkbook(LISTS), LIMITS);
    IMPORT_SHEETS.forEach(({ columns }, i) => {
      const xml = (
        parts.get(`xl/worksheets/sheet${i + 1}.xml`) as Buffer
      ).toString('utf8');
      const lists = columns.flatMap((c) => (c.list ? [c.list] : []));
      for (const list of lists) {
        expect(xml).toContain(`<formula1>list_${list}</formula1>`);
      }
    });
    const all = [...parts.values()].map((b) => b.toString('utf8')).join('');
    for (const code of ['LIMITED_LIABILITY', '>JO<', '>AR<', '>CALL<', 'u-1']) {
      expect(all).not.toContain(code);
    }
  });
});

describe('reading it back', () => {
  it('returns each row with its sheet and its own line', () => {
    const rows = readImportWorkbook(buildImportWorkbook(LISTS, [PERSON]));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      sheet: 'INDIVIDUALS',
      line: 2,
      cells: { givenName: 'ليلى', passportNumber: '' },
    });
    expect(rows[0].reference).toBeUndefined();
  });

  it('carries the refused row it was, and never reads the reason as a cell', () => {
    const refused = { reason: 'أدخل اسم العائلة.', reference: 'row-7' };
    const [row] = readImportWorkbook(
      buildImportWorkbook(LISTS, [{ ...PERSON, refused }]),
    );
    expect(row.reference).toBe('row-7');
    expect(Object.values(row.cells)).not.toContain(refused.reason);
  });

  it('reads a date Excel stored as a number', () => {
    expect(serialToIsoDate(33010, false)).toBe('1990-05-17');
    const file = edited(FIRST_SHEET, (xml) =>
      xml.replace(
        /<c r="(\w+)" s="(\d+)" t="inlineStr"><is><t xml:space="preserve">1990-05-17<\/t><\/is><\/c>/,
        '<c r="$1" s="$2"><v>33010</v></c>',
      ),
    );
    expect(readImportWorkbook(file)[0].cells.dateOfBirth).toBe('1990-05-17');
  });
});

describe('a template an office filled before the kind of entity was a column', () => {
  const withoutKind = (heading: RegExp) => {
    const parts = readZip(
      buildImportWorkbook(LISTS, [
        { sheet: 'COMPANIES', values: { legalName: 'شركة قديمة' } },
      ]),
      LIMITS,
    );
    const part = 'xl/worksheets/sheet2.xml';
    const xml = (parts.get(part) as Buffer).toString('utf8');
    const column = heading.exec(xml)?.[1];
    if (!column) throw new Error('no such heading');
    parts.set(
      part,
      Buffer.from(
        xml.replace(
          new RegExp(`<c r="${column}\\d+"[^>]*?(/>|>.*?</c>)`, 'g'),
          '',
        ),
      ),
    );
    return writeZip(parts);
  };

  it('is read, and the row is a company', () => {
    const [row] = readImportWorkbook(
      withoutKind(/<c r="([A-Z]+)1"[^>]*><is><t[^>]*>نوع الجهة/),
    );
    expect(row.cells).toMatchObject({
      legalName: 'شركة قديمة',
      entityKind: '',
    });
  });

  it('and any other column missing is still refused', () => {
    expect(
      refusalOf(withoutKind(/<c r="([A-Z]+)1"[^>]*><is><t[^>]*>الشكل القانوني/))
        .code,
    ).toBe('IMPORT_COLUMN_MISSING');
  });
});

describe('what is refused whole', () => {
  const cell = (inside: string) =>
    edited(FIRST_SHEET, (xml) =>
      xml
        .replace(
          '<is><t xml:space="preserve">ليلى</t></is></c>',
          `<is><t>ليلى</t></is></c>`,
        )
        .replace(/<c r="A2"([^>]*)>.*?<\/c>/, `<c r="A2"$1>${inside}</c>`),
    );
  it.each([
    [
      'a text file',
      () => Buffer.from('الاسم,العائلة\nليلى,الخطيب'),
      'IMPORT_NOT_EXCEL',
    ],
    [
      'a formula',
      () => cell('<f>HYPERLINK("http://x")</f><v>1</v>'),
      'IMPORT_HAS_FORMULA',
    ],
    [
      'macros',
      () =>
        edited('xl/workbook.xml', (x) => x, { 'xl/vbaProject.bin': 'macro' }),
      'IMPORT_HAS_MACROS',
    ],
    [
      'a link to another file',
      () =>
        edited('xl/_rels/workbook.xml.rels', (x) =>
          x.replace(
            '</Relationships>',
            '<Relationship Id="rId99" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/externalLink" Target="file:///c:/other.xlsx" TargetMode="External"/></Relationships>',
          ),
        ),
      'IMPORT_HAS_EXTERNAL_CONTENT',
    ],
    [
      'a renamed sheet',
      () => edited('xl/workbook.xml', (x) => x.replace('"الأفراد"', '"ناس"')),
      'IMPORT_SHEET_UNKNOWN',
    ],
    [
      'a renamed column',
      () => edited(FIRST_SHEET, (x) => x.replace('>الاسم الأول *<', '>الاسم<')),
      'IMPORT_COLUMN_UNKNOWN',
    ],
  ])('%s', (_name, file, code) => {
    expect(refusalOf(file()).code).toBe(code);
  });

  it('more rows or more bytes than the limit, and says the limit', () => {
    const tooMany = refusalOf(
      buildImportWorkbook(
        LISTS,
        Array.from({ length: IMPORT_MAX_ROWS + 1 }, () => PERSON),
      ),
    );
    expect(tooMany.code).toBe('IMPORT_FILE_TOO_MANY_ROWS');
    expect(tooMany.params.limit).toBe(String(IMPORT_MAX_ROWS));
    const tooLarge = refusalOf(Buffer.alloc(IMPORT_MAX_BYTES + 1, 1));
    expect(tooLarge.code).toBe('IMPORT_FILE_TOO_LARGE');
    expect(tooLarge.params.limit).toBe('5');
  });
});

/**
 * The committed file is what a person walks the screen with, and what the live act uploads.
 * `WRITE_IMPORT_FIXTURE=1` writes it again after the list changes.
 */
describe('docs/walkthrough/customer-import-40-rows.xlsx', () => {
  const PATH = join(
    __dirname,
    '../../../../../../docs/walkthrough/customer-import-40-rows.xlsx',
  );
  const rows = brokenImportRows({
    tag: '',
    insurer: 'بترا للتكافل',
    line: 'تأمين السفر',
  });
  if (process.env.WRITE_IMPORT_FIXTURE) {
    writeFileSync(PATH, buildImportWorkbook(LISTS, rows));
  }

  it('is forty customer rows, and holds exactly the list', () => {
    expect(rows.filter((r) => r.sheet !== 'POLICIES')).toHaveLength(40);
    expect(existsSync(PATH)).toBe(true);
    const read = readImportWorkbook(readFileSync(PATH));
    expect(read).toHaveLength(rows.length);
    read.forEach((row, i) => {
      expect(row.sheet).toBe(rows[i].sheet);
      for (const [field, value] of Object.entries(rows[i].values)) {
        expect(row.cells[field], `row ${i} ${field}`).toBe(value);
      }
    });
  });

  it('is refused row by row for what each row says it is wrong with', () => {
    // The ones that need the office's own book are asked by the api e2e.
    const NEEDS_THE_BOOK = /ALREADY_RECORDED|TWICE_IN_FILE|COMPANY_NOT_FOUND/;
    const read = readImportWorkbook(readFileSync(PATH));
    read.forEach((row, i) => {
      const { reasons } = checkRow({
        ...row,
        lists: LISTS,
        today: '2026-12-27',
      });
      expect(
        reasons.map((r) => r.code).sort(),
        `${row.sheet} line ${row.line}`,
      ).toEqual(
        rows[i].refusedFor.filter((c) => !NEEDS_THE_BOOK.test(c)).sort(),
      );
    });
  });
});
