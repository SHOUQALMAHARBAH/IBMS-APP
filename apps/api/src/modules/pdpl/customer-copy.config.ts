import { fileKindOf, kindHoldsField } from '@ibms/db';
import type {
  ClaimStatus,
  ClaimCompanyDecisionKind,
  CommunicationDirection,
  ComplaintStatus,
  ConsentPurpose,
  CustomerEntityKindCode,
  DsrStatus,
  DsrType,
  EntityField,
  InteractionChannel,
  LanguagePreference,
  MandateKind,
  PolicyStatus,
} from '@ibms/db';
import { customerKindWord } from '../../common/customer-kind-words';
import type { PlainCell, PlainSheet } from '../../common/plain-workbook';
import type {
  CustomerCopyData,
  HIS_PAPERS,
} from '../../repositories/customer-copy.repository';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';
import { insurerPrintedName } from '../../repositories/insurer-identity';
import type {
  DisabilityPayload,
  DisabilityType,
} from '../customer/customer-disability.config';
import {
  NEEDS_ASSESSMENT_QUESTIONS,
  type NeedsAssessmentQuestion,
} from '../needs-assessment/needs-assessment.config';
import { questionsOf } from '../needs-assessment/questionnaire.config';
import { storedQuestions } from '../../repositories/needs-questionnaire.repository';
import { isoDay } from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

/**
 * MODULE 11 ITEM 12 — THE CUSTOMER'S OWN COPY: which sheets, in which order, with which words.
 *
 * The list below is the whole of it and it is the same for every customer. The first sheet prints
 * it, and prints nothing that depends on whose file it is: a line that said «something was left
 * out» for one customer would tell him why (Law 20/2021, no tipping off).
 */
export const COPY_SECTIONS = [
  'بيانات العميل',
  'ملف اعرف عميلك',
  'المناصب العامة',
  'أجوبة تقييم الاحتياجات',
  'الممتلكات',
  'وثائق التأمين',
  'وثائق عند وسيط آخر',
  'التعديلات على الوثائق',
  'المطالبات',
  'الفواتير',
  'الدفعات',
  'وسائل الدفع',
  'الشكاوى',
  'الطلبات',
  'الرسائل',
  'مواعيد التواصل',
  'رأي العميل',
  'الموافقات',
  'التفويضات',
  'من استلم البيانات',
  'إشعارات الخصوصية',
  'تصحيح البيانات',
  'طلبات حقوق البيانات',
  'الأوراق',
] as const;
type Section = (typeof COPY_SECTIONS)[number];

/** Printed in every copy, whoever's it is. */
export const COPY_NOTES = [
  'هذه نسخة من البيانات التي يحفظها المكتب عن العميل، لتسليمها إليه.',
  'تحتوي كل نسخة على الأوراق المذكورة أدناه نفسها. الورقة الفارغة تعني أن المكتب لا يحفظ شيئاً من هذا النوع.',
  'لا تحتوي النسخة على بيانات أشخاص آخرين. الرسائل مذكورة بموضوعها ويومها، ومواعيد التواصل بيومها وطريقتها.',
] as const;

