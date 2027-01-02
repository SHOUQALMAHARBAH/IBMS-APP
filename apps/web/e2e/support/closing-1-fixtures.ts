import type {
  AccessRequest,
  AccessRequestsView,
  RequestChoices,
  StaffChange,
  TemporaryChoices,
  TemporaryPermission,
  TemporaryPermissionsView,
} from '../../lib/access-request/access-request-api';
import type { RecertificationCycle } from '../../lib/access-recertification/access-recertification-api';
import type {
  PastRound,
  Round,
  RoundPlace,
  RoundsView,
  Sample,
  SampleItem,
  SamplesView,
} from '../../lib/privacy-program/privacy-rounds-api';

/** CLOSING STAGE 1, task E — the rounds, the samples and who may do what, typed with the wire types. */
/** A day counted from today in the office: the day boxes refuse a day that has passed. */
export const inDays = (days: number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' }).format(
    Date.now() + days * 86_400_000,
  );

const page = <T>(items: T[], pageSize: number) => ({
  items,
  total: items.length,
  page: 0,
  pageSize,
});

const place = (over: Partial<RoundPlace> = {}): RoundPlace => ({
  id: null,
  name: null,
  last: {
    doneOn: '2026-11-02',
    result: 'IN_ORDER',
    by: 'هديل النجار',
  },
  dueOn: '2027-11-02',
  state: 'COMING',
  ...over,
});
const office = (kind: Round['kind'], over: Partial<RoundPlace> = {}): Round => {
  const only = place(over);
  return {
    kind,
    unit: 'OFFICE',
    dueOn: only.dueOn,
    state: only.state,
    places: [only],
  };
};
export const rounds = (over: Partial<RoundsView> = {}): RoundsView => ({
  rounds: [
    {
      kind: 'CABINET_INSPECTION',
      unit: 'BRANCH',
      dueOn: '2026-12-15',
      state: 'LATE',
      places: [
        place({
          id: 'br-1',
          name: 'فرع إربد',
          last: {
            doneOn: '2026-11-15',
            result: 'FAULT_FOUND',
            by: 'هديل النجار',
          },
          dueOn: '2026-12-15',
          state: 'LATE',
        }),
        place({
          id: 'br-2',
          name: 'الفرع الرئيسي في عمّان',
          last: {
            doneOn: '2026-12-20',
            result: 'IN_ORDER',
            by: 'هديل النجار',
          },
          dueOn: '2027-01-20',
        }),
      ],
    },
    {
      kind: 'PAPER_RECORDS_REVIEW',
      unit: 'DEPARTMENT',
      dueOn: '2027-01-01',
      state: 'TODAY',
      places: [
        place({
          id: 'dep-1',
          name: 'المطالبات',
          last: null,
          dueOn: '2027-01-01',
          state: 'TODAY',
        }),
        place({ id: 'dep-2', name: 'المالية', dueOn: '2027-04-01' }),
      ],
    },
    {
      kind: 'ELECTRONIC_RECORDS_REVIEW',
      unit: 'DEPARTMENT',
      dueOn: '2027-02-10',
      state: 'COMING',
      places: [
        place({ id: 'dep-1', name: 'المطالبات', dueOn: '2027-02-10' }),
        place({ id: 'dep-2', name: 'المالية', dueOn: '2027-04-01' }),
      ],
    },
    office('NOTICES_REVIEW'),
    office('DATA_INVENTORY_REVIEW'),
    office('PROCESSING_REGISTER_REVIEW'),
    office('STANDARDS_REVIEW', { last: null }),
    office('RETENTION_SCHEDULE_REVIEW', {
      last: null,
      dueOn: null,
      state: 'NO_PERIOD',
    }),
  ],
  due: 2,
  branches: [
    { id: 'br-1', name: 'فرع إربد' },
    { id: 'br-2', name: 'الفرع الرئيسي في عمّان' },
  ],
  departments: [
    { id: 'dep-1', name: 'المطالبات' },
    { id: 'dep-2', name: 'المالية' },
  ],
  ...over,
});
export const pastRounds = () =>
  page<PastRound>(
    [
      {
        id: 'r-2',
        doneOn: '2026-11-15',
        place: 'فرع إربد',
        result: 'FAULT_FOUND',
        findings: 'خزانة ملفات المطالبات الطبية مفتوحة والمفتاح فيها.',
        actionTaken: 'أُقفلت وسُلّم المفتاح لمدير الفرع.',
        by: 'هديل النجار',
      },
      {
        id: 'r-1',
        doneOn: '2026-10-15',
        place: 'الفرع الرئيسي في عمّان',
        result: 'IN_ORDER',
        findings: null,
        actionTaken: null,
        by: 'هديل النجار',
      },
    ],
    10,
  );

