import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  asAppRole,
  bearer,
  chainIn,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';

/**
 * MODULE 16 — STAFF (CBJ Instructions 9/2026 art. 3/أ, 6, 7, 9/ج, 13/أ/2 and 22), OVER HTTP AND
 * AT THE DATABASE.
 *
 * Two offices of its own, so nothing here touches the seeded office. One `describe` per numbered
 * item. Every refusal is asserted BY ITS CODE, and every boundary has a fixture on each side.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M16-${RUN}`;
const A = `zz-m16-a-${RUN}`;
const B = `zz-m16-b-${RUN}`;
const DAY_MS = 86_400_000;
const REASON = 'سبب مكتوب للاختبار يتجاوز عشرة أحرف';

const ALL_CODES = [
  'job-title.manage',
  'employee.fitness.read',
  'employee.fitness.manage',
  'office-vacancy.read',
  'office-vacancy.manage',
  'declared-act.staff-vacancy.declare',
  'declared-act.two-types.declare',
  'dpo-officer.read',
  'dpo-officer.manage',
  'employee.hand-over',
  'employee.read',
  'employee.create',
  'employee.update',
  'deprovisioning.execute',
  'rfq.create',
  'rfq.read',
  'opportunity.read',
  'customer.360-view.read',
  'claim.reassign',
  'user.manage',
] as const;

const MODULE_16_TABLES = [
  'JobTitle',
  'EmployeeQualification',
  'EmployeeExperience',
  'EmployeeExamRecord',
  'EmployeeYearlyDeclaration',
  'OfficeVacancy',
  'OfficeVacancyLine',
  'DataProtectionOfficer',
  'DataProtectionOfficerCondition',
  'EmployeeHandOver',
] as const;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let a: Actor; // office A — every code
let a2: Actor; // office A — every code, a second person
let aClerk: Actor; // office A — asks for quotes, and nothing of this module
let b: Actor; // office B — every code
let motor: string;
let medical: string;
let life: string;

function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' }).format(
    new Date(),
  );
}
function iso(daysFromToday: number): string {
  return new Date(Date.parse(`${today()}T00:00:00Z`) + daysFromToday * DAY_MS)
    .toISOString()
    .slice(0, 10);
}
const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
const YEAR = Number(today().slice(0, 4));
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;

function call(
  method: 'get' | 'post' | 'patch',
  path: string,
  as: Actor,
  body?: object,
) {
  const req = http()[method](path).set(bearer(as.accessToken));
  return body === undefined ? req : req.send(body);
}
async function ok<T>(
  method: 'get' | 'post' | 'patch',
  path: string,
  as: Actor,
  body?: object,
): Promise<T> {
  const res = await call(method, path, as, body);
  if (res.status >= 300) {
    throw new Error(
      `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 500)}`,
    );
  }
  return res.body as T;
}
async function refused(
  method: 'get' | 'post' | 'patch',
  path: string,
  as: Actor,
  body: object,
  status: number,
  code: string,
): Promise<void> {
  const res = await call(method, path, as, body);
  expect([res.status, codeOf(res)]).toEqual([status, code]);
}
async function paper(path: string, as: Actor): Promise<string> {
  const res = await http()
    .post(path)
    .set(bearer(as.accessToken))
    .attach('file', Buffer.from(`%PDF-1.4\n% ${FIXTURE}\n%%EOF\n`, 'latin1'), {
      filename: 'paper.pdf',
      contentType: 'application/pdf',
    });
  if (res.status !== 201) {
    throw new Error(`paper → ${res.status} ${JSON.stringify(res.body)}`);
  }
  return (res.body as { documentId: string }).documentId;
}

let people = 0;
async function employee(
  organizationId: string,
  name: string,
  data: object = {},
): Promise<string> {
  people += 1;
  return (
    await rawPrisma.employee.create({
      data: {
        organizationId,
        fullName: `${FIXTURE} ${name}`,
        nationalIdEnc: `not-a-real-id-${RUN}-${people}`,
        ...data,
      },
      select: { id: true },
    })
  ).id;
}
/** An approved person for exactly the given lines. */
async function approved(
  name: string,
  capacity: 'BUSINESS_MANAGER' | 'PRACTITIONER' | 'APPROVED_EMPLOYEE',
  lines: string[],
): Promise<string> {
  const id = await employee(A, name, {
    regulatedCapacity: capacity,
    cbjApprovalStatus: 'CURRENT',
  });
  await rawPrisma.employeeCbjApprovalBranch.createMany({
    data: lines.map((insuranceLineId) => ({
      organizationId: A,
      employeeId: id,
      insuranceLineId,
    })),
  });
  return id;
}

async function licence(
  organizationId: string,
  lines: string[],
  userId: string,
) {
  await rawPrisma.$transaction(async (tx) => {
    const certificate = await tx.document.create({
      data: {
        organizationId,
        category: 'BROKER_LICENSE_CERTIFICATE',
        classification: 'INTERNAL',
        fileName: `${FIXTURE}-certificate.pdf`,
        storageRef: `fixture:${FIXTURE}:${organizationId}`,
        uploadedByUserId: userId,
      },
      select: { id: true },
    });
    await tx.brokerLicense.create({
      data: {
        organizationId,
        licenseNumber: `CBJ-${FIXTURE}`,
        issuedAt: day('2026-01-01'),
        expiresAt: new Date(Date.UTC(YEAR + 2, 11, 31)),
        certificateDocumentId: certificate.id,
        scopeLines: {
          create: lines.map((insuranceLineId) => ({
            organizationId,
            insuranceLineId,
          })),
        },
      },
    });
  });
}

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(A, `${FIXTURE} A`);
  await standUpOffice(B, `${FIXTURE} B`);
  a = await userIn(app, A, await roleWith(A, 'M16_ALL', ALL_CODES), 'm16-a');
  a2 = await userIn(app, A, await roleWith(A, 'M16_ALL', ALL_CODES), 'm16-a2');
  aClerk = await userIn(
    app,
    A,
    await roleWith(A, 'M16_CLERK', [
      'rfq.create',
      'rfq.read',
      'opportunity.read',
      'customer.360-view.read',
    ]),
    'm16-clerk',
  );
  b = await userIn(app, B, await roleWith(B, 'M16_ALL', ALL_CODES), 'm16-b');
  const line = async (where: object) =>
    (
      await rawPrisma.insuranceLine.findFirstOrThrow({
        where,
        orderBy: { displayOrder: 'asc' },
        select: { id: true },
      })
    ).id;
  motor = await line({ code: 'MOTOR_COMPREHENSIVE' });
  medical = await line({
    category: 'GENERAL',
    code: { not: 'MOTOR_COMPREHENSIVE' },
  });
  life = await line({ category: 'LIFE' });
  await licence(A, [motor, medical, life], a.userId);
  for (const { escalations, ...row } of officeDefaultDurationRows()) {
    await rawPrisma.slaPolicy.create({
      data: {
        organizationId: A,
        ...row,
        createdByUserId: a.userId,
        escalations: {
          create: escalations.map((stage) => ({ organizationId: A, ...stage })),
        },
      },
    });
  }
}, 600_000);