const LANGUAGE: Record<LanguagePreference, string> = {
  AR: 'العربية',
  EN: 'الإنجليزية',
};
const CHANNEL: Record<InteractionChannel, string> = {
  MEETING: 'اجتماع',
  CALL: 'مكالمة',
  EMAIL: 'بريد إلكتروني',
  WHATSAPP: 'واتساب',
  VISIT: 'زيارة',
  PROPOSAL: 'عرض',
  RENEWAL: 'تجديد',
  CLAIM: 'مطالبة',
  COMPLAINT: 'شكوى',
  SMS: 'رسالة نصية',
  PORTAL: 'بوابة',
  WRITTEN_NOTICE: 'تبليغ خطي',
  OTHER: 'أخرى',
};
const DIRECTION: Record<CommunicationDirection, string> = {
  INBOUND: 'من العميل',
  OUTBOUND: 'من المكتب',
};
const POLICY_STATUS: Record<PolicyStatus, string> = {
  PLACEMENT_CONFIRMED: 'وضع مؤكد',
  ISSUED: 'صادرة',
  CHECKING_IN_PROGRESS: 'قيد الفحص',
  DISCREPANCY: 'يوجد اختلاف',
  VERIFIED: 'مُدقَّقة',
  DELIVERED: 'مُسلَّمة',
  ACTIVE: 'سارية',
  CANCELLED: 'ملغاة',
  EXPIRED: 'منتهية',
};
const CLAIM_STATUS: Record<ClaimStatus, string> = {
  NOTIFIED: 'مُبلَّغ عنها',
  REGISTERED: 'مسجّلة',
  DOCUMENTATION_IN_PROGRESS: 'استكمال المستندات',
  UNDER_ASSESSMENT: 'قيد التقييم',
  APPROVED: 'معتمدة',
  PARTIALLY_APPROVED: 'معتمدة جزئياً',
  DECLINED: 'مرفوضة',
  SETTLED: 'مسوّاة',
  CLOSED: 'مغلقة',
  REPORTED: 'مُبلَّغ عنها',
  SENT_TO_COMPANY: 'أُرسلت إلى الشركة',
  COMPANY_ASKED_FOR_PAPERS: 'طلبت الشركة أوراقاً',
  COMPANY_DECIDED: 'قرّرت الشركة',
  CUSTOMER_TOLD: 'بُلِّغ العميل',
};
const COMPANY_DECISION: Record<ClaimCompanyDecisionKind, string> = {
  APPROVED: 'موافقة',
  PARTIALLY_APPROVED: 'موافقة على جزء',
  REFUSED: 'رفض',
};
const COMPLAINT_STATUS: Record<ComplaintStatus, string> = {
  LOGGED: 'مُسجَّلة',
  ASSIGNED: 'مُسنَدة',
  IN_PROGRESS: 'قيد المعالجة',
  ESCALATED: 'مُصعَّدة',
  RESOLVED: 'تم حلّها',
  CLOSED: 'مغلقة',
};
const CONSENT_PURPOSE: Record<ConsentPurpose, string> = {
  UNDERWRITING: 'الاكتتاب',
  CLAIMS: 'المطالبات',
  MARKETING: 'التسويق',
  KYC_AML: 'اعرف عميلك ومكافحة غسل الأموال',
  SHARING_WITH_INSURER: 'المشاركة مع شركة التأمين',
  OTHER: 'أخرى',
  KEEPING_RECORDS_LONGER: 'حفظ البيانات مدّة أطول',
};
const MANDATE_KIND: Record<MandateKind, string> = {
  GENERAL: 'عام',
  ONE_REQUEST: 'لطلب واحد',
  CLAIMS_COLLECTION: 'تحصيل المطالبات',
};
const DSR_TYPE: Record<DsrType, string> = {
  ACCESS: 'اطلاع',
  CORRECTION: 'تصحيح',
  DELETION: 'حذف',
  OBJECTION: 'اعتراض',
  RESTRICTION: 'إخفاء',
  CONSENT_WITHDRAWAL: 'سحب موافقة',
};
const DSR_STATUS: Record<DsrStatus, string> = {
  RECEIVED: 'وارد',
  IDENTITY_VERIFIED: 'تم التحقق من الهوية',
  IN_PROGRESS: 'قيد المعالجة',
  PARTIALLY_FULFILLED: 'مُنفَّذ جزئياً',
  FULFILLED: 'مُنفَّذ',
  REJECTED: 'مرفوض',
  CLOSED: 'مغلق',
};
const PAPER: Record<(typeof HIS_PAPERS)[number], string> = {
  APPLICATION_PROPOSAL: 'طلب التأمين',
  RISK_SURVEY: 'مسح المخاطر',
  QUOTATION: 'عرض سعر',
  RECOMMENDATION: 'توصية',
  CLIENT_APPROVAL: 'موافقة العميل',
  POLICY: 'وثيقة تأمين',
  ENDORSEMENT: 'ملحق',
  INVOICE: 'فاتورة',
  RECEIPT: 'سند قبض',
  CLAIM: 'مطالبة',
  CLAIM_PAPER: 'ورقة مطالبة',
  CLAIM_MEDICAL_PAPER: 'ورقة طبية لمطالبة',
  CERTIFICATE_OF_INSURANCE: 'شهادة تأمين',
  COVER_NOTE: 'مذكرة تغطية',
  BROKER_RELATIONSHIP_PAPER: 'ورقة علاقة العميل بالوسيط',
  CUSTOMER_MEDICAL_REPORT: 'تقرير طبي لعميل',
  SIGNED_MANDATE: 'تفويض موقّع من العميل',
};
const DISABILITY_KIND: Record<DisabilityType, string> = {
  MOBILITY: 'حركية',
  VISUAL: 'بصرية',
  HEARING: 'سمعية',
  INTELLECTUAL: 'ذهنية',
  PSYCHOLOGICAL: 'نفسية',
  OTHER: 'أخرى',
};

