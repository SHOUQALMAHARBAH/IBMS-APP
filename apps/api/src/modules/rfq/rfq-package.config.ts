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

export interface KnownFacts {
  customerName: string;
  requestNumber: string;
  insuranceLine: string;
  /** `YYYY-MM-DD`. */
  requestDate: string;
}

const NORMALISE = /[\u064B-\u0652\u0640]/g; // harakat and tatweel

function plain(label: string): string {
  return label.replace(NORMALISE, '').replace(/[أإآ]/g, 'ا').toLowerCase();
}

/**
 * «Fill the insurer's form from what the system already knows». FOUR facts, matched by what the
 * label SAYS, and nothing else: the customer's name, the line, the request's number and date.
 * ⛔ Deliberately not the national number or anything medical — those are stored encrypted for a
 * reason, and a pre-filled box is a disclosure nobody chose. The employee types the rest.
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
    else if (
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
