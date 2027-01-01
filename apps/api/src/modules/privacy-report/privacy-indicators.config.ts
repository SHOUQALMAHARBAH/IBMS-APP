import type { StandardKey } from '../office-standard/standards.config';

/**
 * THE INDICATORS AT THE END OF EACH STANDARD AND PROCEDURE (PRIV-STD-01, 6.7). The words and the targets are
 * the papers' own; `privacy-indicators.spec.ts` reads each in its paper.
 */
export type FigureKind = 'SHARE' | 'COUNT' | 'DAYS' | 'WORKING_DAYS' | 'HOURS';

interface Indicator {
  paper: StandardKey;
  text: string;
  target: string;
  kind: FigureKind;
  /** What the target asks of the figure; none where the paper only follows it. */
  goal?: { least?: number; most?: number };
  /** The screen that lists what was counted. */
  opens?: string;
  /** How the system's figure is counted, where the paper's words alone do not say it. */
  how?: string;
  /** Why the system cannot count it. */
  notCounted?: string;
}

const ALL = { least: 100 };
const NONE = { most: 0 };

const TABLE = {
  formsWithNotice: {
    paper: 'PRIV-SOP-01',
    text: 'نسبة النماذج المكتملة المتضمنة إشعار خصوصية',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    opens: '/insurance-applications',
    how: 'الطلبات المكتملة التي أُبلغ عميلها بإشعار الخصوصية.',
  },
  excessData: {
    paper: 'PRIV-SOP-01',
    text: 'نسبة حالات جمع بيانات زائدة المكتشفة في المراجعة العيّنية',
    target: '0%',
    kind: 'SHARE',
    goal: NONE,
    opens: '/privacy-rounds?tab=samples',
    how: 'الطلبات التي وُجد فيها خلل من الطلبات التي فُحصت في العيّنة.',
  },
  encryptedStores: {
    paper: 'PRIV-SOP-02',
    text: 'نسبة أنظمة التخزين السرية/السرية للغاية المطبَّق عليها التشفير المطلوب',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    notCounted:
      'سجل أصول المعلومات لا يذكر إن كان نظام التخزين مشفّراً. ما يحفظه هذا النظام من أوراق وأرقام وطنية ومعلومات صحية مشفّر كله.',
  },
  unusedRevoked: {
    paper: 'PRIV-SOP-02',
    text: 'نسبة الصلاحيات غير المستخدمة الملغاة خلال المراجعة الدورية',
    target: '100% من الحالات المكتشفة',
    kind: 'SHARE',
    goal: ALL,
    opens: '/access-recertification',
    how: 'من وجدت المراجعة في صلاحياتهم ما يُلغى، وأُلغي فعلاً.',
  },
  leaversSameDay: {
    paper: 'PRIV-SOP-03',
    text: 'نسبة إلغاء صلاحيات الموظفين المغادرين في نفس يوم انتهاء الخدمة',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    opens: '/employees',
  },
  excessPermissions: {
    paper: 'PRIV-SOP-03',
    text: 'عدد الصلاحيات الزائدة المكتشفة خلال المراجعة ربع السنوية',
    target: 'يُتابَع للانخفاض المستمر',
    kind: 'COUNT',
    opens: '/access-recertification',
    how: 'عدد من وجدت المراجعة في صلاحياتهم ما يُلغى أو يُغيَّر.',
  },
  consentsRecorded: {
    paper: 'PRIV-SOP-04',
    text: 'نسبة وقائع الموافقة المسجَّلة في سجل الموافقات خلال المهلة المحددة (يومي عمل)',
    target: '≥ 98%',
    kind: 'SHARE',
    goal: { least: 98 },
    notCounted:
      'الموافقة تُسجَّل لحظة أخذها، ولا يُحفظ يوم آخر يُقاس عليه التأخير.',
  },
  withdrawalsInTime: {
    paper: 'PRIV-SOP-04',
    text: 'نسبة طلبات سحب الموافقة المنفَّذة خلال يومي عمل',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    opens: '/consent',
  },
  marketingUnchecked: {
    paper: 'PRIV-SOP-04',
    text: 'عدد حملات التسويق المُطلقة دون التحقق المسبق من سجل الموافقات',
    target: '0',
    kind: 'COUNT',
    goal: NONE,
    opens: '/communications',
    how: 'الرسائل التسويقية التي خرجت بلا موافقة مسجّلة.',
  },
  requestsInTime: {
    paper: 'PRIV-SOP-05',
    text: 'نسبة الطلبات المنجزة ضمن المهلة الزمنية المعيارية',
    target: '≥ 95%',
    kind: 'SHARE',
    goal: { least: 95 },
    opens: '/dsr',
  },
  referralTime: {
    paper: 'PRIV-SOP-05',
    text: 'متوسط زمن الاستجابة من تاريخ الاستلام حتى الإحالة لمسؤول حماية البيانات',
    target: '≤ يوم عمل واحد',
    kind: 'WORKING_DAYS',
    goal: { most: 1 },
    opens: '/dsr',
  },
  secureShares: {
    paper: 'PRIV-SOP-06',
    text: 'نسبة عمليات المشاركة عبر قنوات آمنة معتمدة',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    opens: '/data-sharing-approvals',
    how: 'الموافقات على مشاركة البيانات، بحسب الطريقة المكتوبة في كل منها.',
  },
  topGradeByPlainMail: {
    paper: 'PRIV-SOP-06',
    text: 'عدد حالات مشاركة بيانات سرية للغاية عبر بريد إلكتروني غير مشفّر',
    target: '0',
    kind: 'COUNT',
    goal: NONE,
    opens: '/data-sharing-approvals',
  },
  departmentsReviewed: {
    paper: 'PRIV-SOP-07',
    text: 'نسبة الدوائر التي أنجزت المراجعة الدورية للسجلات في موعدها',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    opens: '/privacy-rounds',
  },
  pastTheirPeriod: {
    paper: 'PRIV-SOP-07',
    text: 'عدد السجلات المكتشفة متجاوِزة لفترة احتفاظها خارج دورة المراجعة المجدولة',
    target: 'يُتابَع للانخفاض المستمر',
    kind: 'COUNT',
    opens: '/retention-disposal',
    how: 'السجلات التي انتهت مدتها يوم إعداد التقرير ولم تُمدَّد ولم تُتلف.',
  },
  batchesCertified: {
    paper: 'PRIV-SOP-08',
    text: 'نسبة دفعات الإتلاف المصحوبة بشهادة إتلاف موثَّقة',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    opens: '/retention-disposal?tab=batches',
  },
  daysToDestroy: {
    paper: 'PRIV-SOP-08',
    text: 'متوسط الفترة الزمنية بين اعتماد الدفعة وإتمام الإتلاف الفعلي',
    target: '≤ 30 يوماً',
    kind: 'DAYS',
    goal: { most: 30 },
    opens: '/retention-disposal?tab=batches',
  },
  hoursToContain: {
    paper: 'PRIV-SOP-09',
    text: 'متوسط الزمن من الاكتشاف حتى الاحتواء الأولي',
    target: '≤ 4 ساعات للحوادث الحرجة',
    kind: 'HOURS',
    goal: { most: 4 },
    opens: '/incidents',
    how: 'الحوادث الحرجة وحدها.',
  },
  materialNotified: {
    paper: 'PRIV-SOP-09',
    text: 'نسبة الحوادث الجوهرية المُبلَّغة ضمن المهلة النظامية',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    opens: '/incidents',
    how: 'الحوادث الجوهرية التي يُرجَّح أن تضرّ بأصحاب البيانات وحان موعد إشعارهم وإشعار الوحدة.',
  },
  rootCauseWritten: {
    paper: 'PRIV-SOP-09',
    text: 'نسبة الحوادث المصحوبة بتحليل أسباب جذرية موثَّق',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    opens: '/incidents',
    how: 'من الحوادث التي أُغلقت.',
  },
  vendorsWithoutAgreement: {
    paper: 'PRIV-SOP-10',
    text: 'نسبة الأطراف الثالثة متوسطة/مرتفعة المخاطر بلا اتفاقية معالجة بيانات موقَّعة',
    target: '0%',
    kind: 'SHARE',
    goal: NONE,
    opens: '/vendors',
  },
  vendorsReviewed: {
    paper: 'PRIV-SOP-10',
    text: 'نسبة الموردين الذين خضعوا لمراجعتهم السنوية في موعدها',
    target: '≥ 90%',
    kind: 'SHARE',
    goal: { least: 90 },
    opens: '/vendors',
  },
  subjectRequestsInTime: {
    paper: 'PRIV-STD-01',
    text: 'نسبة طلبات أصحاب البيانات المنجزة ضمن المهلة المعيارية',
    target: '≥ 95%',
    kind: 'SHARE',
    goal: { least: 95 },
    opens: '/dsr',
  },
  noticesReviewed: {
    paper: 'PRIV-STD-01',
    text: 'عدد إشعارات الخصوصية المراجعة والمحدّثة',
    target: '100% من نقاط الجمع الفعّالة',
    kind: 'SHARE',
    goal: ALL,
    opens: '/privacy-notices',
    how: 'الإشعارات المنشورة التي رُوجعت أو نُشر إصدار جديد منها في الفترة.',
  },
  activitiesUnscreened: {
    paper: 'PRIV-STD-01',
    text: 'عدد أنشطة المعالجة الجديدة التي أُطلقت دون تعبئة نموذج تقييم الأثر المبسّط',
    target: '0',
    kind: 'COUNT',
    goal: NONE,
    notCounted:
      'سجل أنشطة المعالجة لا يربط كل نشاط بنموذج تقييم الأثر الخاص به. راجعهما معاً: سجل أنشطة المعالجة، ونماذج تقييم الأثر المبسّط.',
  },
  assetsConfirmed: {
    paper: 'PRIV-STD-02',
    text: 'نسبة مجموعات البيانات المهمة ذات التصنيف المؤكد في سجل جرد البيانات',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    opens: '/information-assets',
    how: 'مجموعات البيانات التي راجعها أحد وأكّد درجتها، من كل ما في السجل.',
  },
  topGradeUnencrypted: {
    paper: 'PRIV-STD-02',
    text: 'عدد السجلات السرية للغاية التي وُجدت دون التشفير المطلوب خلال التدقيق الداخلي',
    target: '0',
    kind: 'COUNT',
    goal: NONE,
    notCounted:
      'ملاحظات التدقيق الداخلي نصّ حرّ، ولا يعرف النظام أيّها عن التشفير. راجع شاشة ملاحظات التدقيق الداخلي.',
  },
  removableMedia: {
    paper: 'PRIV-STD-02',
    text: 'عدد الاستثناءات المعتمدة لاستخدام الوسائط القابلة للإزالة (بيانات حساسة)',
    target: 'متابَعة ومبرَّرة',
    kind: 'COUNT',
    opens: '/data-sharing-approvals',
  },
  batchesInThirtyDays: {
    paper: 'PRIV-STD-03',
    text: 'نسبة دفعات الإتلاف المجدولة المنفَّذة خلال 30 يوماً من تاريخ الأهلية',
    target: '≥ 90%',
    kind: 'SHARE',
    goal: { least: 90 },
    opens: '/retention-disposal?tab=batches',
    how: 'تُحسب المدة من يوم اعتماد الدفعة، لأن سجلات الدفعة الواحدة تنتهي مددها في أيام مختلفة.',
  },
  batchesUncertified: {
    paper: 'PRIV-STD-03',
    text: 'عدد دفعات الإتلاف التي تفتقر لشهادة إتلاف',
    target: '0',
    kind: 'COUNT',
    goal: NONE,
    opens: '/retention-disposal?tab=batches',
  },
  holdsReviewed: {
    paper: 'PRIV-STD-03',
    text: 'عدد حالات التجميد القانوني المفتوحة التي رُوجعت في موعدها',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    opens: '/retention-disposal?tab=holds',
  },
  vendorsWithAgreement: {
    paper: 'PRIV-STD-04',
    text: 'نسبة الأطراف الثالثة متوسطة/مرتفعة المخاطر التي لديها اتفاقية معالجة بيانات موقّعة',
    target: '100%',
    kind: 'SHARE',
    goal: ALL,
    opens: '/vendors',
  },
  activeVendorsReviewed: {
    paper: 'PRIV-STD-04',
    text: 'نسبة الأطراف الثالثة الفعّالة التي أُنجزت مراجعتها السنوية في موعدها',
    target: '≥ 90%',
    kind: 'SHARE',
    goal: { least: 90 },
    opens: '/vendors',
  },
  transfersWithoutBasis: {
    paper: 'PRIV-STD-04',
    text: 'عدد عمليات النقل العابرة للحدود دون أساس قانوني موثّق',
    target: '0',
    kind: 'COUNT',
    goal: NONE,
    opens: '/cross-border-transfers',
  },
} satisfies Record<string, Indicator>;