export const formItem = (over: Partial<SampleItem> = {}): SampleItem => ({
  id: 'i-1',
  thing: {
    type: 'FORM',
    id: 'form-1',
    number: '2026/118',
    name: 'طلب تأمين مركبة',
    applicationKind: 'NEW',
    line: { nameAr: 'المركبات الشامل', nameEn: 'Motor comprehensive' },
    customer: { number: 41, name: 'محمود عبد الرحيم الخطيب' },
    by: 'سامر العبادي',
    day: '2026-12-28',
  },
  result: null,
  note: null,
  checkedBy: null,
  checkedOn: null,
  ...over,
});
export const shareItems = (): SampleItem[] => [
  {
    ...formItem({ id: 's-1' }),
    thing: {
      type: 'TRANSFER',
      kind: 'REQUEST_PACKAGE',
      channel: 'PORTAL',
      insurerName: 'شركة الأفق للتأمين',
      customer: { number: 52, name: 'شركة ناصر للتجارة والمقاولات' },
      by: 'سامر العبادي',
      day: '2026-12-22',
    },
  },
  {
    ...formItem({ id: 's-2' }),
    thing: {
      type: 'APPROVAL',
      description: 'كشف أقساط لمدقّق الحسابات الخارجي',
      classification: 'CONFIDENTIAL',
      channel: 'ENCRYPTED_EMAIL',
      vendorName: 'مكتب الميزان لتدقيق الحسابات',
      by: 'رنا الحداد',
      day: '2026-12-11',
    },
  },
];
const sample = (items: SampleItem[]): Sample => ({
  id: 'sa-1',
  periodStart: '2026-12-24',
  periodEnd: '2026-12-30',
  outOf: 23,
  items,
});
export const samples = (
  items: SampleItem[] | null,
  over: Partial<SamplesView> = {},
): SamplesView => ({
  ...page(items === null ? [] : [sample(items)], 5),
  nextOn: '2027-01-06',
  hasPeriod: true,
  mayDraw: false,
  size: 5,
  waiting: items?.filter((i) => i.result === null).length ?? 0,
  year: { clean: 46, faults: 4 },
  ...over,
});
export const checkedItem = () =>
  formItem({
    id: 'i-2',
    result: 'FAULT_FOUND',
    note: 'سُئل عن فصيلة الدم، والطلب لا يحتاجها.',
    checkedBy: 'هديل النجار',
    checkedOn: '2026-12-31',
  });

