import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { Prisma } from '@ibms/db';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  bearer,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';

/**
 * MODULE 18 — RENEWAL, OVER HTTP AND A REAL DATABASE. One `describe` per numbered item of the
 * module's brief (owner decision 238 moved the module to the second engineer).
 *
 * TWO OFFICES OF ITS OWN, so no window, notice or outcome here reaches the seeded office. Office A
 * keeps the default window (ninety days); office B is given thirty — item 2 asks for two offices
 * with two windows on the same end date. Every refusal is asserted BY ITS CODE, and every boundary
 * has a fixture on each side.
 *
 * ⛔ Nothing here reads a ledger account, and nothing computes a commission.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M18-${RUN}`;
const OFFICE_A = `zz-m18-a-${RUN}`;
const OFFICE_B = `zz-m18-b-${RUN}`;
/** An office with no durations row at all — the window is the office's, and nothing stands in for it. */
const OFFICE_C = `zz-m18-c-${RUN}`;
/** An office whose durations were written this moment, as a registration writes them. */
const OFFICE_TODAY = `zz-m18-today-${RUN}`;
const DAY_MS = 86_400_000;
/** Words that must never reach an audit row: what somebody typed. */
const TYPED_NOTE = `${FIXTURE} ملاحظة مكتوبة باليد`;
const TYPED_EXCLUSIONS = `${FIXTURE} استثناءات مكتوبة باليد`;

const ALL_CODES = [
  'renewal.read',
  'renewal.manage',
  'renewal.window.manage',
  'renewal.notice.record',
  'renewal.rate.read',
  'dashboard.sales.view',
  'insurer-violation.read',
  'insurer-violation.manage',
  'document.read',
] as const;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());

let a: Actor; // office A — every code of the module
let aNotice: Actor; // office A — records what arrived and what was said, and nothing else
let aNobody: Actor; // office A — none of the module's codes
let b: Actor; // office B — every code of the module

let insurerA = '';
let insurerA2 = '';
let insurerB = '';
let lineMotor = '';
let lineMedical = '';
let lineFire = '';
let lineCompulsory = '';
let seq = 0;

const TODAY = todayInJordan();
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Jordan's today moved by whole days, as a date at midnight UTC — the way a day is stored. */
const dayPlus = (n: number) => new Date(TODAY.getTime() + n * DAY_MS);
const isoPlus = (n: number) => iso(dayPlus(n));
const day = (text: string) => new Date(`${text}T00:00:00.000Z`);
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;

function get(path: string, as: Actor) {
  return http().get(path).set(bearer(as.accessToken));
}
function send(
  method: 'post' | 'patch' | 'put' | 'delete',
  path: string,
  as: Actor,
  body: object = {},
) {
  return http()[method](path).set(bearer(as.accessToken)).send(body);
}

async function customerIn(
  organizationId: string,
  ownerUserId: string,
): Promise<string> {
  seq += 1;
  const row = await rawPrisma.customer.create({
    data: {
      organizationId,
      customerType: 'CORPORATE',
      legalName: `${FIXTURE} عميل ${seq}`,
      ownerUserId,
    },
    select: { id: true },
  });
  return row.id;
}

interface PolicyInput {
  office?: string;
  customerId?: string;
  insurerId?: string;
  lineId?: string;
  endsIn: number | null;
  /** After the day Law 11 of 2026 began to apply, unless a test says otherwise. */
  inception?: string;
  premium?: string;
  opportunityId?: string;
  owner?: Actor;
  /** In force unless a test is about a policy that is only placed, or cancelled. */
  status?: 'ACTIVE' | 'PLACEMENT_CONFIRMED' | 'ISSUED' | 'CANCELLED';
  discarded?: boolean;
}

/** A policy in force, planted the way `module-13.e2e-spec.ts` plants one. */
async function policyIn(input: PolicyInput): Promise<{
  id: string;
  customerId: string;
  endsOn: string | null;
}> {
  const office = input.office ?? OFFICE_A;
  const owner = input.owner ?? (office === OFFICE_A ? a : b);
  const customerId =
    input.customerId ?? (await customerIn(office, owner.userId));
  const opportunityId =
    input.opportunityId ??
    (
      await rawPrisma.opportunity.create({
        data: { organizationId: office, customerId },
        select: { id: true },
      })
    ).id;
  seq += 1;
  const policy = await rawPrisma.policy.create({
    data: {
      organizationId: office,
      opportunityId,
      customerId,
      insurerId: input.insurerId ?? (office === OFFICE_A ? insurerA : insurerB),
      insuranceLine: 'Fire and Allied Perils',
      insuranceLineId: input.lineId ?? lineFire,
      status: input.status ?? 'ACTIVE',
      ...(input.discarded
        ? {
            discardedAt: new Date(),
            discardedByUserId: owner.userId,
            discardedReason: 'review fixture',
          }
        : {}),
      policyNumber: `${FIXTURE}-P-${seq}`,
      requestedPremium: input.premium ?? '1000.000',
      issuedPremium: input.premium ?? '1000.000',
      inceptionDate: day(input.inception ?? '2026-09-01'),
      expiryDate: input.endsIn === null ? null : dayPlus(input.endsIn),
      placedByUserId: owner.userId,
    },
    select: { id: true },
  });
  return {
    id: policy.id,
    customerId,
    endsOn: input.endsIn === null ? null : isoPlus(input.endsIn),
  };
}

interface CaseView {
  id: string;
  policyId: string;
  customerId: string;
  customerLegalName: string;
  customerNumber: number;
  status: string;
  open: boolean;
  leadTimeDays: number;
  expiryDate: string | null;
  daysToEnd: number | null;
  workingDaysToEnd: number | null;
  opportunityId: string | null;
  requiresRemarketing: boolean;
  remarketingReasons: string[];
  insurerTermsWorsened: boolean;
  nextStep: string;
  lawDates: {
    customerNotice: {
      lastDay: string | null;
      figure: number | null;
      article: string | null;
    };
    insurerNotice: {
      lastDay: string | null;
      figure: number | null;
      article: string | null;
    };
  };
  endDateTold: { toldOn: string; channel: string } | null;
  insurerNotice: {
    state: string;
    receivedOn: string | null;
    daysLate: number | null;
  };
  customerIntent: { state: string; toldOn: string | null };
  request: {
    state: string;
    article: string | null;
    lastDayToRequest: string | null;
    lastDayToRefuse: string | null;
    lateRefusalOn: string | null;
    lawAppliesFrom: string | null;
  };
  outcome: string | null;
  outcomeReason: string | null;
  renewedPolicy: { id: string } | null;
  newPolicy: { id: string } | null;
}
interface CaseRecord extends CaseView {
  terms: {
    kind: string;
    word: string | null;
    old: string | null;
    offered: string | null;
    change: string;
  }[];
  termsAsOf: string | null;
  worseKinds: string[];
  insurerNotices: { id: string; receivedOn: string; hasPaper: boolean }[];
  endNotices: { kind: string; toldOn: string; channel: string }[];
  chain: { consecutiveYears: number; stoppedBy: string | null };
  notRemarketedReason: string | null;
  minInsurers: number | null;
}
interface WorkPage {
  items: CaseView[];
  total: number;
  page: number;
  pageSize: number;
  counts: { open: number; ended: number };
  policiesWithoutEndDate: number;
  heldElsewhere: {
    id: string;
    customerId: string;
    endsOn: string;
    daysToEnd: number;
  }[];
}
interface Rate {
  by: string;
  year: number;
  whole: {
    counts: Record<string, number>;
    ratePercent: number | null;
    notListed: number;
  };
  groups: {
    key: string;
    counts: Record<string, number>;
    ratePercent: number | null;
    notListed: number;
  }[];
}

/** The status a request must answer with — and, where it does not, what it answered instead. */
function must<T extends { status: number; body: unknown }>(
  res: T,
  status: number,
): T {
  expect(
    res.status === status
      ? status
      : `${res.status} ${JSON.stringify(res.body)}`,
  ).toBe(status);
  return res;
}