afterAll(async () => {
  await app?.close();
  await removeGateFixture([A, B]);
}, 300_000);

// ════════════════════════════════════════════════════════════════════════════════════════════
// PART 1 — THE EMPLOYEE'S FILE
// ════════════════════════════════════════════════════════════════════════════════════════════

interface Title {
  id: string;
  nameAr: string;
  retired: boolean;
  employees: number;
}

describe('item 1 — job titles are the office’s own words', () => {
  let title: Title;

  it('one title per name in an office; another office may have the same name', async () => {
    [title] = await ok<Title[]>('post', '/job-titles', a, {
      nameAr: 'مسؤول إنتاج',
    });
    await refused(
      'post',
      '/job-titles',
      a2,
      { nameAr: '  مسؤول إنتاج ' },
      409,
      'JOB_TITLE_ALREADY_EXISTS',
    );
    await ok('post', '/job-titles', b, { nameAr: 'مسؤول إنتاج' });
    expect((await ok<Title[]>('get', '/job-titles', b)).length).toBe(1);
  });

  it('a chosen title is written on the employee’s file, a reworded one follows him, a retired one is refused', async () => {
    const made = await ok<{ id: string; position: string | null }>(
      'post',
      '/employees',
      a,
      {
        givenName: 'رنا',
        familyName: `العلي ${RUN}`,
        nationalId: `9${String(Date.now()).slice(-9)}`,
        hireDate: '2024-01-03',
        jobTitleId: title.id,
      },
    );
    expect(made.position).toBe('مسؤول إنتاج');
    await ok('patch', `/job-titles/${title.id}`, a, { nameAr: 'مدير إنتاج' });
    const list = await ok<Title[]>('get', '/job-titles', a);
    expect(list.find((t) => t.id === title.id)).toMatchObject({
      nameAr: 'مدير إنتاج',
      employees: 1,
    });
    await ok('post', `/job-titles/${title.id}/retirement`, a);
    await refused(
      'patch',
      `/employees/${made.id}`,
      a,
      { jobTitleId: title.id },
      422,
      'JOB_TITLE_UNKNOWN',
    );
    await ok('post', `/job-titles/${title.id}/return`, a);
  });

  it('without the code the list is refused', async () => {
    expect((await call('get', '/job-titles', aClerk)).status).toBe(403);
  });
});

interface FitnessView {
  capacity: string | null;
  gaps: string[];
  ladder: {
    article: string;
    types: {
      category: string;
      steps: {
        level: string;
        qualificationRecorded: boolean;
        options: {
          clause: string;
          reached: boolean;
          yearsAsked: number | null;
        }[];
      }[];
    }[];
    specialLines: { asked: string[]; recorded: boolean };
  } | null;
  qualifications: { id: string; expiry: string; documentId: string | null }[];
  experiences: { id: string; withdrawn: { reason: string } | null }[];
  exam: {
    state: string;
    from: string | null;
    retakesLeft: number | null;
  } | null;
  declaration: { asked: boolean; recordedThisYear: boolean };
  declarations: { year: number; noExecutiveWork: boolean }[];
  residence: { residesInJordan: boolean | null };
}