// The columns below are free text in the schema, so a value nobody listed reads as «أخرى» and is
// never printed as a code.
const ASSET: Readonly<Record<string, string>> = {
  building: 'مبنى',
  equipment: 'معدات',
  stock: 'مخزون',
  vehicle: 'مركبة',
};
const PAID_BY: Readonly<Record<string, string>> = {
  bank_transfer: 'حوالة بنكية',
  cheque: 'شيك',
  card: 'بطاقة',
  cash: 'نقداً',
};
const SERVICE_REQUEST: Readonly<Record<string, string>> = {
  certificate: 'شهادة تأمين',
  copy: 'نسخة من الوثيقة',
  change: 'تعديل على الوثيقة',
};
const ENDORSEMENT: Readonly<Record<string, string>> = {
  add_vehicle: 'إضافة مركبة',
  remove_vehicle: 'حذف مركبة',
  add_employee: 'إضافة موظف',
  remove_employee: 'حذف موظف',
  address_change: 'تغيير العنوان',
  sum_insured_increase: 'زيادة مبلغ التأمين',
  add_location: 'إضافة موقع',
  change_beneficiary: 'تغيير المستفيد',
  coverage_amendment: 'تعديل التغطية',
  cancellation: 'إلغاء الوثيقة',
};
const FEEDBACK: Readonly<Record<string, string>> = {
  post_issuance: 'بعد إصدار الوثيقة',
  post_claim: 'بعد تسوية المطالبة',
  post_renewal: 'بعد التجديد',
};
const CORRECTED: Readonly<Record<string, string>> = {
  contactPhone: 'رقم الهاتف',
  contactEmail: 'البريد الإلكتروني',
  registeredAddress: 'العنوان',
  dateOfBirth: 'تاريخ الميلاد',
  nationality: 'الجنسية',
  nationalId: 'الرقم الوطني',
  passportNumber: 'رقم جواز السفر',
  legalName: 'الاسم',
};
const OTHER_WORD = 'أخرى';
const word = (
  map: Readonly<Record<string, string>>,
  value: string | null,
): string => (value ? (map[value] ?? OTHER_WORD) : '');

/** A moment as the day it was in Jordan; a stored day as it is. */
const at = (value: Date | null | undefined): string =>
  value ? isoDay(todayInJordan(value)) : '';
const day = (value: Date | null | undefined): string =>
  value ? isoDay(value) : '';
const money = (
  value: { toFixed(places: number): string } | null | undefined,
): PlainCell => (value ? { number: value.toFixed(3) } : '');
const yesNo = (value: boolean): string => (value ? 'نعم' : 'لا');

/** What was sealed in the database, opened once by the service. */
export interface OpenedForCopy {
  nationalNumber: string | null;
  passportNumber: string | null;
  phone: string | null;
  email: string | null;
  disability: DisabilityPayload | null;
  corrections: readonly { before: string | null; after: string | null }[];
}

function disabilityWords(payload: DisabilityPayload | null): string {
  if (payload === null || payload.answer === 'NOT_ASKED') return 'لم يُسأل';
  if (payload.answer === 'NONE') return 'سُئل، ولا إعاقة';
  return payload.kinds
    .map(
      ({ kind, duration }) =>
        `${DISABILITY_KIND[kind]} — ${duration === 'PERMANENT' ? 'دائمة' : 'مؤقتة'}`,
    )
    .join('، ');
}

/** One stored answer, in the words of the question's own choices. */
function answerWords(
  question: NeedsAssessmentQuestion | undefined,
  answer: unknown,
): string {
  if (typeof answer === 'boolean') return yesNo(answer);
  if (typeof answer === 'number') return String(answer);
  const one = (value: unknown): string =>
    typeof value === 'string'
      ? question?.options
        ? (question.options.find((o) => o.value === value)?.labelAr ??
          OTHER_WORD)
        : value
      : '';
  return Array.isArray(answer) ? answer.map(one).join('، ') : one(answer);
}

function answersOf(
  answers: unknown,
  questions: readonly NeedsAssessmentQuestion[],
): [string, string][] {
  if (typeof answers !== 'object' || answers === null) return [];
  return Object.entries(answers).flatMap(([id, answer]) => {
    const asked = questions.find((q) => q.id === id);
    const text = answerWords(asked, answer);
    return asked && text !== ''
      ? [[asked.promptAr, text] as [string, string]]
      : [];
  });
}

