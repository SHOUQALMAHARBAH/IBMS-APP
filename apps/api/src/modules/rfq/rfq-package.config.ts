/*
 * MODULE 6 ITEMS 3 AND 5 — what a request for quotes carries to an insurance company.
 *
 * `RFQ_PACKAGE_DATA_CATEGORIES` is what the data-transfer row records as «categories». It is a
 * statement about the PACKAGE — the customer's name, how to reach him, and the description of
 * the risk he wants insured, as written in the form — and it changes only when the package does.
 * The web words each code in Arabic (`rfqDataCategory…`).
 */
export const RFQ_PACKAGE_DATA_CATEGORIES = [
  'IDENTITY',
  'CONTACT',
  'INSURANCE_REQUIREMENT',
  'RISK_DESCRIPTION',
] as const;

export interface PackageFormField {
  fieldKey: string;
  labelAr: string | null;
  labelEn: string | null;
  dataType: 'TEXT' | 'NUMBER' | 'DATE' | 'ENUM' | 'BOOLEAN';
  isRequired: boolean;
  options: string[];
  displayOrder: number;
}

/**
 * 🔴 «A company with no form gets the office's own form» (item 5). Twelve questions every
 * request answers whatever the line, in the order an underwriter reads them. The Arabic labels
 * are the engineer's (decision 191), registered in `docs/arabic-written-by-engineer.md` §٥٦.
 */
export const OFFICE_OWN_FORM_FIELDS: readonly PackageFormField[] = [
  ['customer_name', 'اسم طالب التأمين', 'TEXT', true],
  ['request_number', 'رقم طلب عروض الأسعار', 'TEXT', true],
  ['insurance_line', 'فرع التأمين المطلوب', 'TEXT', true],
  ['request_date', 'تاريخ الطلب', 'DATE', true],
  ['cover_start', 'تاريخ بدء التغطية المطلوب', 'DATE', false],
  ['cover_period', 'مدة التغطية المطلوبة', 'TEXT', false],
  ['sum_insured', 'مبلغ التأمين المطلوب بالدينار', 'NUMBER', false],
  ['risk_description', 'وصف الخطر أو المال المراد تأمينه', 'TEXT', false],
  ['risk_location', 'موقع الخطر', 'TEXT', false],
  ['claims_history', 'المطالبات في السنوات الثلاث الماضية', 'TEXT', false],
  ['current_insurer', 'شركة التأمين الحالية إن وُجدت', 'TEXT', false],
  ['notes', 'ملاحظات', 'TEXT', false],
].map(
  (
    [fieldKey, labelAr, dataType, isRequired],
    displayOrder,
  ): PackageFormField => ({
    fieldKey: fieldKey as string,
    labelAr: labelAr as string,
    labelEn: null,
    dataType: dataType as PackageFormField['dataType'],
    isRequired: isRequired as boolean,
    options: [],
    displayOrder,
  }),
);

export const OFFICE_OWN_FORM_TITLE = 'طلب عروض أسعار تأمين';

const NORMALISE = /[\u064B-\u0652\u0640]/g; // harakat and tatweel

function plain(label: string): string {
  return label.replace(NORMALISE, '').replace(/[أإآ]/g, 'ا').toLowerCase();
}

export interface KnownFacts {
  customerName: string;
  requestNumber: string;
  insuranceLine: string;
  /** `YYYY-MM-DD`. */
  requestDate: string;
  /**
   * 🔴 OWNER DECISION 221 RULING 3 — «يُزاد رقم الهوية أو المنشأة والهاتف والبريد والعنوان،
   * والموظف يراجعها قبل الإرسال». Each is absent when the customer's file does not hold it, and
   * an absent fact fills nothing.
   */
  identityFacts?: Partial<Record<IdentityFact, string>>;
}

export type IdentityFact =
  'NATIONAL_NUMBER' | 'ESTABLISHMENT_NUMBER' | 'PHONE' | 'EMAIL' | 'ADDRESS';

/**
 * 🔴 «ONLY WHEN THE BOX'S LABEL IS UNMISTAKABLE; OTHERWISE LEAVE IT EMPTY» (decision 221/3).
 *
 * The four facts above are matched by `includes`, which is right for a NAME — «اسم المؤمن له
 * الرباعي» is still the customer's name. It is wrong for these five: «هاتف جهة الاتصال في
 * الطوارئ», «الرقم الوطني للسائق» and «عنوان العقار المؤمَّن» each CONTAIN the word and are each
 * somebody or something else, and a box filled with the wrong person's number is a disclosure.
 *
 * So the WHOLE label must be one of the declared heads below, optionally followed by one of the
 * declared ways a form says «the customer». Anything else — one more word — is left for the
 * employee. A new wording is ADDED here, by name; the matcher is never loosened.
 */
const WHO: readonly string[] = [
  'للمؤمن له',
  'المؤمن له',
  'لطالب التأمين',
  'طالب التأمين',
  'للعميل',
  'العميل',
  'للمشترك',
  'المشترك',
  'of insured',
  'of the insured',
  'of applicant',
  'of the applicant',
  'of proposer',
  'of the proposer',
];

