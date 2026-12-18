/**
 * ROWS, SO A CAPTURE SHOWS A WORKING SCREEN RATHER THAN «لا يوجد…».
 *
 * 🔴 THE OWNER'S OWN INSTRUCTION, 17 December: *«many screens currently display "None…" — meaning
 * there is no data being shown. I would like these screens to be populated with data so I can see
 * how they look, rather than having them appear empty.»*
 *
 * ⚠️ AND AN EMPTY CAPTURE IS NOT A NEUTRAL ONE. A screen with no rows hides exactly what she is
 * judging: column widths at real string lengths, how a long Arabic name wraps, whether an action
 * column crowds, whether a row reads at a glance. Message 74 row 12 and message 75 row 2 were both
 * found in cells no reader had ever seen *because the section held zero rows*.
 *
 * ⛔ THESE ARE FIXTURES FOR CAPTURES, NOT SEED DATA. Nothing here reaches her database; the demo
 * seeder is `seed:demo:topup` and is hers to run (§5 of `docs/owner-steps-after-75.md`).
 *
 * ⚠️ AND THE STRINGS ARE DELIBERATELY AWKWARD — long company names, a two-line subject, a
 * three-part person's name. A fixture of «اختبار ١» tells her nothing about the screen she will
 * actually use.
 */

const AR_COMPANIES = [
  'شركة البتراء للتجارة والمقاولات',
  'مؤسسة النهضة للصناعات الغذائية',
  'شركة الأمل للنقل البرّي',
  'مكتب الرواد للاستشارات الهندسية',
  'الشركة الأردنية لتكنولوجيا المعلومات',
];

const AR_PEOPLE = [
  'سامر عبدالله الحوراني',
  'ميساء رشيد السعدي',
  'خالد إبراهيم النجار',
  'رنا فؤاد المصري',
];

const ISO = (d: string) => `${d}T00:00:00.000Z`;

/** A paged list envelope, which is what most list screens read. */
export const paged = (items: readonly unknown[]) => ({
  items,
  total: items.length,
  page: 0,
  pageSize: 25,
});

export const CUSTOMERS = AR_COMPANIES.map((legalName, i) => ({
  id: `cus-${i + 1}`,
  customerType: i % 3 === 0 ? 'INDIVIDUAL' : 'CORPORATE',
  legalName,
  givenName: null,
  fatherName: null,
  grandfatherName: null,
  familyName: null,
  registrationNumber: `CR-${10340 + i}`,
  dateOfBirth: null,
  nationality: 'JO',
  taxRegistrationNumber: null,
  registeredAddress: ['عمّان', 'إربد', 'الزرقاء'][i % 3],
  natureOfBusiness: 'تجارة عامة',
  languagePreference: 'AR',
  preferredContactChannel: 'EMAIL',
  /*
   * ⚠️ READ THE ENUM BEFORE WRITING A FIXTURE VALUE — message 74 row 7i records this
   * exact mistake («three invented members each rendered an empty cell that looked like a
   * product defect») and I repeated it here: the first draft said `INACTIVE`, which is not a
   * `CustomerStatus`, and the capture showed a BLANK status cell that read like a product
   * defect. ⛔ The screen is correct by construction — its label map is a TOTAL
   * `Record<CustomerStatus, TranslationKey>`, so `tsc` refuses a missing member and only an
   * invented one can produce a blank.
   */
  status: ['ACTIVE', 'ACTIVE', 'PENDING_KYC', 'ACTIVE', 'SUSPENDED'][i],
  source: 'INTAKE',
  classification: i === 1 ? 'KEY_ACCOUNT' : 'STANDARD',
  ownerUserId: 'user-1',
  ownerName: AR_PEOPLE[i % AR_PEOPLE.length],
  prospectId: null,
  createdAt: ISO('2026-09-14'),
  updatedAt: ISO('2026-12-02'),
}));

export const CLAIMS = [
  {
    id: 'clm-1',
    claimNumber: 'CLM-2026-0114',
    insurerClaimReference: 'YRM-88213',
    customerName: AR_COMPANIES[0],
    insuranceLine: 'تأمين المركبات الشامل',
    status: 'UNDER_ASSESSMENT',
    notifiedAt: ISO('2026-11-21'),
    estimatedLossAmount: '14500.000',
  },
  {
    id: 'clm-2',
    claimNumber: 'CLM-2026-0115',
    insurerClaimReference: null,
    customerName: AR_COMPANIES[1],
    insuranceLine: 'التأمين الصحي',
    status: 'REGISTERED',
    notifiedAt: ISO('2026-12-03'),
    estimatedLossAmount: '2300.000',
  },
  {
    id: 'clm-3',
    claimNumber: 'CLM-2026-0116',
    insurerClaimReference: 'JIC-5512',
    customerName: AR_COMPANIES[2],
    insuranceLine: 'تأمين الحريق',
    status: 'SETTLED',
    notifiedAt: ISO('2026-10-08'),
    estimatedLossAmount: '41800.000',
  },
];