describe('items 2, 3, 4 and 7 — the fitness file', () => {
  let person: string;
  const at = (rest = '') => `/employees/${person}/fitness${rest}`;

  beforeAll(async () => {
    person = await employee(A, 'قائم بأعمال الوساطة');
  });

  it('a new file names what it lacks, and the ladder follows the capacity', async () => {
    const empty = await ok<FitnessView>('get', at(), a);
    expect(empty.gaps).toContain('CAPACITY');
    expect(empty.ladder).toBeNull();
    const manager = await ok<FitnessView>('patch', at('/standing'), a, {
      capacity: 'BUSINESS_MANAGER',
    });
    expect(manager.ladder?.article).toBe('6');
    const practitioner = await ok<FitnessView>('patch', at('/standing'), a, {
      capacity: 'PRACTITIONER',
      residesInJordan: true,
      worksFullTime: true,
    });
    expect(practitioner.ladder?.article).toBe('7');
    expect(practitioner.residence.residesInJordan).toBe(true);
    expect(practitioner.gaps).toEqual(
      expect.arrayContaining([
        'QUALIFICATION',
        'EXPERIENCE',
        'EXAM',
        'YEARLY_DECLARATION',
      ]),
    );
    expect(practitioner.gaps).not.toContain('CAPACITY');
    expect(practitioner.gaps).not.toContain('RESIDENCE_NOT_RECORDED');
  });

  it('evidence is a file named by the person who uploaded it; the ladder says which clause the file reaches and never «fit»', async () => {
    const degree = await paper(at('/papers'), a);
    await refused(
      'post',
      at('/qualifications'),
      a2,
      {
        level: 'BACHELOR',
        subject: 'إدارة',
        issuer: 'الجامعة الأردنية',
        documentId: degree,
      },
      422,
      'STAFF_PAPER_NOT_YOURS_TO_ATTACH',
    );
    const withDegree = await ok<FitnessView>('post', at('/qualifications'), a, {
      level: 'BACHELOR',
      subject: 'إدارة',
      issuer: 'الجامعة الأردنية',
      awardedOn: '2018-06-01',
      documentId: degree,
    });
    expect(withDegree.gaps).not.toContain('QUALIFICATION');
    expect(withDegree.gaps).toContain('EXPERIENCE');
    const short = await ok<FitnessView>('post', at('/experiences'), a, {
      kind: 'TECHNICAL_WORK',
      employerName: 'شركة تأمين (وهمية)',
      category: 'GENERAL',
      startsOn: iso(-365),
    });
    expect(short.gaps).toEqual(
      expect.arrayContaining([
        'NO_CLAUSE_REACHED',
        'EXPERIENCE_CERTIFIED_LETTER',
        'EXPERIENCE_JOB_DESCRIPTION',
        'EXPERIENCE_SOCIAL_SECURITY',
      ]),
    );
    const long = await ok<FitnessView>('post', at('/experiences'), a, {
      kind: 'TECHNICAL_WORK',
      employerName: 'شركة تأمين ثانية (وهمية)',
      category: 'GENERAL',
      startsOn: '2019-01-01',
      endsOn: iso(-366),
    });
    expect(long.gaps).not.toContain('NO_CLAUSE_REACHED');
    const general = long.ladder!.types.find((t) => t.category === 'GENERAL')!;
    expect(general.steps.some((s) => s.options.some((o) => o.reached))).toBe(
      true,
    );
    expect(JSON.stringify(long)).not.toMatch(/"fit"|"isFit"|لائق/);
    // The paper opens, and the same id through another employee's file does not.
    const other = await employee(A, 'موظف آخر');
    expect((await call('get', at(`/papers/${degree}`), a)).status).toBe(200);
    expect(
      (await call('get', `/employees/${other}/fitness/papers/${degree}`, a))
        .status,
    ).toBe(404);
  });

  it('item 3 — a special line on his approval asks for the extra condition until a qualification serves it', async () => {
    const line = await rawPrisma.insuranceLine.findFirstOrThrow({
      where: { code: 'LIFE_PENSION_ANNUITY' },
      select: { id: true },
    });
    const holder = await approved('مختص حياة', 'PRACTITIONER', [line.id]);
    const before = await ok<FitnessView>(
      'get',
      `/employees/${holder}/fitness`,
      a,
    );
    expect(before.ladder?.specialLines.asked).toHaveLength(1);
    expect(before.gaps).toContain('SPECIAL_LINES');
    const after = await ok<FitnessView>(
      'post',
      `/employees/${holder}/fitness/qualifications`,
      a,
      {
        level: 'PROFESSIONAL_CERTIFICATE',
        subject: 'الرياضيات الاكتوارية',
        issuer: 'جهة وهمية',
        servesSpecialLines: true,
        expiresOn: iso(-1),
      },
    );
    expect(after.gaps).not.toContain('SPECIAL_LINES');
    expect(after.qualifications[0].expiry).toBe('ENDED');
  });

  it('item 4 — an exemption needs its reason and paper, a result needs its application day, and the third failure waits a year', async () => {
    await refused(
      'post',
      at('/exams'),
      a,
      { outcome: 'EXEMPT', happenedOn: iso(0) },
      422,
      'EXAM_EXEMPTION_NEEDS_GROUND_AND_PAPER',
    );
    await refused(
      'post',
      at('/exams'),
      a,
      { outcome: 'FAILED', happenedOn: iso(-5) },
      422,
      'EXAM_RESULT_NEEDS_APPLICATION_DATE',
    );
    const sit = (happenedOn: string) =>
      ok<FitnessView>('post', at('/exams'), a, {
        outcome: 'FAILED',
        applicationOn: iso(-60),
        happenedOn,
      });
    expect((await sit(iso(-30))).exam).toMatchObject({
      state: 'MAY_SIT_AGAIN',
      retakesLeft: 2,
    });
    await sit(iso(-20));
    const third = await sit(iso(-10));
    expect(third.exam?.state).toBe('MUST_WAIT');
    const passed = await ok<FitnessView>('post', at('/exams'), a, {
      outcome: 'PASSED',
      applicationOn: iso(-60),
      happenedOn: iso(-1),
    });
    expect(passed.exam?.state).toBe('PASSED');
    expect(passed.gaps).not.toContain('EXAM');
  });

  it('item 7 — the yearly declaration: a «no» needs a note, next year is refused, the text shown is kept', async () => {
    const body = {
      year: YEAR,
      declaredOn: iso(0),
      noExecutiveWork: false,
      noOtherBrokerInterest: true,
    };
    await refused(
      'post',
      at('/declarations'),
      a,
      body,
      422,
      'YEARLY_DECLARATION_NEEDS_A_NOTE',
    );
    await refused(
      'post',
      at('/declarations'),
      a,
      { ...body, note: 'مستشار في شركة', year: YEAR + 1 },
      422,
      'REGULATORY_YEAR_OUT_OF_RANGE',
    );
    const saved = await ok<FitnessView>('post', at('/declarations'), a, {
      ...body,
      note: 'مستشار في شركة تأمين وهمية',
    });
    expect(saved.declaration.recordedThisYear).toBe(true);
    expect(saved.gaps).not.toContain('YEARLY_DECLARATION');
    const row = await rawPrisma.employeeYearlyDeclaration.findFirstOrThrow({
      where: { employeeId: person },
    });
    expect(row.textShown).toContain('أعمال تنفيذية');
  });

  it('a withdrawn entry stays on the file marked with its reason, and is withdrawn once', async () => {
    const view = await ok<FitnessView>('get', at(), a);
    const body = {
      kind: 'EXPERIENCE',
      id: view.experiences[0].id,
      reason: REASON,
    };
    const [one, two] = await Promise.all([
      call('post', at('/withdrawals'), a, body),
      call('post', at('/withdrawals'), a2, body),
    ]);
    expect([one.status, two.status].sort()).toEqual([201, 409]);
    const after = await ok<FitnessView>('get', at(), a);
    // Still on the file, marked with who, when and why; and it no longer counts.
    expect(
      after.experiences.find((e) => e.id === body.id)?.withdrawn?.reason,
    ).toBe(REASON);
    const row = await rawPrisma.employeeExperience.findUniqueOrThrow({
      where: { id: body.id },
    });
    expect(row.withdrawnReason).toBe(REASON);
  });

  it('reading needs the code and an employee of another office is not found', async () => {
    expect((await call('get', at(), aClerk)).status).toBe(403);
    expect((await call('get', at(), b)).status).toBe(404);
  });
});

interface ApprovalView {
  branches: {
    id: string;
    category: string;
    expiry: string;
    expiresOn: string | null;
  }[];
  twoTypes: { articleText: string; declared: { reason: string } | null };
}