export type IndicatorKey = keyof typeof TABLE;
export const PRIVACY_INDICATORS: Readonly<Record<IndicatorKey, Indicator>> =
  TABLE;
export const INDICATOR_KEYS = Object.keys(TABLE) as IndicatorKey[];

/** What the records answer: a part of a whole, a number, or an average of so many cases. */
export type Measured =
  | { count: number; total: number }
  | { count: number }
  | { average: number | null; of: number };

/** One line of the report as it is kept: with its words, so that an old report reads as it was issued. */
export interface ReportFigure {
  key: string;
  paper: StandardKey;
  text: string;
  target: string;
  kind: FigureKind;
  how: string | null;
  notCounted: string | null;
  count: number | null;
  total: number | null;
  /** The percentage, the number or the average; null where nothing happened or it is not counted. */
  value: number | null;
  /** Against the paper's target; null where there is no figure or no numeric target. */
  met: boolean | null;
}

const oneDecimal = (n: number) => Math.round(n * 10) / 10;

export function reportFigure(
  key: IndicatorKey,
  measured: Measured | null,
): ReportFigure {
  const indicator = PRIVACY_INDICATORS[key];
  const { paper, text, target, kind, goal } = indicator;
  let count: number | null = null;
  let total: number | null = null;
  let exact: number | null = null;
  if (measured && 'average' in measured) {
    total = measured.of;
    exact = measured.average;
  } else if (measured) {
    count = measured.count;
    total = 'total' in measured ? measured.total : null;
    exact = total === null ? count : total === 0 ? null : (count * 100) / total;
  }
  return {
    key,
    paper,
    text,
    target,
    kind,
    how: indicator.how ?? null,
    notCounted: indicator.notCounted ?? null,
    count,
    total,
    value: exact === null ? null : oneDecimal(exact),
    met:
      exact === null || !goal
        ? null
        : exact >= (goal.least ?? -Infinity) &&
          exact <= (goal.most ?? Infinity),
  };
}

const UNIT: Readonly<Record<FigureKind, (value: string) => string>> = {
  SHARE: (v) => `${v}%`,
  COUNT: (v) => v,
  DAYS: (v) => `${v} يوم`,
  WORKING_DAYS: (v) => `${v} يوم عمل`,
  HOURS: (v) => `${v} ساعة`,
};

/** The figure as the paper prints it. */
export function figureInWords(figure: ReportFigure): string {
  if (figure.notCounted) return `لا يُحسب من النظام: ${figure.notCounted}`;
  if (figure.value === null) return 'لا توجد حالات بعد';
  const value = UNIT[figure.kind](String(figure.value));
  if (figure.kind === 'COUNT') return value;
  return figure.kind === 'SHARE'
    ? `${value} (${figure.count} من ${figure.total})`
    : `${value} (عدد الحالات ${figure.total})`;
}
