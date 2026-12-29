import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  bearer,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { LEAVING_KIND_CODE } from '../src/modules/staff/leaving-recipients.config';
import { DURATION_FLOOR_DAYS } from '../src/modules/sla/duration-floor.config';

/**
 * MODULE 11 — WHAT WAS LEFT FROM MODULE 16 (OWNER DECISION 239), OVER HTTP AND AT THE DATABASE.
 *
 * Two offices of its own. One `describe` per numbered item; every refusal by its code, every
 * boundary with a fixture on each side.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M11C-${RUN}`;
const A = `zz-m11c-a-${RUN}`;
const B = `zz-m11c-b-${RUN}`;
const DAY_MS = 86_400_000;
const REASON = 'سبب مكتوب للاختبار يتجاوز عشرة أحرف';

const STAFF_CODES = [
  'employee.fitness.read',
  'employee.fitness.manage',
  'employee.hand-over',
  'employee.read',
  'employee.create',
  'employee.update',
  'deprovisioning.execute',
  'office-vacancy.read',
  'job-title.manage',
  'user.manage',
  'sla.policy.read',
  'sla.policy.update',
  'sla.policy.create',
  'duty-segregation.mode.declare',
  'internal-controls.view',
  'role.read',
] as const;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let admin: Actor; // every staff code, none of the four kinds' own
let other: Actor; // the same, a second person
let screener: Actor;
let handler: Actor;
let keeper: Actor;
let reviewer: Actor;

const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' }).format(
    new Date(),
  );
const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
const inDays = (n: number) => new Date(day(today()).getTime() + n * DAY_MS);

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
  method: 'post' | 'patch',
  path: string,
  as: Actor,
  body: object,
  status: number,
  code: string,
): Promise<void> {
  const res = await call(method, path, as, body);
  expect([res.status, (res.body as { code?: string }).code]).toEqual([
    status,
    code,
  ]);
}

let people = 0;
async function employee(
  organizationId: string,
  name: string,
  data: object = {},
): Promise<string> {
  people += 1;
  const row = await rawPrisma.employee.create({
    data: {
      organizationId,
      fullName: `${FIXTURE} ${name}`,
      nationalIdEnc: `not-a-real-id-${RUN}-${people}`,
      ...data,
    },
    select: { id: true },
  });
  return row.id;
}

async function customer(
  organizationId: string,
  ownerUserId: string,
  legalName: string,
  data: object = {},
) {
  return rawPrisma.customer.create({
    data: {
      organizationId,
      customerType: 'INDIVIDUAL',
      legalName,
      ownerUserId,
      ...data,
    },
    select: { id: true, customerNumber: true },
  });
}

async function durationsOf(organizationId: string, createdByUserId: string) {
  for (const { escalations, ...row } of officeDefaultDurationRows()) {
    await rawPrisma.slaPolicy.create({
      data: {
        organizationId,
        ...row,
        createdByUserId,
        effectiveFrom: new Date(Date.now() - 400 * DAY_MS),
        escalations: {
          create: escalations.map((stage) => ({ organizationId, ...stage })),
        },
      },
    });
  }
}

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(A, `${FIXTURE} A`);
  await standUpOffice(B, `${FIXTURE} B`);
  const staff = await roleWith(A, 'M11C_STAFF', STAFF_CODES);
  admin = await userIn(app, A, staff, 'm11c-admin');
  other = await userIn(app, A, staff, 'm11c-other');
  const holderOf = async (code: string, label: string) =>
    userIn(app, A, await roleWith(A, 'M11C_KIND', [code]), label);
  screener = await holderOf(LEAVING_KIND_CODE.screeningCases, 'm11c-screener');
  handler = await holderOf(
    LEAVING_KIND_CODE.dataSubjectRequests,
    'm11c-handler',
  );
  keeper = await holderOf(LEAVING_KIND_CODE.calendarItems, 'm11c-keeper');
  reviewer = await holderOf(LEAVING_KIND_CODE.accessReviews, 'm11c-reviewer');
  await durationsOf(A, admin.userId);
}, 600_000);

afterAll(async () => {
  await app?.close();
  await removeGateFixture([A, B]);
}, 300_000);

// ─────────────────────────────────────────────────────────────────────────────────────────────

interface CodedKind {
  kind: keyof typeof LEAVING_KIND_CODE;
  count: number;
  movable: number;
  recipients: { id: string }[];
  staysBecause: string | null;
}
interface LeavingView {
  account: { isActive: boolean };
  codedWork: CodedKind[];
  total: number;
  movable: number;
  history: { moved: Record<string, number> }[];
}

describe('item 1 — four kinds of work go each to a holder of its own permission', () => {
  /** A leaver with one record of each kind, in whichever office. */
  async function leaver(
    office: string,
    label: string,
    options: { reviewOf?: string } = {},
  ) {
    const user = await userIn(
      app,
      office,
      await roleWith(office, 'M11C_LEAVER', ['rfq.read']),
      label,
    );
    const file = await employee(office, label);
    await rawPrisma.user.update({
      where: { id: user.userId },
      data: { employeeId: file },
    });
    const owner = office === A ? other.userId : user.userId;
    const whose = await customer(office, owner, `${FIXTURE} ${label} customer`);
    const kyc = await rawPrisma.kYCRecord.create({
      data: {
        organizationId: office,
        customerId: whose.id,
        createdByUserId: owner,
      },
      select: { id: true },
    });
    const match = await rawPrisma.screeningMatch.create({
      data: {
        organizationId: office,
        kycRecordId: kyc.id,
        entrySource: 'JO_NATIONAL',
        entryFullName: 'اسم تجريبي',
        subjectName: 'اسم تجريبي',
        subjectCanonical: `${FIXTURE}-${label}`,
        matchType: 'exact_normalized',
        assignedToUserId: user.userId,
      },
      select: { id: true },
    });
    const request = await rawPrisma.dataSubjectRequest.create({
      data: {
        organizationId: office,
        customerId: whose.id,
        type: 'ACCESS',
        status: 'IN_PROGRESS',
        receivedAt: new Date(Date.now() - 9 * DAY_MS),
        slaDueAt: new Date(Date.now() + 6 * DAY_MS),
        dpoHandlerUserId: user.userId,
      },
    });
    const timer = await rawPrisma.slaTimer.create({
      data: {
        organizationId: office,
        entityType: 'DataSubjectRequest',
        entityId: request.id,
        workflowName: 'dsr_access',
        dueAt: request.slaDueAt,
      },
    });
    const obligation = await rawPrisma.complianceCalendarItem.create({
      data: {
        organizationId: office,
        obligationName: 'التزام تجريبي',
        ownerUserId: user.userId,
        dueDate: inDays(20),
      },
      select: { id: true },
    });
    const cycle = await rawPrisma.accessRecertificationCycle.create({
      data: {
        organizationId: office,
        cycleLabel: `${FIXTURE}-${label}`,
        dueAt: inDays(30),
      },
      select: { id: true },
    });
    const review = await rawPrisma.accessRecertificationItem.create({
      data: {
        organizationId: office,
        cycleId: cycle.id,
        subjectUserId: options.reviewOf ?? owner,
        reviewerUserId: user.userId,
      },
      select: { id: true },
    });
    return {
      user,
      file,
      match: match.id,
      request,
      timer,
      obligation: obligation.id,
      review: review.id,
    };
  }
  const all = () => ({
    screeningCases: screener.userId,
    dataSubjectRequests: handler.userId,
    calendarItems: keeper.userId,
    accessReviews: reviewer.userId,
  });
  const at = (file: string) => `/employees/${file}/leaving`;

  it('each kind offers only the people who hold its own permission', async () => {
    const { file } = await leaver(A, 'm11c-offers');
    const view = await ok<LeavingView>('get', at(file), admin);
    expect(
      Object.fromEntries(
        view.codedWork.map((c) => [
          c.kind,
          [c.count, c.recipients.map((r) => r.id)],
        ]),
      ),
    ).toEqual({
      screeningCases: [1, [screener.userId]],
      dataSubjectRequests: [1, [handler.userId]],
      calendarItems: [1, [keeper.userId]],
      accessReviews: [1, [reviewer.userId]],
    });
    expect([view.total, view.movable]).toEqual([4, 4]);
    // Whoever hands work over need not be allowed to read a sanctions case: a number and no name.
    expect(JSON.stringify(view)).not.toContain('اسم تجريبي');
  });

  it('⛔ a kind with no recipient chosen is refused, and so is a colleague without its permission; nothing moves', async () => {
    const one = await leaver(A, 'm11c-refused');
    const { accessReviews: _left, ...three } = all();
    void _left;
    await refused(
      'post',
      `${at(one.file)}/hand-over`,
      admin,
      { reason: REASON, recipients: three, closeAccount: true },
      422,
      'LEAVING_KIND_RECIPIENT_MISSING',
    );
    await refused(
      'post',
      `${at(one.file)}/hand-over`,
      admin,
      {
        reason: REASON,
        recipients: { ...all(), screeningCases: handler.userId },
        closeAccount: true,
      },
      422,
      'LEAVING_RECIPIENT_LACKS_CODE',
    );
    const view = await ok<LeavingView>('get', at(one.file), admin);
    expect([view.movable, view.account.isActive]).toEqual([4, true]);
  });

  it('⛔ a request over his data keeps its day, its last day and its clock, byte for byte; the four move with the account closing', async () => {
    const one = await leaver(A, 'm11c-moves');
    const view = await ok<LeavingView>(
      'post',
      `${at(one.file)}/hand-over`,
      admin,
      { reason: REASON, recipients: all(), closeAccount: true },
    );
    expect([view.total, view.account.isActive]).toEqual([0, false]);
    expect(
      (
        await rawPrisma.screeningMatch.findUniqueOrThrow({
          where: { id: one.match },
        })
      ).assignedToUserId,
    ).toBe(screener.userId);
    expect(
      (
        await rawPrisma.complianceCalendarItem.findUniqueOrThrow({
          where: { id: one.obligation },
        })
      ).ownerUserId,
    ).toBe(keeper.userId);
    expect(
      (
        await rawPrisma.accessRecertificationItem.findUniqueOrThrow({
          where: { id: one.review },
        })
      ).reviewerUserId,
    ).toBe(reviewer.userId);
    const request = await rawPrisma.dataSubjectRequest.findUniqueOrThrow({
      where: { id: one.request.id },
    });
    expect(JSON.stringify(request)).toBe(
      JSON.stringify({ ...one.request, dpoHandlerUserId: handler.userId }),
    );
    const timers = await rawPrisma.slaTimer.findMany({
      where: { entityType: 'DataSubjectRequest', entityId: one.request.id },
    });
    expect(JSON.stringify(timers)).toBe(JSON.stringify([one.timer]));
    // What moved, to whom, in one row a colleague.
    const rows = await rawPrisma.employeeHandOver.findMany({
      where: { fromUserId: one.user.userId },
    });
    expect(rows.map((r) => r.toUserId).sort()).toEqual(
      Object.values(all()).sort(),
    );
    expect(rows.every((r) => r.accountClosed && r.reason === REASON)).toBe(
      true,
    );
  });

  it('nobody holds a permission: that kind is said to stay, and the rest go with the account', async () => {
    const boss = await userIn(
      app,
      B,
      await roleWith(B, 'M11C_STAFF', [
        ...STAFF_CODES,
        LEAVING_KIND_CODE.calendarItems,
      ]),
      'm11c-boss',
    );
    // The last administrator may not leave, so the office keeps this one.
    const one = await leaver(B, 'm11c-nobody', { reviewOf: boss.userId });
    const view = await ok<LeavingView>('get', at(one.file), boss);
    const kind = (k: string) => view.codedWork.find((c) => c.kind === k)!;
    expect(kind('screeningCases')).toMatchObject({
      count: 1,
      movable: 0,
      recipients: [],
      staysBecause: 'NOBODY_HOLDS_IT',
    });
    expect(kind('calendarItems').staysBecause).toBeNull();
    const after = await ok<LeavingView>(
      'post',
      `${at(one.file)}/hand-over`,
      boss,
      {
        toUserId: boss.userId,
        reason: REASON,
        recipients: { calendarItems: boss.userId },
        closeAccount: true,
      },
    );
    expect(after.account.isActive).toBe(false);
    expect([after.total, after.movable]).toEqual([3, 0]);
    expect(
      (
        await rawPrisma.screeningMatch.findUniqueOrThrow({
          where: { id: one.match },
        })
      ).assignedToUserId,
    ).toBe(one.user.userId);
  });

  it('a blocked customer in his name is counted without a name, and handed over with the rest', async () => {
    const one = await leaver(A, 'm11c-blocked');
    const whose = await customer(A, one.user.userId, `${FIXTURE} blocked file`);
    await rawPrisma.customer.update({
      where: { id: whose.id },
      data: { blockedOn: inDays(-3) },
    });
    const view = await ok<{
      total: number;
      work: { customers: { id: string; label: null; blocked: boolean }[] };
    }>('get', at(one.file), admin);
    expect(view.total).toBe(5);
    expect(view.work.customers).toEqual([
      { id: whose.id, label: null, customerName: null, blocked: true },
    ]);
    expect(JSON.stringify(view)).not.toContain('blocked file');

    await ok('post', `${at(one.file)}/hand-over`, admin, {
      reason: REASON,
      toUserId: other.userId,
      recipients: all(),
    });
    expect(
      (
        await rawPrisma.customer.findUniqueOrThrow({
          where: { id: whose.id },
          select: { ownerUserId: true },
        })
      ).ownerUserId,
    ).toBe(other.userId);
  });

  it('⛔ a review of the only possible reviewer’s own access stays, and says why', async () => {
    const one = await leaver(A, 'm11c-self', { reviewOf: reviewer.userId });
    const view = await ok<LeavingView>('get', at(one.file), admin);
    expect(
      view.codedWork.find((c) => c.kind === 'accessReviews'),
    ).toMatchObject({
      count: 1,
      movable: 0,
      staysBecause: 'ONLY_THE_PERSON_REVIEWED',
    });
  });

  it('⛔ all of it is one transaction: a closing that fails leaves the four where they were', async () => {
    const one = await leaver(A, 'm11c-atomic');
    // A trigger that refuses only this account's closing.
    await rawPrisma.$executeRawUnsafe(
      `CREATE FUNCTION m11c_refuse_${RUN}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refused for the test'; END $$`,
    );
    await rawPrisma.$executeRawUnsafe(
      `CREATE TRIGGER m11c_refuse_${RUN} BEFORE UPDATE ON "User" FOR EACH ROW WHEN (OLD.id = '${one.user.userId}' AND NEW."isActive" = false) EXECUTE FUNCTION m11c_refuse_${RUN}()`,
    );
    try {
      const res = await call('post', `${at(one.file)}/hand-over`, admin, {
        reason: REASON,
        recipients: all(),
        closeAccount: true,
      });
      expect(res.status).toBe(500);
    } finally {
      await rawPrisma.$executeRawUnsafe(
        `DROP TRIGGER m11c_refuse_${RUN} ON "User"`,
      );
      await rawPrisma.$executeRawUnsafe(`DROP FUNCTION m11c_refuse_${RUN}()`);
    }
    const view = await ok<LeavingView>('get', at(one.file), admin);
    expect([view.movable, view.account.isActive, view.history]).toEqual([
      4,
      true,
      [],
    ]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('item 2 — two customers of one name', () => {
  interface Found {
    id: string;
    customerNumber: number;
    legalName: string;
    birthYear: number | null;
    maskedIdentity: string | null;
  }
  const FAMILY = `تجريبي${RUN}`;
  const NAME = `سامر ${FAMILY}`;
  let first: string;
  let second: string;
  let entitled: Actor;
  let without: Actor;

  beforeAll(async () => {
    entitled = await userIn(
      app,
      A,
      await roleWith(A, 'M11C_READS', [
        'customer.read',
        'customer.360-view.read',
        'customer.all-owners.read',
        'customer.create',
      ]),
      'm11c-reads',
    );
    without = await userIn(
      app,
      A,
      await roleWith(A, 'M11C_LOGS', [
        'customer.read',
        'customer.all-owners.read',
      ]),
      'm11c-logs',
    );
    const made = async (tail: string, dateOfBirth: string) =>
      (
        await ok<{ id: string }>('post', '/customers', entitled, {
          customerType: 'INDIVIDUAL',
          givenName: 'سامر',
          familyName: FAMILY,
          nationalId: `99${String(Date.now()).slice(-4)}${tail}`,
          nationality: 'JO',
          dateOfBirth,
          contactPhone: '+962790000000',
          contactEmail: `c-${tail}-${RUN}@example.test`,
          languagePreference: 'AR',
        })
      ).id;
    first = await made('1111', '1980-05-01');
    second = await made('2222', '1991-02-03');
  });
  const search = (q: string, as: Actor) =>
    ok<Found[]>('get', `/customers/search?q=${encodeURIComponent(q)}`, as);

  it('are told apart by number, birth year and the last four digits', async () => {
    const rows = await search(NAME, entitled);
    const one = rows.find((r) => r.id === first)!;
    const two = rows.find((r) => r.id === second)!;
    expect([one.birthYear, two.birthYear]).toEqual([1980, 1991]);
    expect(one.maskedIdentity).toMatch(/1111$/);
    expect(two.maskedIdentity).toMatch(/2222$/);
    // The rest of the number never leaves the api.
    expect(JSON.stringify(rows)).not.toMatch(/\d{5,}(1111|2222)/);
    expect(one.customerNumber).not.toBe(two.customerNumber);
  });

  it('⛔ without the right to read his file, the numbers differ and nothing of his identity is sent', async () => {
    const rows = await search(NAME, without);
    expect(rows.map((r) => r.id).sort()).toEqual([first, second].sort());
    expect(rows.map((r) => [r.birthYear, r.maskedIdentity])).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  it('his number finds him, a single digit included', async () => {
    const all = await rawPrisma.customer.findMany({
      where: {
        organizationId: A,
        customerNumber: { lt: 10 },
        blockedOn: null,
        identityErasedAt: null,
      },
      select: { id: true, customerNumber: true },
      take: 1,
    });
    const rows = await search(String(all[0].customerNumber), entitled);
    expect(rows.map((r) => r.id)).toContain(all[0].id);
    expect(
      (
        await call(
          'get',
          `/customers/search?q=${encodeURIComponent('سا')}`,
          entitled,
        )
      ).status,
    ).toBe(400);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────

interface Duration {
  id: string;
  processType: string;
  durationValue: number;
  durationFloorDays: number | null;
}
const durations = async () => {
  const body = await ok<Duration[] | { items: Duration[] }>(
    'get',
    '/sla/policies',
    admin,
  );
  return Array.isArray(body) ? body : body.items;
};

describe('item 3 — the alert’s days, and five periods with a floor', () => {
  it('sixty days until the office writes another figure; both sides of the default and of the new one', async () => {
    const motor = await rawPrisma.insuranceLine.findFirstOrThrow({
      where: { code: 'MOTOR_COMPREHENSIVE' },
      select: { id: true },
    });
    const ending = async (days: number) => {
      const id = await employee(A, `ينتهي بعد ${days}`, {
        regulatedCapacity: 'PRACTITIONER',
        cbjApprovalStatus: 'CURRENT',
      });
      await rawPrisma.employeeCbjApprovalBranch.create({
        data: {
          organizationId: A,
          employeeId: id,
          insuranceLineId: motor.id,
          expiresOn: inDays(days),
        },
      });
      return id;
    };
    const by = new Map<number, string>();
    for (const days of [30, 31, 60, 61]) by.set(days, await ending(days));
    const alerted = async () => {
      const view = await ok<{ expiring: { employeeId: string }[] }>(
        'get',
        '/office-staff',
        admin,
      );
      const ids = view.expiring.map((e) => e.employeeId);
      return [...by].filter(([, id]) => ids.includes(id)).map(([d]) => d);
    };
    expect(await alerted()).toEqual([30, 31, 60]);
    const row = (await durations()).find(
      (d) => d.processType === 'staff_approval_expiry_alert',
    )!;
    expect([row.durationValue, row.durationFloorDays]).toEqual([60, null]);
    await ok('patch', `/sla/policies/${row.id}`, admin, { durationValue: 30 });
    expect(await alerted()).toEqual([30]);
    await ok('patch', `/sla/policies/${row.id}`, admin, { durationValue: 61 });
    expect(await alerted()).toEqual([30, 31, 60, 61]);
  });

  it.each(Object.entries(DURATION_FLOOR_DAYS))(
    '⛔ %s takes %i days or more, in calendar days, and nothing less',
    async (processType, floor) => {
      const row = (await durations()).find(
        (d) => d.processType === processType,
      )!;
      expect(row.durationFloorDays).toBe(floor);
      const path = `/sla/policies/${row.id}`;
      for (const body of [
        { durationValue: floor - 1 },
        { durationValue: floor, durationUnit: 'BUSINESS_DAYS' },
        { durationValue: floor * 24, durationUnit: 'HOURS' },
      ]) {
        await refused(
          'patch',
          path,
          admin,
          body,
          422,
          'DURATION_BELOW_ITS_FLOOR',
        );
      }
      await ok('patch', path, admin, { durationValue: floor });
      await ok('patch', path, admin, { durationValue: floor + 1 });
      expect(
        (await durations()).find((d) => d.id === row.id)?.durationValue,
      ).toBe(floor + 1);
    },
  );
});

// ─────────────────────────────────────────────────────────────────────────────────────────────

describe('item 4 — «assess a claim / approve its settlement» is off the duty-segregation screen', () => {
  const PAIR = 'Settlement_maker_checker_distinct';

  it('the screen’s list leaves it out, and what the office recorded on it stays listed under its name', async () => {
    const list = await call('get', '/rbac/duty-segregation-readiness', admin);
    expect(list.status).toBe(200);
    const pairs = JSON.stringify(list.body);
    expect(pairs).not.toContain(PAIR);
    expect(pairs).toContain('KYCRecord_maker_checker_distinct');

    await rawPrisma.organization.update({
      where: { id: A },
      data: { dutySegregationMode: 'COMBINED' },
    });
    await rawPrisma.combinedDutyAct.create({
      data: {
        organizationId: A,
        constraintName: PAIR,
        entity: 'Settlement',
        entityId: `${FIXTURE}-old-settlement`,
        actorUserId: admin.userId,
        reason: REASON,
      },
    });
    const acts = await ok<unknown>(
      'get',
      '/internal-controls/combined-duty-acts',
      admin,
    );
    expect(JSON.stringify(acts)).toContain(PAIR);
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────

interface Paper {
  documentId: string;
  addedByName: string | null;
  addedAt: string;
}
interface Fitness {
  qualifications: { id: string; documentId: string | null; papers: Paper[] }[];
  experiences: {
    id: string;
    jobDescriptionDocumentId: string | null;
    certifiedLetterDocumentId: string | null;
    jobDescriptionPapers: Paper[];
  }[];
  exams: { id: string; papers: Paper[] }[];
  declarations: { id: string; papers: Paper[] }[];
  gaps: string[];
}

describe('item 5 — the employee’s file', () => {
  let person: string;
  const at = (rest = '') => `/employees/${person}/fitness${rest}`;
  const add = '/entry-papers';

  async function paper(as: Actor): Promise<string> {
    const res = await http()
      .post(at('/papers'))
      .set(bearer(as.accessToken))
      .attach('file', Buffer.from(`%PDF-1.4\n% ${FIXTURE}\n%%EOF\n`), {
        filename: 'paper.pdf',
        contentType: 'application/pdf',
      });
    expect(res.status).toBe(201);
    return (res.body as { documentId: string }).documentId;
  }

  beforeAll(async () => {
    person = await employee(A, 'صاحب الملف', {
      regulatedCapacity: 'PRACTITIONER',
    });
  });

  it('a job title is emptied, chosen or written by hand, and nothing else changes with it', async () => {
    const title = await rawPrisma.jobTitle.create({
      data: { organizationId: A, nameAr: `مسمّى ${RUN}` } as never,
      select: { id: true },
    });
    const path = `/employees/${person}`;
    const row = () =>
      rawPrisma.employee.findUniqueOrThrow({
        where: { id: person },
        select: { position: true, jobTitleId: true, regulatedCapacity: true },
      });
    await ok('patch', path, admin, { jobTitleId: title.id });
    expect(await row()).toMatchObject({
      position: `مسمّى ${RUN}`,
      jobTitleId: title.id,
    });
    // Another field alone leaves the title as it is.
    await ok('patch', path, admin, { licensedRole: 'دور تجريبي' });
    expect((await row()).jobTitleId).toBe(title.id);
    await ok('patch', path, admin, { jobTitleId: null });
    expect(await row()).toEqual({
      position: null,
      jobTitleId: null,
      regulatedCapacity: 'PRACTITIONER',
    });
    await rawPrisma.employee.update({
      where: { id: person },
      data: { position: 'مسمّى مكتوب' },
    });
    await ok('patch', path, admin, { jobTitleId: null });
    expect((await row()).position).toBeNull();
  });

  it('a paper goes into an empty place, a second stands after it with who and when, and both open', async () => {
    const saved = await ok<Fitness>('post', at('/qualifications'), admin, {
      level: 'BACHELOR',
      subject: 'إدارة',
      issuer: 'الجامعة الأردنية',
    });
    expect(saved.gaps).toContain('QUALIFICATION_PAPER');
    const id = saved.qualifications[0].id;
    const one = await paper(admin);
    const with1 = await ok<Fitness>('post', at(add), admin, {
      kind: 'QUALIFICATION',
      id,
      documentId: one,
    });
    expect(with1.gaps).not.toContain('QUALIFICATION_PAPER');
    const two = await paper(other);
    const with2 = await ok<Fitness>('post', at(add), other, {
      kind: 'QUALIFICATION',
      id,
      documentId: two,
    });
    const three = await paper(admin);
    const with3 = await ok<Fitness>('post', at(add), admin, {
      kind: 'QUALIFICATION',
      id,
      documentId: three,
    });
    const entry = with3.qualifications.find((q) => q.id === id)!;
    // Nothing was replaced: the entry still names its first paper.
    expect(entry.documentId).toBe(one);
    expect(entry.papers.map((p) => p.documentId)).toEqual([one, two, three]);
    expect(entry.papers.every((p) => p.addedByName && p.addedAt)).toBe(true);
    expect(with2.qualifications[0].papers).toHaveLength(2);
    for (const documentId of [one, two, three]) {
      expect(
        (await call('get', at(`/papers/${documentId}`), admin)).status,
      ).toBe(200);
    }
    const elsewhere = await employee(A, 'ملف آخر');
    expect(
      (
        await call(
          'get',
          `/employees/${elsewhere}/fitness/papers/${two}`,
          admin,
        )
      ).status,
    ).toBe(404);
    // One paper stands on one entry.
    const next = await ok<Fitness>('post', at('/qualifications'), admin, {
      level: 'POSTGRADUATE',
      subject: 'تأمين',
      issuer: 'الجامعة الأردنية',
    });
    const fresh = next.qualifications.find((q) => q.papers.length === 0)!;
    await refused(
      'post',
      at(add),
      other,
      { kind: 'QUALIFICATION', id: fresh.id, documentId: two },
      422,
      'STAFF_PAPER_NOT_YOURS_TO_ATTACH',
    );
    const trail = await rawPrisma.auditLogEntry.findMany({
      where: { entityType: 'EmployeeQualification', entityId: id },
      select: { action: true, userId: true },
    });
    expect(trail.filter((r) => r.action === 'UPDATE')).toHaveLength(3);
  });

  it('an experience has three places, and the paper goes to the one named', async () => {
    const saved = await ok<Fitness>('post', at('/experiences'), admin, {
      kind: 'TECHNICAL_WORK',
      employerName: 'شركة تأمين (وهمية)',
      category: 'GENERAL',
      startsOn: '2019-01-01',
    });
    const id = saved.experiences[0].id;
    const documentId = await paper(admin);
    expect(
      (
        await call('post', at(add), admin, {
          kind: 'EXPERIENCE',
          id,
          documentId,
        })
      ).status,
    ).toBe(400);
    const after = await ok<Fitness>('post', at(add), admin, {
      kind: 'EXPERIENCE',
      id,
      place: 'JOB_DESCRIPTION',
      documentId,
    });
    expect(after.experiences[0]).toMatchObject({
      jobDescriptionDocumentId: documentId,
      certifiedLetterDocumentId: null,
    });
    expect(after.gaps).not.toContain('EXPERIENCE_JOB_DESCRIPTION');
    expect(after.gaps).toContain('EXPERIENCE_CERTIFIED_LETTER');
  });

  it('an exam takes a later paper; a withdrawn entry takes none', async () => {
    const saved = await ok<Fitness>('post', at('/exams'), admin, {
      outcome: 'PASSED',
      applicationOn: '2026-01-10',
      happenedOn: '2026-02-10',
    });
    const id = saved.exams[0].id;
    const after = await ok<Fitness>('post', at(add), admin, {
      kind: 'EXAM',
      id,
      documentId: await paper(admin),
    });
    expect(after.exams[0].papers).toHaveLength(1);
    await ok('post', at('/withdrawals'), admin, {
      kind: 'EXAM',
      id,
      reason: REASON,
    });
    await refused(
      'post',
      at(add),
      admin,
      { kind: 'EXAM', id, documentId: await paper(admin) },
      409,
      'STAFF_ENTRY_ALREADY_WITHDRAWN',
    );
  });

  it('a yearly declaration is written once: with a paper it takes another after it, without one it says how', async () => {
    const year = Number(today().slice(0, 4));
    const body = {
      declaredOn: today(),
      noExecutiveWork: true,
      noOtherBrokerInterest: true,
    };
    const declared = async (y: number, documentId?: string) =>
      ok<Fitness>('post', at('/declarations'), admin, {
        ...body,
        year: y,
        ...(documentId ? { documentId } : {}),
      });
    const bare = (await declared(year)).declarations[0].id;
    await refused(
      'post',
      at(add),
      admin,
      { kind: 'DECLARATION', id: bare, documentId: await paper(admin) },
      422,
      'DECLARATION_SAVED_WITHOUT_ITS_PAPER',
    );
    const first = await paper(admin);
    const signed = (await declared(year - 1, first)).declarations.find(
      (d) => d.papers.length === 1,
    )!;
    const after = await ok<Fitness>('post', at(add), admin, {
      kind: 'DECLARATION',
      id: signed.id,
      documentId: await paper(admin),
    });
    const row = after.declarations.find((d) => d.id === signed.id)!;
    expect(row.papers).toHaveLength(2);
    expect(row.papers[0].documentId).toBe(first);
  });

  it('⛔ two papers added at once are both kept, or the second is told the entry changed', async () => {
    const saved = await ok<Fitness>('post', at('/qualifications'), admin, {
      level: 'SECONDARY',
      subject: 'محاسبة',
      issuer: 'كلية (وهمية)',
      documentId: await paper(admin),
    });
    const id = saved.qualifications.find((q) => q.papers.length === 1)!.id;
    const [x, y] = [await paper(admin), await paper(other)];
    const both = await Promise.all([
      call('post', at(add), admin, {
        kind: 'QUALIFICATION',
        id,
        documentId: x,
      }),
      call('post', at(add), other, {
        kind: 'QUALIFICATION',
        id,
        documentId: y,
      }),
    ]);
    const done = both.filter((r) => r.status === 201).length;
    expect(done).toBeGreaterThan(0);
    for (const r of both.filter((res) => res.status !== 201)) {
      expect((r.body as { code: string }).code).toBe(
        'STAFF_ENTRY_CHANGED_SINCE_OPENED',
      );
    }
    const view = await ok<Fitness>('get', at(), admin);
    expect(view.qualifications.find((q) => q.id === id)?.papers).toHaveLength(
      1 + done,
    );
  });
});
