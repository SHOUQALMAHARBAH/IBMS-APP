import type { Page } from '@playwright/test';
import type {
  FormAnswer,
  FormTemplate,
} from '../../lib/operation-form/operation-form';
import type {
  DataSharingApproval,
  DataSharingApprovalFile,
} from '../../lib/pdpl/data-sharing-approval-api';
import type {
  DataProcessingAgreement,
  Vendor,
} from '../../lib/supporting-operations/vendor-api';
import type {
  VendorAssessment,
  VendorRelationship,
} from '../../lib/supporting-operations/vendor-relationship-api';
import { API, serve } from './money-fixtures';

/** CLOSING STAGE 1 — the records of the privacy standards as the api sends them, typed with the wire types. */
export interface Written {
  method: string;
  path: string;
  body: Record<string, unknown>;
}

/** `answers` by path; every write under `under` is kept and answered, or refused. */
export async function serveRecords(
  page: Page,
  answers: Record<string, object | 'fail'>,
  codes: readonly string[],
  under: RegExp,
  refuse?: { status: number; json: object },
): Promise<Written[]> {
  await serve(page, answers, codes);
  const sent: Written[] = [];
  await page.route(
    (url) => url.origin === API && under.test(url.pathname),
    (route) => {
      const asked = route.request();
      if (asked.method() === 'GET') return route.fallback();
      sent.push({
        method: asked.method(),
        path: new URL(asked.url()).pathname,
        body: (asked.postDataJSON() ?? {}) as Record<string, unknown>,
      });
      return refuse
        ? route.fulfill(refuse)
        : route.fulfill({ status: 201, json: { id: 'new-1' } });
    },
  );
  return sent;
}

/** The store of papers: whatever is sent is kept as `paper-1`. */
export async function servePapers(page: Page): Promise<void> {
  await page.route(
    (url) => url.origin === API && url.pathname.startsWith('/papers'),
    (route) => {
      const asked = route.request();
      return asked.method() === 'POST'
        ? route.fulfill({
            status: 201,
            json: { id: 'paper-1', fileName: 'agreement.pdf' },
          })
        : route.fulfill({ json: [] });
    },
  );
}

export const PDF = {
  name: 'agreement.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4 fixture'),
};

export const noSideways = (page: Page) =>
  page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  );

export const vendor = (over: Partial<Vendor> = {}): Vendor => ({
  id: 'ven-1',
  name: 'مركز بيانات البتراء (تجريبي)',
  vendorType: 'it_cloud',
  riskTier: 'high',
  annualReviewDueAt: '2027-09-06T09:00:00.000Z',
  terminationDataReturnConfirmedAt: null,
  accessRevokedAt: null,
  createdAt: '2026-09-06T09:00:00.000Z',
  ...over,
});

const PARTS = [
  'أولاً: بيانات الطرف الثالث',
  'ثانياً: نطاق الوصول للبيانات',
  'ثالثاً: الفحص الأمني الأساسي',
  'رابعاً: نتيجة التقييم',
];
type Box = FormTemplate['boxes'][number];
const box = (
  key: string,
  part: number,
  label: string,
  meaning: string,
  over: Partial<Box> = {},
): Box => ({
  key,
  section: PARTS[part],
  label,
  hint: null,
  dataType: 'TEXT',
  options: [],
  required: true,
  meaning,
  ...over,
});
const YES_NO = ['نعم', 'لا'];

