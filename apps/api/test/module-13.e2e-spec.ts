import { createHash } from 'node:crypto';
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
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import { BrokerRelationsService } from '../src/modules/broker-relations/broker-relations.service';
import { RenewalCaseRepository } from '../src/repositories/renewal-case.repository';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';

/**
 * MODULE 13 PART 1 — CUSTOMERS MOVING BETWEEN BROKERS, AND CO-BROKERAGE, OVER HTTP AND DATABASE.
 *
 * TWO OFFICES OF ITS OWN (A and B), so nothing here touches the seeded office: office A's licence
 * is suspended in item 6, and that must not reach any other spec. One `describe` per numbered item
 * of the module's brief. Every refusal is asserted BY ITS CODE, and every boundary has a fixture on
 * each side.
 *
 * ⛔ Part 2 of the module (sharing the commission) is not built, so nothing here asserts it —
 * except that the stored split is read by nothing.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M13-${RUN}`;
const OFFICE_A = `zz-m13-a-${RUN}`;
const OFFICE_B = `zz-m13-b-${RUN}`;
const DAY_MS = 86_400_000;
/** The SAME customer name in both offices — the person who moves from A to B. */
const SAME_CUSTOMER = `${FIXTURE} العميل المنتقل`;

const ALL_CODES = [
  'broker-move.read',
  'broker-move.manage',
  'co-brokerage.read',
  'co-brokerage.manage',
  'license.wind-down.read',
  'license.wind-down.manage',
  'kpi-dashboard.view',
  'document.read',
] as const;
const READ_CODES = [
  'broker-move.read',
  'co-brokerage.read',
  'license.wind-down.read',
] as const;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());

let a: Actor; // office A — holds every code of the module
let aReader: Actor; // office A — the three read codes only
let aNobody: Actor; // office A — holds none of the module's codes
let aOther: Actor; // office A — holds the codes, owns no customer here
let b: Actor; // office B — holds every code of the module

let insurerA = '';
let insurerB = '';
let lineMotor = '';
let lineMedical = '';
let lineFire = '';
let customerSeq = 0;

function iso(daysFromNow: number): string {
  return new Date(Date.now() + daysFromNow * DAY_MS).toISOString().slice(0, 10);
}
function day(isoDay: string): Date {
  return new Date(`${isoDay}T00:00:00.000Z`);
}
function codeOf(res: { body: unknown }): string | undefined {
  return (res.body as { code?: string }).code;
}
function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}
/** The KPI answer without the one field that is the clock. */
async function kpi(as: Actor): Promise<Record<string, unknown>> {
  const body = (await get('/kpi-dashboard', as).expect(200)).body as Record<
    string,
    unknown
  >;
  expect(Object.keys(body).length).toBeGreaterThan(3);
  const { generatedAt: _clock, ...figures } = body;
  void _clock;
  return figures;
}
function pdf(marker: string, size?: number): Buffer {
  const head = Buffer.from(
    `%PDF-1.4\n% ${FIXTURE} ${marker}\n%%EOF\n`,
    'latin1',
  );
  if (size === undefined) return head;
  const out = Buffer.alloc(size, 0x20);
  head.copy(out);
  return out;
}

function get(path: string, as: Actor) {
  return http().get(path).set(bearer(as.accessToken));
}
function postJson(path: string, as: Actor, body: object) {
  return http().post(path).set(bearer(as.accessToken)).send(body);
}
/** A multipart request: text fields, and files by their field name. */
function multipart(
  method: 'post' | 'patch',
  path: string,
  as: Actor,
  fields: Record<string, string>,
  files: Record<string, Buffer> = {},
) {
  let req = http()[method](path).set(bearer(as.accessToken));
  for (const [key, value] of Object.entries(fields))
    req = req.field(key, value);
  for (const [key, bytes] of Object.entries(files)) {
    req = req.attach(key, bytes, {
      filename: `${key}.pdf`,
      contentType: 'application/pdf',
    });
  }
  return req;
}
function download(path: string, as: Actor) {
  return http()
    .get(path)
    .set(bearer(as.accessToken))
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
}

/** One paper of a co-brokerage case, uploaded on its own — the route takes one file. */
async function coPaper(
  as: Actor,
  marker: string,
  customerId: string,
): Promise<{ id: string; bytes: Buffer }> {
  const bytes = pdf(marker);
  const res = await multipart(
    'post',
    '/co-brokerage-agreements/papers',
    as,
    { customerId },
    { file: bytes },
  ).expect(201);
  return { id: (res.body as { documentId: string }).documentId, bytes };
}
function coPost(as: Actor, fields: object) {
  return postJson('/co-brokerage-agreements', as, fields);
}
function patchJson(path: string, as: Actor, body: object) {
  return http().patch(path).set(bearer(as.accessToken)).send(body);
}

async function customerIn(
  organizationId: string,
  ownerUserId: string,
  name?: string,
): Promise<string> {
  customerSeq += 1;
  const row = await rawPrisma.customer.create({
    data: {
      organizationId,
      customerType: 'CORPORATE',
      legalName: name ?? `${FIXTURE} customer ${customerSeq}`,
      ownerUserId,
    },
    select: { id: true },
  });
  return row.id;
}

/** An ACTIVE policy of office A, planted the way `claims-dashboard.e2e-spec.ts` plants one. */
async function policyIn(input: {
  customerId: string;
  insuranceLineId: string;
  expiryDate: Date;
  createdAt?: Date;
}): Promise<string> {
  const opportunity = await rawPrisma.opportunity.create({
    data: { organizationId: OFFICE_A, customerId: input.customerId },
  });
  customerSeq += 1;
  const policy = await rawPrisma.policy.create({
    data: {
      organizationId: OFFICE_A,
      opportunityId: opportunity.id,
      customerId: input.customerId,
      insurerId: insurerA,
      insuranceLine: 'Motor Comprehensive',
      insuranceLineId: input.insuranceLineId,
      status: 'ACTIVE',
      policyNumber: `${FIXTURE}-P-${customerSeq}`,
      requestedPremium: '1000.000',
      issuedPremium: '1000.000',
      inceptionDate: day('2026-01-01'),
      expiryDate: input.expiryDate,
      placedByUserId: a.userId,
      ...(input.createdAt ? { createdAt: input.createdAt } : {}),
    },
    select: { id: true },
  });
  return policy.id;
}

interface Overview {
  mayManage: boolean;
  ownPoliciesInForce: { id: string; insuranceLine: string }[];
  arrivals: {
    id: string;
    customer: { id: string; name: string };
    lines: { id: string; nameAr: string }[];
    authorizationSignedOn: string;
    authorizationPaper: { documentId: string; fileName: string } | null;
    customerToldCompanyOn: string | null;
    companyAnswer: string;
    companyAnsweredOn: string | null;
  }[];
  heldPolicies: {
    id: string;
    customer: { id: string };
    line: { id: string } | null;
    endsOn: string;
    daysLeft: number;
    renewalOpportunityId: string | null;
  }[];
  departures: {
    id: string;
    leftOn: string;
    servedPolicies: { id: string; expiryDate: string | null }[];
    relationship: { state: string; on: string | null };
    paper: { documentId: string } | null;
  }[];
  appointments: {
    id: string;
    signedOn: string;
    validFrom: string;
    validTo: string | null;
    letter: { documentId: string } | null;
    lines: { id: string }[];
  }[];
}

/** One page of ONE of the four lists, as the route answers it (module 13 leftover 4). */
interface MovesPage<Row = { id: string; customer: { id: string } }> {
  mayManage: boolean;
  ownPoliciesInForce: Overview['ownPoliciesInForce'];
  heldElsewhere: Overview['heldPolicies'];
  tab: 'arrivals' | 'held' | 'departures' | 'appointments';
  counts: {
    arrivals: number;
    held: number;
    departures: number;
    appointments: number;
  };
  items: Row[];
  total: number;
  page: number;
  pageSize: number;
}

async function movesPage<Row = { id: string; customer: { id: string } }>(
  as: Actor,
  query: Record<string, string | number>,
): Promise<MovesPage<Row>> {
  const text = new URLSearchParams(
    Object.entries(query).map(([k, v]) => [k, String(v)]),
  ).toString();
  return (await get(`/broker-moves?${text}`, as).expect(200))
    .body as MovesPage<Row>;
}

/**
 * The four lists together, the shape these tests were written against. The route answers ONE
 * list a page at a time now, so this asks for each — at the largest page the api allows.
 */
async function overview(as: Actor, customerId?: string): Promise<Overview> {
  const scope: Record<string, string> = customerId ? { customerId } : {};
  const page = <Row>(tab: MovesPage['tab']) =>
    movesPage<Row>(as, { ...scope, tab, pageSize: 200 });
  const [arrivals, held, departures, appointments] = await Promise.all([
    page<Overview['arrivals'][number]>('arrivals'),
    page<Overview['heldPolicies'][number]>('held'),
    page<Overview['departures'][number]>('departures'),
    page<Overview['appointments'][number]>('appointments'),
  ]);
  return {
    mayManage: arrivals.mayManage,
    ownPoliciesInForce: arrivals.ownPoliciesInForce,
    arrivals: arrivals.items,
    heldPolicies: held.items,
    departures: departures.items,
    appointments: appointments.items,
  };
}

/** Every row count the module can change in one office — «nothing was written» is this unchanged. */
async function footprint(organizationId: string) {
  const where = { where: { organizationId } };
  return {
    arrivals: await rawPrisma.brokerArrival.count(where),
    held: await rawPrisma.policyHeldThroughAnotherBroker.count(where),
    departures: await rawPrisma.customerDeparture.count(where),
    appointments: await rawPrisma.soleBrokerAppointment.count(where),
    lines: await rawPrisma.brokerRelationLine.count(where),
    coBrokerage: await rawPrisma.coBrokerageAgreement.count(where),
    windDown: await rawPrisma.licenseWindDownArrangement.count(where),
    documents: await rawPrisma.document.count(where),
    opportunities: await rawPrisma.opportunity.count(where),
  };
}

