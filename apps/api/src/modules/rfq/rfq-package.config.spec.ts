import { describe, expect, it } from 'vitest';
import {
  identityFactOfLabel,
  identityFactsWanted,
  prefillFromKnownFacts,
  type PackageFormField,
} from './rfq-package.config';

/*
 * OWNER DECISION 221 RULING 3 — «يُزاد رقم الهوية أو المنشأة والهاتف والبريد والعنوان» — and the
 * brief's condition on it: «Only when the box's label is unmistakable; otherwise leave it empty».
 *
 * Both sides of the boundary are named here, label by label: a wording that fills, and its
 * nearest neighbour that must not.
 */
const box = (
  labelAr: string | null,
  labelEn: string | null = null,
  dataType: PackageFormField['dataType'] = 'TEXT',
): PackageFormField => ({
  fieldKey: `k_${labelAr ?? labelEn}`,
  labelAr,
  labelEn,
  dataType,
  isRequired: false,
  options: [],
  displayOrder: 0,
});

const FACTS = {
  customerName: 'شركة الاختبار',
  requestNumber: 'RFQ-1',
  insuranceLine: 'الحريق',
  requestDate: '2027-01-10',
  identityFacts: {
    NATIONAL_NUMBER: '9001234567',
    ESTABLISHMENT_NUMBER: '200012345',
    PHONE: '0790000000',
    EMAIL: 'a@example.test',
    ADDRESS: 'عمّان، شارع الاختبار',
  },
} as const;

describe('identityFactOfLabel — the whole label, or nothing', () => {
  const fills: [string, ReturnType<typeof identityFactOfLabel>][] = [
    ['الرقم الوطني', 'NATIONAL_NUMBER'],
    ['الرقم الوطني:', 'NATIONAL_NUMBER'],
    ['الرَّقم الوطنيّ للمؤمَّن له', 'NATIONAL_NUMBER'],
    ['رقم الهوية', 'NATIONAL_NUMBER'],
    ['الرقم الوطني للمنشأة', 'ESTABLISHMENT_NUMBER'],
    ['رقم السجل التجاري', 'ESTABLISHMENT_NUMBER'],
    ['رقم الهاتف', 'PHONE'],
    ['هاتف طالب التأمين', 'PHONE'],
    ['رقم الموبايل', 'PHONE'],
    ['البريد الإلكتروني', 'EMAIL'],
    ['العنوان', 'ADDRESS'],
    ['عنوان المؤمن له', 'ADDRESS'],
  ];
  it.each(fills)('«%s» is unmistakable', (label, fact) => {
    expect(identityFactOfLabel(box(label))).toBe(fact);
  });

  const leavesEmpty = [
    'الرقم الوطني للسائق',
    'الرقم الوطني للمستفيد',
    'رقم هاتف جهة الاتصال في الطوارئ',
    'هاتف الوسيط',
    'عنوان العقار المؤمَّن عليه',
    'عنوان موقع الخطر',
    'عنوان العمل',
    'بريد الشركة الإلكتروني للمراسلات',
    'رقم الوثيقة',
    'رقم اللوحة',
    'الرقم',
    'ملاحظات حول العنوان',
  ];
  it.each(leavesEmpty)(
    '«%s» is somebody or something else — left empty',
    (label) => {
      expect(identityFactOfLabel(box(label))).toBeNull();
    },
  );

  it('English labels, on both sides', () => {
    expect(identityFactOfLabel(box(null, 'Phone'))).toBe('PHONE');
    expect(identityFactOfLabel(box(null, 'E-mail address'))).toBe('EMAIL');
    expect(identityFactOfLabel(box(null, 'Address of the insured'))).toBe(
      'ADDRESS',
    );
    expect(
      identityFactOfLabel(box(null, 'Emergency contact phone')),
    ).toBeNull();
    expect(identityFactOfLabel(box(null, 'Risk address'))).toBeNull();
  });

  it('the ARABIC label decides when the box has one — an English gloss cannot widen it', () => {
    expect(identityFactOfLabel(box('هاتف الطوارئ', 'Phone'))).toBeNull();
    expect(identityFactOfLabel(box('رقم الهاتف', 'Emergency number'))).toBe(
      'PHONE',
    );
  });

  it('a checkbox, a date or a choice is never one of the five', () => {
    expect(identityFactOfLabel(box('العنوان', null, 'BOOLEAN'))).toBeNull();
    expect(identityFactOfLabel(box('رقم الهاتف', null, 'DATE'))).toBeNull();
    expect(identityFactOfLabel(box('العنوان', null, 'ENUM'))).toBeNull();
  });
});

describe('prefillFromKnownFacts — decision 221/3', () => {
  it('fills the five from the customer’s file, and leaves the look-alikes empty', () => {
    const fields = [
      box('الرقم الوطني'),
      box('رقم السجل التجاري'),
      box('رقم الهاتف'),
      box('البريد الإلكتروني'),
      box('العنوان'),
      box('الرقم الوطني للسائق'),
      box('عنوان العقار المؤمَّن عليه'),
      box('رقم هاتف جهة الاتصال في الطوارئ'),
    ];
    const out = prefillFromKnownFacts(fields, FACTS);
    expect(out).toEqual({
      'k_الرقم الوطني': '9001234567',
      'k_رقم السجل التجاري': '200012345',
      'k_رقم الهاتف': '0790000000',
      'k_البريد الإلكتروني': 'a@example.test',
      k_العنوان: 'عمّان، شارع الاختبار',
    });
  });

  it('a fact the file does not hold fills nothing — never an empty string in a box', () => {
    const out = prefillFromKnownFacts([box('رقم الهاتف'), box('العنوان')], {
      ...FACTS,
      identityFacts: { PHONE: '' },
    });
    expect(out).toEqual({});
  });

  it('«Phone of proposer» gets the PHONE — the name rule matches «proposer» and must not win', () => {
    const field = box(null, 'Phone of proposer');
    expect(prefillFromKnownFacts([field], FACTS)).toEqual({
      [field.fieldKey]: '0790000000',
    });
  });

  it('the four earlier facts still fill as before', () => {
    const name = box('اسم المؤمن له الرباعي');
    const date = box('تاريخ الطلب', null, 'DATE');
    expect(prefillFromKnownFacts([name, date], FACTS)).toEqual({
      [name.fieldKey]: 'شركة الاختبار',
      [date.fieldKey]: '2027-01-10',
    });
  });

  it('identityFactsWanted names only what the form asks — so nothing encrypted is opened for nothing', () => {
    expect([
      ...identityFactsWanted([box('اسم العميل'), box('ملاحظات')]),
    ]).toEqual([]);
    expect(
      [...identityFactsWanted([box('رقم الهاتف'), box('العنوان')])].sort(),
    ).toEqual(['ADDRESS', 'PHONE']);
  });
});