export const EMPLOYEES = AR_PEOPLE.map((fullName, i) => ({
  id: `emp-${i + 1}`,
  fullName,
  email: `staff${i + 1}@nasser.test`,
  jobTitle: ['مسؤول اكتتاب', 'مسؤول مطالبات', 'محاسب', 'مسؤول علاقات عملاء'][i],
  branchName: ['الفرع الرئيسي', 'فرع إربد'][i % 2],
  departmentName: ['الاكتتاب', 'المطالبات', 'المالية', 'المبيعات'][i],
  status: i === 3 ? 'INACTIVE' : 'ACTIVE',
  startedAt: ISO('2024-03-01'),
}));

export const SERVICE_REQUESTS = [
  {
    id: 'sr-1',
    reference: 'SR-2026-0442',
    customerName: AR_COMPANIES[0],
    kind: 'CERTIFICATE_COPY',
    status: 'OPEN',
    openedAt: ISO('2026-12-09'),
    dueAt: ISO('2026-12-16'),
  },
  {
    id: 'sr-2',
    reference: 'SR-2026-0443',
    customerName: AR_COMPANIES[3],
    kind: 'POLICY_AMENDMENT',
    status: 'IN_PROGRESS',
    openedAt: ISO('2026-12-11'),
    dueAt: ISO('2026-12-18'),
  },
];

export const FEEDBACK = [
  {
    id: 'fb-1',
    customerName: AR_COMPANIES[1],
    channel: 'EMAIL',
    score: 9,
    comment: 'الخدمة سريعة والمتابعة ممتازة بعد الحادث.',
    recordedAt: ISO('2026-12-05'),
  },
  {
    id: 'fb-2',
    customerName: AR_COMPANIES[4],
    channel: 'PHONE',
    score: 6,
    comment: 'التجديد تأخّر أسبوعاً ولم نُبلَّغ بالسبب.',
    recordedAt: ISO('2026-11-28'),
  },
];

export const INSURANCE_PROGRAMS = [
  {
    id: 'prog-1',
    customerName: AR_COMPANIES[0],
    status: 'FINALIZED',
    lineCount: 3,
    totalSumInsured: '1250000.000',
    createdAt: ISO('2026-10-02'),
  },
  {
    id: 'prog-2',
    customerName: AR_COMPANIES[2],
    status: 'DRAFT',
    lineCount: 1,
    totalSumInsured: '180000.000',
    createdAt: ISO('2026-12-01'),
  },
];

export const RFQS = [
  {
    id: 'rfq-1',
    reference: 'RFQ-2026-0088',
    customerName: AR_COMPANIES[0],
    insuranceLine: 'تأمين المركبات الشامل',
    insuranceLineAr: 'تأمين المركبات الشامل',
    status: 'AWAITING_QUOTES',
    insurerCount: 4,
    respondedCount: 2,
    sentAt: ISO('2026-12-04'),
  },
  {
    id: 'rfq-2',
    reference: 'RFQ-2026-0089',
    customerName: AR_COMPANIES[3],
    insuranceLine: 'التأمين الصحي',
    insuranceLineAr: 'التأمين الصحي',
    status: 'QUOTED',
    insurerCount: 3,
    respondedCount: 3,
    sentAt: ISO('2026-11-26'),
  },
];

export const RISK_REGISTER = [
  {
    id: 'rr-1',
    riskType: 'OPERATIONAL',
    description: 'اعتماد موظّف واحد على إصدار الوثائق في فرع إربد.',
    mitigation: 'تدريب موظّف ثانٍ وتفعيل صلاحيّته قبل نهاية الربع.',
    status: 'OPEN',
    identifiedAt: ISO('2026-09-30'),
  },
  {
    id: 'rr-2',
    riskType: 'CYBER',
    description: 'نسخ احتياطي غير مُختبَر منذ ستّة أشهر.',
    mitigation: 'تمرين استرجاع ربع سنوي، وتوثيق زمن الاسترجاع.',
    status: 'MITIGATED',
    identifiedAt: ISO('2026-07-14'),
  },
  {
    id: 'rr-3',
    riskType: 'COMPLIANCE',
    description: 'تأخّر في رفع البيان الدوري للبنك المركزي.',
    mitigation: 'تنبيه قبل الموعد بعشرة أيام على مسؤول الالتزام.',
    status: 'OPEN',
    identifiedAt: ISO('2026-11-02'),
  },
];