async function sweep(as: Actor) {
  return (await send('post', '/renewal-cases/detect', as).expect(201)).body as {
    scanned: number;
    opened: number;
    skippedAlreadyOpen: number;
    failed: number;
    opportunitiesAttached: number;
    settled: number;
  };
}
/** The renewal case of one policy, or null where the sweep opened none. */
async function caseOf(policyId: string, as: Actor): Promise<CaseView | null> {
  const row = await rawPrisma.renewalCase.findUnique({
    where: { policyId },
    select: { id: true },
  });
  return row === null ? null : record(row.id, as);
}
async function opened(policyId: string, as: Actor = a): Promise<CaseView> {
  const found = await caseOf(policyId, as);
  expect(found, `no renewal case for policy ${policyId}`).not.toBeNull();
  return found!;
}
async function record(id: string, as: Actor = a): Promise<CaseRecord> {
  return (await get(`/renewal-cases/${id}`, as).expect(200)).body as CaseRecord;
}
async function work(as: Actor, query = ''): Promise<WorkPage> {
  return (await get(`/renewal-cases/work${query}`, as).expect(200))
    .body as WorkPage;
}
async function rate(as: Actor, by: string): Promise<Rate> {
  return (await get(`/renewal-cases/rate?by=${by}`, as).expect(200))
    .body as Rate;
}
/** A new policy on the renewal's own opportunity — what issuing through it leaves behind. */
async function issueOnRenewal(
  renewal: CaseView,
  input: {
    insurerId?: string;
    premium?: string;
    status?: PolicyInput['status'];
    discarded?: boolean;
  } = {},
) {
  return policyIn({
    customerId: renewal.customerId,
    opportunityId: renewal.opportunityId!,
    insurerId: input.insurerId,
    premium: input.premium,
    status: input.status,
    discarded: input.discarded,
    endsIn: 400,
    inception: isoPlus(0),
  });
}

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(OFFICE_A, `${FIXTURE} A`);
  await standUpOffice(OFFICE_B, `${FIXTURE} B`);
  const all = await roleWith(OFFICE_A, 'M18_ALL', ALL_CODES);
  const notice = await roleWith(OFFICE_A, 'M18_NOTICE', [
    'renewal.notice.record',
  ]);
  const none = await roleWith(OFFICE_A, 'M18_NONE', ['document.read']);
  const allB = await roleWith(OFFICE_B, 'M18_ALL', ALL_CODES);
  a = await userIn(app, OFFICE_A, all, 'm18-a');
  aNotice = await userIn(app, OFFICE_A, notice, 'm18-a-notice');
  aNobody = await userIn(app, OFFICE_A, none, 'm18-a-none');
  b = await userIn(app, OFFICE_B, allB, 'm18-b');

  // Each office starts on the default durations, as a registered office does (decision 137 §9).
  for (const [office, actor] of [
    [OFFICE_A, a],
    [OFFICE_B, b],
  ] as const) {
    await rawPrisma.slaPolicy.createMany({
      data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
        void escalations;
        return {
          ...row,
          organizationId: office,
          createdByUserId: actor.userId,
          effectiveFrom: new Date('2025-01-01'),
        };
      }),
      skipDuplicates: true,
    });
  }
  // Office B's own window: thirty days. The office edits this row on its durations screen.
  const changed = await rawPrisma.slaPolicy.updateMany({
    where: { organizationId: OFFICE_B, processType: 'renewal_workflow_start' },
    data: { durationValue: 30 },
  });
  expect(changed.count).toBe(1);

  // Office A's licence is in force; office B has none recorded, which item 8 leans on.
  await rawPrisma.$transaction(async (tx) => {
    const certificate = await tx.document.create({
      data: {
        organizationId: OFFICE_A,
        category: 'BROKER_LICENSE_CERTIFICATE',
        classification: 'INTERNAL',
        fileName: `${FIXTURE}-certificate.pdf`,
        storageRef: `fixture:${FIXTURE}`,
        uploadedByUserId: a.userId,
      },
      select: { id: true },
    });
    await tx.brokerLicense.create({
      data: {
        organizationId: OFFICE_A,
        licenseNumber: `CBJ-${FIXTURE}`,
        issuedAt: day('2026-01-01'),
        expiresAt: day('2028-12-31'),
        certificateDocumentId: certificate.id,
      },
    });
  });

  insurerA = await insurerIn(OFFICE_A, `${FIXTURE} insurer A`, null);
  insurerA2 = await insurerIn(OFFICE_A, `${FIXTURE} insurer A2`, null);
  insurerB = await insurerIn(OFFICE_B, `${FIXTURE} insurer B`, null);
  const lines = await rawPrisma.insuranceLine.findMany({
    where: {
      code: {
        in: [
          'MOTOR_COMPREHENSIVE',
          'MEDICAL_HEALTH',
          'FIRE_ALLIED_PERILS',
          'MOTOR_TPL_COMPULSORY',
        ],
      },
    },
    select: { id: true, code: true },
  });
  const byCode = new Map(lines.map((l) => [l.code, l.id]));
  lineMotor = byCode.get('MOTOR_COMPREHENSIVE')!;
  lineMedical = byCode.get('MEDICAL_HEALTH')!;
  lineFire = byCode.get('FIRE_ALLIED_PERILS')!;
  lineCompulsory = byCode.get('MOTOR_TPL_COMPULSORY')!;
  expect(
    [lineMotor, lineMedical, lineFire, lineCompulsory].every(Boolean),
  ).toBe(true);
}, 600_000);

afterAll(async () => {
  await app?.close();
  await removeGateFixture([OFFICE_A, OFFICE_B, OFFICE_C, OFFICE_TODAY]);
}, 300_000);

// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 2 — the office’s own window: two offices, two windows, the same end date', () => {
  it('a policy ending in sixty days is opened by the office whose window is ninety, and not by the one whose window is thirty', async () => {
    const inA = await policyIn({ office: OFFICE_A, endsIn: 60 });
    const inB = await policyIn({ office: OFFICE_B, endsIn: 60 });
    expect(inA.endsOn).toBe(inB.endsOn);

    await sweep(a);
    await sweep(b);

    const caseA = await opened(inA.id, a);
    expect(caseA.leadTimeDays).toBe(90);
    expect(await caseOf(inB.id, b)).toBeNull();

    // The boundary on the other side: inside office B's thirty days it IS opened.
    const nearB = await policyIn({ office: OFFICE_B, endsIn: 29 });
    await sweep(b);
    expect((await opened(nearB.id, b)).leadTimeDays).toBe(30);
  });

  it('a line the office named follows its own figure, and every other line the office-wide one', async () => {
    const before = (await get('/renewal-settings', a).expect(200)).body as {
      officeWideDays: number | null;
      lines: { insuranceLineId: string; daysBeforeEnd: number }[];
      otherLines: { insuranceLineId: string }[];
    };
    expect(before.officeWideDays).toBe(90);
    expect(before.lines).toEqual([]);
    expect(before.otherLines.some((l) => l.insuranceLineId === lineMotor)).toBe(
      true,
    );

    const set = await send('put', `/renewal-settings/lines/${lineMotor}`, a, {
      daysBeforeEnd: 20,
    }).expect(200);
    const after = set.body as typeof before;
    expect(after.lines).toMatchObject([
      { insuranceLineId: lineMotor, daysBeforeEnd: 20 },
    ]);
    expect(after.otherLines.some((l) => l.insuranceLineId === lineMotor)).toBe(
      false,
    );

    const motorFar = await policyIn({ lineId: lineMotor, endsIn: 60 });
    const motorNear = await policyIn({ lineId: lineMotor, endsIn: 15 });
    const medical = await policyIn({ lineId: lineMedical, endsIn: 60 });
    await sweep(a);

    // Sixty days is inside the office's ninety and outside the line's twenty: the line rules.
    expect(await caseOf(motorFar.id, a)).toBeNull();
    expect((await opened(motorNear.id)).leadTimeDays).toBe(20);
    expect((await opened(medical.id)).leadTimeDays).toBe(90);

    // Taken back, the line follows the office again.
    await send('delete', `/renewal-settings/lines/${lineMotor}`, a).expect(200);
    await sweep(a);
    expect((await opened(motorFar.id)).leadTimeDays).toBe(90);
  });

  it('an office with no window row opens nothing — no figure of the code stands in for the office’s own', async () => {
    await standUpOffice(OFFICE_C, `${FIXTURE} C`);
    const role = await roleWith(OFFICE_C, 'M18_ALL', ALL_CODES);
    const c = await userIn(app, OFFICE_C, role, 'm18-c');
    const insurerC = await insurerIn(OFFICE_C, `${FIXTURE} insurer C`, null);
    const policy = await policyIn({
      office: OFFICE_C,
      owner: c,
      insurerId: insurerC,
      endsIn: 5,
    });

    const swept = await sweep(c);
    expect(swept).toMatchObject({ scanned: 0, opened: 0, failed: 0 });
    expect(await caseOf(policy.id, c)).toBeNull();
    const settings = (await get('/renewal-settings', c).expect(200)).body as {
      officeWideDays: number | null;
    };
    expect(settings.officeWideDays).toBeNull();
  });

  it('the window is set by its own code: a reader of renewals is refused, and so is a number outside a year', async () => {
    const refused = await send(
      'put',
      `/renewal-settings/lines/${lineMedical}`,
      aNobody,
      { daysBeforeEnd: 40 },
    );
    expect(refused.status).toBe(403);
    expect(codeOf(refused)).toBe('PERMISSION_IS_NOT_HELD');
    const noticeOnly = await send(
      'put',
      `/renewal-settings/lines/${lineMedical}`,
      aNotice,
      { daysBeforeEnd: 40 },
    );
    expect(noticeOnly.status).toBe(403);

    for (const daysBeforeEnd of [0, 366]) {
      await send('put', `/renewal-settings/lines/${lineMedical}`, a, {
        daysBeforeEnd,
      }).expect(400);
    }
    expect(
      await rawPrisma.renewalWindowLine.count({
        where: { organizationId: OFFICE_A },
      }),
    ).toBe(0);
  });
});

describe('item 1 — a renewal case opens a renewal opportunity, and that is what sets the flag', () => {
  it('the sweep writes the opportunity with the case: flagged, linked to the old policy’s case, and the responsible employee is the customer’s', async () => {
    const old = await policyIn({ endsIn: 45 });
    await sweep(a);
    const renewal = await opened(old.id);
    expect(renewal.opportunityId).not.toBeNull();

    const opportunity = await rawPrisma.opportunity.findUniqueOrThrow({
      where: { id: renewal.opportunityId! },
      select: {
        isRenewal: true,
        renewalCaseId: true,
        customerId: true,
        organizationId: true,
      },
    });
    expect(opportunity).toEqual({
      isRenewal: true,
      renewalCaseId: renewal.id,
      customerId: old.customerId,
      organizationId: OFFICE_A,
    });
    // The old policy's own opportunity is untouched: new business stays new business.
    const original = await rawPrisma.policy.findUniqueOrThrow({
      where: { id: old.id },
      select: { opportunity: { select: { isRenewal: true } } },
    });
    expect(original.opportunity?.isRenewal).toBe(false);
  });

  it('the sales board reads it: a policy issued through the renewal opportunity is renewal premium, and new premium does not move', async () => {
    const board = async () =>
      (
        (await get('/dashboards/sales', a).expect(200)).body as {
          premiumWritten: { newJod: string; renewalJod: string };
        }
      ).premiumWritten;
    const old = await policyIn({ endsIn: 44 });
    await sweep(a);
    const renewal = await opened(old.id);
    const before = await board();

    await issueOnRenewal(renewal, { premium: '1234.500' });
    const after = await board();
    expect(Number(after.renewalJod) - Number(before.renewalJod)).toBeCloseTo(
      1234.5,
      3,
    );
    expect(after.newJod).toBe(before.newJod);
  });

  it('a case opened before this module, with no opportunity, is given one by the next sweep — once', async () => {
    const old = await policyIn({ endsIn: 43 });
    const orphan = await rawPrisma.renewalCase.create({
      data: {
        organizationId: OFFICE_A,
        policyId: old.id,
        status: 'IN_PROGRESS',
      },
      select: { id: true },
    });
    const first = await sweep(a);
    expect(first.opportunitiesAttached).toBeGreaterThanOrEqual(1);
    const linked = await rawPrisma.opportunity.findMany({
      where: { renewalCaseId: orphan.id },
      select: { isRenewal: true },
    });
    expect(linked).toEqual([{ isRenewal: true }]);

    const second = await sweep(a);
    expect(second.opportunitiesAttached).toBe(0);
    expect(
      await rawPrisma.opportunity.count({
        where: { renewalCaseId: orphan.id },
      }),
    ).toBe(1);
  });
});