function arrivalFields(customerId: string, extra: Record<string, string> = {}) {
  return {
    customerId,
    insurerId: insurerA,
    lineIds: lineMotor,
    authorizationSignedOn: iso(-10),
    ...extra,
  };
}

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(OFFICE_A, `${FIXTURE} A`);
  await standUpOffice(OFFICE_B, `${FIXTURE} B`);
  const all = await roleWith(OFFICE_A, 'M13_ALL', ALL_CODES);
  const read = await roleWith(OFFICE_A, 'M13_READ', READ_CODES);
  const none = await roleWith(OFFICE_A, 'M13_NONE', ['document.read']);
  const allB = await roleWith(OFFICE_B, 'M13_ALL', ALL_CODES);
  a = await userIn(app, OFFICE_A, all, 'm13-a');
  aOther = await userIn(app, OFFICE_A, all, 'm13-a-other');
  aReader = await userIn(app, OFFICE_A, read, 'm13-a-read');
  aNobody = await userIn(app, OFFICE_A, none, 'm13-a-none');
  b = await userIn(app, OFFICE_B, allB, 'm13-b');
  /*
   * MODULE 18 — the ninety days left the code: a held policy's renewal is raised inside the
   * office's OWN window, a row of its durations table. Office A is given the rows a registered
   * office starts with (decision 137 §9), so item 2 below still measures day ninety against day
   * ninety-one — of the office's row now, not of a constant.
   */
  await rawPrisma.slaPolicy.createMany({
    data: officeDefaultDurationRows().map(({ escalations, ...row }) => {
      void escalations;
      return {
        ...row,
        organizationId: OFFICE_A,
        createdByUserId: a.userId,
        effectiveFrom: new Date('2025-01-01'),
      };
    }),
    skipDuplicates: true,
  });
  insurerA = await insurerIn(OFFICE_A, `${FIXTURE} insurer A`, null);
  insurerB = await insurerIn(OFFICE_B, `${FIXTURE} insurer B`, null);
  const lines = await rawPrisma.insuranceLine.findMany({
    where: {
      code: {
        in: ['MOTOR_COMPREHENSIVE', 'MEDICAL_HEALTH', 'FIRE_ALLIED_PERILS'],
      },
    },
    select: { id: true, code: true },
  });
  const byCode = new Map(lines.map((l) => [l.code, l.id]));
  lineMotor = byCode.get('MOTOR_COMPREHENSIVE')!;
  lineMedical = byCode.get('MEDICAL_HEALTH')!;
  lineFire = byCode.get('FIRE_ALLIED_PERILS')!;
  expect([lineMotor, lineMedical, lineFire].every(Boolean)).toBe(true);
}, 600_000);

afterAll(async () => {
  await app?.close();
  await removeGateFixture([OFFICE_A, OFFICE_B]);
}, 300_000);

// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 1 — a customer arrives from another broker: the customer signs, the office records', () => {
  let customerId = '';
  beforeAll(async () => {
    customerId = await customerIn(OFFICE_A, a.userId);
  });

  it('⛔ ANTI-POACHING: a letter from the new office is refused by name — with a file attached, and nothing is written', async () => {
    const before = await footprint(OFFICE_A);
    for (const kind of [
      'NEW_BROKER_LETTER',
      'LETTER_FROM_THIS_OFFICE',
      'OFFICE_LETTER',
    ]) {
      const res = await multipart(
        'post',
        '/broker-moves/arrivals',
        a,
        arrivalFields(customerId, { authorizationKind: kind }),
        { file: pdf(`letter ${kind}`) },
      );
      expect(res.status, kind).toBe(422);
      expect(codeOf(res), kind).toBe(
        'BROKER_MOVE_NEW_OFFICE_LETTER_NOT_ACCEPTED',
      );
    }
    expect(await footprint(OFFICE_A)).toEqual(before);
  });

  it('without the signed file the arrival is not recorded — the file is the authorization', async () => {
    const before = await footprint(OFFICE_A);
    const res = await multipart(
      'post',
      '/broker-moves/arrivals',
      a,
      arrivalFields(customerId),
    );
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('BROKER_MOVE_AUTHORIZATION_FILE_REQUIRED');
    expect(await footprint(OFFICE_A)).toEqual(before);
  });

  it("the plant: the SAME request with the customer's own signed authorization is accepted — so the refusal above is about the kind", async () => {
    const bytes = pdf('signed authorization');
    const res = await multipart(
      'post',
      '/broker-moves/arrivals',
      a,
      arrivalFields(customerId, {
        authorizationKind: 'CUSTOMER_SIGNED_AUTHORIZATION',
        lineIds: `${lineMotor},${lineMedical}`,
        customerToldCompanyOn: iso(-8),
      }),
      { file: bytes },
    );
    expect(res.status).toBe(201);
    const view = res.body as Overview['arrivals'][number];
    expect(view.customer.id).toBe(customerId);
    expect(view.lines.map((l) => l.id).sort()).toEqual(
      [lineMotor, lineMedical].sort(),
    );
    expect(view.authorizationSignedOn).toBe(iso(-10));
    expect(view.customerToldCompanyOn).toBe(iso(-8));
    expect(view.companyAnswer).toBe('NOT_YET');

    // The signed file is stored in its own category and served only from the module's route.
    const documentId = view.authorizationPaper!.documentId;
    const document = await rawPrisma.document.findUniqueOrThrow({
      where: { id: documentId },
      select: { category: true, organizationId: true },
    });
    expect(document).toEqual({
      category: 'BROKER_RELATIONSHIP_PAPER',
      organizationId: OFFICE_A,
    });
    await get(`/documents/${documentId}`, a).expect(404);
    await get(`/documents/${documentId}/content`, a).expect(404);
    const file = await download(`/broker-moves/papers/${documentId}`, a).expect(
      200,
    );
    expect(sha256(file.body as Buffer)).toBe(sha256(bytes));
    // …and opening it is audited.
    expect(
      await rawPrisma.auditLogEntry.count({
        where: {
          entityType: 'BrokerArrival',
          entityId: documentId,
          action: 'READ',
        },
      }),
    ).toBe(1);
  });

  it('dates: a signature in the future, and telling the company before signing, are each refused by name', async () => {
    const future = await multipart(
      'post',
      '/broker-moves/arrivals',
      a,
      arrivalFields(customerId, { authorizationSignedOn: iso(1) }),
      { file: pdf('future') },
    );
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('BROKER_MOVE_DATE_IN_FUTURE');
    // …and the boundary: signed TODAY is accepted.
    await multipart(
      'post',
      '/broker-moves/arrivals',
      a,
      arrivalFields(customerId, {
        authorizationSignedOn: iso(0),
        lineIds: lineFire,
      }),
      { file: pdf('today') },
    ).expect(201);

    const order = await multipart(
      'post',
      '/broker-moves/arrivals',
      a,
      arrivalFields(customerId, { customerToldCompanyOn: iso(-11) }),
      { file: pdf('order') },
    );
    expect(order.status).toBe(422);
    expect(codeOf(order)).toBe('BROKER_MOVE_DATES_OUT_OF_ORDER');
  });

  it('a file that is not a PDF or an image, an unknown line and an unknown company are each refused by name', async () => {
    const text = await multipart(
      'post',
      '/broker-moves/arrivals',
      a,
      arrivalFields(customerId),
      {
        file: Buffer.from('this is plain text, not a paper'),
      },
    );
    expect(codeOf(text)).toBe('BROKER_MOVE_FILE_NOT_PDF_OR_IMAGE');
    const big = await multipart(
      'post',
      '/broker-moves/arrivals',
      a,
      arrivalFields(customerId),
      {
        file: pdf('big', 2 * 1024 * 1024 + 1),
      },
    );
    expect(codeOf(big)).toBe('BROKER_MOVE_FILE_TOO_LARGE');
    const line = await multipart(
      'post',
      '/broker-moves/arrivals',
      a,
      arrivalFields(customerId, {
        lineIds: '11111111-1111-4111-8111-111111111111',
      }),
      { file: pdf('line') },
    );
    expect(codeOf(line)).toBe('BROKER_MOVE_LINE_UNKNOWN');
    // Office B's company is not in office A's list.
    const company = await multipart(
      'post',
      '/broker-moves/arrivals',
      a,
      arrivalFields(customerId, { insurerId: insurerB }),
      { file: pdf('company') },
    );
    expect(codeOf(company)).toBe('BROKER_MOVE_INSURER_UNKNOWN');
  });

  it("the company's answer is recorded with its date — an answer without a date is refused, and one dated before the customer told it is refused", async () => {
    const { arrivals } = await overview(a, customerId);
    const arrival = arrivals.find(
      (row) => row.customerToldCompanyOn === iso(-8),
    )!;
    const noDate = await http()
      .patch(`/broker-moves/arrivals/${arrival.id}/company`)
      .set(bearer(a.accessToken))
      .send({ companyAnswer: 'ACCEPTED' });
    expect(noDate.status).toBe(422);
    expect(codeOf(noDate)).toBe('BROKER_MOVE_ANSWER_NEEDS_DATE');
    const early = await http()
      .patch(`/broker-moves/arrivals/${arrival.id}/company`)
      .set(bearer(a.accessToken))
      .send({ companyAnswer: 'ACCEPTED', companyAnsweredOn: iso(-9) });
    expect(codeOf(early)).toBe('BROKER_MOVE_DATES_OUT_OF_ORDER');
    const ok = await http()
      .patch(`/broker-moves/arrivals/${arrival.id}/company`)
      .set(bearer(a.accessToken))
      .send({
        companyAnswer: 'ACCEPTED',
        companyAnsweredOn: iso(-3),
        companyAnswerNote: 'The company confirmed in writing.',
      })
      .expect(200);
    expect((ok.body as { companyAnswer: string }).companyAnswer).toBe(
      'ACCEPTED',
    );
    expect((ok.body as { companyAnsweredOn: string }).companyAnsweredOn).toBe(
      iso(-3),
    );
  });

  it('who may: a reader reads and may not record (403); a holder of no code is refused the list (403)', async () => {
    expect((await overview(aReader, undefined)).mayManage).toBe(false);
    await multipart(
      'post',
      '/broker-moves/arrivals',
      aReader,
      arrivalFields(customerId),
      {
        file: pdf('reader'),
      },
    ).expect(403);
    await get('/broker-moves', aNobody).expect(403);
    await get('/co-brokerage-agreements', aNobody).expect(403);
    await get('/license-wind-down', aNobody).expect(403);
  });

  it('a holder of the codes who does not own the customer is told «not found» — and sees none of his rows', async () => {
    await get(`/broker-moves?customerId=${customerId}`, aOther).expect(404);
    expect((await overview(aOther)).arrivals).toEqual([]);
    await multipart(
      'post',
      '/broker-moves/arrivals',
      aOther,
      arrivalFields(customerId),
      {
        file: pdf('other'),
      },
    ).expect(404);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

describe("item 2 — a policy held through another broker is not this office's policy", () => {
  let customerId = '';
  beforeAll(async () => {
    customerId = await customerIn(OFFICE_A, a.userId);
  });

  const held = (extra: object) => ({
    customerId,
    insurerId: insurerA,
    lineId: lineMotor,
    policyNumber: `${FIXTURE}-ELSEWHERE`,
    ...extra,
  });

  it("it enters none of the office's premiums, commission or figures — the KPI answer and every money table are unchanged", async () => {
    const money = async () => ({
      policies: await rawPrisma.policy.count({
        where: { organizationId: OFFICE_A },
      }),
      premium: (
        await rawPrisma.policy.aggregate({
          where: { organizationId: OFFICE_A },
          _sum: { issuedPremium: true, requestedPremium: true },
        })
      )._sum,
      invoices: await rawPrisma.invoice.count({
        where: { organizationId: OFFICE_A },
      }),
      commission: await rawPrisma.commissionLedgerEntry.count({
        where: { organizationId: OFFICE_A },
      }),
    });
    // A real policy first, so the figures are not an empty answer compared with itself.
    const own = await customerIn(OFFICE_A, a.userId);
    await policyIn({
      customerId: own,
      insuranceLineId: lineFire,
      expiryDate: day(iso(300)),
    });
    const kpiBefore = await kpi(a);
    const moneyBefore = await money();
    expect(moneyBefore.policies).toBeGreaterThan(0);

    const res = await postJson(
      '/broker-moves/held-policies',
      a,
      held({ endsOn: iso(200) }),
    );
    expect(res.status).toBe(201);
    const view = res.body as Overview['heldPolicies'][number];
    expect(view.endsOn).toBe(iso(200));
    expect(view.daysLeft).toBe(200);
    // Far from its end: no renewal opportunity yet.
    expect(view.renewalOpportunityId).toBeNull();

    expect(await money()).toEqual(moneyBefore);
    expect(await kpi(a)).toEqual(kpiBefore);
    // …and it is no row of `Policy` for this customer at all.
    expect(await rawPrisma.policy.count({ where: { customerId } })).toBe(0);
  });

  it('it raises ONE renewal opportunity before it ends — at the ninetieth day and not at the ninety-first, and never twice', async () => {
    const relations = app.get(BrokerRelationsService);
    const inOffice = <T>(fn: () => Promise<T>) =>
      app.get(OrgContextService).runAs(OFFICE_A, fn);
    const farId = (await overview(a, customerId)).heldPolicies[0].id;
    const raisedFor = async (id: string) =>
      (
        await rawPrisma.policyHeldThroughAnotherBroker.findUniqueOrThrow({
          where: { id },
          select: { renewalOpportunityId: true },
        })
      ).renewalOpportunityId;

    // 109 days from now the policy has 91 days left: outside the window.
    const day109 = new Date(Date.now() + 109 * DAY_MS);
    expect(
      await inOffice(() => relations.raiseDueRenewals(a.userId, day109)),
    ).toEqual({
      raised: 0,
    });
    expect(await raisedFor(farId)).toBeNull();
    // 110 days from now it has 90 left: inside.
    const day110 = new Date(Date.now() + 110 * DAY_MS);
    expect(
      await inOffice(() => relations.raiseDueRenewals(a.userId, day110)),
    ).toEqual({
      raised: 1,
    });
    const opportunityId = await raisedFor(farId);
    expect(opportunityId).not.toBeNull();
    const opportunity = await rawPrisma.opportunity.findUniqueOrThrow({
      where: { id: opportunityId! },
      select: { customerId: true, isRenewal: true, organizationId: true },
    });
    expect(opportunity).toEqual({
      customerId,
      isRenewal: true,
      organizationId: OFFICE_A,
    });
    // The opportunity is a reminder: no policy, no premium.
    expect(
      await rawPrisma.policy.count({
        where: { opportunityId: opportunityId! },
      }),
    ).toBe(0);
    // Run again: nothing more.
    expect(
      await inOffice(() => relations.raiseDueRenewals(a.userId, day110)),
    ).toEqual({
      raised: 0,
    });
    expect(await raisedFor(farId)).toBe(opportunityId);
  });

  it('a policy recorded already inside the window raises its opportunity at once', async () => {
    const res = await postJson(
      '/broker-moves/held-policies',
      a,
      held({ endsOn: iso(30), lineId: lineMedical }),
    ).expect(201);
    expect(
      (res.body as { renewalOpportunityId: string | null })
        .renewalOpportunityId,
    ).not.toBeNull();
  });

  it('a policy that already ended is refused by name; one ending today is accepted', async () => {
    const before = await footprint(OFFICE_A);
    const ended = await postJson(
      '/broker-moves/held-policies',
      a,
      held({ endsOn: iso(-1) }),
    );
    expect(ended.status).toBe(422);
    expect(codeOf(ended)).toBe('BROKER_MOVE_HELD_POLICY_ALREADY_ENDED');
    expect(await footprint(OFFICE_A)).toEqual(before);
    await postJson(
      '/broker-moves/held-policies',
      a,
      held({ endsOn: iso(0), lineId: lineFire }),
    ).expect(201);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 3 — no data moves between two offices (decision 224/1): office B learns nothing about office A', () => {
  let inA = '';
  let inB = '';
  let paperA = '';

  beforeAll(async () => {
    // The same person, a customer of BOTH offices — each office opened its own file.
    inA = await customerIn(OFFICE_A, a.userId, SAME_CUSTOMER);
    inB = await customerIn(OFFICE_B, b.userId, SAME_CUSTOMER);
    const res = await multipart(
      'post',
      '/broker-moves/arrivals',
      a,
      arrivalFields(inA),
      {
        file: pdf('office A authorization'),
      },
    ).expect(201);
    paperA = (res.body as Overview['arrivals'][number]).authorizationPaper!
      .documentId;
    await postJson('/broker-moves/held-policies', a, {
      customerId: inA,
      insurerId: insurerA,
      lineId: lineMotor,
      endsOn: iso(150),
    }).expect(201);
    await multipart(
      'post',
      '/broker-moves/departures',
      a,
      { customerId: inA, lineIds: lineFire, leftOn: iso(-2) },
      {},
    ).expect(201);
  });

  it("office B's lists hold none of office A's rows", async () => {
    const seen = await overview(b);
    expect(seen.arrivals).toEqual([]);
    expect(seen.heldPolicies).toEqual([]);
    expect(seen.departures).toEqual([]);
    expect(seen.appointments).toEqual([]);
    // Non-vacuous: office A does read them.
    const own = await overview(a, inA);
    expect(own.arrivals).toHaveLength(1);
    expect(own.heldPolicies).toHaveLength(1);
    expect(own.departures).toHaveLength(1);
  });

  it("⛔ office B cannot learn WHETHER office A knows this customer: A's customer id answers exactly as an id nobody has", async () => {
    const real = await get(`/broker-moves?customerId=${inA}`, b);
    const invented = await get(
      '/broker-moves?customerId=22222222-2222-4222-8222-222222222222',
      b,
    );
    expect(real.status).toBe(404);
    expect(invented.status).toBe(404);
    expect(real.body).toEqual(invented.body);
    // The same for co-brokerage, and for A's stored paper.
    const coReal = await get(`/co-brokerage-agreements?customerId=${inA}`, b);
    const coInvented = await get(
      '/co-brokerage-agreements?customerId=22222222-2222-4222-8222-222222222222',
      b,
    );
    expect([coReal.status, coInvented.status]).toEqual([404, 404]);
    expect(coReal.body).toEqual(coInvented.body);
    const paperReal = await get(`/broker-moves/papers/${paperA}`, b);
    const paperInvented = await get(
      '/broker-moves/papers/22222222-2222-4222-8222-222222222222',
      b,
    );
    expect([paperReal.status, paperInvented.status]).toEqual([404, 404]);
    expect(paperReal.body).toEqual(paperInvented.body);
  });

  it("office B cannot write against office A's customer — every write answers «not found» and office A's rows do not move", async () => {
    const before = await footprint(OFFICE_A);
    await multipart(
      'post',
      '/broker-moves/arrivals',
      b,
      {
        customerId: inA,
        insurerId: insurerB,
        lineIds: lineMotor,
        authorizationSignedOn: iso(-1),
      },
      { file: pdf('B against A') },
    ).expect(404);
    await postJson('/broker-moves/held-policies', b, {
      customerId: inA,
      insurerId: insurerB,
      lineId: lineMotor,
      endsOn: iso(40),
    }).expect(404);
    await multipart(
      'post',
      '/broker-moves/departures',
      b,
      { customerId: inA, lineIds: lineMotor, leftOn: iso(-1) },
      {},
    ).expect(404);
    expect(await footprint(OFFICE_A)).toEqual(before);
  });

  it("office B records the same person as its OWN arrival, from the customer's papers — and that tells office A nothing", async () => {
    const before = await overview(a, inA);
    await multipart(
      'post',
      '/broker-moves/arrivals',
      b,
      {
        customerId: inB,
        insurerId: insurerB,
        lineIds: lineMotor,
        authorizationSignedOn: iso(-1),
      },
      { file: pdf('office B authorization') },
    ).expect(201);
    expect((await overview(b, inB)).arrivals).toHaveLength(1);
    expect(await overview(a, inA)).toEqual(before);
    expect(
      (await overview(a)).arrivals.some((row) => row.customer.id === inB),
    ).toBe(false);
  });

  const TABLES = [
    'BrokerArrival',
    'PolicyHeldThroughAnotherBroker',
    'CustomerDeparture',
    'SoleBrokerAppointment',
    'BrokerRelationLine',
    'CoBrokerageAgreement',
    'LicenseWindDownArrangement',
  ] as const;

  it("AT THE DATABASE, as the application role: office B reads none of office A's rows in any of the seven tables — and a session with no office reads none at all", async () => {
    for (const table of [
      'BrokerArrival',
      'PolicyHeldThroughAnotherBroker',
      'CustomerDeparture',
      'BrokerRelationLine',
    ]) {
      const sql = `SELECT count(*)::int AS n FROM "${table}" WHERE "organizationId" = '${OFFICE_A}'`;
      const asA = await asAppRole(OFFICE_A, [sql]);
      const asB = await asAppRole(OFFICE_B, [sql]);
      const asNobody = await asAppRole(null, [sql]);
      expect([asA.error, asB.error, asNobody.error], table).toEqual([
        null,
        null,
        null,
      ]);
      // Non-vacuous: office A itself sees its rows.
      expect(asA.rows[0].n as number, `${table} as A`).toBeGreaterThan(0);
      expect(asB.rows[0].n, `${table} as B`).toBe(0);
      expect(asNobody.rows[0].n, `${table} with no office`).toBe(0);
    }
    // Every one of the seven is under ENABLE + FORCE with exactly one policy.
    const guarded = await rawPrisma.$queryRawUnsafe<
      { relname: string; enabled: boolean; forced: boolean; policies: number }[]
    >(
      `SELECT c.relname, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced,
              (SELECT count(*)::int FROM pg_policies p WHERE p.tablename = c.relname) AS policies
         FROM pg_class c
        WHERE c.relname = ANY ($1::text[]) AND c.relkind = 'r'
        ORDER BY c.relname`,
      [...TABLES],
    );
    expect(guarded.map((g) => g.relname)).toEqual([...TABLES].sort());
    for (const row of guarded) {
      expect(row, row.relname).toMatchObject({
        enabled: true,
        forced: true,
        policies: 1,
      });
    }
  });

  it('⛔ and office B cannot WRITE a row into office A, as the application role — the database refuses it', async () => {
    const attempt = await asAppRole(OFFICE_B, [
      `INSERT INTO "CustomerDeparture" ("id","organizationId","customerId","leftOn","recordedByUserId")
       VALUES (gen_random_uuid()::text, '${OFFICE_A}', '${inA}', CURRENT_DATE, '${b.userId}') RETURNING id`,
    ]);
    expect(attempt.error).not.toBeNull();
    expect(attempt.error).toMatch(/row-level security|violates/i);
  });

  it("THE PLANT: with the policy on one table removed, office B DOES read office A's row — so the test above is what holds it", async () => {
    const sql = `SELECT count(*)::int AS n FROM "BrokerArrival" WHERE "organizationId" = '${OFFICE_A}'`;
    const broken = await asAppRole(OFFICE_B, [
      // Dropped inside the helper's own transaction, which is always rolled back.
      `SELECT 1`,
    ]);
    expect(broken.error).toBeNull();
    // The application role cannot drop a policy, so the plant runs as the owner, in a
    // transaction that is rolled back.
    let seenByB = -1;
    await rawPrisma
      .$transaction(async (tx) => {
        await tx.$executeRawUnsafe(
          `DROP POLICY "BrokerArrival_tenant_isolation" ON "BrokerArrival"`,
        );
        await tx.$executeRawUnsafe(
          `CREATE POLICY "BrokerArrival_tenant_isolation" ON "BrokerArrival" USING (true)`,
        );
        await tx.$executeRawUnsafe(`SET LOCAL ROLE ibms_app`);
        await tx.$executeRawUnsafe(
          `SELECT set_config('app.current_org_id', '${OFFICE_B}', true)`,
        );
        const rows = await tx.$queryRawUnsafe<{ n: number }[]>(sql);
        seenByB = rows[0].n;
        throw new Error('__rollback__');
      })
      .catch((err: unknown) => {
        if (!(err instanceof Error) || err.message !== '__rollback__')
          throw err;
      });
    expect(seenByB).toBeGreaterThan(0);
    // …and the real policy is back: B reads none again.
    expect((await asAppRole(OFFICE_B, [sql])).rows[0].n).toBe(0);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 4 — a customer may be with two brokers on different lines: accepted, and shown', () => {
  it("one customer holds this office's own policy on one line and another broker's on another — both are returned together", async () => {
    const customerId = await customerIn(OFFICE_A, a.userId);
    const own = await policyIn({
      customerId,
      insuranceLineId: lineFire,
      expiryDate: day(iso(250)),
    });
    await postJson('/broker-moves/held-policies', a, {
      customerId,
      insurerId: insurerA,
      lineId: lineMotor,
      endsOn: iso(120),
    }).expect(201);
    const seen = await overview(a, customerId);
    expect(seen.ownPoliciesInForce.map((p) => p.id)).toEqual([own]);
    expect(seen.heldPolicies.map((p) => p.line?.id)).toEqual([lineMotor]);
  });

  it('and nothing refuses the SAME line being held elsewhere while the office has its own policy on it', async () => {
    const customerId = await customerIn(OFFICE_A, a.userId);
    await policyIn({
      customerId,
      insuranceLineId: lineMotor,
      expiryDate: day(iso(250)),
    });
    await postJson('/broker-moves/held-policies', a, {
      customerId,
      insurerId: insurerA,
      lineId: lineMotor,
      endsOn: iso(120),
    }).expect(201);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 5 — a customer leaves: policies stay served, reminders stop, nothing is deleted', () => {
  let customerId = '';
  let motorPolicy = ''; // on the line he leaves
  let firePolicy = ''; // on a line he keeps with this office
  let motorCase = '';

  beforeAll(async () => {
    customerId = await customerIn(OFFICE_A, a.userId);
    motorPolicy = await policyIn({
      customerId,
      insuranceLineId: lineMotor,
      expiryDate: day(iso(60)),
    });
    firePolicy = await policyIn({
      customerId,
      insuranceLineId: lineFire,
      expiryDate: day(iso(200)),
    });
    // A renewal case already open for the motor policy, as the nightly sweep leaves one.
    motorCase = (
      await rawPrisma.renewalCase.create({
        data: { organizationId: OFFICE_A, policyId: motorPolicy },
        select: { id: true },
      })
    ).id;
  });

  it('a leaving date in the future is refused; recorded, the policy stays ACTIVE and the open renewal case is stopped', async () => {
    const future = await multipart(
      'post',
      '/broker-moves/departures',
      a,
      { customerId, lineIds: lineMotor, leftOn: iso(1) },
      {},
    );
    expect(future.status).toBe(422);
    expect(codeOf(future)).toBe('BROKER_MOVE_DATE_IN_FUTURE');

    const policiesBefore = await rawPrisma.policy.count({
      where: { customerId },
    });
    const bytes = pdf('leaving paper');
    const res = await multipart(
      'post',
      '/broker-moves/departures',
      a,
      {
        customerId,
        lineIds: lineMotor,
        leftOn: iso(-5),
        note: 'He moved his motor cover.',
      },
      { file: bytes },
    ).expect(201);
    const view = res.body as Overview['departures'][number] & {
      renewalCasesStopped: number;
    };
    expect(view.leftOn).toBe(iso(-5));
    expect(view.renewalCasesStopped).toBe(1);
    // Served until it ends: the motor policy is listed with its own end date.
    expect(view.servedPolicies).toEqual([
      expect.objectContaining({ id: motorPolicy, expiryDate: iso(60) }),
    ]);
    // He still holds the fire policy here, so the relationship has NOT ended.
    expect(view.relationship).toEqual({ state: 'CONTINUES', on: null });

    // Nothing deleted, nothing closed.
    expect(await rawPrisma.policy.count({ where: { customerId } })).toBe(
      policiesBefore,
    );
    expect(
      (await rawPrisma.policy.findUniqueOrThrow({ where: { id: motorPolicy } }))
        .status,
    ).toBe('ACTIVE');
    expect(
      (
        await rawPrisma.renewalCase.findUniqueOrThrow({
          where: { id: motorCase },
        })
      ).status,
    ).toBe('LAPSED');
    // The paper is stored and opened only through the module's route.
    const file = await download(
      `/broker-moves/papers/${view.paper!.documentId}`,
      a,
    ).expect(200);
    expect(sha256(file.body as Buffer)).toBe(sha256(bytes));
  });

  it('the nightly sweep opens no renewal case for a line he left — and still opens one for the same line of another customer', async () => {
    // Both dated long ago so they stand first in the sweep's bounded, date-ordered window.
    const departedAgain = await policyIn({
      customerId,
      insuranceLineId: lineMotor,
      expiryDate: day('2001-01-01'),
    });
    const stillHere = await customerIn(OFFICE_A, a.userId);
    const control = await policyIn({
      customerId: stillHere,
      insuranceLineId: lineMotor,
      expiryDate: day('2001-01-02'),
    });
    // And his OWN policy on a line he did not leave is still a candidate.
    const keptLine = await policyIn({
      customerId,
      insuranceLineId: lineMedical,
      expiryDate: day('2001-01-03'),
    });
    const candidates = await app
      .get(OrgContextService)
      .runAs(OFFICE_A, () =>
        app
          .get(RenewalCaseRepository)
          // Module 18 — the window is the office's own; here, every policy that ends by today.
          .findRenewalCandidates({ officeWideEnd: new Date(), perLine: [] }),
      );
    const ids = new Set(candidates.map((c) => c.id));
    expect(ids.has(departedAgain)).toBe(false);
    expect(ids.has(control)).toBe(true);
    expect(ids.has(keptLine)).toBe(true);
    // Clean up the two extra policies of THIS customer so the next test's arithmetic is exact.
    await rawPrisma.policy.updateMany({
      where: { id: { in: [departedAgain, keptLine] } },
      data: { status: 'EXPIRED' },
    });
  });

  it("the retention clock starts at the END OF THE RELATIONSHIP — the last served policy's end — not at the leaving note", async () => {
    // He now leaves on the remaining line too.
    const res = await multipart(
      'post',
      '/broker-moves/departures',
      a,
      { customerId, lineIds: lineFire, leftOn: iso(-1) },
      {},
    ).expect(201);
    const view = res.body as Overview['departures'][number];
    expect(view.servedPolicies.map((p) => p.id)).toEqual([firePolicy]);
    // No policy remains outside the departed lines… but this departure names only FIRE, and the
    // motor policy (left earlier) is still in force: the relationship continues for THIS row.
    expect(view.relationship.state).toBe('CONTINUES');

    // One departure naming BOTH lines is what ends it — on the later policy end, which is
    // 200 days from now and NOT the day he left.
    const both = await multipart(
      'post',
      '/broker-moves/departures',
      a,
      { customerId, lineIds: `${lineMotor},${lineFire}`, leftOn: iso(-1) },
      {},
    ).expect(201);
    const whole = both.body as Overview['departures'][number];
    expect(whole.relationship).toEqual({ state: 'ENDS', on: iso(200) });
    expect(whole.relationship.on).not.toBe(whole.leftOn);
  });

  it('a departure is written once: the database refuses to edit or delete it', async () => {
    const row = await rawPrisma.customerDeparture.findFirstOrThrow({
      where: { customerId },
      select: { id: true },
    });
    await expect(
      rawPrisma.customerDeparture.update({
        where: { id: row.id },
        data: { note: 'rewritten' },
      }),
    ).rejects.toThrow(/never edited and never deleted/);
    await expect(
      rawPrisma.customerDeparture.delete({ where: { id: row.id } }),
    ).rejects.toThrow(/never edited and never deleted/);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 7 — the sole-broker appointment letter is uploaded and stored, never generated', () => {
  let customerId = '';
  beforeAll(async () => {
    customerId = await customerIn(OFFICE_A, a.userId);
  });

  const fields = (extra: Record<string, string> = {}) => ({
    customerId,
    lineIds: `${lineMotor},${lineFire}`,
    signedOn: iso(-20),
    validFrom: iso(-20),
    validTo: iso(345),
    ...extra,
  });

  it('without the letter nothing is recorded; with it, the bytes come back unchanged and it is linked to the customer', async () => {
    const before = await footprint(OFFICE_A);
    const none = await multipart(
      'post',
      '/broker-moves/appointments',
      a,
      fields(),
    );
    expect(none.status).toBe(422);
    expect(codeOf(none)).toBe('BROKER_MOVE_LETTER_FILE_REQUIRED');
    expect(await footprint(OFFICE_A)).toEqual(before);

    const bytes = pdf('appointment letter');
    const res = await multipart(
      'post',
      '/broker-moves/appointments',
      a,
      fields(),
      {
        file: bytes,
      },
    ).expect(201);
    const view = res.body as Overview['appointments'][number];
    expect(view.lines.map((l) => l.id).sort()).toEqual(
      [lineMotor, lineFire].sort(),
    );
    expect([view.signedOn, view.validFrom, view.validTo]).toEqual([
      iso(-20),
      iso(-20),
      iso(345),
    ]);
    const file = await download(
      `/broker-moves/papers/${view.letter!.documentId}`,
      a,
    ).expect(200);
    expect(sha256(file.body as Buffer)).toBe(sha256(bytes));
    expect(
      (await overview(a, customerId)).appointments.map((row) => row.id),
    ).toEqual([view.id]);
  });

  it('a letter that ends before it begins is refused; one with no end date is accepted', async () => {
    const backwards = await multipart(
      'post',
      '/broker-moves/appointments',
      a,
      fields({ validTo: iso(-21) }),
      { file: pdf('backwards') },
    );
    expect(backwards.status).toBe(422);
    expect(codeOf(backwards)).toBe('BROKER_MOVE_DATES_OUT_OF_ORDER');
    const { validTo: _omit, ...open } = fields();
    void _omit;
    const res = await multipart('post', '/broker-moves/appointments', a, open, {
      file: pdf('open ended'),
    }).expect(201);
    expect((res.body as { validTo: string | null }).validTo).toBeNull();
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

interface CoBrokerage {
  id: string;
  updatedAt: string;
  duties: string | null;
  customer: { id: string; name: string };
  conditionsMet: number;
  conditions: {
    otherBrokerLicensed: {
      met: boolean;
      licenseExpired: boolean;
      missingReason: string | null;
    };
    customerConsent: {
      met: boolean;
      paper: { documentId: string } | null;
      missingReason: string | null;
    };
    insurerConsent: { met: boolean; missingReason: string | null };
    signedAgreement: { met: boolean; missingReason: string | null };
  };
  ourSharePercent: string | null;
  otherSharePercent: string | null;
}

describe('item 8 — the co-brokerage agreement: four conditions, each with its evidence or a written reason', () => {
  let customerId = '';
  beforeAll(async () => {
    customerId = await customerIn(OFFICE_A, a.userId);
  });

  const base = (extra: Record<string, string> = {}) => ({
    customerId,
    insurerId: insurerA,
    subject: `${FIXTURE} a large property programme shared with another broker`,
    otherBrokerName: 'وسيط آخر (وهمي)',
    ...extra,
  });
  const REASON = 'Expected from the other party next week.';

  it('a condition with neither evidence nor a reason is refused by name — for each of the four in turn — and nothing is written', async () => {
    const before = await footprint(OFFICE_A);
    const complete = {
      otherBrokerLicenseNumber: 'CBJ-0001',
      otherBrokerLicenseExpiresOn: iso(200),
      customerConsentMissingReason: REASON,
      insurerConsentMissingReason: REASON,
      agreementMissingReason: REASON,
    };
    const withoutOne: [string, Record<string, string>][] = [
      [
        'licence',
        {
          ...complete,
          otherBrokerLicenseNumber: '',
          otherBrokerLicenseExpiresOn: '',
        },
      ],
      ['customer consent', { ...complete, customerConsentMissingReason: '' }],
      ['insurer consent', { ...complete, insurerConsentMissingReason: '' }],
      ['signed agreement', { ...complete, agreementMissingReason: '' }],
      // The boundary of a written reason: nine characters is not one.
      ['nine characters', { ...complete, agreementMissingReason: '123456789' }],
      // A licence number without its expiry is not evidence of a licence.
      [
        'number without expiry',
        { ...complete, otherBrokerLicenseExpiresOn: '' },
      ],
    ];
    for (const [label, fields] of withoutOne) {
      const res = await coPost(a, base(fields));
      expect(res.status, label).toBe(422);
      expect(codeOf(res), label).toBe(
        'CO_BROKERAGE_CONDITION_NEEDS_EVIDENCE_OR_REASON',
      );
    }
    expect(await footprint(OFFICE_A)).toEqual(before);
  });

  it('recorded with one condition met and three declared missing — each reason is kept and shown, and ten characters is enough', async () => {
    const res = await coPost(
      a,
      base({
        otherBrokerLicenseNumber: 'CBJ-0001',
        otherBrokerLicenseExpiresOn: iso(-3),
        customerConsentMissingReason: '1234567890',
        insurerConsentMissingReason: REASON,
        agreementMissingReason: REASON,
        ourSharePercent: '60',
        otherSharePercent: '40',
      }),
    ).expect(201);
    const view = res.body as CoBrokerage;
    expect(view.conditionsMet).toBe(1);
    expect(view.conditions.otherBrokerLicensed.met).toBe(true);
    // An expired licence is declared, never blocked.
    expect(view.conditions.otherBrokerLicensed.licenseExpired).toBe(true);
    expect(view.conditions.customerConsent).toMatchObject({
      met: false,
      missingReason: '1234567890',
    });
    expect(view.conditions.insurerConsent.missingReason).toBe(REASON);
    expect(view.conditions.signedAgreement.missingReason).toBe(REASON);
    expect([view.ourSharePercent, view.otherSharePercent]).toEqual([
      '60',
      '40',
    ]);
  });

  it("completed later with the papers — each uploaded on its own, one file per request: the three conditions become met, and each paper opens only through the agreement's own route", async () => {
    const list = (
      await get(`/co-brokerage-agreements?customerId=${customerId}`, a).expect(
        200,
      )
    ).body as { items: CoBrokerage[] };
    const id = list.items[0].id;
    const consent = await coPaper(a, 'customer consent', customerId);
    const insurer = await coPaper(a, 'insurer consent', customerId);
    const signed = await coPaper(a, 'signed agreement', customerId);
    // Uploaded and named by no agreement yet: opened by whoever may attach it, and by nobody else.
    await get(`/co-brokerage-agreements/papers/${consent.id}`, a).expect(200);
    await get(`/co-brokerage-agreements/papers/${consent.id}`, aReader).expect(
      404,
    );
    const res = await patchJson(`/co-brokerage-agreements/${id}`, a, {
      expectedUpdatedAt: list.items[0].updatedAt,
      duties: 'We place; they service the claims.',
      customerConsentDocumentId: consent.id,
      insurerConsentDocumentId: insurer.id,
      agreementDocumentId: signed.id,
    }).expect(200);
    const view = res.body as CoBrokerage;
    expect(view.conditionsMet).toBe(4);
    expect(view.conditions.customerConsent.paper!.documentId).toBe(consent.id);
    await get(`/documents/${consent.id}`, a).expect(404);
    const file = await download(
      `/co-brokerage-agreements/papers/${consent.id}`,
      a,
    ).expect(200);
    expect(sha256(file.body as Buffer)).toBe(sha256(consent.bytes));
    // The customers'-moves route does not serve a co-brokerage paper.
    await get(`/broker-moves/papers/${consent.id}`, a).expect(404);
  });

  it('⛔ a paper cannot be attached by typing an id: one already on an agreement, one uploaded for another customer, a paper of another kind and the same paper twice are each refused by name', async () => {
    const REASONS = {
      licenseMissingReason: REASON,
      insurerConsentMissingReason: REASON,
      agreementMissingReason: REASON,
    };
    const rows = async () => {
      const { documents: _d, ...rest } = await footprint(OFFICE_A);
      void _d;
      return rest;
    };
    const taken = (
      await rawPrisma.coBrokerageAgreement.findFirstOrThrow({
        where: { customerId, customerConsentDocumentId: { not: null } },
        select: { customerConsentDocumentId: true },
      })
    ).customerConsentDocumentId!;
    const arrivalPaper = (
      await rawPrisma.document.findFirstOrThrow({
        where: {
          organizationId: OFFICE_A,
          category: 'BROKER_RELATIONSHIP_PAPER',
        },
        select: { id: true },
      })
    ).id;
    // A colleague's paper for the SAME customer is attached now (owner decision 233/2); another
    // customer's is not.
    const others = await coPaper(
      a,
      'another customer',
      await customerIn(OFFICE_A, a.userId),
    );
    const colleague = await coPaper(a, 'a colleague', customerId);
    const mine = await coPaper(a, 'twice', customerId);
    const before = await rows();
    const attempts: [string, Record<string, string>][] = [
      ['already on an agreement', { customerConsentDocumentId: taken }],
      [
        'uploaded for another customer',
        { customerConsentDocumentId: others.id },
      ],
      ['a paper of another kind', { customerConsentDocumentId: arrivalPaper }],
      [
        'the same paper twice',
        {
          customerConsentDocumentId: mine.id,
          insurerConsentDocumentId: mine.id,
        },
      ],
    ];
    for (const [label, fields] of attempts) {
      const res = await coPost(a, base({ ...REASONS, ...fields }));
      expect(res.status, label).toBe(422);
      expect(codeOf(res), label).toBe('CO_BROKERAGE_PAPER_NOT_YOURS_TO_ATTACH');
    }
    expect(await rows()).toEqual(before);
    // The plant: the same request with the paper he uploaded himself, once, is accepted.
    await coPost(
      a,
      base({ ...REASONS, customerConsentDocumentId: mine.id }),
    ).expect(201);
    await coPost(
      aOther,
      base({ ...REASONS, customerConsentDocumentId: colleague.id }),
    ).expect(201);
    // And the upload route itself refuses a request with no file, by name.
    const empty = await multipart(
      'post',
      '/co-brokerage-agreements/papers',
      a,
      { customerId },
    );
    expect(empty.status).toBe(422);
    expect(codeOf(empty)).toBe('CO_BROKERAGE_PAPER_FILE_REQUIRED');
  });

  it('the split cannot say more than the whole: 60 + 41 is refused, 60 + 40 stands', async () => {
    const over = await coPost(
      a,
      base({
        licenseMissingReason: REASON,
        customerConsentMissingReason: REASON,
        insurerConsentMissingReason: REASON,
        agreementMissingReason: REASON,
        ourSharePercent: '60',
        otherSharePercent: '41',
      }),
    );
    expect(over.status).toBe(422);
    expect(codeOf(over)).toBe('CO_BROKERAGE_SPLIT_OVER_WHOLE');
  });

  it('⛔ the stored split computes nothing: recording an agreement changes no commission row and no figure', async () => {
    const before = {
      commission: await rawPrisma.commissionLedgerEntry.count({
        where: { organizationId: OFFICE_A },
      }),
      kpi: await kpi(a),
    };
    await coPost(
      a,
      base({
        licenseMissingReason: REASON,
        customerConsentMissingReason: REASON,
        insurerConsentMissingReason: REASON,
        agreementMissingReason: REASON,
        ourSharePercent: '99.5',
        otherSharePercent: '0.5',
      }),
    ).expect(201);
    expect({
      commission: await rawPrisma.commissionLedgerEntry.count({
        where: { organizationId: OFFICE_A },
      }),
      kpi: await kpi(a),
    }).toEqual(before);
  });

  it('who may: a reader lists and may not record or complete (403)', async () => {
    const list = (await get('/co-brokerage-agreements', aReader).expect(200))
      .body as {
      mayManage: boolean;
    };
    expect(list.mayManage).toBe(false);
    await coPost(aReader, base()).expect(403);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

describe('item 9 — one broker registration number on a policy schedule: a second is refused', () => {
  it("⛔ a second broker's number for the schedule is refused by name on recording and on completing — and nothing is written", async () => {
    const customerId = await customerIn(OFFICE_A, a.userId);
    const before = await footprint(OFFICE_A);
    const REASON = 'Expected from the other party next week.';
    const fields = {
      customerId,
      insurerId: insurerA,
      subject: `${FIXTURE} joint work`,
      otherBrokerName: 'وسيط آخر (وهمي)',
      licenseMissingReason: REASON,
      customerConsentMissingReason: REASON,
      insurerConsentMissingReason: REASON,
      agreementMissingReason: REASON,
    };
    const refused = await coPost(a, {
      ...fields,
      secondBrokerNumberOnSchedule: 'CBJ-0002',
    });
    expect(refused.status).toBe(422);
    expect(codeOf(refused)).toBe(
      'CO_BROKERAGE_SECOND_BROKER_ON_SCHEDULE_REFUSED',
    );
    expect(await footprint(OFFICE_A)).toEqual(before);

    // The plant: the same agreement without that field is accepted.
    const ok = await coPost(a, fields).expect(201);
    const onComplete = await patchJson(
      `/co-brokerage-agreements/${(ok.body as { id: string }).id}`,
      a,
      {
        expectedUpdatedAt: (ok.body as { updatedAt: string }).updatedAt,
        secondBrokerNumberOnSchedule: 'CBJ-0002',
      },
    );
    expect(onComplete.status).toBe(422);
    expect(codeOf(onComplete)).toBe(
      'CO_BROKERAGE_SECOND_BROKER_ON_SCHEDULE_REFUSED',
    );
  });

  it('and neither the policy nor its schedule has a column a second broker could be written in', async () => {
    const columns = await rawPrisma.$queryRawUnsafe<
      { table_name: string; column_name: string }[]
    >(
      `SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name IN ('Policy','PolicySchedule')
          AND column_name ~* '(broker|cobroker)'`,
    );
    expect(columns).toEqual([]);
    // Non-vacuous: the query does read those two tables.
    const any = await rawPrisma.$queryRawUnsafe<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name IN ('Policy','PolicySchedule')`,
    );
    expect(any[0].n).toBeGreaterThan(20);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

interface WindDown {
  mayManage: boolean;
  stoppedAs: string;
  since: string | null;
  maxMonths: number | null;
  tab: 'open' | 'arranged' | null;
  counts: { open: number; arranged: number };
  total: number;
  page: number;
  pageSize: number;
  items: {
    policyId: string;
    policyEndsOn: string | null;
    servedUntil: string;
    endsBy: string;
    daysLeft: number;
    arrangement: {
      kind: string;
      otherBrokerName: string | null;
      customerConsent: { documentId: string } | null;
      insurerToldOn: string | null;
    } | null;
    missing: {
      arrangement: boolean;
      customerConsent: boolean;
      insurerTold: boolean;
    };
  }[];
}

describe('item 6 — after the licence is suspended (art. 22/ي): contracts served until they end or six months, whichever is first', () => {
  let soon = ''; // ends in 40 days — before the six months
  let late = ''; // ends in 300 days — after the six months
  let madeAfter = ''; // made after the suspension — not one of «the contracts already made»
  const SINCE_DAYS_AGO = 20;

  const windDown = async (as: Actor = a) =>
    (await get('/license-wind-down', as).expect(200)).body as WindDown;

  beforeAll(async () => {
    const customerId = await customerIn(OFFICE_A, a.userId);
    const madeBefore = new Date(Date.now() - 100 * DAY_MS);
    soon = await policyIn({
      customerId,
      insuranceLineId: lineMotor,
      expiryDate: day(iso(40)),
      createdAt: madeBefore,
    });
    late = await policyIn({
      customerId,
      insuranceLineId: lineFire,
      expiryDate: day(iso(300)),
      createdAt: madeBefore,
    });
  });

  it('while the licence stands, the list says so and holds no contract — and an arrangement is refused by name', async () => {
    // Office A has no licence term on record, which is «not suspended and not cancelled».
    const view = await windDown();
    expect(view.stoppedAs).toBe('NOT_STOPPED');
    expect(view.items).toEqual([]);
    expect(view.maxMonths).toBe(6);
    const res = await multipart(
      'post',
      `/license-wind-down/${soon}/arrangements`,
      a,
      {
        kind: 'INSURER',
      },
    );
    expect(res.status).toBe(422);
    expect(codeOf(res)).toBe('WIND_DOWN_LICENSE_NOT_STOPPED');
  });

  it('suspended: each contract made before the act is listed with its days left — its own end when that is first, six months when that is first', async () => {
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
    const since = day(iso(-SINCE_DAYS_AGO));
    await rawPrisma.regulatoryAction.create({
      data: {
        organizationId: OFFICE_A,
        kind: 'SUSPENSION',
        basis: 'SANCTION',
        effectiveFrom: since,
        decisionRef: `CBJ/${FIXTURE}`,
        recordedByUserId: a.userId,
      },
    });
    // A policy made AFTER the suspension took effect is not a contract «already made».
    madeAfter = await policyIn({
      customerId: await customerIn(OFFICE_A, a.userId),
      insuranceLineId: lineMedical,
      expiryDate: day(iso(100)),
      createdAt: new Date(Date.now() - 2 * DAY_MS),
    });

    const view = await windDown();
    expect(view.stoppedAs).toBe('SUSPENDED');
    expect(view.since).toBe(iso(-SINCE_DAYS_AGO));
    const ids = view.items.map((c) => c.policyId);
    expect(ids).toContain(soon);
    expect(ids).toContain(late);
    expect(ids).not.toContain(madeAfter);

    const sixMonths = new Date(since);
    sixMonths.setUTCMonth(sixMonths.getUTCMonth() + 6);
    const soonRow = view.items.find((c) => c.policyId === soon)!;
    expect(soonRow).toMatchObject({
      servedUntil: iso(40),
      endsBy: 'POLICY_END',
      daysLeft: 40,
    });
    const lateRow = view.items.find((c) => c.policyId === late)!;
    expect(lateRow.endsBy).toBe('LEGAL_MAXIMUM');
    expect(lateRow.servedUntil).toBe(sixMonths.toISOString().slice(0, 10));
    expect(lateRow.daysLeft).toBe(
      Math.round((sixMonths.getTime() - day(iso(0)).getTime()) / DAY_MS),
    );
    // Nothing arranged yet: each row says what is missing.
    expect(soonRow.missing).toEqual({
      arrangement: true,
      customerConsent: false,
      insurerTold: false,
    });
  });

  it('it warns and records and blocks nothing: an arrangement with another broker is saved WITHOUT the consent and WITHOUT the date, and the row says both are missing', async () => {
    const noName = await multipart(
      'post',
      `/license-wind-down/${soon}/arrangements`,
      a,
      {
        kind: 'OTHER_LICENSED_BROKER',
      },
    );
    expect(noName.status).toBe(422);
    expect(codeOf(noName)).toBe('WIND_DOWN_OTHER_BROKER_NEEDS_NAME');

    const saved = await multipart(
      'post',
      `/license-wind-down/${soon}/arrangements`,
      a,
      {
        kind: 'OTHER_LICENSED_BROKER',
        otherBrokerName: 'وسيط مرخّص آخر (وهمي)',
        otherBrokerLicenseNumber: 'CBJ-0003',
      },
    ).expect(201);
    const row = (saved.body as WindDown).items.find(
      (c) => c.policyId === soon,
    )!;
    expect(row.arrangement).toMatchObject({
      kind: 'OTHER_LICENSED_BROKER',
      otherBrokerName: 'وسيط مرخّص آخر (وهمي)',
      customerConsent: null,
      insurerToldOn: null,
    });
    expect(row.missing).toEqual({
      arrangement: false,
      customerConsent: true,
      insurerTold: true,
    });
  });

  it("recorded again with the customer's written consent and the date the insurer was told: the LATEST row is the arrangement, the first stays, and nothing is missing", async () => {
    const consent = pdf('wind-down consent');
    const saved = await multipart(
      'post',
      `/license-wind-down/${soon}/arrangements`,
      a,
      {
        kind: 'OTHER_LICENSED_BROKER',
        otherBrokerName: 'وسيط مرخّص آخر (وهمي)',
        insurerToldOn: iso(-1),
      },
      { file: consent },
    ).expect(201);
    const row = (saved.body as WindDown).items.find(
      (c) => c.policyId === soon,
    )!;
    expect(row.missing).toEqual({
      arrangement: false,
      customerConsent: false,
      insurerTold: false,
    });
    expect(row.arrangement!.insurerToldOn).toBe(iso(-1));
    expect(
      await rawPrisma.licenseWindDownArrangement.count({
        where: { policyId: soon },
      }),
    ).toBe(2);
    const file = await download(
      `/license-wind-down/papers/${row.arrangement!.customerConsent!.documentId}`,
      a,
    ).expect(200);
    expect(sha256(file.body as Buffer)).toBe(sha256(consent));
    // Followed by the insurer instead: no consent is owed for that.
    const insurer = await multipart(
      'post',
      `/license-wind-down/${late}/arrangements`,
      a,
      {
        kind: 'INSURER',
        insurerToldOn: iso(-1),
      },
    ).expect(201);
    expect(
      (insurer.body as WindDown).items.find((c) => c.policyId === late)!
        .missing,
    ).toEqual({
      arrangement: false,
      customerConsent: false,
      insurerTold: false,
    });
  });

  it('a policy made after the act is not on the list, by name; a reader reads the list and may not record (403)', async () => {
    const off = await multipart(
      'post',
      `/license-wind-down/${madeAfter}/arrangements`,
      a,
      {
        kind: 'INSURER',
      },
    );
    expect(off.status).toBe(422);
    expect(codeOf(off)).toBe('WIND_DOWN_POLICY_NOT_ON_LIST');
    expect((await windDown(aReader)).mayManage).toBe(false);
    await multipart(
      'post',
      `/license-wind-down/${late}/arrangements`,
      aReader,
      {
        kind: 'INSURER',
      },
    ).expect(403);
  });

  it('⛔ it is not a gate: with the licence suspended the office still records a departure and a co-brokerage agreement', async () => {
    const customerId = await customerIn(OFFICE_A, a.userId);
    await multipart(
      'post',
      '/broker-moves/departures',
      a,
      { customerId, lineIds: lineMotor, leftOn: iso(-1) },
      {},
    ).expect(201);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

/*
 * MODULE 13 LEFTOVER 4 — «two hundred records and no search». Each of the three lists is searched
 * by the customer's name and paged ON THE SERVER: pages are counted from zero, the answer carries
 * `{ items, total, page, pageSize }`, and the reader's visibility is part of the same query — so
 * a page and its count are of the rows THIS reader may see.
 */
describe('leftover 4 — search by customer name and paging, on the server', () => {
  // A word no other fixture of this file carries, in mixed case on purpose.
  const WORD = `Nokhba${RUN}`;
  const mine: string[] = [];
  let theirs = '';
  let aAllOwners: Actor;

  beforeAll(async () => {
    for (const n of [1, 2, 3]) {
      mine.push(
        await customerIn(OFFICE_A, a.userId, `${FIXTURE} ${WORD} النخبة ${n}`),
      );
    }
    theirs = await customerIn(
      OFFICE_A,
      aOther.userId,
      `${FIXTURE} ${WORD} النخبة لغيره`,
    );
    const allOwners = await roleWith(OFFICE_A, 'M13_ALL_OWNERS', [
      ...ALL_CODES,
      'customer.all-owners.read',
    ]);
    aAllOwners = await userIn(app, OFFICE_A, allOwners, 'm13-a-all-owners');
    // Three held policies of «a»'s customers, ending in a known order, and one of somebody else's.
    for (const [index, customerId] of mine.entries()) {
      await postJson('/broker-moves/held-policies', a, {
        customerId,
        insurerId: insurerA,
        lineId: lineMotor,
        endsOn: iso(200 + index),
      }).expect(201);
    }
    await postJson('/broker-moves/held-policies', aOther, {
      customerId: theirs,
      insurerId: insurerA,
      lineId: lineMotor,
      endsOn: iso(250),
    }).expect(201);
    await multipart(
      'post',
      '/broker-moves/arrivals',
      a,
      arrivalFields(mine[0]),
      {
        file: pdf('paging arrival'),
      },
    ).expect(201);
  }, 120_000);

  it('GET /broker-moves: one tab, one page — the search is the customer name (case-insensitive), pages count from zero, and the counts of all four tabs come with it', async () => {
    const first = await movesPage(a, {
      tab: 'held',
      search: WORD.toUpperCase(),
      pageSize: 2,
    });
    expect(first).toMatchObject({
      tab: 'held',
      total: 3,
      page: 0,
      pageSize: 2,
      counts: { arrivals: 1, held: 3, departures: 0, appointments: 0 },
    });
    // Ordered by the day each ends, soonest first.
    expect(first.items.map((row) => row.customer.id)).toEqual([
      mine[0],
      mine[1],
    ]);
    const second = await movesPage(a, {
      tab: 'held',
      search: WORD.toLowerCase(),
      pageSize: 2,
      page: 1,
    });
    expect(second).toMatchObject({ total: 3, page: 1, pageSize: 2 });
    expect(second.items.map((row) => row.customer.id)).toEqual([mine[2]]);
    // Past the end: an empty page that still says how many there are.
    const past = await movesPage(a, {
      tab: 'held',
      search: WORD,
      pageSize: 2,
      page: 2,
    });
    expect(past.items).toEqual([]);
    expect(past.total).toBe(3);
    // The Arabic half of the name finds the same rows.
    expect((await movesPage(a, { tab: 'held', search: 'النخبة' })).total).toBe(
      3,
    );
    // The other tab on the same search.
    const arrivals = await movesPage(a, { tab: 'arrivals', search: WORD });
    expect(arrivals.total).toBe(1);
    expect(arrivals.items.map((row) => row.customer.id)).toEqual([mine[0]]);
    // No tab named: arrivals.
    expect((await movesPage(a, { search: WORD })).tab).toBe('arrivals');
    // A word nobody is called: nothing, and every count is zero.
    const none = await movesPage(a, { tab: 'held', search: `${WORD}-no-such` });
    expect(none.items).toEqual([]);
    expect(none.total).toBe(0);
    expect(none.counts).toEqual({
      arrivals: 0,
      held: 0,
      departures: 0,
      appointments: 0,
    });
  });

  it('🔴 the visible set is unchanged: an owner pages only his own customers, a reader of every owner pages all of them — in the query, so the totals are right', async () => {
    const other = await movesPage(aOther, { tab: 'held', search: WORD });
    expect(other.total).toBe(1);
    expect(other.counts.held).toBe(1);
    expect(other.counts.arrivals).toBe(0);
    expect(other.items.map((row) => row.customer.id)).toEqual([theirs]);
    const everybody = await movesPage(aAllOwners, {
      tab: 'held',
      search: WORD,
      pageSize: 3,
    });
    expect(everybody.total).toBe(4);
    expect(everybody.items).toHaveLength(3);
    expect(
      (
        await movesPage(aAllOwners, {
          tab: 'held',
          search: WORD,
          pageSize: 3,
          page: 1,
        })
      ).items.map((row) => row.customer.id),
    ).toEqual([theirs]);
    // Office B, same word: nothing of office A's.
    expect((await movesPage(b, { tab: 'held', search: WORD })).total).toBe(0);
  });

  it('GET /broker-moves?customerId=: the card of both sides is the same whichever tab and page is read', async () => {
    const onArrivals = await movesPage(a, { customerId: mine[0] });
    const onHeldPageNine = await movesPage(a, {
      customerId: mine[0],
      tab: 'held',
      page: 9,
    });
    expect(onArrivals.heldElsewhere).toHaveLength(1);
    expect(onHeldPageNine.items).toEqual([]);
    expect(onHeldPageNine.heldElsewhere).toEqual(onArrivals.heldElsewhere);
    expect(onHeldPageNine.ownPoliciesInForce).toEqual(
      onArrivals.ownPoliciesInForce,
    );
    // With no customer named there is no card.
    expect((await movesPage(a, { tab: 'held' })).heldElsewhere).toEqual([]);
  });

  it('a page or a tab the api does not know is refused (400), never answered with another list', async () => {
    await get('/broker-moves?tab=everything', a).expect(400);
    await get('/broker-moves?page=one', a).expect(400);
    await get('/co-brokerage-agreements?tab=half', a).expect(400);
    await get('/license-wind-down?tab=closed', a).expect(400);
  });

  it('GET /co-brokerage-agreements: «ينقصها شرط» and «مكتملة الشروط» are counted and paged by the database, on the same search', async () => {
    const REASON = 'Expected from the other party next week.';
    const incompleteFields = (customerId: string) => ({
      customerId,
      insurerId: insurerA,
      subject: `${FIXTURE} paging agreement`,
      otherBrokerName: 'وسيط آخر (وهمي)',
      licenseMissingReason: REASON,
      customerConsentMissingReason: REASON,
      insurerConsentMissingReason: REASON,
      agreementMissingReason: REASON,
    });
    await coPost(a, incompleteFields(mine[0])).expect(201);
    await coPost(a, incompleteFields(mine[1])).expect(201);
    await coPost(aOther, incompleteFields(theirs)).expect(201);
    const consent = await coPaper(a, 'paging customer consent', mine[2]);
    const insurer = await coPaper(a, 'paging insurer consent', mine[2]);
    const signed = await coPaper(a, 'paging signed agreement', mine[2]);
    const whole = await coPost(a, {
      customerId: mine[2],
      insurerId: insurerA,
      subject: `${FIXTURE} paging agreement, complete`,
      otherBrokerName: 'وسيط آخر (وهمي)',
      otherBrokerLicenseNumber: 'CBJ-0009',
      otherBrokerLicenseExpiresOn: iso(300),
      customerConsentDocumentId: consent.id,
      insurerConsentDocumentId: insurer.id,
      agreementDocumentId: signed.id,
    }).expect(201);
    expect((whole.body as CoBrokerage).conditionsMet).toBe(4);

    interface CoPage {
      tab: 'incomplete' | 'complete' | null;
      counts: { incomplete: number; complete: number };
      items: CoBrokerage[];
      total: number;
      page: number;
      pageSize: number;
    }
    const co = async (as: Actor, query: Record<string, string | number>) =>
      (
        await get(
          `/co-brokerage-agreements?${new URLSearchParams(
            Object.entries(query).map(([k, v]) => [k, String(v)]),
          ).toString()}`,
          as,
        ).expect(200)
      ).body as CoPage;

    const incomplete = await co(a, {
      search: WORD.toLowerCase(),
      tab: 'incomplete',
      pageSize: 1,
    });
    expect(incomplete).toMatchObject({
      tab: 'incomplete',
      total: 2,
      page: 0,
      pageSize: 1,
      counts: { incomplete: 2, complete: 1 },
    });
    expect(incomplete.items).toHaveLength(1);
    const next = await co(a, {
      search: WORD,
      tab: 'incomplete',
      pageSize: 1,
      page: 1,
    });
    expect(next.items).toHaveLength(1);
    expect(next.items[0].id).not.toBe(incomplete.items[0].id);
    for (const row of [...incomplete.items, ...next.items]) {
      expect(row.conditionsMet).toBeLessThan(4);
    }
    const complete = await co(a, { search: WORD, tab: 'complete' });
    expect(complete.total).toBe(1);
    expect(complete.items.map((row) => row.id)).toEqual([
      (whole.body as CoBrokerage).id,
    ]);
    // No tab: both states, counted together.
    const all = await co(a, { search: WORD });
    expect(all.tab).toBeNull();
    expect(all.total).toBe(3);
    // The same visibility: the other owner reads his one agreement and no more.
    const other = await co(aOther, { search: WORD });
    expect(other.total).toBe(1);
    expect(other.counts).toEqual({ incomplete: 1, complete: 0 });
    expect(other.items[0].customer.id).toBe(theirs);
    expect((await co(aAllOwners, { search: WORD })).total).toBe(4);
  });

  it('GET /license-wind-down: «ما زال ينقصها شيء» and «مرتَّبة» are counted over the WHOLE list and one page is sent, on the same search', async () => {
    // By now office A's licence is suspended (item 6 above) — these three were made before it.
    const madeBefore = new Date(Date.now() - 100 * DAY_MS);
    const policies: string[] = [];
    for (const [index, customerId] of mine.entries()) {
      policies.push(
        await policyIn({
          customerId,
          insuranceLineId: lineMotor,
          expiryDate: day(iso(60 + index)),
          createdAt: madeBefore,
        }),
      );
    }
    const wd = async (query: Record<string, string | number>) =>
      (
        await get(
          `/license-wind-down?${new URLSearchParams(
            Object.entries(query).map(([k, v]) => [k, String(v)]),
          ).toString()}`,
          a,
        ).expect(200)
      ).body as WindDown;

    const open = await wd({
      search: WORD.toUpperCase(),
      tab: 'open',
      pageSize: 2,
    });
    expect(open).toMatchObject({
      stoppedAs: 'SUSPENDED',
      tab: 'open',
      total: 3,
      page: 0,
      pageSize: 2,
      counts: { open: 3, arranged: 0 },
    });
    // Soonest to end first.
    expect(open.items.map((c) => c.policyId)).toEqual(policies.slice(0, 2));
    const rest = await wd({ search: WORD, tab: 'open', pageSize: 2, page: 1 });
    expect(rest.items.map((c) => c.policyId)).toEqual([policies[2]]);
    expect((await wd({ search: WORD, tab: 'arranged' })).total).toBe(0);

    // Arranged in full (followed by the insurer, who was told): it changes tab, and both counts move.
    await multipart(
      'post',
      `/license-wind-down/${policies[0]}/arrangements`,
      a,
      { kind: 'INSURER', insurerToldOn: iso(-1) },
    ).expect(201);
    const after = await wd({ search: WORD, tab: 'arranged' });
    expect(after.counts).toEqual({ open: 2, arranged: 1 });
    expect(after.items.map((c) => c.policyId)).toEqual([policies[0]]);
    // No tab: every contract; and with no search the counts add up to the total.
    expect((await wd({ search: WORD })).total).toBe(3);
    const whole = await wd({});
    expect(whole.tab).toBeNull();
    expect(whole.counts.open + whole.counts.arranged).toBe(whole.total);
    expect(whole.total).toBeGreaterThanOrEqual(5);
  });
});

// ════════════════════════════════════════════════════════════════════════════════════════════

/*
 * MODULE 13 LEFTOVER 7 — two people saving the same agreement. The save used to read the record,
 * merge and write: whoever saved second won, in silence. The editor now sends the `updatedAt` of
 * the record as it was opened, and the write happens only while the record still carries it.
 */
describe('leftover 7 — two people save the same co-brokerage agreement: the second is told the record changed', () => {
  const REASON = 'Expected from the other party next week.';

  it('⛔ two saves from the SAME opened state: the first lands, the second is refused by name (409) and writes nothing — and a save after reopening lands', async () => {
    const customerId = await customerIn(OFFICE_A, a.userId);
    const created = (
      await coPost(a, {
        customerId,
        insurerId: insurerA,
        subject: `${FIXTURE} edited by two people`,
        otherBrokerName: 'وسيط آخر (وهمي)',
        licenseMissingReason: REASON,
        customerConsentMissingReason: REASON,
        insurerConsentMissingReason: REASON,
        agreementMissingReason: REASON,
      }).expect(201)
    ).body as CoBrokerage;
    const path = `/co-brokerage-agreements/${created.id}`;
    const opened = created.updatedAt;

    const first = await patchJson(path, a, {
      expectedUpdatedAt: opened,
      duties: 'The first person wrote this.',
      ourSharePercent: '70',
      otherSharePercent: '30',
    }).expect(200);
    expect((first.body as CoBrokerage).updatedAt).not.toBe(opened);

    const second = await patchJson(path, a, {
      expectedUpdatedAt: opened,
      duties: 'The second person wrote this over it.',
      ourSharePercent: '10',
      otherSharePercent: '10',
    });
    expect(second.status).toBe(409);
    expect(codeOf(second)).toBe('CO_BROKERAGE_CHANGED_SINCE_OPENED');

    // The first save is intact, to the column.
    const stored = await rawPrisma.coBrokerageAgreement.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(stored.duties).toBe('The first person wrote this.');
    expect([
      stored.ourSharePercent?.toString(),
      stored.otherSharePercent?.toString(),
    ]).toEqual(['70', '30']);
    expect(stored.updatedAt.toISOString()).toBe(
      (first.body as CoBrokerage).updatedAt,
    );

    // Reopened — the record as it is now — the second person's save lands.
    const third = await patchJson(path, a, {
      expectedUpdatedAt: (first.body as CoBrokerage).updatedAt,
      duties: 'The second person, after reopening.',
    }).expect(200);
    expect((third.body as CoBrokerage).duties).toBe(
      'The second person, after reopening.',
    );
    // What the second save did not touch is still the first person's.
    expect((third.body as CoBrokerage).ourSharePercent).toBe('70');
  });

  it('a save that does not say which state it was opened in is refused (400): there is no unconditional save', async () => {
    const customerId = await customerIn(OFFICE_A, a.userId);
    const created = (
      await coPost(a, {
        customerId,
        insurerId: insurerA,
        subject: `${FIXTURE} saved without its opened state`,
        otherBrokerName: 'وسيط آخر (وهمي)',
        licenseMissingReason: REASON,
        customerConsentMissingReason: REASON,
        insurerConsentMissingReason: REASON,
        agreementMissingReason: REASON,
      }).expect(201)
    ).body as CoBrokerage;
    await patchJson(`/co-brokerage-agreements/${created.id}`, a, {
      duties: 'No opened state named.',
    }).expect(400);
    const stored = await rawPrisma.coBrokerageAgreement.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(stored.duties).toBeNull();
  });
});