export const temporary = (
  over: Partial<TemporaryPermission> = {},
): TemporaryPermission => ({
  id: 't-1',
  code: 'claim.followup.manage',
  personName: 'ليث الزعبي',
  startsAt: '2026-12-28T08:00:00.000Z',
  untilDay: '2027-01-10',
  reason: 'يغطّي إجازة رنا الحداد في المطالبات',
  givenBy: 'عمر الصالح',
  endedAt: null,
  endedBy: null,
  onRequest: true,
  ...over,
});
export const temporaryView = (
  running = [
    temporary(),
    temporary({
      id: 't-2',
      code: 'invoice.cancel',
      personName: 'سامر العبادي',
      reason: 'إلغاء فاتورتين صدرتا بالخطأ بعلم المالية',
      onRequest: false,
    }),
  ],
): TemporaryPermissionsView => ({
  running,
  ended: page(
    [
      temporary({
        id: 't-3',
        personName: 'رنا الحداد',
        untilDay: '2026-11-30',
        endedAt: '2026-11-30T21:00:00.000Z',
        onRequest: false,
      }),
      temporary({
        id: 't-4',
        untilDay: '2026-12-31',
        endedAt: '2026-12-20T10:00:00.000Z',
        endedBy: 'عمر الصالح',
      }),
    ],
    10,
  ),
});
export const temporaryChoices = (
  lastDay: string | null = inDays(90),
): TemporaryChoices => ({
  lastDay,
  people: [
    {
      id: 'u-7',
      name: 'ليث الزعبي',
      position: 'موظف مبيعات',
      department: 'المبيعات',
    },
  ],
});

export const accessRequest = (
  over: Partial<AccessRequest> = {},
): AccessRequest => ({
  id: 'ar-1',
  employeeId: 'emp-7',
  employeeName: 'ليث الزعبي',
  position: 'موظف مبيعات',
  department: 'المبيعات',
  hasAccount: true,
  roles: [],
  permissionCodes: ['claim.followup.manage', 'claim.document'],
  untilDay: '2027-01-10',
  reason: 'يغطّي إجازة رنا الحداد في المطالبات',
  state: 'WAITING',
  askedBy: 'نادر المصري',
  askedAt: '2026-12-31T09:00:00.000Z',
  decidedBy: null,
  decidedAt: null,
  decisionReason: null,
  mayAnswer: true,
  ...over,
});
export const accessRequests = (items: AccessRequest[]): AccessRequestsView => ({
  ...page(items, 10),
  counts: { WAITING: items.length, GRANTED: 3, REFUSED: 1 },
});
export const requestChoices = (
  over: Partial<RequestChoices> = {},
): RequestChoices => ({
  department: 'المبيعات',
  employees: [
    {
      id: 'emp-7',
      name: 'ليث الزعبي',
      position: 'موظف مبيعات',
      hasAccount: true,
    },
    { id: 'emp-8', name: 'دانا قعوار', position: null, hasAccount: false },
  ],
  roles: [
    {
      id: 'role-1',
      name: 'SALES_RELATIONSHIP_OFFICER',
      nameAr: null,
      nameEn: null,
    },
  ],
  codes: ['claim.followup.manage', 'claim.document', 'invoice.cancel'],
  lastDay: inDays(90),
  ...over,
});
export const staffChanges = (): StaffChange[] => [
  {
    employeeId: 'emp-8',
    name: 'دانا قعوار',
    position: 'موظفة مبيعات',
    department: 'المبيعات',
    fromDepartment: null,
    moved: false,
    at: '2026-12-30T09:00:00.000Z',
    by: 'عمر الصالح',
    hasAccount: false,
  },
  {
    employeeId: 'emp-9',
    name: 'يزن الطراونة',
    position: 'موظف مطالبات',
    department: 'المطالبات',
    fromDepartment: 'المبيعات',
    moved: true,
    at: '2026-12-29T09:00:00.000Z',
    by: 'عمر الصالح',
    hasAccount: true,
  },
];

export const cycle = (
  over: Partial<RecertificationCycle> = {},
): RecertificationCycle => ({
  id: 'cy-2',
  cycleLabel: 'Q4-2026',
  startedAt: '2026-12-01T00:00:00.000Z',
  dueAt: '2026-12-22T00:00:00.000Z',
  closedAt: null,
  closedBy: null,
  summary: null,
  reviewed: 12,
  takenFrom: ['يزن الطراونة'],
  changedFor: ['ليث الزعبي', 'سامر العبادي'],
  reviewers: ['نادر المصري', 'هديل النجار'],
  waiting: [],
  ...over,
});