describe('item 3 — the law’s dates are computed backwards from the end date and the office’s window moves neither', () => {
  it('one month before the end for the customer (15/ن), forty-five days before it for the insurer (19/أ/٦), each with its article', async () => {
    const policy = await policyIn({ lineId: lineMedical, endsIn: 70 });
    await sweep(a);
    const before = await opened(policy.id);

    const end = dayPlus(70);
    const monthBefore = new Date(end);
    monthBefore.setUTCMonth(monthBefore.getUTCMonth() - 1);
    expect(before.lawDates.insurerNotice.lastDay).toBe(isoPlus(70 - 45));
    expect(before.lawDates.insurerNotice.figure).toBe(45);
    expect(before.lawDates.customerNotice.figure).toBe(1);
    // A month back lands on the same day of the month, or on the month's last day where there is none.
    const expected =
      monthBefore.getUTCDate() === end.getUTCDate()
        ? iso(monthBefore)
        : iso(new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 0)));
    expect(before.lawDates.customerNotice.lastDay).toBe(expected);
    expect(before.lawDates.customerNotice.article).toBeTruthy();
    expect(before.lawDates.insurerNotice.article).toBeTruthy();

    // The office moves its own window for this line, twice. Neither date of the law moves.
    for (const daysBeforeEnd of [200, 5]) {
      await send('put', `/renewal-settings/lines/${lineMedical}`, a, {
        daysBeforeEnd,
      }).expect(200);
      expect((await opened(policy.id)).lawDates).toEqual(before.lawDates);
    }
    await send('delete', `/renewal-settings/lines/${lineMedical}`, a).expect(
      200,
    );
  });
});

