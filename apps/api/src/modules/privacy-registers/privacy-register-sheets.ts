import type {
  ConsentChannel,
  ConsentPurpose,
  DataClassification,
  DsrIntakeChannel,
  DsrType,
  IncidentNoticeParty,
} from '@ibms/db';
import type { PlainCell } from '../../common/plain-workbook';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import type { PrivacyRegisterRepository } from '../../repositories/privacy-register.repository';
import { isoDay } from '../finance/money-day';
import type { LegalBasis, RopaEntryView } from '../pdpl/ropa-entry.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type { DataSetView } from '../supporting-operations/data-inventory.service';

/**
 * THE OFFICE'S REGISTERS OF DATA PROTECTION, in the columns and the order of its own workbook
 * («سجلات الامتثال لحماية البيانات والخصوصية»). Rows in, sheet out: nothing is read here.
 */
type RowsOf<
  K extends 'consents' | 'requests' | 'breaches' | 'vendors' | 'disposals',
> = Awaited<ReturnType<PrivacyRegisterRepository[K]>>;

export interface RegisterSheet {
  title: string;
  /** One more line under the title, where a column needs a word. */
  note?: string;
  header: readonly string[];
  rows: PlainCell[][];
}

export const REGISTER_NAMES = [
  'processing',
  'data-inventory',
  'consents',
  'requests',
  'breaches',
  'vendors',
  'retention',
] as const;
export type RegisterName = (typeof REGISTER_NAMES)[number];

const LEGAL_BASIS_AR: Record<LegalBasis, string> = {
  CONTRACT: 'ضرورة تعاقدية',
  CONSENT: 'موافقة',
  LEGAL_OBLIGATION: 'التزام قانوني',
  CONTRACT_AND_LEGAL_OBLIGATION: 'ضرورة تعاقدية / التزام قانوني',
};
const GRADE_AR: Record<DataClassification, string> = {
  PUBLIC: 'عام',
  INTERNAL: 'داخلي',
  CONFIDENTIAL: 'سرّي',
  HIGHLY_CONFIDENTIAL: 'سرّي جداً',
};
const PURPOSE_AR: Record<ConsentPurpose, string> = {
  UNDERWRITING: 'الاكتتاب',
  CLAIMS: 'المطالبات',
  MARKETING: 'التسويق',
  KYC_AML: 'اعرف عميلك ومكافحة غسل الأموال',
  SHARING_WITH_INSURER: 'المشاركة مع شركة التأمين',
  KEEPING_RECORDS_LONGER: 'حفظ البيانات مدّة أطول',
  OTHER: 'أخرى',
};
const CONSENT_CHANNEL_AR: Record<ConsentChannel, string> = {
  IN_PERSON: 'حضورياً',
  PHONE: 'على الهاتف',
  SIGNED_FORM: 'بنموذج موقَّع',
};
const REQUEST_TYPE_AR: Record<DsrType, string> = {
  ACCESS: 'اطلاع',
  CORRECTION: 'تصحيح',
  DELETION: 'حذف',
  OBJECTION: 'اعتراض',
  RESTRICTION: 'إخفاء بياناته',
  CONSENT_WITHDRAWAL: 'سحب موافقة',
};
const REQUEST_CHANNEL_AR: Record<DsrIntakeChannel, string> = {
  POST: 'بريد',
  EMAIL: 'بريد إلكتروني',
  TELEPHONE: 'هاتف',
  IN_PERSON: 'حضور شخصي',
  WEBSITE_FORM: 'نموذج الموقع',
};
const SEVERITY_AR: Readonly<Record<string, string>> = {
  low: 'منخفضة',
  medium: 'متوسطة',
  high: 'عالية',
  critical: 'حرجة',
};
const VENDOR_TYPE_AR: Readonly<Record<string, string>> = {
  insurer: 'شركة تأمين',
  reinsurer: 'شركة إعادة تأمين',
  loss_adjuster: 'خبير معاينة',
  it_cloud: 'تقنية المعلومات والحوسبة السحابية',
  printing_archiving: 'طباعة وأرشفة',
  marketing_call_centre: 'تسويق ومركز اتصال',
  other: 'أخرى',
};
const RISK_AR: Readonly<Record<string, string>> = {
  low: 'منخفض',
  medium: 'متوسط',
  high: 'مرتفع',
};