export const assessmentForm: FormTemplate = {
  name: 'نموذج تقييم الطرف الثالث',
  boxes: [
    box('f003', 0, 'نوع الخدمة المقدَّمة', 'vendor.service'),
    box('f004', 0, 'جهة الاتصال لدى المورد', 'vendor.contact', {
      required: false,
    }),
    box(
      'f006',
      1,
      'فئات البيانات التي سيصل إليها الطرف الثالث',
      'vendor.dataCategories',
    ),
    box('f007', 1, 'الحجم التقريبي للبيانات', 'vendor.volume', {
      required: false,
    }),
    box('f010', 2, 'يُشفِّر البيانات أثناء التخزين والنقل', 'vendor.encrypts', {
      dataType: 'CHOICE',
      options: ['نعم', 'لا', 'غير معروف'],
    }),
    box('f011', 2, 'لديه جهة اتصال أمنية معيَّنة', 'vendor.securityContact', {
      dataType: 'YES_NO',
      options: YES_NO,
    }),
    box('f012', 2, 'تعرَّض لحادث أمني معروف سابقاً', 'vendor.pastIncident', {
      dataType: 'YES_NO',
      options: ['نعم (يُفصَّل أدناه)', 'لا'],
    }),
    box(
      'f013',
      2,
      'تفاصيل أي حادث أمني سابق (إن وُجد)',
      'vendor.pastIncidentDetails',
      { dataType: 'LONG_TEXT', required: false },
    ),
    box('f018', 3, 'التوصية / ملاحظات إضافية', 'vendor.recommendation', {
      dataType: 'LONG_TEXT',
      required: false,
    }),
  ],
  byHand: [],
};

const SAID: Record<string, string> = {
  f003: 'استضافة نظام المكتب ونسخه الاحتياطية',
  f004: 'رنا الحداد، مديرة الحساب',
  f006: 'بيانات العملاء ووثائقهم ومطالباتهم',
  f007: 'نحو ٤٬٥٠٠ ملف',
  f010: 'نعم',
  f011: 'نعم',
  f012: 'لا',
  f018: 'الفحص مكتمل، ويُوصى بالتعامل معه بعد توقيع الاتفاقية.',
};
export const assessmentAnswers: FormAnswer[] = assessmentForm.boxes.map(
  (b) => ({
    key: b.key,
    section: b.section,
    label: b.label,
    meaning: b.meaning,
    value: SAID[b.key] ?? null,
    covered: false,
  }),
);

export const assessment = (
  over: Partial<VendorAssessment> = {},
): VendorAssessment => ({
  id: 'as-1',
  serialYear: 2027,
  serialNumber: 3,
  waiting: true,
  cancelled: false,
  decision: null,
  note: null,
  writtenByMe: false,
  createdAt: '2026-12-20T09:00:00.000Z',
  createdByName: 'رنا الحداد',
  decidedAt: null,
  decidedByName: null,
  answers: assessmentAnswers,
  ...over,
});

export const relationship = (
  over: Partial<VendorRelationship> = {},
): VendorRelationship => ({
  suggestedTiers: ['high'],
  contractStartedOn: '2026-10-01',
  crossBorderTransfer: false,
  usesSubProcessors: true,
  disposalChecks: [],
  returnProof: null,
  form: assessmentForm,
  assessments: [],
  reviews: [],
  subProcessors: [],
  ...over,
});

export const agreement = (
  over: Partial<DataProcessingAgreement> = {},
): DataProcessingAgreement => ({
  id: 'dpa-1',
  vendorId: 'ven-1',
  signedAt: null,
  assessedByUserId: 'user-2',
  dpoApprovedByUserId: null,
  assessedByName: 'رنا الحداد',
  dpoApprovedByName: null,
  combinedDutyAct: null,
  expiresAt: null,
  clauses: [],
  missingClauses: [],
  missingClausesReason: null,
  document: null,
  ...over,
});

/** One vendor's page, whole. */
export const vendorPage = (
  over: {
    vendor?: Partial<Vendor>;
    relationship?: Partial<VendorRelationship>;
    agreements?: DataProcessingAgreement[];
    reasons?: string[];
  } = {},
) => ({
  '/vendors/ven-1': vendor(over.vendor),
  '/vendors/ven-1/relationship': relationship(over.relationship),
  '/vendors/ven-1/data-processing-agreements': over.agreements ?? [],
  '/vendors/ven-1/data-share-readiness': {
    vendorId: 'ven-1',
    riskTier: 'high',
    ready: (over.reasons ?? []).length === 0,
    reasons: over.reasons ?? [],
  },
});

