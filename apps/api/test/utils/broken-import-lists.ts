import {
  CHANNEL_WORDS,
  LANGUAGE_WORDS,
  YES_NO_WORDS,
  type ImportLists,
} from '../../src/modules/customer/import/import-template.config';

/** The lists the committed broken file was written with; no database is needed for it. */
export const COMMITTED_LISTS: ImportLists = {
  countries: [
    { value: 'JO', ar: 'الأردن', also: ['Jordan', 'أردني'] },
    { value: 'EG', ar: 'مصر' },
    { value: 'SY', ar: 'سوريا' },
  ],
  legalForms: [{ value: 'LIMITED_LIABILITY', ar: 'شركة ذات مسؤولية محدودة' }],
  entityKinds: [
    { value: 'COMPANY', ar: 'شركة' },
    { value: 'GOVERNMENT', ar: 'جهة حكومية' },
    { value: 'NON_PROFIT', ar: 'جهة غير ربحية' },
    { value: 'OTHER', ar: 'جهة أخرى' },
  ],
  languages: LANGUAGE_WORDS,
  channels: CHANNEL_WORDS,
  yesNo: YES_NO_WORDS,
  employees: [{ value: 'u-1', ar: 'رنا الموظفة' }],
  insurers: [{ value: 'i-1', ar: 'بترا للتكافل' }],
  lines: [{ value: 'l-1', ar: 'تأمين السفر' }],
};