const list = (values: readonly string[]) => values.join('، ');
const yesNo = (value: boolean | null) =>
  value === null ? '' : value ? 'نعم' : 'لا';
const number = (value: number): PlainCell => ({ number: String(value) });
/** A column that is a calendar day already. */
const day = (value: Date | null) => (value ? isoDay(value) : '');
/** The day an instant fell on in Jordan. */
const dayOf = (at: Date | null) => (at ? isoDay(todayInJordan(at)) : '');
const department = (owner: RopaEntryView['ownerDepartment']) =>
  owner?.nameAr ?? owner?.name ?? '';

interface SubjectRow {
  customerNumber: number;
  legalName: string;
  blockedOn: Date | null;
  identityErasedAt: Date | null;
}
/** A customer whose file is closed to the office is his number alone, as on every screen. */
const customer = (row: SubjectRow) =>
  row.blockedOn || row.identityErasedAt
    ? `عميل رقم ${row.customerNumber}`
    : `عميل رقم ${row.customerNumber} · ${row.legalName}`;
const insured = (row: { fullName: string; customer: SubjectRow }) =>
  row.customer.blockedOn || row.customer.identityErasedAt
    ? `مؤمَّن عليه لدى ${customer(row.customer)}`
    : row.fullName;

export function processingSheet(rows: RopaEntryView[]): RegisterSheet {
  return {
    title: 'سجل أنشطة المعالجة (ROPA)',
    header: [
      'الرقم',
      'نشاط المعالجة',
      'الدائرة المالكة',
      'فئات البيانات',
      'فئات أصحاب البيانات',
      'الأساس القانوني',
      'الجهات المستلمة',
      'نقل عابر للحدود؟',
      'فترة الاحتفاظ',
      'الضوابط الأمنية المطبّقة',
      'تاريخ آخر مراجعة',
    ],
    rows: rows.map((r) => [
      number(r.serial),
      r.processingActivity,
      department(r.ownerDepartment),
      list(r.categoriesOfData),
      list(r.subjectCategories),
      r.legalBasis ? LEGAL_BASIS_AR[r.legalBasis] : '',
      list(r.recipients),
      yesNo(r.crossBorderTransfer),
      r.retentionPeriodMonths === null
        ? ''
        : `بالأشهر: ${r.retentionPeriodMonths}`,
      r.securityControls ?? '',
      r.lastReviewedOn ?? '',
    ]),
  };
}

export function dataInventorySheet(rows: DataSetView[]): RegisterSheet {
  return {
    title: 'سجل جرد البيانات',
    header: [
      'الرقم',
      'اسم مجموعة البيانات',
      'مالك البيانات',
      'التصنيف',
      'موقع التخزين',
      'الحجم التقريبي',
      'تاريخ آخر مراجعة',
    ],
    rows: rows.map((r) => [
      number(r.serial),
      r.name,
      department(r.ownerDepartment),
      GRADE_AR[r.classification],
      r.storageLocation ?? '',
      r.approximateSize ?? '',
      r.lastReviewedOn ?? '',
    ]),
  };
}

export function consentSheet(
  rows: RowsOf<'consents'>,
  today: Date,
): RegisterSheet {
  const subject = (r: RowsOf<'consents'>[number]) => {
    if (r.customer) return customer(r.customer);
    if (r.insuredPerson) return insured(r.insuredPerson);
    if (r.lead && !r.lead.identityErasedAt)
      return `عميل محتمل · ${r.lead.fullName}`;
    return 'عميل محتمل';
  };
  const purpose = (r: RowsOf<'consents'>[number]) => {
    const company = r.insurer && resolveInsurerNamePair(r.insurer);
    const what = company?.nameAr ?? company?.name ?? r.statedPurpose;
    return what ? `${PURPOSE_AR[r.purpose]}: ${what}` : PURPOSE_AR[r.purpose];
  };
  return {
    title: 'سجل الموافقات',
    header: [
      'الرقم',
      'اسم/معرّف العميل',
      'تاريخ الموافقة',
      'القناة',
      'الغرض',
      'إصدار نص الإشعار المعروض',
      'الحالة',
      'تاريخ السحب (إن وجد)',
      'ملاحظات',
    ],
    rows: rows.map((r, at) => [
      number(at + 1),
      subject(r),
      dayOf(r.grantedAt ?? r.createdAt),
      r.channel ? CONSENT_CHANNEL_AR[r.channel] : '',
      purpose(r),
      r.consentTextVersion,
      r.withdrawnAt
        ? 'مسحوبة'
        : r.validUntil && r.validUntil < today
          ? 'منتهية'
          : 'فعّالة',
      dayOf(r.withdrawnAt),
      r.validUntil ? `سارية حتى ${day(r.validUntil)}` : '',
    ]),
  };
}