const HEADS: Readonly<Record<IdentityFact, readonly string[]>> = {
  NATIONAL_NUMBER: [
    'الرقم الوطني',
    'رقم الهوية',
    'رقم الهوية الوطنية',
    'رقم البطاقة الشخصية',
    'national number',
    'national id',
    'national id number',
    'national no',
  ],
  ESTABLISHMENT_NUMBER: [
    'الرقم الوطني للمنشاة',
    'رقم المنشاة',
    'رقم السجل التجاري',
    'رقم التسجيل التجاري',
    'commercial registration number',
    'commercial registration no',
    'establishment number',
    'establishment national number',
  ],
  PHONE: [
    'الهاتف',
    'رقم الهاتف',
    'هاتف',
    'الهاتف الخلوي',
    'رقم الهاتف الخلوي',
    'رقم الخلوي',
    'الخلوي',
    'رقم الموبايل',
    'الموبايل',
    'رقم الجوال',
    'phone',
    'phone number',
    'phone no',
    'telephone',
    'telephone number',
    'mobile',
    'mobile number',
    'mobile no',
  ],
  EMAIL: [
    'البريد الالكتروني',
    'عنوان البريد الالكتروني',
    'الايميل',
    'email',
    'e-mail',
    'email address',
    'e-mail address',
  ],
  ADDRESS: ['العنوان', 'عنوان', 'عنوان السكن', 'address'],
};

/** Harakat, tatweel, hamza forms, ta marbuta/ha, the punctuation a form ends a label with. */
function wholeLabel(label: string): string {
  return plain(label)
    .replace(/ة/g, 'ه')
    .replace(/[:：.،؛*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const HEAD_INDEX: ReadonlyMap<string, IdentityFact> = (() => {
  const index = new Map<string, IdentityFact>();
  for (const fact of Object.keys(HEADS) as IdentityFact[]) {
    for (const head of HEADS[fact]) {
      const h = wholeLabel(head);
      index.set(h, fact);
      // «عنوان المؤمن له» and «العنوان للمؤمن له» — never for the establishment number, whose
      // heads already name the establishment.
      if (fact === 'ESTABLISHMENT_NUMBER') continue;
      for (const who of WHO) index.set(`${h} ${wholeLabel(who)}`, fact);
    }
  }
  return index;
})();

/**
 * Which of the five a box asks for, or `null`. The ARABIC label decides when the box has one —
 * an English gloss beside an Arabic label that says something narrower must not widen it.
 */
export function identityFactOfLabel(field: {
  labelAr: string | null;
  labelEn: string | null;
  dataType: PackageFormField['dataType'];
}): IdentityFact | null {
  if (field.dataType !== 'TEXT' && field.dataType !== 'NUMBER') return null;
  const ar = wholeLabel(field.labelAr ?? '');
  const en = wholeLabel(field.labelEn ?? '');
  const deciding = ar !== '' ? ar : en;
  if (deciding === '') return null;
  return HEAD_INDEX.get(deciding) ?? null;
}

/** The facts a form's boxes ask for — so nothing encrypted is opened for a form that asks nothing. */
export function identityFactsWanted(
  fields: readonly PackageFormField[],
): ReadonlySet<IdentityFact> {
  const wanted = new Set<IdentityFact>();
  for (const field of fields) {
    const fact = identityFactOfLabel(field);
    if (fact !== null) wanted.add(fact);
  }
  return wanted;
}

/**
 * «Fill the insurer's form from what the system already knows». FOUR facts, matched by what the
 * label SAYS: the customer's name, the line, the request's number and date.
 *
 * 🔴 CORRECTED BY OWNER DECISION 221 RULING 3. This paragraph used to end «deliberately not the
 * national number … a pre-filled box is a disclosure nobody chose». The owner chose: the national
 * or establishment number, the phone, the email and the address are filled too — by the stricter
 * WHOLE-LABEL rule above, and the employee sees every filled box on the form before the package
 * leaves. ⛔ Still nothing medical, and still nothing a label does not name outright.
 */
export function prefillFromKnownFacts(
  fields: readonly PackageFormField[],
  facts: KnownFacts,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of fields) {
    if (field.dataType === 'BOOLEAN' || field.dataType === 'ENUM') continue;
    const label = plain(`${field.labelAr ?? ''} ${field.labelEn ?? ''}`);
    const named = (...words: string[]): boolean =>
      words.some((word) => label.includes(plain(word)));
    if (field.fieldKey === 'customer_name')
      out[field.fieldKey] = facts.customerName;
    else if (field.fieldKey === 'request_number')
      out[field.fieldKey] = facts.requestNumber;
    else if (field.fieldKey === 'insurance_line')
      out[field.fieldKey] = facts.insuranceLine;
    else if (field.fieldKey === 'request_date')
      out[field.fieldKey] = facts.requestDate;
    else if (identityFactOfLabel(field) !== null) {
      // Decided FIRST: «Phone of proposer» contains a word the name rule below matches on, and
      // a phone box filled with a name is the mistake the whole-label rule exists to prevent.
      const fact = identityFactOfLabel(field);
      const value = fact === null ? '' : (facts.identityFacts?.[fact] ?? '');
      if (value !== '') out[field.fieldKey] = value;
    } else if (
      field.dataType === 'TEXT' &&
      named(
        'اسم طالب التأمين',
        'اسم المؤمن له',
        'اسم العميل',
        'اسم المشترك',
        'اسم مالك',
        'اسم المسافر',
        'name of insured',
        'insured name',
        'applicant name',
        'proposer',
      )
    ) {
      out[field.fieldKey] = facts.customerName;
    } else if (
      field.dataType === 'DATE' &&
      named('تاريخ تعبئة', 'تاريخ الطلب', 'تاريخ تقديم', 'date of application')
    ) {
      out[field.fieldKey] = facts.requestDate;
    }
  }
  return out;
}