describe('items 5 and 6 — the approval per line, and one person in both insurance types', () => {
  let person: string;

  it('a line carries its own approval day, end day and paper, and the end day can be corrected', async () => {
    person = await employee(A, 'معتمد للنوعين', {
      cbjApprovalStatus: 'CURRENT',
      regulatedCapacity: 'APPROVED_EMPLOYEE',
    });
    const view = await ok<ApprovalView>(
      'post',
      `/employees/${person}/cbj-approval/branches`,
      a,
      { insuranceLineId: motor, approvedOn: '2026-01-01', expiresOn: iso(30) },
    );
    expect(view.branches[0].expiry).toBe('ENDING');
    const later = await ok<ApprovalView>(
      'patch',
      `/employees/${person}/cbj-approval/branches/${view.branches[0].id}`,
      a,
      { approvedOn: '2026-01-01', expiresOn: iso(400) },
    );
    expect(later.branches[0]).toMatchObject({
      expiry: 'VALID',
      expiresOn: iso(400),
    });
  });

  it('the other type is not added silently: refused by name, then recorded with the article, the reason and the acknowledgement', async () => {
    const path = `/employees/${person}/cbj-approval/branches`;
    await refused(
      'post',
      path,
      a,
      { insuranceLineId: life },
      409,
      'ONE_PERSON_TWO_TYPES_NEEDS_DECLARATION',
    );
    await refused(
      'post',
      `${path}/declared`,
      a,
      { insuranceLineId: life, reason: REASON, acknowledged: false },
      422,
      'A15D_ACKNOWLEDGEMENT_NOT_TICKED',
    );
    await refused(
      'post',
      `${path}/declared`,
      a,
      { insuranceLineId: life, reason: 'قصير', acknowledged: true },
      422,
      'DECLARED_ACT_REASON_TOO_SHORT',
    );
    const done = await ok<ApprovalView>('post', `${path}/declared`, a, {
      insuranceLineId: life,
      reason: REASON,
      acknowledged: true,
    });
    expect(done.branches.map((x) => x.category).sort()).toEqual([
      'GENERAL',
      'LIFE',
    ]);
    expect(done.twoTypes.declared?.reason).toBe(REASON);
    const act = await rawPrisma.declaredAct.findFirstOrThrow({
      where: { organizationId: A, site: 'ONE_PERSON_FOR_LIFE_AND_GENERAL' },
    });
    expect(act.articleTextShown).toBe(done.twoTypes.articleText);
    expect(act.entityId).toBe(person);
  });

  it('⛔ the declared route records only what needs a declaration, and two types added at once are not both silent', async () => {
    const other = await employee(A, 'أول فرع له', {
      cbjApprovalStatus: 'CURRENT',
      regulatedCapacity: 'APPROVED_EMPLOYEE',
    });
    const path = `/employees/${other}/cbj-approval/branches`;
    await refused(
      'post',
      `${path}/declared`,
      a,
      { insuranceLineId: motor, reason: REASON, acknowledged: true },
      409,
      'TWO_TYPES_DECLARATION_NOT_NEEDED',
    );
    const both = await Promise.all(
      [motor, life].map((insuranceLineId) =>
        call('post', path, a, { insuranceLineId }),
      ),
    );
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// PART 2 — VACANCIES
// ════════════════════════════════════════════════════════════════════════════════════════════

interface VacancyView {
  id: string;
  covers: boolean | null;
  gap: string | null;
  missingLines: string[];
  notice: { clock: { dueOn: string; state: string }; on: string | null };
  fill: { dueOn: string; state: string } | null;
  lastDay: string;
  afterLastDay: boolean;
  filled: { on: string } | null;
}
interface StaffView {
  figures: { noticeDays: number; fillDays: number; extensionDays: number };
  staff: {
    insuranceTypes: number;
    approvedAsked: number;
    approvedRecorded: number;
    approvedShort: number;
    branches: number;
    approvedEmployees: number;
    branchesShort: number;
  };
  lines: { key: string }[];
  vacancies: VacancyView[];
  expiring: { kind: string; employeeId: string }[];
  leavers: { id: string; fullName: string }[];
}

const std = (id: string) => `std:${id}`;

describe('items 8, 9, 10 and 11 — vacant posts', () => {
  let oneShort: string;
  let matching: string;
  let vacancy: string;
  let chain: { opportunityId: string };
  let insurers: string[];
  const find = (view: StaffView, id = vacancy) =>
    view.vacancies.find((v) => v.id === id)!;
  const askQuotes = (as: Actor, opportunityId = chain.opportunityId) =>
    call('post', '/rfqs', as, {
      opportunityId,
      insuranceLine: 'Motor Comprehensive',
      insurerIds: insurers,
    });

  beforeAll(async () => {
    chain = await chainIn(A, aClerk.userId, `${FIXTURE} customer`);
    insurers = [
      await insurerIn(A, `${FIXTURE} I1`, null),
      await insurerIn(A, `${FIXTURE} I2`, null),
      await insurerIn(A, `${FIXTURE} I3`, null),
    ];
  });

  it('item 11 — two types ask for two people, the manager is not one of them, and a shortfall is declared and closes nothing', async () => {
    const before = await ok<StaffView>('get', '/office-staff', a);
    expect(before.staff.insuranceTypes).toBe(2);
    expect(before.staff.approvedAsked).toBe(2);
    const counted = before.staff.approvedRecorded;
    await approved('المدير', 'BUSINESS_MANAGER', [motor, medical, life]);
    const withManager = await ok<StaffView>('get', '/office-staff', a);
    expect(withManager.staff.approvedRecorded).toBe(counted);
    expect(withManager.staff.approvedEmployees).toBe(
      before.staff.approvedEmployees + 1,
    );
    await rawPrisma.branch.createMany({
      data: Array.from({ length: 12 }, (_, i) => ({
        organizationId: A,
        name: `${FIXTURE} branch ${i}`,
      })),
    });
    const wide = await ok<StaffView>('get', '/office-staff', a);
    expect(wide.staff.branchesShort).toBe(12 - wide.staff.approvedEmployees);
    await rawPrisma.branch.deleteMany({ where: { organizationId: A } });
  });

  it('item 9 — the three terms are rows of the legal register', async () => {
    const view = await ok<StaffView>('get', '/office-staff', a);
    expect(view.figures).toEqual({
      noticeDays: 14,
      fillDays: 60,
      extensionDays: 30,
    });
  });

  it('item 8 — a vacancy is recorded with its post, day, reason and lines; twice at once is one', async () => {
    await refused(
      'post',
      '/office-vacancies',
      a,
      {
        post: 'BUSINESS_MANAGER',
        vacantSince: iso(-20),
        reason: REASON,
        lineKeys: [],
      },
      422,
      'VACANCY_NEEDS_LINES',
    );
    const body = {
      post: 'BUSINESS_MANAGER',
      vacantSince: iso(-20),
      reason: REASON,
      lineKeys: [std(motor), std(medical)],
    };
    const pressed = await Promise.all(
      [a, a, a2].map((as) => call('post', '/office-vacancies', as, body)),
    );
    expect(pressed.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    const view = await ok<StaffView>('get', '/office-staff', a);
    expect(view.vacancies).toHaveLength(1);
    vacancy = view.vacancies[0].id;
    expect(find(view)).toMatchObject({
      covers: false,
      gap: 'NO_SUBSTITUTE',
      notice: { clock: { dueOn: iso(-6), state: 'PASSED' }, on: null },
      fill: { dueOn: iso(40), state: 'RUNNING' },
      lastDay: iso(70),
      afterLastDay: false,
    });
    await refused(
      'post',
      '/office-vacancies',
      a2,
      body,
      409,
      'VACANCY_ALREADY_OPEN',
    );
  });

  it('⛔ a substitute who differs in ONE line does not count, and the line is named; the one approved for both counts', async () => {
    oneShort = await approved('بديل لفرع واحد', 'PRACTITIONER', [motor]);
    matching = await approved('بديل مطابق', 'PRACTITIONER', [motor, medical]);
    const short = await ok<StaffView>(
      'post',
      `/office-vacancies/${vacancy}/substitute`,
      a,
      { employeeId: oneShort },
    );
    expect(find(short)).toMatchObject({ covers: false, gap: 'LINES_MISSING' });
    expect(find(short).missingLines).toHaveLength(1);
    const full = await ok<StaffView>(
      'post',
      `/office-vacancies/${vacancy}/substitute`,
      a,
      { employeeId: matching },
    );
    expect(find(full)).toMatchObject({ covers: true, gap: null });
  });

  it('who may have held the post includes whoever left in the past year, and nobody who left before it', async () => {
    const recent = await employee(A, 'ترك قبل عشرة أيام', {
      terminationDate: new Date(`${iso(-10)}T00:00:00Z`),
    });
    const old = await employee(A, 'ترك قبل سنتين', {
      terminationDate: new Date(`${iso(-730)}T00:00:00Z`),
    });
    const view = await ok<StaffView>('get', '/office-staff', a);
    const ids = view.leavers.map((l) => l.id);
    expect(ids).toContain(recent);
    expect(ids).not.toContain(old);
  });

  it('item 10 — covered, the act goes on; uncovered, it stops once by name and leaves no record', async () => {
    const covered = await askQuotes(aClerk);
    expect(covered.status).toBe(201);
    await ok('post', `/office-vacancies/${vacancy}/substitute`, a, {
      employeeId: oneShort,
    });
    const second = await chainIn(A, aClerk.userId, `${FIXTURE} customer 2`);
    chain = second;
    const stopped = await askQuotes(aClerk);
    expect(stopped.status).toBe(409);
    expect(stopped.body).toMatchObject({
      code: 'VACANCY_ACT_NEEDS_DECLARATION',
      params: {
        act: 'REQUEST_QUOTES',
        entity: 'Opportunity',
        entityId: second.opportunityId,
      },
    });
    expect(
      await rawPrisma.rFQ.count({
        where: { opportunityId: second.opportunityId },
      }),
    ).toBe(0);
    // He holds no declaring code: the window is closed to him, not half open.
    expect(
      (
        await call(
          'get',
          `/office-vacancies/declarations/window?act=REQUEST_QUOTES&entity=Opportunity&entityId=${second.opportunityId}`,
          aClerk,
        )
      ).status,
    ).toBe(403);
  });

  it('declared with the article, a reason and the acknowledgement, the SAME act goes through, and the act is in the register', async () => {
    const own = await chainIn(A, a.userId, `${FIXTURE} customer 3`);
    chain = own;
    expect(codeOf(await askQuotes(a))).toBe('VACANCY_ACT_NEEDS_DECLARATION');
    const subject = {
      act: 'REQUEST_QUOTES',
      entity: 'Opportunity',
      entityId: own.opportunityId,
    };
    const window = await ok<{
      needed: boolean;
      afterTheTerm: boolean;
      articleText: string;
    }>(
      'get',
      `/office-vacancies/declarations/window?${new URLSearchParams(subject).toString()}`,
      a,
    );
    expect(window).toMatchObject({ needed: true, afterTheTerm: false });
    expect(window.articleText).toContain('خلال فترة شغور');
    await refused(
      'post',
      '/office-vacancies/declarations',
      a,
      { ...subject, reason: REASON, acknowledged: false },
      422,
      'A15D_ACKNOWLEDGEMENT_NOT_TICKED',
    );
    await refused(
      'post',
      '/office-vacancies/declarations',
      b,
      { ...subject, reason: REASON, acknowledged: true },
      422,
      'VACANCY_DECLARATION_RECORD_UNKNOWN',
    );
    await ok('post', '/office-vacancies/declarations', a, {
      ...subject,
      reason: REASON,
      acknowledged: true,
    });
    // A declaration covers the person who made it, on that record: a colleague is still asked.
    expect(codeOf(await askQuotes(a2))).toBe('VACANCY_ACT_NEEDS_DECLARATION');
    expect((await askQuotes(a)).status).toBe(201);
    const act = await rawPrisma.declaredAct.findFirstOrThrow({
      where: { organizationId: A, site: 'STAFF_BELOW_MINIMUM_AT_ISSUANCE' },
      orderBy: { actedAt: 'desc' },
    });
    expect(act).toMatchObject({
      reason: REASON,
      entityId: own.opportunityId,
      actorUserId: a.userId,
    });
    expect(act.articleTextShown).not.toContain('بعد انقضاء المهلة');
  });

  it('after the ninety days the same window says so, and the administrator’s bell rises with every act', async () => {
    const bell = async () =>
      (
        await ok<{ items: { kind: string; count: number }[] }>(
          'get',
          '/notifications',
          a,
        )
      ).items.find((i) => i.kind === 'staff_acts_after_term')?.count ?? 0;
    // Day ninety is still inside; day ninety-one is after it.
    await rawPrisma.officeVacancy.update({
      where: { id: vacancy },
      data: { vacantSince: day(iso(-90)) },
    });
    expect(
      find(await ok<StaffView>('get', '/office-staff', a)).afterLastDay,
    ).toBe(false);
    expect(await bell()).toBe(0);
    await rawPrisma.officeVacancy.update({
      where: { id: vacancy },
      data: { vacantSince: day(iso(-91)) },
    });
    const before = await bell();
    for (const n of [4, 5]) {
      const own = await chainIn(A, a.userId, `${FIXTURE} customer ${n}`);
      const subject = {
        act: 'REQUEST_QUOTES',
        entity: 'Opportunity',
        entityId: own.opportunityId,
      };
      const window = await ok<{ afterTheTermNotice: string | null }>(
        'get',
        `/office-vacancies/declarations/window?${new URLSearchParams(subject).toString()}`,
        a,
      );
      expect(window.afterTheTermNotice).toBe('بعد انقضاء المهلة');
      await ok('post', '/office-vacancies/declarations', a, {
        ...subject,
        reason: REASON,
        acknowledged: true,
      });
      expect((await askQuotes(a, own.opportunityId)).status).toBe(201);
      expect(await bell()).toBe(before + n - 3);
    }
    const act = await rawPrisma.declaredAct.findFirstOrThrow({
      where: { organizationId: A, site: 'STAFF_BELOW_MINIMUM_AT_ISSUANCE' },
      orderBy: { actedAt: 'desc' },
    });
    expect(act.articleTextShown.startsWith('بعد انقضاء المهلة')).toBe(true);
  });

  it('item 9 — the notice needs its paper; one extension, thirty days at most; two at once leave one', async () => {
    const at = `/office-vacancies/${vacancy}`;
    await refused(
      'post',
      `${at}/central-bank-notice`,
      a,
      { on: iso(-85) },
      422,
      'STAFF_PAPER_FILE_REQUIRED',
    );
    const notice = await paper('/office-vacancies/papers', a);
    const told = await ok<StaffView>('post', `${at}/central-bank-notice`, a, {
      on: iso(-85),
      documentId: notice,
    });
    expect(find(told).notice.clock.state).toBe('DONE');
    expect((await call('get', `${at}/papers/${notice}`, a)).status).toBe(200);

    const one = await paper('/office-vacancies/papers', a);
    const two = await paper('/office-vacancies/papers', a2);
    await refused(
      'post',
      `${at}/extension`,
      a,
      { on: iso(-32), days: 31, documentId: one },
      422,
      'VACANCY_EXTENSION_TOO_LONG',
    );
    const race = await Promise.all([
      call('post', `${at}/extension`, a, {
        on: iso(-32),
        days: 30,
        documentId: one,
      }),
      call('post', `${at}/extension`, a2, {
        on: iso(-32),
        days: 30,
        documentId: two,
      }),
    ]);
    expect(race.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      find(await ok<StaffView>('get', '/office-staff', a)).fill?.dueOn,
    ).toBe(iso(-1));
    await refused(
      'post',
      `${at}/extension`,
      a,
      { on: iso(-32), days: 5, documentId: one },
      409,
      'VACANCY_EXTENDED_ONCE_ONLY',
    );
  });

  it('filled, the vacancy is kept, asks nothing more, and the act needs no declaration', async () => {
    const filled = await ok<StaffView>(
      'post',
      `/office-vacancies/${vacancy}/filling`,
      a,
      { on: iso(0), employeeId: matching },
    );
    expect(find(filled).filled?.on).toBe(iso(0));
    const own = await chainIn(A, aClerk.userId, `${FIXTURE} customer 9`);
    expect((await askQuotes(aClerk, own.opportunityId)).status).toBe(201);
    await refused(
      'post',
      '/office-vacancies/declarations',
      a,
      {
        act: 'REQUEST_QUOTES',
        entity: 'Opportunity',
        entityId: own.opportunityId,
        reason: REASON,
        acknowledged: true,
      },
      409,
      'VACANCY_DECLARATION_NOT_NEEDED',
    );
    await refused(
      'post',
      `/office-vacancies/${vacancy}/withdrawal`,
      a,
      { reason: REASON },
      409,
      'VACANCY_CHANGED_SINCE_OPENED',
    );
  });

  it('an ending approval and an ended certificate are listed as an alert', async () => {
    const holder = await approved('ينتهي اعتماده', 'PRACTITIONER', [motor]);
    await rawPrisma.employeeCbjApprovalBranch.updateMany({
      where: { employeeId: holder },
      data: { expiresOn: day(iso(60)) },
    });
    const beyond = await approved('اعتماده بعيد', 'PRACTITIONER', [motor]);
    await rawPrisma.employeeCbjApprovalBranch.updateMany({
      where: { employeeId: beyond },
      data: { expiresOn: day(iso(61)) },
    });
    const view = await ok<StaffView>('get', '/office-staff', a);
    const ids = view.expiring.map((e) => e.employeeId);
    expect(ids).toContain(holder);
    expect(ids).not.toContain(beyond);
    expect(view.expiring.some((e) => e.kind === 'CERTIFICATE')).toBe(true);
    const home = await ok<{ work: { kind: string; count: number }[] }>(
      'get',
      '/home',
      a,
    );
    expect(home.work.find((w) => w.kind === 'staff_expiry_alert')?.count).toBe(
      view.expiring.length,
    );
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// PART 3 — THE DATA-PROTECTION OFFICER
// ════════════════════════════════════════════════════════════════════════════════════════════

interface OfficerView {
  serving: {
    id: string;
    updatedAt: string;
    phone: string | null;
    conditions: { condition: string; met: boolean | null }[];
  } | null;
  gaps: string[];
  earlier: { id: string }[];
}

describe('items 12 and 13 — the data-protection officer', () => {
  const PATH = '/data-protection-officers';
  const outside = {
    placement: 'OUTSIDE',
    fullName: 'مسؤول خارجي (وهمي)',
    startedOn: iso(-30),
  };

  it('an outside officer is a name and papers and never an account; what is missing is declared', async () => {
    expect((await ok<OfficerView>('get', PATH, a)).gaps).toEqual([
      'NO_OFFICER',
    ]);
    const users = await rawPrisma.user.count({ where: { organizationId: A } });
    const race = await Promise.all([
      call('post', PATH, a, outside),
      call('post', PATH, a2, outside),
    ]);
    expect(race.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(race.map(codeOf)).toContain('DPO_ALREADY_SERVING');
    expect(await rawPrisma.user.count({ where: { organizationId: A } })).toBe(
      users,
    );
    const view = await ok<OfficerView>('get', PATH, a);
    expect(view.gaps).toEqual([
      'CONTACTS',
      'CONTRACT',
      'UNIT_NOTICE',
      'CONDITIONS',
    ]);
  });

  it('with the contacts, the signed contract, the notice and five conditions nothing is missing; a condition answered «no» says so', async () => {
    const { serving } = await ok<OfficerView>('get', PATH, a);
    const contract = await paper(`${PATH}/papers`, a);
    const notice = await paper(`${PATH}/papers`, a);
    const full = {
      ...outside,
      phone: '+962790000000',
      email: 'dpo@example.invalid',
      contractSignedOn: iso(-30),
      contractEndsOn: iso(300),
      contractDocumentId: contract,
      unitNotifiedOn: iso(-20),
      unitNoticeDocumentId: notice,
      openedAt: serving!.updatedAt,
    };
    const saved = await ok<OfficerView>(
      'patch',
      `${PATH}/${serving!.id}`,
      a,
      full,
    );
    expect(saved.gaps).toEqual(['CONDITIONS']);
    // A colleague who opened the older version overwrites nothing.
    await refused(
      'patch',
      `${PATH}/${serving!.id}`,
      a2,
      { ...outside, openedAt: serving!.updatedAt },
      409,
      'DPO_CHANGED_SINCE_OPENED',
    );
    let view = saved;
    for (const { condition } of saved.serving!.conditions) {
      view = await ok<OfficerView>(
        'post',
        `${PATH}/${serving!.id}/conditions`,
        a,
        {
          condition,
          met: condition !== 'NO_CONFLICTING_DUTIES',
          evidence: 'مستند اختبار',
        },
      );
    }
    expect(view.gaps).toEqual(['CONDITION_NOT_MET']);
    view = await ok<OfficerView>(
      'post',
      `${PATH}/${serving!.id}/conditions`,
      a,
      {
        condition: 'NO_CONFLICTING_DUTIES',
        met: true,
        evidence: 'أنهى عمله الآخر',
      },
    );
    expect(view.gaps).toEqual([]);
    expect(
      (await call('get', `${PATH}/${serving!.id}/papers/${contract}`, a))
        .status,
    ).toBe(200);
    expect(
      (await call('get', `${PATH}/${serving!.id}/papers/${contract}`, b))
        .status,
    ).toBe(404);
  });

  it('an ended record is kept as it was and a new officer may be recorded', async () => {
    const { serving } = await ok<OfficerView>('get', PATH, a);
    const ended = await ok<OfficerView>(
      'post',
      `${PATH}/${serving!.id}/ending`,
      a,
      { endedOn: iso(0) },
    );
    expect(ended.serving).toBeNull();
    expect(ended.earlier.map((o) => o.id)).toEqual([serving!.id]);
    await refused(
      'post',
      `${PATH}/${serving!.id}/conditions`,
      a,
      { condition: 'JORDANIAN', met: true, evidence: 'هوية' },
      409,
      'DPO_RECORD_ENDED',
    );
    const inside = await ok<OfficerView>('post', PATH, a, {
      placement: 'INSIDE',
      fullName: 'موظف المكتب (وهمي)',
      phone: '+962790000001',
      startedOn: iso(0),
    });
    // The contract is asked of an outside officer only.
    expect(inside.gaps).toEqual(['UNIT_NOTICE', 'CONDITIONS']);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// PART 4 — LEAVING (and «left from module 12» item 3)
// ════════════════════════════════════════════════════════════════════════════════════════════

interface LeavingView {
  account: { id: string; isActive: boolean } | null;
  work: Record<string, { id: string }[]> | null;
  total: number;
  recipients: { id: string }[];
  history: { reason: string; moved: Record<string, number> }[];
}

describe('item 15 — an employee leaves', () => {
  let leaver: Actor;
  let file: string;
  let customer: string;
  let rfqId: string;

  async function leaverWithWork(label: string) {
    const user = await userIn(
      app,
      A,
      await roleWith(A, 'M16_LEAVER', ['rfq.read']),
      label,
    );
    const id = await employee(A, label);
    await rawPrisma.user.update({
      where: { id: user.userId },
      data: { employeeId: id },
    });
    return { user, id };
  }

  beforeAll(async () => {
    ({ user: leaver, id: file } = await leaverWithWork('m16-leaver'));
    const own = await chainIn(A, leaver.userId, `${FIXTURE} his customer`);
    customer = own.customerId;
    rfqId = (
      await rawPrisma.rFQ.create({
        data: {
          organizationId: A,
          opportunityId: own.opportunityId,
          insuranceLine: 'Motor Comprehensive',
          issuedByUserId: leaver.userId,
          followUpThresholdDays: 9,
          insurerSubmissions: {
            create: {
              organizationId: A,
              insurerId: await insurerIn(A, `${FIXTURE} I4`, null),
            },
          },
        },
        select: { id: true },
      })
    ).id;
    await rawPrisma.lead.create({
      data: {
        organizationId: A,
        ownerUserId: leaver.userId,
        fullName: `${FIXTURE} lead`,
        source: 'REFERRAL',
      },
    });
    await rawPrisma.complaint.create({
      data: {
        organizationId: A,
        customerId: customer,
        issue: `${FIXTURE} complaint`,
        responsibleEmployeeUserId: leaver.userId,
        serialYear: YEAR,
        serialNumber: 1,
      },
    });
    await rawPrisma.serviceRequest.create({
      data: {
        organizationId: A,
        customerId: customer,
        requestType: 'OTHER',
        assignedToUserId: leaver.userId,
      },
    });
  });

  it('his open work is listed by kind, and his account is not closed from the checklist while it is open', async () => {
    const view = await ok<LeavingView>('get', `/employees/${file}/leaving`, a);
    expect(view.total).toBe(5);
    expect(view.work).toMatchObject({
      customers: [{ id: customer }],
      claims: [],
    });
    expect(view.recipients.map((r) => r.id)).not.toContain(leaver.userId);
    await ok('post', `/employees/${file}/terminate`, a);
    await refused(
      'patch',
      `/employees/${file}/deprovisioning-checklist`,
      a,
      { systemAccessRevoked: true },
      409,
      'LEAVING_WORK_STILL_OPEN',
    );
  });

  it('one act moves everything, records it once, closes the account and ends his session', async () => {
    await refused(
      'post',
      `/employees/${file}/leaving/hand-over`,
      a,
      { toUserId: leaver.userId, reason: REASON },
      422,
      'LEAVING_RECIPIENT_NOT_ACTIVE',
    );
    const race = await Promise.all(
      [a, a2].map((as) =>
        call('post', `/employees/${file}/leaving/hand-over`, as, {
          toUserId: aClerk.userId,
          reason: REASON,
          closeAccount: true,
        }),
      ),
    );
    expect(race.map((r) => r.status).sort()).toEqual([201, 422]);
    const view = await ok<LeavingView>('get', `/employees/${file}/leaving`, a);
    expect(view.total).toBe(0);
    expect(view.account?.isActive).toBe(false);
    expect(view.history).toHaveLength(1);
    expect(view.history[0].moved).toMatchObject({
      customers: 1,
      leads: 1,
      complaints: 1,
      serviceRequests: 1,
      quoteRequests: 1,
      claims: 0,
    });
    const moved = await rawPrisma.customer.findUniqueOrThrow({
      where: { id: customer },
    });
    expect(moved.ownerUserId).toBe(aClerk.userId);
    // The request he had issued names the new employee on its own record.
    const record = await ok<{ responsibleName: string | null }>(
      'get',
      `/rfqs/${rfqId}`,
      aClerk,
    );
    const clerk = await rawPrisma.user.findUniqueOrThrow({
      where: { id: aClerk.userId },
    });
    expect(record.responsibleName).toBe(clerk.fullName);
    expect((await call('get', '/rfqs', leaver)).status).toBe(401);
  });

  it('the record of it keeps WHICH records moved and that the account was closed; a complaint and a quote request keep a line each', async () => {
    const row = await rawPrisma.employeeHandOver.findFirstOrThrow({
      where: { fromUserId: leaver.userId },
    });
    expect(row.accountClosed).toBe(true);
    const moved = row.moved as Record<string, string[]>;
    expect(moved.customers).toEqual([customer]);
    expect(moved.quoteRequests).toEqual([rfqId]);
    const trail = await rawPrisma.auditLogEntry.findMany({
      where: {
        entityId: { in: [rfqId, ...moved.complaints] },
        action: 'UPDATE',
      },
    });
    expect(trail.map((t) => t.entityType).sort()).toEqual(['Complaint', 'RFQ']);
    // And reading the list is itself written down, with counts and no name.
    const read = await rawPrisma.auditLogEntry.findFirstOrThrow({
      where: { entityId: file, action: 'READ' },
      orderBy: { occurredAt: 'asc' },
    });
    expect(read.isSensitiveDataAccess).toBe(true);
    expect(JSON.stringify(read.afterValue)).not.toContain(FIXTURE);
  });

  it('⛔ a closing that fails leaves nothing moved: the account and the work are one transaction', async () => {
    const { user, id } = await leaverWithWork('m16-atomic');
    const lead = await rawPrisma.lead.create({
      data: {
        organizationId: A,
        ownerUserId: user.userId,
        fullName: `${FIXTURE} atomic`,
        source: 'REFERRAL',
      },
    });
    // The database refuses the last write of the act, and that write alone.
    await rawPrisma.$executeRawUnsafe(
      `CREATE OR REPLACE FUNCTION m16_refuse_close() RETURNS trigger AS $$ BEGIN IF NEW.id = '${user.userId}' AND NOT NEW."isActive" THEN RAISE EXCEPTION 'planted'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`,
    );
    await rawPrisma.$executeRawUnsafe(
      `CREATE TRIGGER m16_refuse_close BEFORE UPDATE ON "User" FOR EACH ROW EXECUTE FUNCTION m16_refuse_close()`,
    );
    try {
      const res = await call('post', `/employees/${id}/leaving/hand-over`, a, {
        toUserId: a2.userId,
        reason: REASON,
        closeAccount: true,
      });
      expect(res.status).toBe(500);
    } finally {
      await rawPrisma.$executeRawUnsafe(
        `DROP TRIGGER m16_refuse_close ON "User"`,
      );
      await rawPrisma.$executeRawUnsafe(`DROP FUNCTION m16_refuse_close()`);
    }
    const still = await rawPrisma.lead.findUniqueOrThrow({
      where: { id: lead.id },
    });
    expect(still.ownerUserId).toBe(user.userId);
    // The same act again finishes it.
    const done = await ok<LeavingView>(
      'post',
      `/employees/${id}/leaving/hand-over`,
      a,
      { toUserId: a2.userId, reason: REASON, closeAccount: true },
    );
    expect(done.total).toBe(0);
    expect(done.account?.isActive).toBe(false);
  });

  it('what nobody else may take is counted, never «nothing is open»', async () => {
    const { user, id } = await leaverWithWork('m16-elsewhere');
    await rawPrisma.complianceCalendarItem.create({
      data: {
        organizationId: A,
        obligationName: `${FIXTURE} obligation`,
        dueDate: new Date(),
        ownerUserId: user.userId,
      },
    });
    // Owner decision 239: the item passes to a holder of its code, and this office has none.
    const view = await ok<{ total: number; codedWork: { kind: string }[] }>(
      'get',
      `/employees/${id}/leaving`,
      a,
    );
    expect(view).toMatchObject({ total: 1, movable: 0 });
    const of = (kind: string) => view.codedWork.find((c) => c.kind === kind);
    expect(of('calendarItems')).toMatchObject({
      count: 1,
      movable: 0,
      staysBecause: 'NOBODY_HOLDS_IT',
    });
    expect(of('screeningCases')).toMatchObject({
      count: 0,
      staysBecause: null,
    });
  });

  it('⛔ the last administrator’s account cannot be closed, from here or from the checklist', async () => {
    const { user, id } = await leaverWithWork('m16-last-admin');
    await chainIn(B, b.userId, `${FIXTURE} b customer`);
    const fileB = await employee(B, 'last admin of B');
    const second = await userIn(
      app,
      B,
      await roleWith(B, 'M16_HAND', [
        'employee.hand-over',
        'deprovisioning.execute',
      ]),
      'm16-b2',
    );
    await rawPrisma.user.update({
      where: { id: b.userId },
      data: { employeeId: fileB },
    });
    await refused(
      'post',
      `/employees/${fileB}/leaving/hand-over`,
      second,
      { toUserId: second.userId, reason: REASON, closeAccount: true },
      422,
      'LAST_ACTIVE_USER_ADMINISTRATOR',
    );
    const still = await rawPrisma.customer.count({
      where: { organizationId: B, ownerUserId: b.userId },
    });
    expect(still).toBe(1);
    // Nothing is open for the other one: there is nothing to hand over.
    void user;
    await refused(
      'post',
      `/employees/${id}/leaving/hand-over`,
      a,
      { toUserId: a2.userId, reason: REASON },
      422,
      'LEAVING_NOTHING_OPEN',
    );
  });

  it('«left from module 12» item 3 — the claims hand-over list carries a leaver’s open customer requests and moves them', async () => {
    const { user } = await leaverWithWork('m16-requests');
    const request_ = await rawPrisma.serviceRequest.create({
      data: {
        organizationId: A,
        customerId: customer,
        requestType: 'OTHER',
        assignedToUserId: user.userId,
      },
    });
    const holders = await ok<
      { id: string; openClaims: number; openRequests: number }[]
    >('get', '/claim-settings/open-claim-holders', a);
    expect(holders.find((h) => h.id === user.userId)).toMatchObject({
      openClaims: 0,
      openRequests: 1,
    });
    const done = await ok<{ requestsMoved: number; requestsRemaining: number }>(
      'post',
      '/claim-settings/hand-over',
      a,
      { fromUserId: user.userId, toUserId: a2.userId, reason: REASON },
    );
    expect(done).toMatchObject({ requestsMoved: 1, requestsRemaining: 0 });
    const row = await rawPrisma.serviceRequest.findUniqueOrThrow({
      where: { id: request_.id },
    });
    expect(row.assignedToUserId).toBe(a2.userId);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════
// TENANCY
// ════════════════════════════════════════════════════════════════════════════════════════════

describe('every table of this module belongs to one office', () => {
  it.each(MODULE_16_TABLES)(
    '%s: enabled and FORCED, A sees its rows, B and nobody see none',
    async (table) => {
      const [flags] = await rawPrisma.$queryRawUnsafe<
        { relrowsecurity: boolean; relforcerowsecurity: boolean }[]
      >(
        `SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = $1 AND relkind = 'r'`,
        table,
      );
      expect(flags).toEqual({
        relrowsecurity: true,
        relforcerowsecurity: true,
      });
      const count = `SELECT count(*)::int AS n FROM "${table}" WHERE "organizationId" = '${A}'`;
      expect(
        Number((await asAppRole(A, [count])).rows[0].n),
        `${table} has no row of office A to hide`,
      ).toBeGreaterThan(0);
      expect(Number((await asAppRole(B, [count])).rows[0]?.n ?? 0)).toBe(0);
      const nobody = await asAppRole(null, [count]);
      expect(
        nobody.error !== null || Number(nobody.rows[0]?.n ?? 0) === 0,
      ).toBe(true);
    },
  );

  it('⛔ office B cannot write a job title into office A', async () => {
    const res = await asAppRole(B, [
      `INSERT INTO "JobTitle" ("id","organizationId","nameAr","createdByUserId","updatedAt")
       VALUES (gen_random_uuid(), '${A}', 'planted', '${b.userId}', now()) RETURNING "id"`,
    ]);
    expect(res.error).not.toBeNull();
  });
});