export function requestSheet(rows: RowsOf<'requests'>): RegisterSheet {
  const status = (r: RowsOf<'requests'>[number]) => {
    if (r.status === 'REJECTED' || r.rejectionReason) return 'مرفوض (بمسوّغ)';
    if (r.status === 'RECEIVED') return 'مستلَم';
    return ['FULFILLED', 'PARTIALLY_FULFILLED', 'CLOSED'].includes(r.status)
      ? 'منجَز'
      : 'قيد المعالجة';
  };
  const from = (r: RowsOf<'requests'>[number]) => {
    const subject = r.customer
      ? customer(r.customer)
      : r.insuredPerson
        ? insured(r.insuredPerson)
        : r.otherSubjectName;
    return r.requesterName
      ? [r.requesterName, subject].filter(Boolean).join(' عن ')
      : (subject ?? '');
  };
  return {
    title: 'سجل طلبات أصحاب البيانات',
    header: [
      'الرقم',
      'تاريخ الاستلام',
      'نوع الطلب',
      'القناة',
      'مقدّم الطلب',
      'تاريخ التحقق من الهوية',
      'تاريخ الإحالة لمسؤول حماية البيانات',
      'الموعد النهائي المستحق',
      'الحالة',
      'تاريخ الإغلاق',
      'ملاحظات',
    ],
    rows: rows.map((r, at) => [
      r.serialNumber === null
        ? number(at + 1)
        : `${r.serialYear}/${r.serialNumber}`,
      dayOf(r.receivedAt),
      REQUEST_TYPE_AR[r.type],
      r.intakeChannel ? REQUEST_CHANNEL_AR[r.intakeChannel] : '',
      from(r),
      dayOf(r.identityVerifiedAt),
      dayOf(r.referredToDpoAt),
      dayOf(r.slaDueAt),
      status(r),
      dayOf(r.closedAt),
      r.accessExtensionAppliedAt
        ? `مُدّد موعده في ${dayOf(r.accessExtensionAppliedAt)}`
        : '',
    ]),
  };
}

export function breachSheet(rows: RowsOf<'breaches'>): RegisterSheet {
  const told = (
    r: RowsOf<'breaches'>[number],
    party: IncidentNoticeParty,
  ): string => {
    const notice = r.notices.find((n) => n.party === party);
    return notice ? `نعم — ${dayOf(notice.givenAt)}` : 'لا';
  };
  return {
    title: 'سجل خرق البيانات',
    header: [
      'الرقم',
      'تاريخ الاكتشاف',
      'تاريخ الوقوع (إن عُرف)',
      'وصف موجز',
      'فئات البيانات المتأثرة',
      'عدد أصحاب البيانات المتأثرين تقريباً',
      'مستوى الخطورة',
      'تاريخ الاحتواء',
      'إبلاغ البنك المركزي؟',
      'إبلاغ المركز الوطني للأمن السيبراني؟',
      'إبلاغ مجلس حماية البيانات؟',
      'إبلاغ أصحاب البيانات؟',
      'الحالة',
      'تاريخ الإغلاق',
    ],
    rows: rows.map((r, at) => [
      r.serialNumber === null
        ? number(at + 1)
        : `${r.serialYear}/${r.serialNumber}`,
      dayOf(r.discoveredAt ?? r.reportedAt),
      dayOf(r.occurredAt),
      r.title,
      r.dataCategoriesAffected ?? '',
      r.subjectsAffectedEstimate === null
        ? ''
        : number(r.subjectsAffectedEstimate),
      SEVERITY_AR[r.severity] ?? '',
      dayOf(r.containedAt),
      told(r, 'CBJ'),
      told(r, 'NCSC'),
      told(r, 'DATA_PROTECTION_UNIT'),
      told(r, 'PEOPLE_CONCERNED'),
      r.status === 'CLOSED' ? 'مُغلَق' : 'قيد المعالجة',
      dayOf(r.closedAt),
    ]),
  };
}

