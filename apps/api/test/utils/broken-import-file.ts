import type { ImportReasonCode } from '../../src/modules/customer/import/import-row.config';
import type { RowForFile } from '../../src/modules/customer/import/import-workbook.writer';
import { MAX_SENIOR_MANAGERS } from '../../src/modules/customer/dto/screening-identity.dto-parts';

/**
 * THE DELIBERATELY BROKEN FILE — forty customer rows with every kind of error, and four policies.
 *
 * One list, two uses: the api e2e builds a fresh file from it, and `docs/walkthrough/استيراد-…xlsx`
 * is the same list written once, for the live act and for whoever walks the screen by hand.
 *
 * Every person, company and number here is made up.
 */
export interface BrokenRow extends RowForFile {
  /** The codes the row is refused with; empty when it lands. */
  refusedFor: readonly ImportReasonCode[];
}

type Cells = Record<string, string>;

export function brokenImportRows(input: {
  /** Makes the names and numbers of one run its own; the committed file uses `''`. */
  tag: string;
  /** The numbers of the run where the names carry none; the tag's own digits otherwise. */
  numbers?: string;
  insurer: string;
  line: string;
}): BrokenRow[] {
  const { tag } = input;
  const digits = (input.numbers ?? tag).replace(/\D/g, '');
  // Ten digits, whatever the tag: the last eight of the run and two of the row.
  const national = (n: number) =>
    `${`00000000${digits}7`.slice(-8)}${String(n).padStart(2, '0')}`;
  const named = (family: string) => (tag ? `${family} ${tag}` : family);

  const person = (given: string, family: string, more: Cells = {}): Cells => ({
    givenName: given,
    fatherName: 'سليم',
    grandfatherName: 'عادل',
    familyName: named(family),
    ...more,
  });
  const company = (name: string, more: Cells = {}): Cells => ({
    legalName: named(name),
    ...more,
  });
  const registration = (n: number) => `R${digits || '2026'}${n}`;
  const COMPLETE_PERSON: Cells = {
    nationality: 'الأردن',
    nationalId: national(1),
    dateOfBirth: '1988-04-12',
    placeOfBirth: 'إربد',
    contactPhone: '0795550101',
    contactEmail: 'maysa@example.com',
    currentAddress: 'إربد، شارع الجامعة، بناية 4',
    permanentAddress: 'إربد، شارع الجامعة، بناية 4',
    country: 'الأردن',
    relationshipPurpose: 'تأمين مركبة',
  };
  const COMPLETE_COMPANY: Cells = {
    registrationNumber: registration(1),
    establishmentNationalNumber: '200555101',
    legalForm: 'شركة ذات مسؤولية محدودة',
    capitalAmount: '50000',
    registrationDate: '2012-06-01',
    nationality: 'الأردن',
    registeredAddress: 'عمّان، شارع المدينة المنورة',
    natureOfBusiness: 'تجارة أدوات منزلية',
    seniorManagementNames: 'نبيل سليم الحوراني، سهى رائد التل',
    country: 'الأردن',
    relationshipPurpose: 'تأمين المستودع',
    contactPhone: '065550101',
    contactEmail: 'office@example.com',
  };
  const PASSPORT = `X${digits || '20264'}9`;

  const rows: BrokenRow[] = [];
  const add =
    (sheet: RowForFile['sheet']) =>
    (values: Cells, ...refusedFor: ImportReasonCode[]) =>
      rows.push({ sheet, values, refusedFor });

  const individual = add('INDIVIDUALS');
  individual(person('ميساء', 'الحوراني', COMPLETE_PERSON));
  individual(person('رامي', 'العبادي'));
  individual({ ...person('', 'الزعبي') }, 'REQUIRED');
  individual({ ...person('هالة', ''), familyName: '' }, 'REQUIRED');
  individual(
    person('جمال', 'الشرع', { nationality: 'بلاد الواق واق' }),
    'UNKNOWN_CHOICE',
  );
  individual(
    person('سناء', 'القضاة', {
      nationality: 'الأردن',
      nationalId: '990101234',
    }),
    'BAD_NATIONAL_NUMBER',
  );
  individual(
    person('عمر', 'الفاعوري', { dateOfBirth: '31/02/1990' }),
    'BAD_DATE',
  );
  individual(
    person('لانا', 'المومني', { dateOfBirth: '2099-01-01' }),
    'DATE_IN_FUTURE',
  );
  individual(
    person('زيد', 'الخصاونة', { dateOfBirth: 'ربيع سنة 1985' }),
    'BAD_DATE',
  );
  individual(
    person('كريم', 'منصور', { nationality: 'مصر', nationalId: '12' }),
    'TOO_SHORT',
  );
  individual(
    person('دانا', 'الطراونة', { contactEmail: 'dana.example.com' }),
    'BAD_EMAIL',
  );
  individual(person('فارس', 'البطاينة', { contactPhone: '079' }), 'TOO_SHORT');
  individual(person('ميساء', 'الحوراني'), 'NAME_ALREADY_RECORDED');
  individual(
    person('نور', 'العمري', {
      nationality: 'الأردن',
      nationalId: national(1),
    }),
    'NATIONAL_NUMBER_TWICE_IN_FILE',
  );
  individual(
    person('ياسين', 'حداد', { nationality: 'سوريا', passportNumber: PASSPORT }),
  );
  individual(
    person('إلياس', 'نصّار', {
      nationality: 'سوريا',
      passportNumber: PASSPORT,
    }),
    'PASSPORT_ALREADY_RECORDED',
  );
  individual(
    person('رنا', 'الروسان', { languagePreference: 'لغة الإشارة' }),
    'UNKNOWN_CHOICE',
  );
  individual(person('وليد', 'عبيدات', { currentAddress: 'ع' }), 'TOO_SHORT');
  individual(person('ا'.repeat(151), 'المجالي'), 'TOO_LONG');
  individual(person('سوسن', 'الشوابكة', { contactPhone: '#N/A' }), 'BAD_CELL');
  individual(
    person('باسل', 'الدباس', { responsibleEmployee: 'موظف ترك العمل' }),
  );
  individual(person('مثال: سامر', 'الكيلاني'), 'STILL_AN_EXAMPLE');
  individual(
    person('هيثم', 'الرواشدة', {
      nationality: 'الأردن',
      nationalId: '123456',
      dateOfBirth: 'غير معروف',
      contactEmail: 'هيثم@',
    }),
    'BAD_DATE',
    'BAD_EMAIL',
    'BAD_NATIONAL_NUMBER',
  );

  const firm = add('COMPANIES');
  firm(company('شركة الأفق الأخضر للتجارة', COMPLETE_COMPANY));
  firm(company('مؤسسة الندى للمقاولات'));
  firm({ registrationNumber: registration(3) }, 'REQUIRED');
  firm(
    company('شركة الأفق الجديد', { registrationNumber: registration(1) }),
    'REGISTRATION_ALREADY_RECORDED',
  );
  firm(company('مؤسسة الندى للمقاولات'), 'COMPANY_ALREADY_RECORDED');
  firm(
    company('شركة السنابل', {
      registrationNumber: registration(6),
      capitalAmount: 'خمسون ألفاً',
    }),
    'BAD_AMOUNT',
  );
  firm(company('شركة المرجان', { capitalAmount: '1500.1234' }), 'BAD_AMOUNT');
  firm(company('شركة الصفوة', { legalForm: 'دكّان' }), 'UNKNOWN_CHOICE');
  firm(
    company('شركة الرواد', { registrationDate: '2098-12-31' }),
    'DATE_IN_FUTURE',
  );
  firm(
    company('شركة الإدارة الكبيرة', {
      seniorManagementNames: Array.from(
        { length: MAX_SENIOR_MANAGERS + 1 },
        (_, i) => `مدير رقم ${i + 1}`,
      ).join('، '),
    }),
    'TOO_MANY_NAMES',
  );

  const owner = add('OWNERS');
  const of = (n: number, more: Cells): Cells => ({
    companyRegistrationNumber: registration(n),
    isPep: 'لا',
    ...more,
  });
  const NABIL: Cells = {
    ...person('نبيل', 'الحوراني'),
    nationality: 'الأردن',
    nationalId: national(2),
    address: 'عمّان، تلاع العلي',
    ownershipPercent: '100',
    isAuthorizedSignatory: 'نعم',
  };
  owner(of(1, NABIL));
  owner(of(1, person('نبيل', 'الحوراني')), 'OWNER_ALREADY_RECORDED');
  owner(of(9, person('سهى', 'التل')), 'OWNER_COMPANY_NOT_FOUND');
  owner(of(1, { ...person('رائد', 'التل'), isPep: '' }), 'REQUIRED');
  owner(
    of(1, { ...person('مها', 'التل'), ownershipPercent: '140' }),
    'BAD_PERCENT',
  );
  owner(of(6, person('خلدون', 'السنابل')), 'OWNER_COMPANY_NOT_FOUND');
  owner({ ...person('غادة', 'السنابل'), isPep: 'لا' }, 'REQUIRED');

  const policy = add('POLICIES');
  const cover = (n: number, more: Cells = {}): Cells => ({
    policyNumber: `P-${digits || '2026'}-${n}`,
    customer: named('شركة الأفق الأخضر للتجارة'),
    insurer: input.insurer,
    line: input.line,
    startDate: '2026-02-01',
    // Only a policy in force comes in, so its end is far ahead.
    endDate: '2029-12-31',
    premium: '420.500',
    ...more,
  });
  policy(cover(1));
  policy(cover(2, { endDate: '2025-01-31' }), 'END_BEFORE_START');
  policy(cover(3, { insurer: 'شركة لا وجود لها' }), 'UNKNOWN_CHOICE');
  policy(
    cover(4, { policyNumber: '', premium: 'مجاناً' }),
    'REQUIRED',
    'BAD_AMOUNT',
  );
  return rows;
}
