import { describe, expect, it } from 'vitest';
import {
  decodeNationalListFile,
  parseNationalList,
  splitDelimited,
} from './national-list.config';

describe('MODULE 15 item 4 — reading the national list file', () => {
  it('reads a file whose first row names its columns, in any order', () => {
    const parsed = parseNationalList(
      'ملاحظات,الاسم,الرقم المرجعي\nقرار 1,أحمد سالم التجريبي,JO-1\n,"شركة, وهمية",JO-2\n',
    );
    expect(parsed.hadHeader).toBe(true);
    expect(parsed.records).toEqual([
      {
        sourceRecordId: 'JO-1',
        fullName: 'أحمد سالم التجريبي',
        listProgram: null,
        remarks: 'قرار 1',
      },
      {
        sourceRecordId: 'JO-2',
        fullName: 'شركة, وهمية',
        listProgram: null,
        remarks: null,
      },
    ]);
  });

  it('with no header the first column is the name, and a name with no reference gets a stable id', () => {
    const once = parseNationalList('سالم التجريبي\nمنى التجريبية\n');
    const again = parseNationalList('سالم التجريبي\nمنى التجريبية\n');
    expect(once.hadHeader).toBe(false);
    expect(once.records.map((r) => r.fullName)).toEqual([
      'سالم التجريبي',
      'منى التجريبية',
    ]);
    expect(once.records[0].sourceRecordId).toMatch(/^name-[0-9a-f]{24}$/);
    expect(again.records[0].sourceRecordId).toBe(
      once.records[0].sourceRecordId,
    );
  });

  it('counts a row with no name and a repeated reference, and reads neither', () => {
    const parsed = parseNationalList(
      'name;ref\nA Person;1\n;2\nB Person;1\n\n',
    );
    expect(parsed.records).toHaveLength(1);
    expect(parsed.skippedEmpty).toBe(1);
    expect(parsed.skippedDuplicate).toBe(1);
  });

  it('refuses bytes that are not text, and strips a byte-order mark', () => {
    expect(
      decodeNationalListFile(Buffer.from([0xff, 0xfe, 0x00, 0x41])),
    ).toBeNull();
    expect(
      decodeNationalListFile(Buffer.from('%PDF-1.4\u0000binary')),
    ).toBeNull();
    expect(decodeNationalListFile(Buffer.from('\ufeffالاسم\n'))).toBe(
      'الاسم\n',
    );
  });

  it('one pass: 200 thousand cells of one unterminated quote come back at once', () => {
    const started = Date.now();
    const rows = splitDelimited(`"${'a,'.repeat(200_000)}`, ',');
    expect(rows).toHaveLength(1);
    expect(Date.now() - started).toBeLessThan(2000);
  });
});
