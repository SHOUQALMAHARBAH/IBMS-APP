import type { OfficeFormItemKind, OfficeFormPurpose } from '@ibms/db';
import { identityFactOfLabel } from '../rfq/rfq-package.config';
import { defaultForms } from './default-forms.config';

/**
 * WHAT A FIELD IS IN THE SYSTEM — the word that lets the same question on two papers be one question.
 *
 * The list is what the owner's fourteen forms ask; a form of the office's own picks from it, so that
 * a box filled from the customer's file, or carried into the needs assessment, the request for quotes
 * or the insurer's form, is the same box whatever the paper calls it.
 */
const meaningsOf = (purpose: OfficeFormPurpose): ReadonlySet<string> =>
  new Set(
    defaultForms()
      .filter((f) => f.purpose === purpose)
      .flatMap((f) => f.items.flatMap((i) => i.meaning ?? [])),
  );

let application: ReadonlySet<string> | null = null;
let operation: ReadonlySet<string> | null = null;

export const knownMeanings = (
  purpose: OfficeFormPurpose,
): ReadonlySet<string> =>
  purpose === 'APPLICATION'
    ? (application ??= meaningsOf('APPLICATION'))
    : (operation ??= meaningsOf('OPERATION'));

/** One line of a table is one person: these fill together or not at all. */
export const TABLE_MEANING = /^(driver|insured|beneficiary)\./u;

export const sameWords = (text: string): string =>
  text
    .replace(/[\u064B-\u0652\u0640]/gu, '')
    .replace(/[أإآ]/gu, 'ا')
    .replace(/ة/gu, 'ه')
    .replace(/ى/gu, 'ي')
    .replace(/\([^()]*\)|[()]|[:：.،,؛*؟?/\\–—-]+/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();

const FACTS = {
  NATIONAL_NUMBER: 'customer.nationalNumber',
  ESTABLISHMENT_NUMBER: 'customer.registrationNumber',
  PHONE: 'customer.mobile',
  EMAIL: 'customer.email',
  ADDRESS: 'customer.address',
} as const;

const CUSTOMER_NAME =
  /^(اسم|الاسم)( (الكامل|الرباعي|القانوني|طالب التامين|مقدم الطلب|المومن له|المؤمن له|العميل|الشركه|المشترك))+$|^(name of (the )?(insured|applicant|proposer)|(applicant|insured|proposer)('s)? name)$/iu;

/** label → meaning, over the owner's forms, where every form that writes the label means one thing by it. */
const byLabel = (purpose: OfficeFormPurpose): ReadonlyMap<string, string> => {
  const found = new Map<string, string | null>();
  for (const form of defaultForms().filter((f) => f.purpose === purpose)) {
    for (const item of form.items) {
      if (item.meaning === null) continue;
      const key = `${item.groupKey === null ? '' : 'col:'}${sameWords(item.label)}`;
      const held = found.get(key);
      found.set(
        key,
        held === undefined || held === item.meaning ? item.meaning : null,
      );
    }
  }
  return new Map([...found].flatMap(([k, v]) => (v === null ? [] : [[k, v]])));
};

const indexes = new Map<OfficeFormPurpose, ReadonlyMap<string, string>>();

/** What the reader proposes for a field of a new paper; a person settles it on the review. */
export function proposeMeaning(
  purpose: OfficeFormPurpose,
  item: {
    kind: OfficeFormItemKind;
    label: string;
    dataType: string | null;
    inTable: boolean;
  },
): string | null {
  if (item.kind !== 'FIELD') return null;
  let index = indexes.get(purpose);
  if (!index) indexes.set(purpose, (index = byLabel(purpose)));
  const label = sameWords(item.label);
  const known = index.get(`${item.inTable ? 'col:' : ''}${label}`);
  // A column alone does not say whose table it is: «الاسم» is a driver's, an insured person's or a beneficiary's.
  if (known) return known;
  if (item.inTable || purpose !== 'APPLICATION') return null;
  const fact = identityFactOfLabel({
    labelAr: item.label,
    labelEn: null,
    dataType: 'TEXT',
  });
  if (fact) return FACTS[fact];
  return CUSTOMER_NAME.test(label) ? 'customer.name' : null;
}