/** What an entity's file holds, under the names its own kind gives them (request 185). */
function entityRows(
  c: CustomerCopyData['customer'],
  kind: CustomerEntityKindCode,
): PlainCell[][] {
  const nonProfit = kind === 'NON_PROFIT';
  const rows: [EntityField | null, string, PlainCell][] = [
    ['entityDescription', 'ما هي هذه الجهة', c.entityDescription ?? ''],
    [
      'registrationNumber',
      kind === 'COMPANY' ? 'رقم السجل' : 'رقم التسجيل',
      c.registrationNumber ?? '',
    ],
    [
      'registrationAuthority',
      'الجهة التي سجّلتها',
      c.registrationAuthority ?? '',
    ],
    [
      'foundingInstrument',
      kind === 'GOVERNMENT'
        ? 'القانون أو القرار الذي أنشأها'
        : 'الورقة التي تُثبتها',
      c.foundingInstrument ?? '',
    ],
    [
      'establishmentNationalNumber',
      'الرقم الوطني للمنشأة',
      c.establishmentNationalNumber ?? '',
    ],
    [null, 'الرقم الضريبي', c.taxRegistrationNumber ?? ''],
    ['legalFormCode', 'الشكل القانوني', c.legalForm?.nameAr ?? ''],
    ['registrationDate', 'تاريخ التسجيل', day(c.registrationDate)],
    ['capitalAmount', 'رأس المال', money(c.capitalAmount)],
    [
      'natureOfBusiness',
      nonProfit ? 'غاياتها' : 'طبيعة العمل',
      c.natureOfBusiness ?? '',
    ],
    ['fundingSources', 'مصادر أموالها', c.fundingSources ?? ''],
    ['authorizedSignatory', 'المفوَّض بالتوقيع', c.authorizedSignatory ?? ''],
  ];
  return rows
    .filter(([field]) => field === null || kindHoldsField(kind, field))
    .map(([, label, value]) => [label, value]);
}

function customerRows(
  data: CustomerCopyData,
  opened: OpenedForCopy,
): PlainCell[][] {
  const c = data.customer;
  const entity = fileKindOf(c);
  return [
    ['رقم العميل في المكتب', String(c.customerNumber)],
    ['النوع', customerKindWord(c)],
    ['الاسم', c.legalName],
    ...(entity !== 'INDIVIDUAL'
      ? entityRows(c, entity)
      : [
          ['الرقم الوطني', opened.nationalNumber ?? ''],
          ['رقم جواز السفر', opened.passportNumber ?? ''],
          ['تاريخ الميلاد', day(c.dateOfBirth)],
          ['مكان الولادة', c.placeOfBirth ?? ''],
          ['العمل', c.natureOfBusiness ?? ''],
          ['العنوان الحالي', c.currentAddress ?? ''],
          ['العنوان الدائم', c.permanentAddress ?? ''],
          ['الإعاقة', disabilityWords(opened.disability)],
        ]),
    ['الجنسية', c.nationality ?? ''],
    ['العنوان المسجَّل', c.registeredAddress ?? ''],
    ['رقم الهاتف', opened.phone ?? ''],
    ['البريد الإلكتروني', opened.email ?? ''],
    ['الغرض من العلاقة', c.relationshipPurpose ?? ''],
    ['لغة التواصل', LANGUAGE[c.languagePreference]],
    [
      'طريقة التواصل المفضّلة',
      c.preferredContactChannel ? CHANNEL[c.preferredContactChannel] : '',
    ],
    ['أُضيف إلى المكتب في', at(c.createdAt)],
  ];
}