const SHARING_PARTS = [
  'أولاً: تفاصيل المشاركة المطلوبة',
  'ثانياً: الأساس القانوني',
];
const sharingBox = (
  key: string,
  part: number,
  label: string,
  meaning: string,
  over: Partial<Box> = {},
): Box => ({
  ...box(key, 0, label, meaning, over),
  section: SHARING_PARTS[part],
});

export const sharingForm: FormTemplate = {
  name: 'نموذج موافقة مشاركة البيانات',
  boxes: [
    sharingBox('f002', 0, 'الجهة المستقبِلة للبيانات', 'sharing.recipient'),
    sharingBox('f003', 0, 'الغرض من المشاركة', 'sharing.purpose'),
    sharingBox(
      'f004',
      0,
      'فئات البيانات المطلوب مشاركتها',
      'sharing.dataCategories',
    ),
    sharingBox(
      'f005',
      0,
      'الجهة المستقبِلة داخل الأردن / خارج الأردن',
      'sharing.place',
      {
        dataType: 'CHOICE',
        options: [
          'الجهة المستقبِلة داخل الأردن',
          'الجهة المستقبِلة خارج الأردن (نقل عابر للحدود)',
        ],
      },
    ),
    sharingBox('f007', 1, 'الأساس القانوني', 'sharing.legalBasis', {
      dataType: 'CHOICE',
      options: [
        'ضرورة تعاقدية',
        'موافقة صريحة من صاحب البيانات',
        'التزام قانوني',
      ],
    }),
    sharingBox(
      'f008',
      1,
      'في حال الاعتماد على الموافقة — تاريخ الحصول عليها ورقم القيد في سجل الموافقات',
      'sharing.consentReference',
      { required: false },
    ),
  ],
  byHand: [],
};

export const share = (
  over: Partial<DataSharingApproval> = {},
): DataSharingApproval => ({
  id: 'dsa-1',
  vendorId: null,
  description: 'تقدير خسارة حريق مستودع — تقرير الحادث وصوره',
  classification: 'CONFIDENTIAL',
  channel: 'ENCRYPTED_EMAIL',
  isRegulatoryChannel: false,
  noSecureChannelReason: null,
  regulatorVerifiedHow: null,
  serialYear: 2027,
  serialNumber: 7,
  recipient: 'مكتب الخبراء لتسوية الخسائر (تجريبي)',
  note: null,
  waitsForInformation: false,
  requestedByMe: false,
  requestedByName: 'رنا الحداد',
  decidedByName: null,
  requestedByUserId: 'user-2',
  approvedByUserId: null,
  combinedDutyAct: null,
  slaDueAt: '2027-02-04T09:00:00.000Z',
  decidedAt: null,
  createdAt: '2027-02-01T09:00:00.000Z',
  isApproved: false,
  isDeclined: false,
  isPending: true,
  ...over,
});

const SHARED: Record<string, string> = {
  f002: 'مكتب الخبراء لتسوية الخسائر (تجريبي)',
  f003: 'تقدير خسارة حريق مستودع',
  f004: 'تقرير الحادث وصوره',
  f005: 'الجهة المستقبِلة داخل الأردن',
  f007: 'ضرورة تعاقدية',
};
export const shareFile = (
  over: Partial<DataSharingApproval> = {},
): DataSharingApprovalFile => ({
  ...share(over),
  answers: sharingForm.boxes.map((b) => ({
    key: b.key,
    section: b.section,
    label: b.label,
    meaning: b.meaning,
    value: SHARED[b.key] ?? null,
    covered: false,
  })),
});

/** The register with its files, its figures and its form. */
export const sharingPage = (rows: DataSharingApproval[]) => ({
  '/data-sharing-approvals': rows,
  '/data-sharing-approvals/form': sharingForm,
  '/data-sharing-approvals/channels': {
    approved: 12,
    secure: 11,
    topGradeByPlainMail: 0,
  },
  ...Object.fromEntries(
    rows.map((r) => [`/data-sharing-approvals/${r.id}`, shareFile(r)]),
  ),
});