describe('item 4 — the insurer’s renewal notice, the day it arrived, and what module 12 is offered', () => {
  let onTime: CaseView;
  let late: CaseView;
  let never: CaseView;
  let notDue: CaseView;
  let latePolicyId = '';
  let neverPolicyId = '';
  let notDuePolicyId = '';

  beforeAll(async () => {
    const p1 = await policyIn({ endsIn: 80 });
    const p2 = await policyIn({ endsIn: 30 });
    const p3 = await policyIn({ endsIn: 20 });
    const p4 = await policyIn({ endsIn: 81 });
    latePolicyId = p2.id;
    neverPolicyId = p3.id;
    notDuePolicyId = p4.id;
    await sweep(a);
    onTime = await opened(p1.id);
    late = await opened(p2.id);
    never = await opened(p3.id);
    notDue = await opened(p4.id);
  });

  it('before anything arrives: not yet due while the last day is ahead, never came once it has passed', () => {
    expect(notDue.insurerNotice.state).toBe('NOT_YET_DUE');
    expect(never.insurerNotice.state).toBe('NEVER_CAME');
    expect(never.nextStep).toBe('TELL_END_DATE');
  });

  it('a notice is recorded with the day it arrived: on time on one side of the last day, late with its days on the other', async () => {
    const paper = await http()
      .post('/papers')
      .set(bearer(aNotice.accessToken))
      .attach('file', Buffer.from(`%PDF-1.4\n% ${FIXTURE} notice\n%%EOF\n`), {
        filename: 'notice.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    const paperId = (paper.body as { id: string }).id;

    // Recorded by a person who holds only the recording code, from the case he may open with it.
    const first = await send(
      'post',
      `/renewal-cases/${onTime.id}/insurer-notices`,
      aNotice,
      { receivedOn: isoPlus(0), wishesToRenew: true, paperId },
    ).expect(201);
    const recorded = first.body as CaseRecord;
    expect(recorded.insurerNotice).toMatchObject({
      state: 'ON_TIME',
      receivedOn: isoPlus(0),
      daysLate: null,
    });
    expect(recorded.insurerNotices).toMatchObject([
      { receivedOn: isoPlus(0), hasPaper: true },
    ]);

    // Ends in thirty days, so the last day was fifteen days ago; it arrived five days ago.
    const second = await send(
      'post',
      `/renewal-cases/${late.id}/insurer-notices`,
      a,
      { receivedOn: isoPlus(-5), wishesToRenew: true },
    ).expect(201);
    expect((second.body as CaseRecord).insurerNotice).toMatchObject({
      state: 'LATE',
      receivedOn: isoPlus(-5),
      daysLate: 10,
    });
  });

  it('a day that has not come is refused, a person without the code is refused, and a recorded notice is never rewritten', async () => {
    const ahead = await send(
      'post',
      `/renewal-cases/${notDue.id}/insurer-notices`,
      a,
      { receivedOn: isoPlus(1), wishesToRenew: true },
    );
    expect(ahead.status).toBe(422);
    expect(codeOf(ahead)).toBe('RENEWAL_DATE_IN_FUTURE');

    const refused = await send(
      'post',
      `/renewal-cases/${notDue.id}/insurer-notices`,
      aNobody,
      { receivedOn: isoPlus(0), wishesToRenew: true },
    );
    expect(refused.status).toBe(403);
    expect(codeOf(refused)).toBe('PERMISSION_IS_NOT_HELD');

    const stored = await rawPrisma.renewalInsurerNotice.findFirstOrThrow({
      where: { renewalCaseId: late.id },
      select: { id: true },
    });
    await expect(
      rawPrisma.renewalInsurerNotice.update({
        where: { id: stored.id },
        data: { receivedOn: dayPlus(-40) },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.renewalInsurerNotice.delete({ where: { id: stored.id } }),
    ).rejects.toThrow();
  });

  it('the register of insurers’ violations is OFFERED the late one and the one that never came — and records neither by itself', async () => {
    const list = (await get('/insurer-violations', a).expect(200)).body as {
      fromRenewals: {
        policyId: string;
        kind: string;
        contractEndsOn: string;
        noticeReceivedOn: string | null;
      }[];
      violations: { policyId: string | null }[];
    };
    const offered = new Map(list.fromRenewals.map((r) => [r.policyId, r]));
    expect(offered.get(latePolicyId)).toMatchObject({
      kind: 'LATE_RENEWAL_NOTICE',
      contractEndsOn: isoPlus(30),
      noticeReceivedOn: isoPlus(-5),
    });
    expect(offered.get(neverPolicyId)).toMatchObject({
      kind: 'NO_RENEWAL_NOTICE',
      contractEndsOn: isoPlus(20),
      noticeReceivedOn: null,
    });
    expect(offered.has(onTime.policyId)).toBe(false);
    expect(offered.has(notDuePolicyId)).toBe(false);
    expect(list.violations).toEqual([]);
    expect(
      await rawPrisma.insurerViolationReport.count({
        where: { organizationId: OFFICE_A },
      }),
    ).toBe(0);
  });

  it('a person records it against the policy — once: the second is refused, and it leaves the offered list', async () => {
    const fields = {
      insurerId: insurerA,
      kind: 'NO_RENEWAL_NOTICE',
      policyId: neverPolicyId,
      event: 'لم يصل إشعار التجديد من الشركة قبل الموعد.',
      contractEndsOn: isoPlus(20),
      knownOn: isoPlus(0),
    };
    const post = (body: Record<string, string>) => {
      let req = http().post('/insurer-violations').set(bearer(a.accessToken));
      for (const [key, value] of Object.entries(body))
        req = req.field(key, value);
      return req;
    };
    // The same act for a policy whose notice is not yet due is refused by name.
    const early = await post({
      ...fields,
      policyId: notDuePolicyId,
      contractEndsOn: isoPlus(81),
    });
    expect(early.status).toBe(422);
    expect(codeOf(early)).toBe('INSURER_VIOLATION_NOTICE_NOT_DUE_YET');
    // And a policy of another insurer is not this insurer's violation.
    const wrong = await post({ ...fields, insurerId: insurerA2 });
    expect(wrong.status).toBe(422);
    expect(codeOf(wrong)).toBe('INSURER_VIOLATION_POLICY_NOT_THIS_INSURERS');

    await post(fields).expect(201);
    const again = await post(fields);
    expect(again.status).toBe(409);
    expect(codeOf(again)).toBe('INSURER_VIOLATION_ALREADY_RECORDED_FOR_POLICY');

    const list = (await get('/insurer-violations', a).expect(200)).body as {
      fromRenewals: { policyId: string }[];
      violations: { policyId: string | null }[];
    };
    expect(list.fromRenewals.some((r) => r.policyId === neverPolicyId)).toBe(
      false,
    );
    expect(list.fromRenewals.some((r) => r.policyId === latePolicyId)).toBe(
      true,
    );
    expect(list.violations.map((v) => v.policyId)).toEqual([neverPolicyId]);
  });
});

describe('item 5 — the customer knows his end date even where he asked for no renewal service (16/م)', () => {
  it('recorded per policy — with no renewal case at all — by which channel and when, and never rewritten', async () => {
    // Two hundred days ahead: outside every window, so no renewal case exists for it.
    const policy = await policyIn({ endsIn: 200 });
    await sweep(a);
    expect(await caseOf(policy.id, a)).toBeNull();

    const empty = (
      await get(`/policies/${policy.id}/end-notices`, aNotice).expect(200)
    ).body as { expiryDate: string | null; notices: unknown[] };
    expect(empty).toEqual({ expiryDate: isoPlus(200), notices: [] });

    const saved = await send(
      'post',
      `/policies/${policy.id}/end-notices`,
      aNotice,
      { kind: 'END_DATE', toldOn: isoPlus(-1), channel: 'PHONE' },
    ).expect(201);
    expect((saved.body as { notices: object[] }).notices).toMatchObject([
      { kind: 'END_DATE', toldOn: isoPlus(-1), channel: 'PHONE' },
    ]);

    const stored = await rawPrisma.policyEndNotice.findFirstOrThrow({
      where: { policyId: policy.id },
      select: { id: true, recordedByUserId: true },
    });
    expect(stored.recordedByUserId).toBe(aNotice.userId);
    await expect(
      rawPrisma.policyEndNotice.update({
        where: { id: stored.id },
        data: { channel: 'EMAIL' },
      }),
    ).rejects.toThrow();
  });

  it('refused by name: WhatsApp, a day ahead, a policy with no end date, the insurer’s wish before the insurer said it, a person without the code', async () => {
    const policy = await policyIn({ endsIn: 199 });
    const noEnd = await policyIn({ endsIn: null });
    const path = `/policies/${policy.id}/end-notices`;

    const whatsapp = await send('post', path, a, {
      kind: 'END_DATE',
      toldOn: isoPlus(0),
      channel: 'WHATSAPP',
    });
    expect([whatsapp.status, codeOf(whatsapp)]).toEqual([
      422,
      'RENEWAL_NOTICE_CHANNEL_NOT_APPROVED',
    ]);
    const ahead = await send('post', path, a, {
      kind: 'END_DATE',
      toldOn: isoPlus(1),
      channel: 'PHONE',
    });
    expect([ahead.status, codeOf(ahead)]).toEqual([
      422,
      'RENEWAL_DATE_IN_FUTURE',
    ]);
    const endless = await send('post', `/policies/${noEnd.id}/end-notices`, a, {
      kind: 'END_DATE',
      toldOn: isoPlus(0),
      channel: 'PHONE',
    });
    expect([endless.status, codeOf(endless)]).toEqual([
      422,
      'POLICY_HAS_NO_END_DATE_TO_TELL',
    ]);
    const tooSoon = await send('post', path, a, {
      kind: 'INSURER_WISHES_TO_RENEW',
      toldOn: isoPlus(0),
      channel: 'EMAIL',
    });
    expect([tooSoon.status, codeOf(tooSoon)]).toEqual([
      422,
      'RENEWAL_INTENT_NOT_RECEIVED_YET',
    ]);
    const refused = await send('post', path, aNobody, {
      kind: 'END_DATE',
      toldOn: isoPlus(0),
      channel: 'PHONE',
    });
    expect([refused.status, codeOf(refused)]).toEqual([
      403,
      'PERMISSION_IS_NOT_HELD',
    ]);
    expect(
      await rawPrisma.policyEndNotice.count({
        where: { policyId: { in: [policy.id, noEnd.id] } },
      }),
    ).toBe(0);
  });

  it('on a renewal: the end date told shows on the case, and the insurer’s wish is told once the insurer has said it', async () => {
    const policy = await policyIn({ endsIn: 75 });
    await sweep(a);
    const renewal = await opened(policy.id);
    expect(renewal.endDateTold).toBeNull();
    expect(renewal.nextStep).toBe('TELL_END_DATE');
    expect(renewal.customerIntent.state).toBe('NOTHING_TO_TELL');

    await send('post', `/policies/${policy.id}/end-notices`, a, {
      kind: 'END_DATE',
      toldOn: isoPlus(0),
      channel: 'IN_PERSON',
    }).expect(201);
    await send('post', `/renewal-cases/${renewal.id}/insurer-notices`, a, {
      receivedOn: isoPlus(0),
      wishesToRenew: true,
    }).expect(201);
    const due = await opened(policy.id);
    expect(due.endDateTold).toEqual({
      toldOn: isoPlus(0),
      channel: 'IN_PERSON',
    });
    expect(due.customerIntent.state).toBe('DUE');
    expect(due.nextStep).toBe('TELL_CUSTOMER_OF_INTENT');

    await send('post', `/policies/${policy.id}/end-notices`, a, {
      kind: 'INSURER_WISHES_TO_RENEW',
      toldOn: isoPlus(0),
      channel: 'EMAIL',
    }).expect(201);
    const told = await opened(policy.id);
    expect(told.customerIntent).toMatchObject({
      state: 'TOLD_ON_TIME',
      toldOn: isoPlus(0),
    });
    expect(told.nextStep).toBe('FOLLOW_OPPORTUNITY');
  });
});

describe('item 6 — art. 29/ج: a renewal request not refused in time is deemed accepted, shown with its article, and issues nothing', () => {
  const request29 = (id: string, body: object, as: Actor = a) =>
    send('patch', `/renewal-cases/${id}/renewal-request`, as, body);

  it('requested in time, with the insurer for more than fifteen days, no answer: deemed accepted — and no policy and no outcome is written', async () => {
    const policy = await policyIn({ endsIn: 40 });
    await sweep(a);
    const renewal = await opened(policy.id);
    expect(renewal.request).toMatchObject({
      state: 'NO_REQUEST',
      lastDayToRequest: isoPlus(10),
    });
    expect(renewal.request.article).toBeTruthy();

    const res = await request29(renewal.id, {
      requestedOn: isoPlus(-25),
      reachedInsurerOn: isoPlus(-20),
    }).expect(200);
    const view = res.body as CaseRecord;
    expect(view.request).toMatchObject({
      state: 'DEEMED_ACCEPTED',
      lastDayToRefuse: isoPlus(-5),
      lateRefusalOn: null,
    });
    // Shown, and nothing else: the case is still open, has no outcome, and no policy was issued.
    expect(view.open).toBe(true);
    expect(view.outcome).toBeNull();
    expect(view.newPolicy).toBeNull();
    expect(
      await rawPrisma.policy.count({
        where: { opportunityId: renewal.opportunityId! },
      }),
    ).toBe(0);

    // A refusal that came after the last day does not undo it: it is shown beside it.
    const lateRefusal = await request29(renewal.id, {
      answer: 'REFUSED',
      answeredOn: isoPlus(-2),
    }).expect(200);
    expect((lateRefusal.body as CaseRecord).request).toMatchObject({
      state: 'DEEMED_ACCEPTED',
      lateRefusalOn: isoPlus(-2),
    });
  });

  it('the other side of fifteen days: still waiting; and a refusal inside them is a refusal', async () => {
    const policy = await policyIn({ endsIn: 41 });
    await sweep(a);
    const renewal = await opened(policy.id);
    const waiting = await request29(renewal.id, {
      requestedOn: isoPlus(-10),
      reachedInsurerOn: isoPlus(-5),
    }).expect(200);
    expect((waiting.body as CaseRecord).request).toMatchObject({
      state: 'AWAITING_INSURER',
      lastDayToRefuse: isoPlus(10),
    });
    const refusedInTime = await request29(renewal.id, {
      answer: 'REFUSED',
      answeredOn: isoPlus(-1),
    }).expect(200);
    expect((refusedInTime.body as CaseRecord).request.state).toBe('REFUSED');
  });

  it('a request made inside the last thirty days is late; «unless agreed otherwise» is the office’s to say; compulsory motor is not derived; a contract from before the law is not judged', async () => {
    const near = await policyIn({ endsIn: 20 });
    const agreed = await policyIn({ endsIn: 42 });
    const compulsory = await policyIn({ lineId: lineCompulsory, endsIn: 42 });
    const old = await policyIn({ endsIn: 42, inception: '2026-03-01' });
    await sweep(a);

    const lateRequest = await request29((await opened(near.id)).id, {
      requestedOn: isoPlus(0),
    }).expect(200);
    expect((lateRequest.body as CaseRecord).request.state).toBe('REQUEST_LATE');

    const otherwise = await request29((await opened(agreed.id)).id, {
      requestedOn: isoPlus(-20),
      reachedInsurerOn: isoPlus(-20),
      agreedOtherwise: true,
    }).expect(200);
    expect((otherwise.body as CaseRecord).request.state).toBe(
      'AGREED_OTHERWISE',
    );

    expect((await opened(compulsory.id)).request.state).toBe(
      'NOT_DERIVED_COMPULSORY',
    );
    expect((await opened(old.id)).request).toMatchObject({
      state: 'BEFORE_THE_LAW',
      lawAppliesFrom: '2026-08-04',
    });
  });

  it('recorded in its order and by its code: out of order is refused by name, a day ahead is refused, a recorder of notices is refused', async () => {
    const policy = await policyIn({ endsIn: 43 });
    await sweep(a);
    const renewal = await opened(policy.id);
    for (const body of [
      { reachedInsurerOn: isoPlus(-3) },
      { requestedOn: isoPlus(-3), reachedInsurerOn: isoPlus(-4) },
      {
        requestedOn: isoPlus(-3),
        reachedInsurerOn: isoPlus(-3),
        answer: 'ACCEPTED',
      },
    ]) {
      const res = await request29(renewal.id, body);
      expect([res.status, codeOf(res)], JSON.stringify(body)).toEqual([
        422,
        'RENEWAL_REQUEST_OUT_OF_ORDER',
      ]);
    }
    const ahead = await request29(renewal.id, { requestedOn: isoPlus(1) });
    expect([ahead.status, codeOf(ahead)]).toEqual([
      422,
      'RENEWAL_DATE_IN_FUTURE',
    ]);
    const refused = await request29(
      renewal.id,
      { requestedOn: isoPlus(-1) },
      aNotice,
    );
    expect([refused.status, codeOf(refused)]).toEqual([
      403,
      'PERMISSION_IS_NOT_HELD',
    ]);
    expect((await opened(policy.id)).request.state).toBe('NO_REQUEST');
  });
});

describe('item 7 — what changed: the terms in force on the last day beside the offered ones', () => {
  const LIMIT = 'حدّ المسؤولية';

  async function withSchedules(endsIn: number) {
    const policy = await policyIn({ endsIn, premium: '1000.000' });
    // At issue the limit was 100,000; an endorsement raised it to 150,000 half way.
    await rawPrisma.policySchedule.create({
      data: {
        organizationId: OFFICE_A,
        policyId: policy.id,
        effectiveFrom: day('2026-09-01'),
        effectiveTo: day('2026-11-01'),
        limits: { [LIMIT]: '100000.000' },
        sumsInsured: {},
        namedPerils: ['حريق', 'سرقة'],
        extensions: [],
      },
    });
    await rawPrisma.policySchedule.create({
      data: {
        organizationId: OFFICE_A,
        policyId: policy.id,
        effectiveFrom: day('2026-11-01'),
        limits: { [LIMIT]: '150000.000' },
        sumsInsured: {},
        namedPerils: ['حريق', 'سرقة'],
        extensions: [],
      },
    });
    return policy;
  }

  it('worse terms are found against the terms AFTER the endorsement, mark the case, and ask for new quotations with the reason', async () => {
    const policy = await withSchedules(50);
    await sweep(a);
    const renewal = await opened(policy.id);
    expect(renewal.requiresRemarketing).toBe(false);

    const res = await send(
      'post',
      `/renewal-cases/${renewal.id}/insurer-notices`,
      a,
      {
        receivedOn: isoPlus(0),
        wishesToRenew: true,
        premium: '1300.000',
        limits: { [LIMIT]: '120000.000' },
        namedPerils: ['حريق'],
        exclusions: TYPED_EXCLUSIONS,
      },
    ).expect(201);
    const view = res.body as CaseRecord;
    const row = (kind: string, word: string | null = null) =>
      view.terms.find((t) => t.kind === kind && t.word === word);

    expect(view.termsAsOf).toBe(isoPlus(50));
    expect(row('PREMIUM')).toMatchObject({
      old: '1000.000',
      offered: '1300.000',
      change: 'WORSE',
    });
    // 150,000 — the endorsed limit — not the 100,000 of the day of issue.
    expect(row('LIMIT', LIMIT)).toMatchObject({
      old: '150000.000',
      offered: '120000.000',
      change: 'WORSE',
    });
    expect(row('PERIL', 'سرقة')).toMatchObject({ change: 'WORSE' });
    expect(row('PERIL', 'حريق')).toMatchObject({ change: 'SAME' });
    expect(view.worseKinds).toEqual(
      expect.arrayContaining(['PREMIUM', 'LIMIT', 'PERIL']),
    );
    expect(view.insurerTermsWorsened).toBe(true);
    expect(view.requiresRemarketing).toBe(true);
    expect(view.remarketingReasons).toEqual(['TERMS_WORSENED']);
    expect(view.minInsurers).toBe(3);

    // Renewed all the same, with fewer than three insurers asked: the reason is asked for.
    await issueOnRenewal(renewal);
    const silent = await send(
      'post',
      `/renewal-cases/${renewal.id}/outcome`,
      a,
      {
        outcome: 'RENEWED',
      },
    );
    expect([silent.status, codeOf(silent)]).toEqual([
      422,
      'RENEWAL_NEEDS_REASON_FOR_NO_NEW_QUOTATIONS',
    ]);
    const said = must(
      await send('post', `/renewal-cases/${renewal.id}/outcome`, a, {
        outcome: 'RENEWED',
        notRemarketedReason: TYPED_NOTE,
      }),
      201,
    );
    expect(said.body as CaseRecord).toMatchObject({
      outcome: 'RENEWED_SAME_INSURER',
      status: 'RENEWED',
      notRemarketedReason: TYPED_NOTE,
    });
  });

  it('the plant: the same notice with terms that are no worse marks nothing and asks for nothing', async () => {
    const policy = await withSchedules(51);
    await sweep(a);
    const renewal = await opened(policy.id);
    const res = await send(
      'post',
      `/renewal-cases/${renewal.id}/insurer-notices`,
      a,
      {
        receivedOn: isoPlus(0),
        wishesToRenew: true,
        premium: '950.000',
        limits: { [LIMIT]: '150000.000' },
        namedPerils: ['حريق', 'سرقة'],
      },
    ).expect(201);
    const view = res.body as CaseRecord;
    expect(view.terms.find((t) => t.kind === 'PREMIUM')).toMatchObject({
      change: 'BETTER',
    });
    expect(view.insurerTermsWorsened).toBe(false);
    expect(view.requiresRemarketing).toBe(false);

    await issueOnRenewal(renewal);
    must(
      await send('post', `/renewal-cases/${renewal.id}/outcome`, a, {
        outcome: 'RENEWED',
      }),
      201,
    );
  });

  it('a changed risk asks for new quotations too, and says which reason', async () => {
    const policy = await policyIn({ endsIn: 52 });
    await sweep(a);
    const renewal = await opened(policy.id);
    const res = await send('patch', `/renewal-cases/${renewal.id}/flags`, a, {
      riskChangedSinceLastRenewal: true,
    }).expect(200);
    expect(res.body as CaseView).toMatchObject({
      requiresRemarketing: true,
      remarketingReasons: ['RISK_CHANGED'],
    });
  });

  it('consecutive years are counted only through recorded renewals with the same insurer — another insurer breaks the chain', async () => {
    /** Three contract years tied by two recorded renewals; the last one is in its window. */
    async function chainOf(insurers: [string, string, string]) {
      const customerId = await customerIn(OFFICE_A, a.userId);
      const years: { id: string }[] = [];
      const spans: [string, number][] = [
        ['2024-02-10', -690],
        ['2025-02-10', -325],
        ['2026-09-10', 40],
      ];
      for (let i = 0; i < 3; i += 1) {
        const policy = await policyIn({
          customerId,
          insurerId: insurers[i],
          inception: spans[i][0],
          endsIn: spans[i][1],
        });
        years.push(policy);
      }
      // Each year's inception is the day after the one before it ended, so no gap in cover.
      for (let i = 0; i < 2; i += 1) {
        const ended = await rawPrisma.policy.findUniqueOrThrow({
          where: { id: years[i].id },
          select: { expiryDate: true },
        });
        await rawPrisma.policy.update({
          where: { id: years[i + 1].id },
          data: {
            inceptionDate: new Date(ended.expiryDate!.getTime() + DAY_MS),
          },
        });
        await rawPrisma.policy.update({
          where: { id: years[i].id },
          data: { status: 'EXPIRED' },
        });
        await rawPrisma.renewalCase.create({
          data: {
            organizationId: OFFICE_A,
            policyId: years[i].id,
            status: 'RENEWED',
            outcome:
              insurers[i] === insurers[i + 1]
                ? 'RENEWED_SAME_INSURER'
                : 'RENEWED_OTHER_INSURER',
            // The last one is recorded now, so this year's rate counts it whatever day this runs.
            outcomeAt: i === 1 ? new Date() : ended.expiryDate!,
            outcomeByUserId: a.userId,
            renewedPolicyId: years[i + 1].id,
          },
        });
      }
      await sweep(a);
      return record((await opened(years[2].id)).id);
    }

    const unbroken = await chainOf([insurerA, insurerA, insurerA]);
    expect(unbroken.chain).toMatchObject({
      consecutiveYears: 3,
      stoppedBy: 'NO_RECORD_BEFORE',
    });
    const broken = await chainOf([insurerA, insurerA2, insurerA]);
    expect(broken.chain).toMatchObject({
      consecutiveYears: 1,
      stoppedBy: 'ANOTHER_INSURER',
    });
  });
});

describe('item 8 — outcomes: renewed with the same insurer, with another, lost with its reason, not wanted', () => {
  const outcome = (id: string, body: object, as: Actor = a) =>
    send('post', `/renewal-cases/${id}/outcome`, as, body);

  it('lost needs its reason, «other» needs its words; a lost renewal closes its opportunity and reaches the retention screen', async () => {
    const policy = await policyIn({ endsIn: 33 });
    await sweep(a);
    const renewal = await opened(policy.id);

    const bare = await outcome(renewal.id, { outcome: 'LOST' });
    expect([bare.status, codeOf(bare)]).toEqual([
      422,
      'RENEWAL_LOST_NEEDS_A_REASON',
    ]);
    const other = await outcome(renewal.id, {
      outcome: 'LOST',
      reason: 'OTHER',
    });
    expect([other.status, codeOf(other)]).toEqual([
      422,
      'RENEWAL_LOST_OTHER_NEEDS_A_NOTE',
    ]);
    const refused = await outcome(
      renewal.id,
      { outcome: 'LOST', reason: 'PRICE' },
      aNotice,
    );
    expect([refused.status, codeOf(refused)]).toEqual([
      403,
      'PERMISSION_IS_NOT_HELD',
    ]);
    expect((await opened(policy.id)).open).toBe(true);

    const lost = await outcome(renewal.id, {
      outcome: 'LOST',
      reason: 'PRICE',
      note: TYPED_NOTE,
    }).expect(201);
    expect(lost.body as CaseRecord).toMatchObject({
      status: 'LAPSED',
      open: false,
      outcome: 'LOST',
      outcomeReason: 'PRICE',
      nextStep: 'NONE',
    });
    expect(
      await rawPrisma.retentionCase.count({
        where: {
          organizationId: OFFICE_A,
          customerId: policy.customerId,
          reason: 'lapse_risk',
        },
      }),
    ).toBe(1);
    const opportunity = await rawPrisma.opportunity.findUniqueOrThrow({
      where: { id: renewal.opportunityId! },
      select: { status: true },
    });
    expect(opportunity.status).toBe('CLOSED_LOST');

    // Recorded once.
    const again = await outcome(renewal.id, { outcome: 'NOT_WANTED' });
    expect([again.status, codeOf(again)]).toEqual([
      409,
      'RENEWAL_OUTCOME_ALREADY_RECORDED',
    ]);
  });

  it('not wanted ends it with no reason asked and opens no retention case', async () => {
    const policy = await policyIn({ endsIn: 34 });
    await sweep(a);
    const renewal = await opened(policy.id);
    const res = await outcome(renewal.id, { outcome: 'NOT_WANTED' }).expect(
      201,
    );
    expect(res.body as CaseRecord).toMatchObject({
      status: 'CANCELLED',
      outcome: 'NOT_WANTED',
      outcomeReason: null,
    });
    expect(
      await rawPrisma.retentionCase.count({
        where: { organizationId: OFFICE_A, customerId: policy.customerId },
      }),
    ).toBe(0);
  });

  it('renewed is said only where the new policy exists, and the insurer of that policy decides «the same» or «another»', async () => {
    const same = await policyIn({ endsIn: 35 });
    const moved = await policyIn({ endsIn: 36 });
    await sweep(a);
    const sameCase = await opened(same.id);
    const movedCase = await opened(moved.id);

    const none = await outcome(sameCase.id, { outcome: 'RENEWED' });
    expect([none.status, codeOf(none)]).toEqual([
      422,
      'RENEWAL_HAS_NO_NEW_POLICY',
    ]);
    // A renewal does not end by a bare change of state either: only by its outcome.
    const bare = await send(
      'post',
      `/renewal-cases/${sameCase.id}/transition`,
      a,
      {
        toStatus: 'RENEWED',
      },
    );
    expect([bare.status, codeOf(bare)]).toEqual([
      422,
      'RENEWAL_ENDS_BY_ITS_OUTCOME',
    ]);

    const newSame = await issueOnRenewal(sameCase);
    const newMoved = await issueOnRenewal(movedCase, { insurerId: insurerA2 });
    expect((await opened(same.id)).nextStep).toBe('RECORD_OUTCOME');

    const first = must(await outcome(sameCase.id, { outcome: 'RENEWED' }), 201);
    expect(first.body as CaseRecord).toMatchObject({
      status: 'RENEWED',
      outcome: 'RENEWED_SAME_INSURER',
      renewedPolicy: { id: newSame.id },
    });
    // The other is left to the nightly sweep: it settles what asks nothing more of a person.
    const swept = await sweep(a);
    expect(swept.settled).toBeGreaterThanOrEqual(1);
    expect(await record(movedCase.id)).toMatchObject({
      status: 'RENEWED',
      outcome: 'RENEWED_OTHER_INSURER',
      renewedPolicy: { id: newMoved.id },
    });
  });
});

describe('item 8 again — the licence is asked before a renewal is said to be made', () => {
  it('an office with no licence in force is refused by name, the case stays open, and the nightly sweep leaves it to a person', async () => {
    const policy = await policyIn({ office: OFFICE_B, endsIn: 10 });
    await sweep(b);
    const renewal = await opened(policy.id, b);
    await policyIn({
      office: OFFICE_B,
      customerId: renewal.customerId,
      opportunityId: renewal.opportunityId!,
      endsIn: 400,
      inception: isoPlus(0),
    });
    const res = await send('post', `/renewal-cases/${renewal.id}/outcome`, b, {
      outcome: 'RENEWED',
    });
    expect([res.status, codeOf(res)]).toEqual([422, 'LICENCE_NOT_IN_FORCE']);

    const swept = await sweep(b);
    expect(swept.settled).toBe(0);
    expect(await opened(policy.id, b)).toMatchObject({
      open: true,
      outcome: null,
      nextStep: 'RECORD_OUTCOME',
    });
  });
});

describe('item 9 — a policy held through another broker is a date to work towards: read, never edited, in no figure', () => {
  it('it stands beside the work list with its days, and nothing of this module writes to it or counts it', async () => {
    const customerId = await customerIn(OFFICE_A, a.userId);
    const held = await rawPrisma.policyHeldThroughAnotherBroker.create({
      data: {
        organizationId: OFFICE_A,
        customerId,
        insurerId: insurerA,
        insuranceLineId: lineFire,
        policyNumber: `${FIXTURE}-HELD`,
        endsOn: dayPlus(25),
        recordedByUserId: a.userId,
      },
    });
    const figures = async () => ({
      line: (await rate(a, 'line')).whole,
      insurer: (await rate(a, 'insurer')).whole,
      sales: (
        (await get('/dashboards/sales', a).expect(200)).body as {
          premiumWritten: object;
        }
      ).premiumWritten,
      policies: await rawPrisma.policy.count({
        where: { organizationId: OFFICE_A },
      }),
      cases: await rawPrisma.renewalCase.count({
        where: { organizationId: OFFICE_A },
      }),
    });
    const before = await figures();

    const page = await work(a);
    expect(page.heldElsewhere.find((h) => h.id === held.id)).toMatchObject({
      customerId,
      endsOn: isoPlus(25),
      daysToEnd: 25,
    });
    await sweep(a);

    expect(await figures()).toEqual(before);
    expect(
      await rawPrisma.policyHeldThroughAnotherBroker.findUniqueOrThrow({
        where: { id: held.id },
      }),
    ).toEqual(held);
    // It is no renewal case: no route of this module opens or changes it by its id.
    await get(`/renewal-cases/${held.id}`, a).expect(404);
    await send('post', `/renewal-cases/${held.id}/outcome`, a, {
      outcome: 'NOT_WANTED',
    }).expect(404);
    // And it is not shown once a filter narrows the list to this office's own cases.
    expect((await work(a, `?insurerId=${insurerA}`)).heldElsewhere).toEqual([]);
  });
});

describe('item 10 — the work list, nearest first on the working calendar, and the renewal rate that opens its cases', () => {
  it('nearest end first, each row with its days, its working days, its next step and the customer’s number; pages are counted from zero', async () => {
    const page = await work(a, '?pageSize=200');
    expect(page.page).toBe(0);
    expect(page.total).toBe(page.counts.open);
    expect(page.items.length).toBe(page.total);
    expect(page.items.length).toBeGreaterThan(5);

    const ends = page.items.map((row) => row.expiryDate!);
    expect(ends).toEqual([...ends].sort());
    for (const row of page.items) {
      expect(row.open).toBe(true);
      expect(row.customerNumber).toBeGreaterThan(0);
      expect(row.nextStep).not.toBe('NONE');
      expect(row.workingDaysToEnd).not.toBeNull();
      // A week has rest days: working days never exceed the days themselves.
      if (row.daysToEnd! > 0) {
        expect(row.workingDaysToEnd!).toBeLessThanOrEqual(row.daysToEnd!);
      }
    }
    const far = page.items.find((row) => row.daysToEnd! >= 14);
    expect(far!.workingDaysToEnd!).toBeLessThan(far!.daysToEnd!);

    const first = await work(a, '?pageSize=2&page=0');
    const second = await work(a, '?pageSize=2&page=1');
    expect(first.items.map((r) => r.id)).toEqual(
      page.items.slice(0, 2).map((r) => r.id),
    );
    expect(second.items.map((r) => r.id)).toEqual(
      page.items.slice(2, 4).map((r) => r.id),
    );
  });

  it('policies with no end date have no renewal clock: the list says how many there are', async () => {
    const before = (await work(a)).policiesWithoutEndDate;
    const endless = await policyIn({ endsIn: null });
    await sweep(a);
    expect((await work(a)).policiesWithoutEndDate).toBe(before + 1);
    expect(await caseOf(endless.id, a)).toBeNull();
  });

  it('the rate is renewed over what ended with an outcome, per line, insurer and employee — and every figure opens exactly the cases it counts', async () => {
    const year = TODAY.getUTCFullYear();
    // What the database holds, counted here by another road than the service's.
    const endedThisYear = {
      organizationId: OFFICE_A,
      status: { in: ['RENEWED', 'LAPSED', 'CANCELLED'] },
      outcomeAt: {
        gte: new Date(Date.UTC(year, 0, 1) - 3 * 3_600_000),
        lt: new Date(Date.UTC(year + 1, 0, 1) - 3 * 3_600_000),
      },
    } satisfies Prisma.RenewalCaseWhereInput;
    const stored = await rawPrisma.renewalCase.groupBy({
      by: ['outcome'],
      where: endedThisYear,
      _count: true,
    });
    const of = (outcome: string) =>
      stored.find((row) => row.outcome === outcome)?._count ?? 0;
    const expected = {
      renewedSameInsurer: of('RENEWED_SAME_INSURER'),
      renewedOtherInsurer: of('RENEWED_OTHER_INSURER'),
      lost: of('LOST'),
      notWanted: of('NOT_WANTED'),
      endedWithNoOutcome: 0,
    };
    // Items 7 and 8 above left at least these behind, so no figure below is a count of nothing.
    expect(expected.renewedSameInsurer).toBeGreaterThanOrEqual(3);
    expect(expected.renewedOtherInsurer).toBeGreaterThanOrEqual(1);
    expect(expected.lost).toBeGreaterThanOrEqual(1);
    expect(expected.notWanted).toBe(1);
    const renewed = expected.renewedSameInsurer + expected.renewedOtherInsurer;
    const ratePercent = Math.round(
      (100 * renewed) / (renewed + expected.lost + expected.notWanted),
    );
    expect(ratePercent).toBeGreaterThan(0);
    expect(ratePercent).toBeLessThan(100);

    for (const by of ['line', 'insurer', 'employee']) {
      const answer = await rate(a, by);
      expect(answer.year).toBe(year);
      expect(answer.whole.counts).toEqual(expected);
      expect(answer.whole.ratePercent).toBe(ratePercent);
      const summed = answer.groups.reduce(
        (sum, group) =>
          sum + Object.values(group.counts).reduce((x, y) => x + y, 0),
        0,
      );
      expect(summed).toBe(Object.values(expected).reduce((x, y) => x + y, 0));
    }

    const byInsurer = await rate(a, 'insurer');
    for (const group of byInsurer.groups) {
      for (const [count, outcome] of [
        [group.counts.renewedSameInsurer, 'RENEWED_SAME_INSURER'],
        [group.counts.lost, 'LOST'],
      ] as const) {
        const cases = await work(
          a,
          `?view=ended&year=${year}&insurerId=${group.key}&outcome=${outcome}`,
        );
        expect(cases.total, `${group.key} ${outcome}`).toBe(count);
        expect(cases.items.every((row) => row.outcome === outcome)).toBe(true);
      }
    }
    // By employee: the customer's responsible employee — and «nobody» for the years planted
    // without one, which is said and never guessed.
    const byEmployee = await rate(a, 'employee');
    // Early in a year the planted ones ended in the year before, and nobody is missing.
    const whose = await rawPrisma.renewalCase.findMany({
      where: endedThisYear,
      select: { responsibleUserId: true },
    });
    const keys = new Set(whose.map((c) => c.responsibleUserId ?? 'NONE'));
    expect(keys.has(a.userId)).toBe(true);
    expect(byEmployee.groups.map((g) => g.key).sort()).toEqual(
      [...keys].sort(),
    );
    const mine = await work(
      a,
      `?view=ended&year=${year}&responsibleUserId=${a.userId}`,
    );
    const mineCounted = byEmployee.groups.find((g) => g.key === a.userId)!;
    expect(mine.total).toBe(
      Object.values(mineCounted.counts).reduce((x, y) => x + y, 0),
    );
  });

  it('the rate has its own code: a reader of renewals without it is refused', async () => {
    const res = await get('/renewal-cases/rate?by=line', aNotice);
    expect([res.status, codeOf(res)]).toEqual([403, 'PERMISSION_IS_NOT_HELD']);
    const nobody = await get('/renewal-cases/work', aNobody);
    expect([nobody.status, codeOf(nobody)]).toEqual([
      403,
      'PERMISSION_IS_NOT_HELD',
    ]);
  });
});

describe('what modules 7 and 11 changed under this one', () => {
  it('a blocked customer never appears: the sweep opens nothing for him, and an open case of his leaves the list', async () => {
    const mine = await policyIn({ endsIn: 37 });
    await sweep(a);
    const renewal = await opened(mine.id);
    expect(
      (await work(a, '?pageSize=200')).items.some((r) => r.id === renewal.id),
    ).toBe(true);

    const blockedBefore = await policyIn({ endsIn: 38 });
    await rawPrisma.customer.updateMany({
      where: { id: { in: [mine.customerId, blockedBefore.customerId] } },
      data: { blockedOn: new Date('2026-07-01') },
    });
    const swept = await sweep(a);
    expect(swept.failed).toBe(0);
    expect(
      await rawPrisma.renewalCase.count({
        where: { policyId: blockedBefore.id },
      }),
    ).toBe(0);
    expect(
      (await work(a, '?pageSize=200')).items.some((r) => r.id === renewal.id),
    ).toBe(false);
    // Asked for by name, his record is refused as blocked — it is not served as if it were open.
    const named = await get(`/renewal-cases/${renewal.id}`, a);
    expect([named.status, codeOf(named)]).toEqual([409, 'RECORD_IS_BLOCKED']);
    const violations = (await get('/insurer-violations', a).expect(200))
      .body as {
      fromRenewals: { policyId: string }[];
    };
    expect(violations.fromRenewals.some((r) => r.policyId === mine.id)).toBe(
      false,
    );
  });

  it('a customer with an open renewal is not a former one; once it is lost, his relationship ended the day his policy did', async () => {
    // Ended yesterday, still being renewed.
    const policy = await policyIn({ endsIn: -1 });
    await sweep(a);
    const renewal = await opened(policy.id);
    const relationship = async () =>
      (
        await rawPrisma.$queryRaw<{ state: string; endedOn: Date | null }[]>`
          SELECT "state", "endedOn" FROM "customer_relationship"(${OFFICE_A})
           WHERE "customerId" = ${policy.customerId}`
      )[0];

    expect(await relationship()).toMatchObject({
      state: 'IN_USE',
      endedOn: null,
    });
    await send('post', `/renewal-cases/${renewal.id}/outcome`, a, {
      outcome: 'LOST',
      reason: 'CUSTOMER_UNREACHABLE',
    }).expect(201);
    const ended = await relationship();
    expect(ended.state).toBe('ENDED');
    expect(iso(ended.endedOn!)).toBe(isoPlus(-1));
  });

  it('an office reads only its own renewals', async () => {
    const mine = (await work(a, '?pageSize=1')).items[0];
    await get(`/renewal-cases/${mine.id}`, b).expect(404);
    const theirs = await work(b, '?pageSize=200');
    expect(
      theirs.items.every((row) => row.customerLegalName.includes(FIXTURE)),
    ).toBe(true);
    expect(theirs.items.some((row) => row.id === mine.id)).toBe(false);
  });

  it('no audit row of this module carries a name or a typed text — ids, codes, numbers and dates only', async () => {
    const rows = await rawPrisma.auditLogEntry.findMany({
      where: {
        organizationId: OFFICE_A,
        entityType: {
          in: [
            'RenewalCase',
            'RenewalInsurerNotice',
            'PolicyEndNotice',
            'RenewalWindowLine',
            'RetentionCase',
          ],
        },
      },
      select: { entityType: true, beforeValue: true, afterValue: true },
    });
    const kinds = new Set(rows.map((r) => r.entityType));
    expect([...kinds].sort()).toEqual([
      'PolicyEndNotice',
      'RenewalCase',
      'RenewalInsurerNotice',
      'RenewalWindowLine',
      'RetentionCase',
    ]);
    const text = JSON.stringify(rows);
    // Every customer, note and exclusion of this file carries the fixture's own mark.
    expect(text).not.toContain(FIXTURE);
    expect(text).not.toContain('مكتوبة باليد');
  });
});

describe('what an independent review found, each with its test', () => {
  const outcome = (id: string, body: object, as: Actor = a) =>
    send('post', `/renewal-cases/${id}/outcome`, as, body);

  it('a policy PLACED on the renewal opportunity is not an issued one: the sweep settles nothing and «renewed» is refused, until it is issued — and a cancelled or discarded one never counts', async () => {
    const placed = await policyIn({ endsIn: 41 });
    const cancelled = await policyIn({ endsIn: 42 });
    const discarded = await policyIn({ endsIn: 43 });
    await sweep(a);
    const placedCase = await opened(placed.id);
    const cancelledCase = await opened(cancelled.id);
    const discardedCase = await opened(discarded.id);
    const newPlaced = await issueOnRenewal(placedCase, {
      status: 'PLACEMENT_CONFIRMED',
    });
    await issueOnRenewal(cancelledCase, { status: 'CANCELLED' });
    await issueOnRenewal(discardedCase, { discarded: true });

    await sweep(a);
    for (const one of [placedCase, cancelledCase, discardedCase]) {
      expect(await record(one.id)).toMatchObject({
        open: true,
        outcome: null,
        newPolicy: null,
      });
      const said = await outcome(one.id, { outcome: 'RENEWED' });
      expect([said.status, codeOf(said)]).toEqual([
        422,
        'RENEWAL_HAS_NO_NEW_POLICY',
      ]);
    }

    // The other side: the insurer issues it, and the night's sweep settles it.
    await rawPrisma.policy.update({
      where: { id: newPlaced.id },
      data: { status: 'ISSUED' },
    });
    expect((await sweep(a)).settled).toBeGreaterThanOrEqual(1);
    expect(await record(placedCase.id)).toMatchObject({
      status: 'RENEWED',
      outcome: 'RENEWED_SAME_INSURER',
      renewedPolicy: { id: newPlaced.id },
    });
    expect((await record(cancelledCase.id)).open).toBe(true);
    expect((await record(discardedCase.id)).open).toBe(true);
  });

  it('a renewal whose new policy is issued is not recorded as lost or not wanted', async () => {
    const policy = await policyIn({ endsIn: 44 });
    await sweep(a);
    const renewal = await opened(policy.id);
    await issueOnRenewal(renewal);
    for (const body of [
      { outcome: 'LOST', reason: 'PRICE' },
      { outcome: 'NOT_WANTED' },
    ]) {
      const said = await outcome(renewal.id, body);
      expect([said.status, codeOf(said)]).toEqual([
        422,
        'RENEWAL_HAS_A_NEW_POLICY',
      ]);
    }
    expect(
      await rawPrisma.retentionCase.count({
        where: { customerId: renewal.customerId },
      }),
    ).toBe(0);
    must(await outcome(renewal.id, { outcome: 'RENEWED' }), 201);
  });

  it('an outcome written without its last move is finished by the night’s sweep, and by whoever tries again — never left open', async () => {
    const bySweep = await policyIn({ endsIn: 45 });
    const byPerson = await policyIn({ endsIn: 46 });
    await sweep(a);
    const first = await opened(bySweep.id);
    const second = await opened(byPerson.id);
    // What a process that died between the two writes leaves behind.
    await rawPrisma.renewalCase.updateMany({
      where: { id: { in: [first.id, second.id] } },
      data: {
        outcome: 'LOST',
        outcomeReason: 'PRICE',
        outcomeAt: new Date(),
        outcomeByUserId: a.userId,
      },
    });
    expect((await record(first.id)).open).toBe(true);

    const again = await outcome(second.id, { outcome: 'NOT_WANTED' });
    expect([again.status, codeOf(again)]).toEqual([
      409,
      'RENEWAL_OUTCOME_ALREADY_RECORDED',
    ]);
    // Finished as what was WRITTEN, not as what the second person asked for.
    expect(await record(second.id)).toMatchObject({
      status: 'LAPSED',
      outcome: 'LOST',
      open: false,
    });

    await sweep(a);
    expect(await record(first.id)).toMatchObject({
      status: 'LAPSED',
      outcome: 'LOST',
      open: false,
    });
    // And what follows a lost renewal followed: its retention case, its opportunity closed.
    expect(
      await rawPrisma.retentionCase.count({
        where: { customerId: first.customerId },
      }),
    ).toBe(1);
    expect(
      (
        await rawPrisma.opportunity.findUniqueOrThrow({
          where: { id: first.opportunityId! },
          select: { status: true },
        })
      ).status,
    ).toBe('CLOSED_LOST');
  });

  it('of two notices, the day is the FIRST that arrived and the terms are the LAST: revised terms do not make an insurer late, in the case or in what module 12 is offered', async () => {
    const policy = await policyIn({ endsIn: 40 });
    await sweep(a);
    const renewal = await opened(policy.id);
    // Ends in forty days: the last day was five days ago. The first came ten days ago — on time.
    must(
      await send('post', `/renewal-cases/${renewal.id}/insurer-notices`, a, {
        receivedOn: isoPlus(-10),
        wishesToRenew: true,
        premium: '1000.000',
      }),
      201,
    );
    // The revised terms came yesterday, after the last day — and are typed BEFORE an older letter
    // somebody found in a drawer, so the order of typing says nothing.
    must(
      await send('post', `/renewal-cases/${renewal.id}/insurer-notices`, a, {
        receivedOn: isoPlus(-1),
        wishesToRenew: true,
        premium: '1300.000',
      }),
      201,
    );
    must(
      await send('post', `/renewal-cases/${renewal.id}/insurer-notices`, a, {
        receivedOn: isoPlus(-8),
        wishesToRenew: true,
        premium: '1100.000',
      }),
      201,
    );
    const now = await record(renewal.id);
    expect(now.insurerNotice).toMatchObject({
      state: 'ON_TIME',
      receivedOn: isoPlus(-10),
      daysLate: null,
    });
    const premium = now.terms.find((row) => row.kind === 'PREMIUM');
    expect(premium?.offered).toBe('1300.000');
    const offered = (await get('/insurer-violations', a).expect(200)).body as {
      fromRenewals: { policyId: string }[];
    };
    expect(offered.fromRenewals.some((r) => r.policyId === policy.id)).toBe(
      false,
    );

    // The other side of the boundary: the only notice came after the last day — late, and offered.
    const latePolicy = await policyIn({ endsIn: 40 });
    await sweep(a);
    const lateCase = await opened(latePolicy.id);
    must(
      await send('post', `/renewal-cases/${lateCase.id}/insurer-notices`, a, {
        receivedOn: isoPlus(-1),
        wishesToRenew: true,
      }),
      201,
    );
    expect((await record(lateCase.id)).insurerNotice.state).toBe('LATE');
  });

  it('a year’s rate does not move when a lost customer’s file is blocked: he is counted, and said as not listed', async () => {
    const policy = await policyIn({ endsIn: 47 });
    await sweep(a);
    const renewal = await opened(policy.id);
    must(await outcome(renewal.id, { outcome: 'LOST', reason: 'PRICE' }), 201);
    const before = await rate(a, 'insurer');
    expect(before.whole.counts.lost).toBeGreaterThanOrEqual(1);

    await rawPrisma.customer.update({
      where: { id: renewal.customerId },
      data: { blockedOn: new Date('2026-07-01') },
    });
    const after = await rate(a, 'insurer');
    expect(after.whole.counts).toEqual(before.whole.counts);
    expect(after.whole.ratePercent).toBe(before.whole.ratePercent);
    expect(after.whole.notListed).toBe(before.whole.notListed + 1);
    // The list the figure opens does not show him, which is what «not listed» says.
    const listed = await work(
      a,
      `?view=ended&outcome=LOST&year=${TODAY.getUTCFullYear()}&pageSize=200`,
    );
    expect(listed.items.some((row) => row.id === renewal.id)).toBe(false);
    // Every customer of this file is called «… عميل N»; the figure names none of them.
    expect(JSON.stringify(after)).not.toContain(`${FIXTURE} عميل`);
  });

  it('the terms a notice carries are names and amounts: a number as an amount, a long run of digits in a name or a peril, and a day that is on no calendar are refused by name', async () => {
    const policy = await policyIn({ endsIn: 48 });
    await sweep(a);
    const renewal = await opened(policy.id);
    const notice = (body: object) =>
      send('post', `/renewal-cases/${renewal.id}/insurer-notices`, a, {
        receivedOn: isoPlus(0),
        wishesToRenew: true,
        premium: '1000.000',
        ...body,
      });
    for (const body of [
      { limits: { 'لكل حادث': 250000.1 } },
      { limits: { 'السائق 0791234567890': '250000.000' } },
      { sumsInsured: { المباني: '12,000' } },
      { namedPerils: ['حريق 0791234567890'] },
      { extensions: ['x'.repeat(201)] },
    ]) {
      const said = await notice(body);
      expect([said.status, codeOf(said)]).toEqual([
        422,
        'RENEWAL_NOTICE_TERMS_NOT_READABLE',
      ]);
    }
    must(await notice({ receivedOn: '2026-02-31' }), 400);
    expect(
      await rawPrisma.renewalInsurerNotice.count({
        where: { renewalCaseId: renewal.id },
      }),
    ).toBe(0);
    // The plant: the same notice with readable terms is taken.
    must(
      await notice({
        limits: { 'لكل حادث': '250000.000' },
        sumsInsured: { المباني: '900000.000' },
        namedPerils: ['حريق'],
      }),
      201,
    );
  });

  it('an office whose window was written TODAY has its window today: a durations row written this morning is in force this afternoon, not tomorrow', async () => {
    const office = OFFICE_TODAY;
    await standUpOffice(office, `${FIXTURE} today`);
    const actor = await userIn(
      app,
      office,
      await roleWith(office, 'M18_ALL', ALL_CODES),
      'm18-today',
    );
    // As registration writes them: `effectiveFrom` is this moment (the column's own default).
    await rawPrisma.slaPolicy.createMany({
      data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
        void escalations;
        return {
          ...row,
          organizationId: office,
          createdByUserId: actor.userId,
        };
      }),
    });
    const settings = (await get('/renewal-settings', actor).expect(200))
      .body as {
      officeWideDays: number | null;
    };
    expect(settings.officeWideDays).toBe(90);
    // A policy that ends inside it, through this office's own insurer.
    const insurer = await insurerIn(office, `${FIXTURE} insurer today`, null);
    const policy = await policyIn({
      office,
      owner: actor,
      insurerId: insurer,
      endsIn: 60,
    });
    expect((await sweep(actor)).opened).toBe(1);
    expect(await caseOf(policy.id, actor)).not.toBeNull();
  });

  it('two people ending one renewal at once: one ending is recorded, the other is told, and nothing is opened twice', async () => {
    const policy = await policyIn({ endsIn: 45 });
    await sweep(a);
    const renewal = await opened(policy.id);
    const [lost, notWanted] = await Promise.all([
      outcome(renewal.id, { outcome: 'LOST', reason: 'PRICE' }),
      outcome(renewal.id, { outcome: 'NOT_WANTED' }),
    ]);
    const statuses = [lost.status, notWanted.status].sort();
    expect(statuses[0]).toBe(201);
    expect(statuses[1]).toBeGreaterThanOrEqual(400);
    expect(statuses[1]).toBeLessThan(500);
    expect((await record(renewal.id)).outcome).toBe(
      lost.status === 201 ? 'LOST' : 'NOT_WANTED',
    );
    expect(
      await rawPrisma.retentionCase.count({
        where: { customerId: renewal.customerId },
      }),
    ).toBe(lost.status === 201 ? 1 : 0);
  });

  it('two people recording one renewal request at once: both days stand, or the second is told that it changed meanwhile — a day is never lost in silence', async () => {
    const policy = await policyIn({ endsIn: 46 });
    await sweep(a);
    const renewal = await opened(policy.id);
    const write = (body: object) =>
      send('patch', `/renewal-cases/${renewal.id}/renewal-request`, a, body);
    must(await write({ requestedOn: isoPlus(-5) }), 200);
    const [reached, moved] = await Promise.all([
      write({ reachedInsurerOn: isoPlus(-4) }),
      write({ requestedOn: isoPlus(-6) }),
    ]);
    for (const said of [reached, moved])
      if (said.status !== 200)
        expect([said.status, codeOf(said)]).toEqual([
          409,
          'RENEWAL_REQUEST_CHANGED_MEANWHILE',
        ]);
    expect(
      [reached, moved].filter((said) => said.status === 200).length,
    ).toBeGreaterThanOrEqual(1);
    expect((await record(renewal.id)).request).toMatchObject({
      reachedInsurerOn: reached.status === 200 ? isoPlus(-4) : null,
      requestedOn: moved.status === 200 ? isoPlus(-6) : isoPlus(-5),
    });
  });

  it('two first saves of one line’s window at once leave one row and no error', async () => {
    const save = () =>
      send('put', `/renewal-settings/lines/${lineMedical}`, a, {
        daysBeforeEnd: 75,
      });
    const answers = await Promise.all([save(), save(), save()]);
    expect(answers.map((r) => r.status).filter((s) => s >= 400)).toEqual([]);
    expect(
      await rawPrisma.renewalWindowLine.count({
        where: { organizationId: OFFICE_A, insuranceLineId: lineMedical },
      }),
    ).toBe(1);
  });
});