export function customerCopySheets(
  data: CustomerCopyData,
  opened: OpenedForCopy,
  officeName: string,
  today: Date,
): PlainSheet[] {
  const table: Record<
    Section,
    { header: string[]; rows: (readonly PlainCell[])[] }
  > = {
    'بيانات العميل': {
      header: ['البيان', 'القيمة'],
      rows: customerRows(data, opened),
    },
    'ملف اعرف عميلك': {
      header: ['فُتح في', 'اعتُمد في'],
      rows: data.identityFiles.map((k) => [at(k.createdAt), at(k.approvedAt)]),
    },
    'المناصب العامة': {
      header: ['اليوم', 'الجواب', 'المنصب', 'يشغله الآن'],
      rows: data.publicPositions.map((p) => [
        day(p.answeredOn),
        p.answer === 'YES' ? 'نعم' : 'لا',
        p.position ?? '',
        p.current === null ? '' : yesNo(p.current),
      ]),
    },
    'أجوبة تقييم الاحتياجات': {
      header: ['اليوم', 'السؤال', 'الجواب'],
      rows: data.assessments.flatMap((a) =>
        answersOf(
          a.questionnaireAnswers,
          a.questionnaireVersion
            ? questionsOf(
                a.questionnaireVersion.customerKind,
                storedQuestions(a.questionnaireVersion),
              )
            : NEEDS_ASSESSMENT_QUESTIONS,
        ).map(([question, answer]) => [at(a.createdAt), question, answer]),
      ),
    },
    الممتلكات: {
      header: ['الموقع', 'النوع', 'الوصف', 'القيمة المصرَّح بها'],
      rows: data.assets.map((a) => [
        a.riskProfile.siteLabel,
        word(ASSET, a.assetType),
        a.description ?? '',
        money(a.declaredValue),
      ]),
    },
    'وثائق التأمين': {
      header: [
        'رقم الوثيقة',
        'شركة التأمين',
        'فرع التأمين',
        'الحالة',
        'تبدأ في',
        'تنتهي في',
        'القسط',
        'العملة',
      ],
      rows: data.policies.map((p) => [
        p.policyNumber ?? '',
        insurerPrintedName(p.insurer),
        insuranceLineNameAr(p) ?? p.insuranceLine,
        POLICY_STATUS[p.status],
        day(p.inceptionDate),
        day(p.expiryDate),
        money(p.issuedPremium ?? p.requestedPremium),
        p.currency,
      ]),
    },
    'وثائق عند وسيط آخر': {
      header: ['رقم الوثيقة', 'شركة التأمين', 'فرع التأمين', 'تنتهي في'],
      rows: data.heldElsewhere.map((p) => [
        p.policyNumber ?? '',
        insurerPrintedName(p.insurer),
        (p.officeInsuranceLine ?? p.insuranceLine)?.nameAr ?? '',
        day(p.endsOn),
      ]),
    },
    'التعديلات على الوثائق': {
      header: ['رقم الوثيقة', 'التعديل', 'يسري من', 'فرق القسط'],
      rows: data.endorsements.map((e) => [
        e.policy.policyNumber ?? '',
        word(ENDORSEMENT, e.changeType),
        day(e.effectiveFrom),
        money(e.premiumAdjustment),
      ]),
    },
    المطالبات: {
      header: [
        'رقم المطالبة',
        'رقم الوثيقة',
        'يوم الحادث',
        'المكان',
        'السبب',
        'المبلغ المقدَّر',
        'الحالة',
        'قرار الشركة',
        'المبلغ الموافق عليه',
      ],
      rows: data.claims.map((c) => {
        const [decided] = c.companyDecisions;
        return [
          c.claimNumber ?? c.insurerClaimReference ?? '',
          c.policy.policyNumber ?? '',
          at(c.lossDate),
          c.lossLocation ?? '',
          c.causeOfLoss ?? '',
          money(c.estimatedLoss),
          CLAIM_STATUS[c.status],
          decided ? COMPANY_DECISION[decided.decision] : '',
          money(decided?.approvedAmount),
        ];
      }),
    },
    الفواتير: {
      header: ['اليوم', 'تُستحَق في', 'القسط', 'الضريبة', 'الرسوم', 'المجموع'],
      rows: data.invoices.map((i) => [
        at(i.createdAt),
        at(i.dueDate),
        money(i.premiumAmount),
        money(i.taxAmount),
        money(i.feesAmount),
        money(i.totalAmount),
      ]),
    },
    الدفعات: {
      header: ['اليوم', 'المبلغ', 'طريقة الدفع', 'المرجع'],
      rows: data.receipts.map((r) => [
        at(r.receivedAt),
        money(r.amount),
        word(PAID_BY, r.method),
        r.reference ?? '',
      ]),
    },
    'وسائل الدفع': {
      header: ['النوع', 'البنك', 'آخر أربعة أرقام'],
      rows: data.paymentChannels.map((p) => [
        word(PAID_BY, p.channelType),
        p.bankName ?? '',
        p.accountLast4 ?? '',
      ]),
    },
    الشكاوى: {
      header: ['الرقم', 'اليوم', 'الشكوى', 'الحالة', 'النتيجة'],
      rows: data.complaints.map((c) => [
        c.serialYear && c.serialNumber
          ? `${c.serialYear}/${c.serialNumber}`
          : '',
        at(c.createdAt),
        c.issue,
        COMPLAINT_STATUS[c.status],
        c.resolution ?? '',
      ]),
    },
    الطلبات: {
      header: ['اليوم', 'الطلب', 'التفصيل', 'أُغلق في'],
      rows: data.serviceRequests.map((r) => [
        at(r.createdAt),
        word(SERVICE_REQUEST, r.requestType),
        r.detail ?? '',
        at(r.closedAt),
      ]),
    },
    الرسائل: {
      header: ['اليوم', 'من', 'الطريقة', 'الموضوع'],
      rows: data.messages.map((m) => [
        at(m.sentAt),
        DIRECTION[m.direction],
        CHANNEL[m.channel],
        m.subject ?? '',
      ]),
    },
    'مواعيد التواصل': {
      header: ['اليوم', 'الطريقة'],
      rows: data.contacts.map((i) => [at(i.occurredAt), CHANNEL[i.channel]]),
    },
    'رأي العميل': {
      header: ['اليوم', 'المناسبة', 'العلامة', 'ما كتبه العميل'],
      rows: data.feedback.map((f) => [
        at(f.submittedAt),
        word(FEEDBACK, f.context),
        f.score === null ? '' : String(f.score),
        f.comments ?? '',
      ]),
    },
    الموافقات: {
      header: [
        'اليوم',
        'الغرض',
        'شركة التأمين',
        'الجواب',
        'سُحبت في',
        'ما وافق عليه',
        'حتى',
      ],
      rows: data.consents.map((c) => [
        at(c.grantedAt ?? c.createdAt),
        CONSENT_PURPOSE[c.purpose],
        c.insurer ? insurerPrintedName(c.insurer) : '',
        c.granted ? 'وافق' : 'لم يوافق',
        at(c.withdrawnAt),
        c.statedPurpose ?? '',
        day(c.validUntil),
      ]),
    },
    التفويضات: {
      header: ['النوع', 'الفروع', 'يبدأ في', 'ينتهي في', 'النص'],
      rows: data.mandates.map((m) => [
        MANDATE_KIND[m.kind],
        m.lines.map((l) => l.nameShown).join('، '),
        day(m.startsOn),
        day(m.endsOn),
        m.textShown,
      ]),
    },
    'من استلم البيانات': {
      header: ['اليوم', 'شركة التأمين', 'الغرض', 'ما أُرسل'],
      rows: data.transfers.map((t) => [
        at(t.sentAt),
        insurerPrintedName(t.insurer),
        CONSENT_PURPOSE[t.purpose],
        t.sentBoxLabels.join('، '),
      ]),
    },
    'إشعارات الخصوصية': {
      header: ['اليوم'],
      rows: data.noticeDeliveries.map((n) => [at(n.sentAt)]),
    },
    'تصحيح البيانات': {
      header: ['اليوم', 'البيان', 'كان', 'صار'],
      rows: data.corrections.map((c, i) => [
        at(c.correctedAt),
        word(CORRECTED, c.field),
        opened.corrections[i]?.before ?? '',
        opened.corrections[i]?.after ?? '',
      ]),
    },
    'طلبات حقوق البيانات': {
      header: ['اليوم', 'الطلب', 'ما طلبه العميل', 'الحالة'],
      rows: data.requests.map((r) => [
        at(r.receivedAt),
        DSR_TYPE[r.type],
        r.requestText ?? '',
        DSR_STATUS[r.status],
      ]),
    },
    الأوراق: {
      header: ['اليوم', 'الورقة'],
      rows: data.papers.map((p) => [
        at(p.createdAt),
        PAPER[p.category as (typeof HIS_PAPERS)[number]],
      ]),
    },
  };
  return [
    {
      name: 'عن هذه النسخة',
      notes: [officeName, `أُعدّت في ${isoDay(today)}`, ...COPY_NOTES],
      header: ['محتويات النسخة'],
      rows: COPY_SECTIONS.map((name) => [name]),
      widths: [90],
    },
    ...COPY_SECTIONS.map((name) => ({
      name,
      header: table[name].header,
      rows: table[name].rows,
      widths: table[name].header.map(() => 26),
    })),
  ];
}