export function vendorSheet(
  rows: RowsOf<'vendors'>,
  today: Date,
): RegisterSheet {
  return {
    title: 'سجل الأطراف الثالثة',
    header: [
      'الرقم',
      'اسم الطرف الثالث',
      'فئة الخدمة',
      'فئة المخاطر',
      'تاريخ بدء التعاقد',
      'اتفاقية معالجة بيانات موقّعة؟',
      'نقل عابر للحدود؟',
      'تاريخ آخر مراجعة سنوية',
      'الحالة (فعّال/قيد المراجعة/منتهٍ)',
      'تاريخ الإنهاء (إن وجد)',
    ],
    rows: rows.map((r, at) => [
      number(at + 1),
      r.name,
      VENDOR_TYPE_AR[r.vendorType] ?? '',
      r.riskTier ? (RISK_AR[r.riskTier] ?? '') : '',
      day(r.contractStartedOn),
      yesNo(
        r.dataProcessingAgreements.some(
          (a) => !a.expiresAt || todayInJordan(a.expiresAt) >= today,
        ),
      ),
      yesNo(r.crossBorderTransfer),
      day(r.reviews[0]?.reviewedOn ?? null),
      r.terminationDataReturnConfirmedAt
        ? 'منتهٍ'
        : r.filledForms.length > 0
          ? 'قيد المراجعة'
          : 'فعّال',
      dayOf(r.terminationDataReturnConfirmedAt),
    ]),
  };
}

export function retentionSheet(
  rows: RowsOf<'disposals'>,
  held: ReadonlySet<string>,
): RegisterSheet {
  return {
    title: 'سجل الاحتفاظ بالبيانات',
    note: 'يوم استحقاق الإتلاف لا يعرضه النظام لأحد، فعموده فارغ. والدفعة تُرشَّح بعد حلول يومها.',
    header: [
      'الرقم',
      'فئة السجل',
      'محفّز الاحتفاظ',
      'تاريخ الاستحقاق للإتلاف',
      'خاضع لتجميد قانوني؟',
      'تاريخ الترشيح للإتلاف',
      'تاريخ اعتماد مسؤول حماية البيانات',
      'تاريخ الإتلاف الفعلي',
      'رقم/مرجع شهادة الإتلاف',
      'الحالة (قيد الترشيح/معتمَد للإتلاف/أُتلِف/مجمَّد قانونياً)',
    ],
    rows: rows.map((r, at) => {
      const leads = r.items.filter((i) => i.leadId).length;
      const customers = r.items.length - leads;
      const kinds = [
        ...(customers ? [`ملفات العملاء: ${customers}`] : []),
        ...(leads ? [`ملفات العملاء المحتملين: ${leads}`] : []),
      ];
      const triggers = [
        ...(customers ? ['انتهاء العلاقة أو آخر وثيقة، أيهما أبعد'] : []),
        ...(leads ? ['آخر تواصل مع العميل المحتمل'] : []),
      ];
      const destroyed = r.status === 'EXECUTED' || r.status === 'CLOSED';
      const frozen =
        !destroyed &&
        [r.retentionScheduleItemId, ...r.items.map((i) => i.customerId)].some(
          (id) => id !== null && held.has(id),
        );
      const paper = r.filledForms[0];
      return [
        number(at + 1),
        list(kinds) || 'سجلات لم تُسمَّ',
        list(triggers),
        '',
        yesNo(frozen),
        dayOf(r.createdAt),
        dayOf(r.dpoApprovedAt),
        dayOf(r.executedAt),
        paper?.serialNumber
          ? `${paper.serialYear}/${paper.serialNumber}`
          : r.certificateOfDestruction
            ? `صدرت في ${dayOf(r.certificateOfDestruction.issuedAt)}`
            : '',
        destroyed
          ? 'أُتلِف'
          : frozen
            ? 'مجمَّد قانونياً'
            : r.status === 'DPO_APPROVED'
              ? 'معتمَد للإتلاف'
              : 'قيد الترشيح',
      ];
    }),
  };
}
