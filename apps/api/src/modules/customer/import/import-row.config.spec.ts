import { describe, expect, it } from 'vitest';
import {
  checkRow,
  IMPORT_REASON,
  looksLikeEmail,
  readDate,
  reasonText,
} from './import-row.config';
import { matchEmployee, staffChoices } from './import-lists.service';
import {
  CHANNEL_WORDS,
  IMPORT_SHEETS,
  LANGUAGE_WORDS,
  YES_NO_WORDS,
  type ImportLists,
} from './import-template.config';

const LISTS: ImportLists = {
  countries: [{ value: 'JO', ar: 'الأردن', also: ['Jordan', 'أردني'] }],
  legalForms: [],
  entityKinds: [
    { value: 'COMPANY', ar: 'شركة' },
    { value: 'GOVERNMENT', ar: 'جهة حكومية' },
  ],
  languages: LANGUAGE_WORDS,
  channels: CHANNEL_WORDS,
  yesNo: YES_NO_WORDS,
  employees: [],
  insurers: [],
  lines: [],
};
const check = (
  cells: Record<string, string>,
  sheet: 'INDIVIDUALS' | 'COMPANIES' | 'OWNERS' = 'INDIVIDUALS',
) => checkRow({ sheet, cells, lists: LISTS, today: '2026-12-27' });

describe('a row', () => {
  it('needs a name and nothing else', () => {
    expect(check({ givenName: 'ليلى', familyName: 'الخطيب' }).reasons).toEqual(
      [],
    );
    expect(check({ legalName: 'شركة' }, 'COMPANIES').reasons).toEqual([]);
  });

  it('says every fault at once', () => {
    const { reasons } = check({
      familyName: 'الخطيب',
      dateOfBirth: 'أمس',
      contactEmail: 'x',
    });
    expect(reasons.map((r) => r.code)).toEqual([
      'REQUIRED',
      'BAD_DATE',
      'BAD_EMAIL',
    ]);
  });

  it('reads Arabic digits, another spelling of a choice, and a bracketed amount', () => {
    const { values, reasons } = check({
      givenName: 'ليلى',
      familyName: 'الخطيب',
      nationality: ' اردني ',
      nationalId: '٩٩٠١٠١٢٣٤٥',
      dateOfBirth: '١٧/٥/١٩٩٠',
    });
    expect(reasons).toEqual([]);
    expect(values).toMatchObject({
      nationality: 'JO',
      nationalId: '9901012345',
      dateOfBirth: '1990-05-17',
    });
    expect(
      check({ legalName: 'شركة', capitalAmount: '50,000.500' }, 'COMPANIES')
        .values.capitalAmount,
    ).toBe('50000.500');
  });

  it('never writes «لا» for a political exposure nobody answered', () => {
    const { reasons } = check(
      {
        companyRegistrationNumber: '1',
        givenName: 'أحمد',
        familyName: 'الخطيب',
      },
      'OWNERS',
    );
    expect(reasons).toEqual([{ code: 'REQUIRED', field: 'isPep' }]);
  });

  it('never repeats the refused value itself', () => {
    const { reasons } = check({
      givenName: 'ليلى',
      familyName: 'الخطيب',
      nationality: 'الأردن',
      nationalId: '123456',
    });
    expect(JSON.stringify(reasons)).not.toContain('123456');
  });
});

describe('the kind of entity', () => {
  it('may be left empty, and is read by its word', () => {
    const plain = check({ legalName: 'شركة' }, 'COMPANIES');
    expect(plain).toMatchObject({ reasons: [], values: { entityKind: '' } });
    const body = check(
      { legalName: 'بلدية', entityKind: 'جهة حكومية' },
      'COMPANIES',
    );
    expect(body.reasons).toEqual([]);
    expect(body.values.entityKind).toBe('GOVERNMENT');
  });

  it('refuses what the kind has no place for, each by its own box', () => {
    const { reasons } = check(
      {
        legalName: 'بلدية',
        entityKind: 'جهة حكومية',
        registrationNumber: '100',
        capitalAmount: '5',
      },
      'COMPANIES',
    );
    expect(reasons).toEqual([
      { code: 'NOT_FOR_THIS_KIND', field: 'registrationNumber' },
      { code: 'NOT_FOR_THIS_KIND', field: 'capitalAmount' },
    ]);
  });
});

describe('dates and addresses', () => {
  it.each([
    ['1990-05-17', '1990-05-17'],
    ['17/5/1990', '1990-05-17'],
    ['1990/5/7', '1990-05-07'],
    ['31/02/1990', null],
    ['17/5/90', null],
    ['1890-01-01', null],
    ['05-1990', null],
  ])('%s', (typed, iso) => expect(readDate(typed)).toBe(iso));

  it.each([
    ['a@b.com', true],
    ['a@b', false],
    ['a@@b.com', false],
    ['@b.com', false],
    ['a b@c.com', false],
    ['a@b..com', false],
  ])('%s', (typed, ok) => expect(looksLikeEmail(typed)).toBe(ok));
});

describe('the responsible employee', () => {
  const staff = [
    { id: '1', fullName: 'رنا أحمد', email: 'rana@office.example' },
    { id: '2', fullName: 'سعيد علي', email: 'saeed1@office.example' },
    { id: '3', fullName: 'سعيد علي', email: 'saeed2@office.example' },
  ];
  it('is found by name whatever its hamza, and by e-mail', () => {
    expect(matchEmployee('رنا  احمد', staff).userId).toBe('1');
    expect(matchEmployee('SAEED2@office.example', staff).userId).toBe('3');
  });
  it('is not guessed between two of one name, and an unknown one is said', () => {
    expect(matchEmployee('سعيد علي', staff)).toMatchObject({
      userId: null,
      reason: { code: 'EMPLOYEE_AMBIGUOUS' },
    });
    expect(matchEmployee('سلمى', staff)).toMatchObject({
      userId: null,
      reason: { code: 'EMPLOYEE_NOT_FOUND', params: { typed: 'سلمى' } },
    });
    expect(matchEmployee('  ', staff)).toEqual({ userId: null });
  });
  it('is offered by e-mail where two share a name', () => {
    expect(staffChoices(staff).map((c) => c.ar)).toEqual([
      'رنا أحمد',
      'saeed1@office.example',
      'saeed2@office.example',
    ]);
  });
});

describe('the words', () => {
  it('fill every slot, in both languages, for every column', () => {
    const params = { min: 2, max: 9, name: 'س', line: 4, typed: 'ص' };
    for (const { sheet, columns } of IMPORT_SHEETS) {
      for (const code of Object.keys(
        IMPORT_REASON,
      ) as (keyof typeof IMPORT_REASON)[]) {
        const text = reasonText(sheet, {
          code,
          field: columns[0].field,
          params,
        });
        expect(`${text.ar}${text.en}`).not.toMatch(/[{}]/);
        expect(text.ar).not.toMatch(/[\u0660-\u0669]/);
      }
    }
  });
});
