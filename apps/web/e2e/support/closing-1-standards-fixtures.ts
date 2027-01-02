import type {
  IssuedVersion,
  Standard,
  StandardReaders,
  StandardsList,
} from '../../lib/office-standard/office-standard-api';
import type {
  PrivacyReport,
  PrivacyReportOverview,
  ReportFigure,
} from '../../lib/privacy-report/privacy-report-api';

const version = (n: number, issuedOn: string): IssuedVersion => ({
  id: `standard-v${n}`,
  version: n,
  issuedOn,
  nextReviewOn: '2027-12-20',
  approvers: [
    { name: 'رنا العبدالله', title: 'مسؤولة حماية البيانات' },
    { name: 'سامر الخطيب', title: 'مدير الامتثال' },
    { name: 'هالة النجار', title: 'المديرة العامة' },
  ],
});
export const V1 = version(1, '2026-06-20');
export const V2 = version(2, '2026-12-20');
export const TITLE = 'إجراء طلبات أصحاب البيانات';
export const PAPER = 'PRIV-SOP-05';

export function standards(mayManage: boolean, read = false): StandardsList {
  const readers = (acknowledged: number) =>
    mayManage ? { acknowledged, of: 9 } : null;
  return {
    mayManage,
    lastReviewOn: '2026-12-01',
    nextReviewOn: '2027-12-01',
    items: [
      {
        key: 'PRIV-STD-01',
        title: 'معيار الخصوصية',
        kind: 'STANDARD',
        inForce: V1,
        acknowledgedAt: '2026-06-21T08:00:00.000Z',
        readers: readers(9),
      },
      {
        key: PAPER,
        title: TITLE,
        kind: 'PROCEDURE',
        inForce: V2,
        acknowledgedAt: read ? '2026-12-22T08:00:00.000Z' : null,
        readers: readers(4),
      },
      {
        key: 'PRIV-SOP-06',
        title: 'إجراء مشاركة البيانات',
        kind: 'PROCEDURE',
        inForce: null,
        acknowledgedAt: null,
        readers: readers(0),
      },
    ],
  };
}

export const standard = (mayManage: boolean, read = false): Standard => ({
  key: PAPER,
  title: TITLE,
  kind: 'PROCEDURE',
  differs: [
    'مهلة طلب الاطلاع تُحسب من يوم استلام الطلب، لا من يوم التحقق من الهوية.',
  ],
  mayManage,
  inForce: V2,
  versions: [V2, V1],
  acknowledgedAt: read ? '2026-12-22T08:00:00.000Z' : null,
  page: `<!doctype html><html lang="ar" dir="rtl"><head><title>${TITLE}</title></head><body><main><h1>${TITLE}</h1><p>يلتزم المكتب بالرد على كل طلب.</p></main></body></html>`,
});

export const readers: StandardReaders = {
  inForce: 2,
  people: [
    {
      id: 'u1',
      name: 'رامي الخوالدة',
      version: 2,
      acknowledgedAt: '2026-12-21T08:00:00.000Z',
      upToDate: true,
    },
    {
      id: 'u2',
      name: 'دانا القيسي',
      version: 1,
      acknowledgedAt: '2026-06-21T08:00:00.000Z',
      upToDate: false,
    },
    {
      id: 'u3',
      name: 'لينا حداد',
      version: null,
      acknowledgedAt: null,
      upToDate: false,
    },
  ],
};

const figure = (
  change: Partial<ReportFigure> & Pick<ReportFigure, 'key' | 'text'>,
): ReportFigure => ({
  paper: PAPER,
  paperTitle: TITLE,
  target: '100%',
  kind: 'SHARE',
  how: null,
  notCounted: null,
  count: null,
  total: null,
  value: null,
  met: null,
  opens: null,
  ...change,
});
export const FIGURES: ReportFigure[] = [
  figure({
    key: 'requestsInTime',
    text: 'نسبة الطلبات المنجزة ضمن المهلة الزمنية المعيارية',
    target: '≥ 95%',
    count: 2,
    total: 3,
    value: 66.7,
    met: false,
    opens: '/dsr',
  }),
  figure({
    key: 'hoursToContain',
    paper: 'PRIV-SOP-09',
    paperTitle: 'إجراء الاستجابة للحوادث',
    text: 'متوسط الزمن من الاكتشاف حتى الاحتواء الأولي',
    target: '≤ 4 ساعات للحوادث الحرجة',
    kind: 'HOURS',
    total: 2,
    value: 3.5,
    met: true,
    how: 'الحوادث الحرجة وحدها.',
    opens: '/incidents',
  }),
  figure({
    key: 'rootCauseWritten',
    paper: 'PRIV-SOP-09',
    paperTitle: 'إجراء الاستجابة للحوادث',
    text: 'نسبة الحوادث المصحوبة بتحليل أسباب جذرية موثَّق',
    count: 0,
    total: 0,
  }),
  figure({
    key: 'encryptedStores',
    paper: 'PRIV-SOP-02',
    paperTitle: 'إجراء تخزين البيانات',
    text: 'نسبة أنظمة التخزين السرية/السرية للغاية المطبَّق عليها التشفير المطلوب',
    notCounted: 'سجل أصول المعلومات لا يذكر إن كان نظام التخزين مشفّراً.',
  }),
];
const issued = {
  id: 'report-1',
  periodStart: '2026-01-01',
  periodEnd: '2026-06-30',
  issuedAt: '2026-06-30T09:00:00.000Z',
  issuedByName: 'رنا العبدالله',
};
export const overview = (
  change: Partial<PrivacyReportOverview> = {},
): PrivacyReportOverview => ({
  dueOn: '2026-12-30',
  late: true,
  current: {
    periodStart: '2026-07-01',
    periodEnd: '2026-12-31',
    figures: FIGURES,
  },
  reports: [issued],
  ...change,
});
export const report: PrivacyReport = {
  ...issued,
  note: 'عولجت الطلبات المتأخرة في شهر أيار.',
  figures: FIGURES,
};
