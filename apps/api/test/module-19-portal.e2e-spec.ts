import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, rawPrisma, TEST_ORGANIZATION_ID } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  bearer,
  chainIn,
  consentFor,
  insurerIn,
  removeGateFixture,
  runTag,
  standUpCompany,
  userIn,
  was201,
} from './utils/gate-fixture';

/**
 * MODULE 19, PART 1 — THE PORTAL, FROM THE REQUEST ARRIVING TO THE CUSTOMER'S CHOICE REACHING THE
 * COMPANY. One office, four companies: A and B and D on the portal, C by download.
 *
 * The tests run IN ORDER and each builds on the one before — it is one story, the story the
 * coordinator walks.
 */

const RUN = runTag();
const FIXTURE = `ZZ-M19-${RUN}`;
const COMPANY_A = `zz-m19p-a-${RUN}`;
const COMPANY_B = `zz-m19p-b-${RUN}`;
const COMPANY_D = `zz-m19p-d-${RUN}`;
// E is on the portal and never sends a price — decision 222 ruling 2.
const COMPANY_E = `zz-m19p-e-${RUN}`;
const ACCEPTANCE_TEXT = 'نعلمكم بموافقتنا على عرض السعر، نرجو تصدير البوليصة';
const APOLOGY_TEXT =
  'نشكركم على تقديم عرض السعر، ولكن يؤسفنا إبلاغكم بعدم الموافقة';
const FACTORS = {
  coverage: { code: 'WIDER_COVER' },
  price: { code: 'LOWEST_COMPARABLE' },
  financialStrength: { code: 'RATED_STRONGEST' },
  claimsService: { code: 'SETTLES_PROMPTLY' },
  deductible: { code: 'LOWEST_OFFERED' },
  policyConditions: { code: 'FEWER_WARRANTIES' },
};
const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

let app: INestApplication<App> | null = null;
const http = () => request(app!.getHttpServer());
const code = (res: { body: unknown }) => (res.body as { code?: string }).code;

let office: Actor;
let colleague: Actor;
let a1: Actor;
let a2: Actor;
let b1: Actor;
let d1: Actor;
let e1: Actor;

let customerId = '';
let opportunityId = '';
let rfqId = '';
let insurerA = '';
let insurerB = '';
let insurerC = '';
let insurerD = '';
let insurerE = '';
const line: Record<'A' | 'B' | 'C' | 'D' | 'E', string> = {
  E: '',
  A: '',
  B: '',
  C: '',
  D: '',
};
const gate: Record<'A' | 'B' | 'D' | 'E', string> = {
  A: '',
  B: '',
  D: '',
  E: '',
};
let consentA = '';

const officeView = async (rfqInsurerId: string, actor: Actor = office) =>
  (
    await http()
      .get(`/rfq-gate/rfq-insurers/${rfqInsurerId}`)
      .set(bearer(actor.accessToken))
      .expect(200)
  ).body as {
    id: string;
    state: string;
    stateLabelAr: string;
    declineReason: string | null;
    events: { toState: string; actorSide: string; message: string | null }[];
    informationRequests: {
      id: string;
      items: { kind: string; label: string }[];
      answeredAt: string | null;
    }[];
    quotations: {
      versionNumber: number;
      kind: string;
      premium: string;
      total: string;
      validUntil: string;
      officeQuotationId: string | null;
    }[];
    applications: { id: string; openedAt: string | null }[];
  };

const companyView = async (id: string, actor: Actor) =>
  (
    await http()
      .get(`/company-gate/requests/${id}`)
      .set(bearer(actor.accessToken))
      .expect(200)
  ).body as {
    id: string;
    state: string;
    stateLabelAr: string;
    formBoxes: { label: string; value: unknown }[];
    events: { toState: string; message: string | null; actorName: string }[];
    informationRequests: {
      id: string;
      answerBoxes: { label: string; value: string }[] | null;
    }[];
    drafts: { id: string; status: string; kind: string }[];
    quotations: { versionNumber: number; kind: string }[];
    applications: { id: string; openedAt: string | null }[];
    pricingApprovalMode: string;
  };

const draft = (overrides: Record<string, unknown> = {}) => ({
  quotationNumber: `Q-${RUN}-${Math.random().toString(36).slice(2, 7)}`,
  premium: '1000.000',
  fees: '25.000',
  taxes: '160.000',
  deductible: '250.000',
  exclusions: 'War and nuclear risks',
  conditions: 'Premium payable within 30 days',
  validUntil: day(20),
  ...overrides,
});

/** Creating a price answers with the REQUEST; the price being prepared is the one not yet decided. */
function openDraftIn(body: unknown): string {
  const drafts = (body as { drafts: { id: string; status: string }[] }).drafts;
  const open = drafts.find(
    (d) => d.status !== 'APPROVED' && d.status !== 'WITHDRAWN',
  );
  if (!open) throw new Error(`no open price in ${JSON.stringify(drafts)}`);
  return open.id;
}

/** Prepare → submit → approve, by the given people. Returns the draft id. */
async function price(
  gateId: string,
  preparer: Actor,
  approver: Actor,
  body: Record<string, unknown>,
): Promise<string> {
  const created = await http()
    .post(`/company-gate/requests/${gateId}/quotation-drafts`)
    .set(bearer(preparer.accessToken))
    .send(body)
    .expect(was201);
  const draftId = openDraftIn(created.body);
  await http()
    .post(`/company-gate/quotation-drafts/${draftId}/submit`)
    .set(bearer(preparer.accessToken))
    .expect(was201);
  await http()
    .post(`/company-gate/quotation-drafts/${draftId}/approve`)
    .set(bearer(approver.accessToken))
    .expect(was201);
  return draftId;
}

describe('Module 19 part 1 — the insurer portal: pricing (e2e)', () => {
  beforeAll(async () => {
    app = await createTestApp();
    const placement = await ensureRole('PLACEMENT_TECHNICAL_OFFICER');
    office = await userIn(app, TEST_ORGANIZATION_ID, placement.id, 'm19p-o');
    colleague = await userIn(
      app,
      TEST_ORGANIZATION_ID,
      placement.id,
      'm19p-o2',
    );

    const a = await standUpCompany(
      COMPANY_A,
      `شركة الألف التجريبية ${RUN}`,
      `${FIXTURE} Alpha`,
    );
    const b = await standUpCompany(
      COMPANY_B,
      `شركة الباء التجريبية ${RUN}`,
      `${FIXTURE} Beta`,
    );
    const d = await standUpCompany(
      COMPANY_D,
      `شركة الدال التجريبية ${RUN}`,
      `${FIXTURE} Delta`,
    );
    a1 = await userIn(app, COMPANY_A, a.roleId, 'm19p-a1');
    a2 = await userIn(app, COMPANY_A, a.roleId, 'm19p-a2');
    b1 = await userIn(app, COMPANY_B, b.roleId, 'm19p-b1');
    d1 = await userIn(app, COMPANY_D, d.roleId, 'm19p-d1');
    const e = await standUpCompany(
      COMPANY_E,
      `شركة الهاء التجريبية ${RUN}`,
      `${FIXTURE} Epsilon`,
    );
    e1 = await userIn(app, COMPANY_E, e.roleId, 'm19p-e1');

    const chain = await chainIn(
      TEST_ORGANIZATION_ID,
      office.userId,
      `${FIXTURE} Customer`,
    );
    customerId = chain.customerId;
    opportunityId = chain.opportunityId;
    insurerA = await insurerIn(TEST_ORGANIZATION_ID, `${FIXTURE} A`, COMPANY_A);
    insurerB = await insurerIn(TEST_ORGANIZATION_ID, `${FIXTURE} B`, COMPANY_B);
    insurerC = await insurerIn(TEST_ORGANIZATION_ID, `${FIXTURE} C`, null);
    insurerD = await insurerIn(TEST_ORGANIZATION_ID, `${FIXTURE} D`, COMPANY_D);
    insurerE = await insurerIn(TEST_ORGANIZATION_ID, `${FIXTURE} E`, COMPANY_E);

    const created = await http()
      .post('/rfqs')
      .set(bearer(office.accessToken))
      .send({
        opportunityId,
        insuranceLine: 'Motor Comprehensive',
        insurerIds: [insurerA, insurerB, insurerC, insurerD, insurerE],
      })
      .expect(was201);
    rfqId = (created.body as { id: string }).id;
    const lines = await rawPrisma.rFQInsurer.findMany({
      where: { rfqId },
      select: { id: true, insurerId: true },
    });
    line.A = lines.find((l) => l.insurerId === insurerA)!.id;
    line.B = lines.find((l) => l.insurerId === insurerB)!.id;
    line.C = lines.find((l) => l.insurerId === insurerC)!.id;
    line.D = lines.find((l) => l.insurerId === insurerD)!.id;
    line.E = lines.find((l) => l.insurerId === insurerE)!.id;
  }, 300_000);

  afterAll(async () => {
    await app?.close();
    app = null;
    await removeGateFixture([COMPANY_A, COMPANY_B, COMPANY_D, COMPANY_E]);
  }, 300_000);

  it('item 8 — the office sees which route each company has BEFORE sending, and a local company cannot be sent to through the portal', async () => {
    const routes = (
      await http()
        .get(`/rfq-gate/rfqs/${rfqId}/routes`)
        .set(bearer(office.accessToken))
        .expect(200)
    ).body as { rfqInsurerId: string; route: string; gate: unknown }[];
    const byLine = new Map(routes.map((r) => [r.rfqInsurerId, r]));
    expect(byLine.get(line.A)).toMatchObject({ route: 'PORTAL', gate: null });
    expect(byLine.get(line.B)).toMatchObject({ route: 'PORTAL', gate: null });
    expect(byLine.get(line.D)).toMatchObject({ route: 'PORTAL', gate: null });
    expect(byLine.get(line.C)).toMatchObject({ route: 'DOWNLOAD', gate: null });

    await consentFor(TEST_ORGANIZATION_ID, customerId, insurerC);
    const refused = await http()
      .post(`/rfq-gate/rfq-insurers/${line.C}/send`)
      .set(bearer(office.accessToken))
      .expect(422);
    expect(code(refused)).toBe('GATE_COMPANY_NOT_ON_THE_PORTAL');
    // It keeps the download route: module 6's own send still works for it.
    await http()
      .post(`/rfq-insurers/${line.C}/mark-sent`)
      .set(bearer(office.accessToken))
      .expect(was201);
  });

  it('item 10 — sending through the portal IS the send: the same consent refusal, the same transfer row, the channel «PORTAL»', async () => {
    const held = await http()
      .post(`/rfq-gate/rfq-insurers/${line.A}/send`)
      .set(bearer(office.accessToken))
      .expect(422);
    expect(code(held)).toBe('RFQ_SEND_HELD_NO_CONSENT');
    expect(
      await rawPrisma.gateRequest.count({ where: { rfqInsurerId: line.A } }),
    ).toBe(0);

    consentA = await consentFor(TEST_ORGANIZATION_ID, customerId, insurerA);
    await consentFor(TEST_ORGANIZATION_ID, customerId, insurerB);
    await consentFor(TEST_ORGANIZATION_ID, customerId, insurerD);
    await consentFor(TEST_ORGANIZATION_ID, customerId, insurerE);
    for (const key of ['A', 'B', 'D', 'E'] as const) {
      await http()
        .post(`/rfq-gate/rfq-insurers/${line[key]}/send`)
        .set(bearer(office.accessToken))
        .expect(was201);
      gate[key] = (
        await rawPrisma.gateRequest.findUniqueOrThrow({
          where: { rfqInsurerId: line[key] },
          select: { id: true },
        })
      ).id;
    }
    const sent = await rawPrisma.rFQInsurer.findUniqueOrThrow({
      where: { id: line.A },
      select: { status: true, sendChannel: true },
    });
    expect(sent).toEqual({ status: 'SENT', sendChannel: 'PORTAL' });
    const transfers = await rawPrisma.dataTransferRecord.findMany({
      where: { rfqInsurerId: line.A },
      select: { kind: true, consentRecordId: true, sentBoxLabels: true },
    });
    expect(transfers).toHaveLength(1);
    expect(transfers[0].kind).toBe('REQUEST_PACKAGE');
    expect(transfers[0].consentRecordId).toBe(consentA);

    const twice = await http()
      .post(`/rfq-gate/rfq-insurers/${line.A}/send`)
      .set(bearer(office.accessToken));
    expect([409, 422]).toContain(twice.status);
  });

  it('item 10 + 11 — the company is told a request arrived; opening it shows the office «تمّ الاطّلاع»; each move records who and when, in Arabic', async () => {
    const list = (
      await http()
        .get('/company-gate/requests')
        .set(bearer(a1.accessToken))
        .expect(200)
    ).body as { id: string; state: string; stateLabelAr: string }[];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: gate.A,
      state: 'NEW',
      stateLabelAr: 'جديد',
    });

    const opened = await companyView(gate.A, a1);
    expect(opened.formBoxes.length).toBeGreaterThan(0);
    const mirrored = await rawPrisma.rFQInsurer.findUniqueOrThrow({
      where: { id: line.A },
      select: { status: true },
    });
    expect(mirrored.status).toBe('VIEWED');

    await http()
      .post(`/company-gate/requests/${gate.A}/move`)
      .set(bearer(a1.accessToken))
      .send({ to: 'UNDER_REVIEW' })
      .expect(was201);
    const skip = await http()
      .post(`/company-gate/requests/${gate.A}/move`)
      .set(bearer(a1.accessToken))
      .send({ to: 'UNDER_REVIEW' });
    expect(code(skip)).toBe('GATE_MOVE_NOT_ALLOWED');

    const after = await companyView(gate.A, a1);
    expect(after.stateLabelAr).toBe('قيد المراجعة');
    expect(after.events.map((e) => e.toState)).toEqual(['NEW', 'UNDER_REVIEW']);
    expect(after.events[1].actorName.length).toBeGreaterThan(0);
  });

  it('item 11 — a decline needs its reason, reaches the office with it, and is the end of that request', async () => {
    const bare = await http()
      .post(`/company-gate/requests/${gate.D}/move`)
      .set(bearer(d1.accessToken))
      .send({ to: 'DECLINED' });
    expect(code(bare)).toBe('GATE_DECLINE_NEEDS_A_REASON');
    await http()
      .post(`/company-gate/requests/${gate.D}/move`)
      .set(bearer(d1.accessToken))
      .send({
        to: 'DECLINED',
        reason: 'الخطر خارج شهية الاكتتاب لدينا هذا العام',
      })
      .expect(was201);
    const view = await officeView(line.D);
    expect(view.state).toBe('DECLINED');
    expect(view.stateLabelAr).toBe('اعتذرت الشركة');
    expect(view.declineReason).toBe('الخطر خارج شهية الاكتتاب لدينا هذا العام');
    const officeLine = await rawPrisma.rFQInsurer.findUniqueOrThrow({
      where: { id: line.D },
      select: { status: true },
    });
    expect(officeLine.status).toBe('DECLINED');
    const late = await http()
      .post(`/company-gate/requests/${gate.D}/quotation-drafts`)
      .set(bearer(d1.accessToken))
      .send(draft());
    expect(code(late)).toBe('GATE_REQUEST_NOT_OPEN_FOR_PRICING');
  });

  it('item 12 — «information required» names what is missing, the sender is told, the answer returns to the SAME request, and a withdrawn consent stops it', async () => {
    const nothing = await http()
      .post(`/company-gate/requests/${gate.A}/information-requests`)
      .set(bearer(a1.accessToken))
      .send({ items: [] });
    expect(nothing.status).toBeGreaterThanOrEqual(400);

    await http()
      .post(`/company-gate/requests/${gate.A}/information-requests`)
      .set(bearer(a1.accessToken))
      .send({
        items: [
          { kind: 'BOX', label: 'سنة صنع المركبة' },
          { kind: 'DOCUMENT', label: 'صورة رخصة المركبة' },
        ],
        note: 'نحتاجهما قبل التسعير',
      })
      .expect(was201);

    // The employee who SENT it is told; a colleague is not.
    const mine = (
      await http()
        .get('/rfq-gate/attention')
        .set(bearer(office.accessToken))
        .expect(200)
    ).body as { rfqInsurerId: string }[];
    expect(mine.map((m) => m.rfqInsurerId)).toContain(line.A);
    const theirs = (
      await http()
        .get('/rfq-gate/attention')
        .set(bearer(colleague.accessToken))
        .expect(200)
    ).body as unknown[];
    expect(theirs).toEqual([]);

    const view = await officeView(line.A);
    expect(view.state).toBe('INFORMATION_REQUIRED');
    expect(view.stateLabelAr).toBe('معلومات مطلوبة');
    const asked = view.informationRequests[0];
    expect(asked.items.map((i) => i.label)).toEqual([
      'سنة صنع المركبة',
      'صورة رخصة المركبة',
    ]);

    // An answer naming a box the company never asked for is refused.
    const stray = await http()
      .post(`/rfq-gate/information-requests/${asked.id}/answer`)
      .set(bearer(office.accessToken))
      .send({ answers: [{ label: 'الرقم الوطني', value: '9999999999' }] });
    expect(code(stray)).toBe('GATE_INFORMATION_ANSWER_DOES_NOT_MATCH');

    // CONSENT WITHDRAWN: no new data leaves, and what was sent stays recorded.
    await rawPrisma.consentRecord.update({
      where: { id: consentA },
      data: { withdrawnAt: new Date() },
    });
    const stopped = await http()
      .post(`/rfq-gate/information-requests/${asked.id}/answer`)
      .set(bearer(office.accessToken))
      .send({ answers: [{ label: 'سنة صنع المركبة', value: '2021' }] })
      .expect(422);
    expect(code(stopped)).toBe('RFQ_SEND_HELD_NO_CONSENT');
    expect(
      await rawPrisma.dataTransferRecord.count({
        where: { rfqInsurerId: line.A },
      }),
    ).toBe(1);
    expect(
      (await companyView(gate.A, a1)).informationRequests[0].answerBoxes,
    ).toBeNull();

    // The customer agrees again: a NEW consent row, and the answer goes with its own transfer row.
    const again = await consentFor(TEST_ORGANIZATION_ID, customerId, insurerA);
    await http()
      .post(`/rfq-gate/information-requests/${asked.id}/answer`)
      .set(bearer(office.accessToken))
      .send({
        answers: [
          { label: 'سنة صنع المركبة', value: '2021' },
          { label: 'صورة رخصة المركبة', value: 'أُرسلت بالبريد' },
        ],
      })
      .expect(was201);
    const transfers = await rawPrisma.dataTransferRecord.findMany({
      where: { rfqInsurerId: line.A },
      orderBy: { sentAt: 'asc' },
      select: { kind: true, consentRecordId: true, sentBoxLabels: true },
    });
    expect(transfers.map((t) => t.kind)).toEqual([
      'REQUEST_PACKAGE',
      'INFORMATION_ANSWER',
    ]);
    expect(transfers[1].consentRecordId).toBe(again);
    // LABELS, never values.
    expect(transfers[1].sentBoxLabels).toEqual([
      'سنة صنع المركبة',
      'صورة رخصة المركبة',
    ]);
    expect(JSON.stringify(transfers)).not.toContain('2021');

    const back = await companyView(gate.A, a1);
    expect(back.id).toBe(gate.A);
    expect(back.state).toBe('UNDER_REVIEW');
    expect(back.informationRequests[0].answerBoxes).toEqual([
      { label: 'سنة صنع المركبة', value: '2021' },
      { label: 'صورة رخصة المركبة', value: 'أُرسلت بالبريد' },
    ]);
    const twice = await http()
      .post(`/rfq-gate/information-requests/${asked.id}/answer`)
      .set(bearer(office.accessToken))
      .send({ answers: [{ label: 'سنة صنع المركبة', value: '2022' }] });
    expect(code(twice)).toBe('GATE_INFORMATION_ALREADY_ANSWERED');
  });

  it('items 13 + 14 — two persons: the price is prepared, a second person approves, and it lands in the office as an ordinary quotation the office cannot edit', async () => {
    await http()
      .post(`/company-gate/requests/${gate.A}/move`)
      .set(bearer(a1.accessToken))
      .send({ to: 'UNDERWRITING' })
      .expect(was201);

    const wrong = await http()
      .post(`/company-gate/requests/${gate.A}/quotation-drafts`)
      .set(bearer(a1.accessToken))
      .send(draft({ premium: '0' }));
    expect(code(wrong)).toBe('GATE_QUOTATION_AMOUNTS_INVALID');
    const past = await http()
      .post(`/company-gate/requests/${gate.A}/quotation-drafts`)
      .set(bearer(a1.accessToken))
      .send(draft({ validUntil: day(-2) }));
    expect(code(past)).toBe('GATE_QUOTATION_VALIDITY_IN_THE_PAST');

    const created = await http()
      .post(`/company-gate/requests/${gate.A}/quotation-drafts`)
      .set(bearer(a1.accessToken))
      .send(draft({ quotationNumber: `QA-${RUN}` }))
      .expect(was201);
    const draftId = openDraftIn(created.body);
    // Being prepared is still «قيد الاكتتاب»; it reads «العرض جاهز» once handed to the approver.
    expect((await companyView(gate.A, a1)).stateLabelAr).toBe('قيد الاكتتاب');
    const second = await http()
      .post(`/company-gate/requests/${gate.A}/quotation-drafts`)
      .set(bearer(a1.accessToken))
      .send(draft());
    expect(code(second)).toBe('GATE_DRAFT_ALREADY_OPEN');

    await http()
      .post(`/company-gate/quotation-drafts/${draftId}/submit`)
      .set(bearer(a1.accessToken))
      .expect(was201);
    expect((await companyView(gate.A, a1)).stateLabelAr).toBe('العرض جاهز');

    // 🔴 DECISION 222 RULING 1 — THE OFFICE NEVER SEES «العرض جاهز». While the price waits for
    // the company's approval the office reads «قيد الاكتتاب», in every body it is sent, and the
    // change time has not moved: it is still the minute the company began underwriting.
    const waiting = await http()
      .get(`/rfq-gate/rfq-insurers/${line.A}`)
      .set(bearer(office.accessToken))
      .expect(200);
    const waitingBody = waiting.body as {
      state: string;
      stateLabelAr: string;
      stateChangedAt: string;
      events: { toState: string; occurredAt: string }[];
    };
    expect(waitingBody.state).toBe('UNDERWRITING');
    expect(waitingBody.stateLabelAr).toBe('قيد الاكتتاب');
    expect(JSON.stringify(waiting.body)).not.toContain('QUOTATION_PREPARED');
    expect(JSON.stringify(waiting.body)).not.toContain('العرض جاهز');
    const stored = await rawPrisma.gateRequest.findUniqueOrThrow({
      where: { id: gate.A },
      select: { state: true, stateChangedAt: true },
    });
    // Non-vacuous: the stored state IS «prepared» and its stored time DID move.
    expect(stored.state).toBe('QUOTATION_PREPARED');
    const lastShown = waitingBody.events[waitingBody.events.length - 1];
    expect(lastShown.toState).toBe('UNDERWRITING');
    expect(waitingBody.stateChangedAt).toBe(lastShown.occurredAt);
    expect(new Date(waitingBody.stateChangedAt).getTime()).toBeLessThan(
      stored.stateChangedAt.getTime(),
    );
    const routesWhileWaiting = await http()
      .get(`/rfq-gate/rfqs/${rfqId}/routes`)
      .set(bearer(office.accessToken))
      .expect(200);
    expect(JSON.stringify(routesWhileWaiting.body)).not.toContain(
      'QUOTATION_PREPARED',
    );
    expect(JSON.stringify(routesWhileWaiting.body)).not.toContain('العرض جاهز');
    const attentionWhileWaiting = await http()
      .get('/rfq-gate/attention')
      .set(bearer(office.accessToken))
      .expect(200);
    expect(JSON.stringify(attentionWhileWaiting.body)).not.toContain(
      'QUOTATION_PREPARED',
    );

    const self = await http()
      .post(`/company-gate/quotation-drafts/${draftId}/approve`)
      .set(bearer(a1.accessToken));
    expect(code(self)).toBe('GATE_APPROVER_IS_THE_PREPARER');
    expect((await officeView(line.A)).quotations).toEqual([]);

    await http()
      .post(`/company-gate/quotation-drafts/${draftId}/approve`)
      .set(bearer(a2.accessToken))
      .expect(was201);

    const view = await officeView(line.A);
    expect(view.stateLabelAr).toBe('أُرسل العرض');
    expect(view.quotations).toHaveLength(1);
    expect(view.quotations[0]).toMatchObject({
      versionNumber: 1,
      kind: 'ORIGINAL',
      premium: '1000',
    });
    // premium 1000 + fees 25 + taxes 160 — the total is the company's own arithmetic, checked.
    expect(Number(view.quotations[0].total)).toBe(1185);
    const landedId = view.quotations[0].officeQuotationId!;
    const landed = await rawPrisma.quotation.findUniqueOrThrow({
      where: { id: landedId },
      select: {
        source: true,
        insurerId: true,
        rfqId: true,
        isCurrentVersion: true,
        quotationNumber: true,
        capturedByUserId: true,
      },
    });
    expect(landed).toMatchObject({
      source: 'INSURER_PORTAL',
      insurerId: insurerA,
      rfqId,
      isCurrentVersion: true,
      quotationNumber: `QA-${RUN}`,
    });
    const officeLine = await rawPrisma.rFQInsurer.findUniqueOrThrow({
      where: { id: line.A },
      select: { status: true },
    });
    expect(officeLine.status).toBe('QUOTED');

    const edit = await http()
      .post(`/quotations/${landedId}/revise`)
      .set(bearer(office.accessToken))
      .send({
        premium: '1.000',
        validUntil: day(10),
        negotiationNotes: 'an edit the office must not be able to make',
      });
    expect(code(edit)).toBe('QUOTATION_FROM_PORTAL_NOT_EDITABLE');
  });

  it('item 14 — a company that chose ONE person: the same person prepares and approves, and who declared the choice is recorded', async () => {
    const before = (
      await http()
        .get('/company-gate/pricing-mode')
        .set(bearer(b1.accessToken))
        .expect(200)
    ).body as { mode: string };
    expect(before.mode).toBe('SEGREGATED');
    await http()
      .post('/company-gate/pricing-mode')
      .set(bearer(b1.accessToken))
      .send({ mode: 'COMBINED' })
      .expect(was201);
    const org = await rawPrisma.organization.findUniqueOrThrow({
      where: { id: COMPANY_B },
      select: {
        pricingApprovalMode: true,
        pricingApprovalModeDeclaredByUserId: true,
        pricingApprovalModeDeclaredAt: true,
      },
    });
    expect(org.pricingApprovalMode).toBe('COMBINED');
    expect(org.pricingApprovalModeDeclaredByUserId).toBe(b1.userId);
    expect(org.pricingApprovalModeDeclaredAt).not.toBeNull();

    await price(
      gate.B,
      b1,
      b1,
      draft({ quotationNumber: `QB-${RUN}`, premium: '900.000' }),
    );
    expect((await officeView(line.B)).quotations).toHaveLength(1);
    // Company A's choice is its own and did not move.
    const a = await rawPrisma.organization.findUniqueOrThrow({
      where: { id: COMPANY_A },
      select: { pricingApprovalMode: true },
    });
    expect(a.pricingApprovalMode).toBe('SEGREGATED');
  });

  it('item 14 — after sending, a change is a NEW VERSION and the old one stays', async () => {
    await price(
      gate.A,
      a1,
      a2,
      draft({ quotationNumber: `QA-${RUN}`, premium: '947.613' }),
    );
    const view = await officeView(line.A);
    expect(
      view.quotations.map((q) => [q.versionNumber, q.kind, q.premium]),
    ).toEqual([
      [1, 'ORIGINAL', '1000'],
      [2, 'REVISION', '947.613'],
    ]);
    const officeRows = await rawPrisma.quotation.findMany({
      where: { rfqId, insurerId: insurerA },
      orderBy: { versionNumber: 'asc' },
      select: { versionNumber: true, isCurrentVersion: true, premium: true },
    });
    expect(
      officeRows.map((r) => [
        r.versionNumber,
        r.isCurrentVersion,
        r.premium.toString(),
      ]),
    ).toEqual([
      [1, false, '1000'],
      [2, true, '947.613'],
    ]);
  });

  it("item 15 — an expired quotation says so to both sides, and an extension from the portal is the company's confirmation", async () => {
    // Time passes: B's validity is in the past. The gate row is immutable, so the clock is moved
    // the only way a fixture can — with the triggers off.
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      await tx.gateQuotation.updateMany({
        where: { gateRequestId: gate.B },
        data: { validUntil: new Date(Date.now() - 2 * 86_400_000) },
      });
    });
    const expired = await officeView(line.B);
    expect(expired.state).toBe('EXPIRED');
    expect(expired.stateLabelAr).toBe('انتهت صلاحية العرض');
    expect((await companyView(gate.B, b1)).state).toBe('EXPIRED');

    await http()
      .post(`/company-gate/requests/${gate.B}/extend`)
      .set(bearer(b1.accessToken))
      .send({ validUntil: day(30) })
      .expect(was201);
    const pending = (await companyView(gate.B, b1)).drafts.find(
      (d) => d.status !== 'APPROVED',
    )!;
    expect(pending.kind).toBe('EXTENSION');
    if (pending.status === 'DRAFT') {
      await http()
        .post(`/company-gate/quotation-drafts/${pending.id}/submit`)
        .set(bearer(b1.accessToken))
        .expect(was201);
    }
    await http()
      .post(`/company-gate/quotation-drafts/${pending.id}/approve`)
      .set(bearer(b1.accessToken))
      .expect(was201);

    const view = await officeView(line.B);
    expect(view.state).toBe('QUOTATION_SENT');
    expect(view.quotations.map((q) => q.kind)).toEqual([
      'ORIGINAL',
      'EXTENSION',
    ]);
    // The same figures, a new date.
    expect(view.quotations[1].premium).toBe(view.quotations[0].premium);
    expect(view.quotations[1].validUntil.slice(0, 10)).toBe(day(30));
    const current = await rawPrisma.quotation.findFirstOrThrow({
      where: { rfqId, insurerId: insurerB, isCurrentVersion: true },
      select: { validUntil: true, source: true },
    });
    expect(current.source).toBe('INSURER_PORTAL');
    expect(current.validUntil?.toISOString().slice(0, 10)).toBe(day(30));
  });

  it('part 1 leftovers item 1 — an open request keeps the route it was sent by: linking does not repaint a downloaded line, unlinking does not hide a portal one', async () => {
    const admin = await userIn(
      app!,
      TEST_ORGANIZATION_ID,
      (await ensureRole('OFFICE_ADMINISTRATOR')).id,
      'm19p-adm',
    );
    const routeOf = async (rfqInsurerId: string) =>
      (
        (
          await http()
            .get(`/rfq-gate/rfqs/${rfqId}/routes`)
            .set(bearer(office.accessToken))
            .expect(200)
        ).body as {
          rfqInsurerId: string;
          route: string;
          sentThrough: string | null;
          gate: { state: string } | null;
        }[]
      ).find((row) => row.rfqInsurerId === rfqInsurerId)!;

    // C is the office's own record: it went out as a downloaded file (the item 8 test).
    expect(await routeOf(line.C)).toMatchObject({
      route: 'DOWNLOAD',
      sentThrough: 'DOWNLOADED_BY_EMPLOYEE',
    });
    // The office then links C to a registered company. The line that already left is not
    // repainted, and no gate request appears for it.
    // (Written directly: this fixture's company ids are not UUIDs, which the link route
    // requires. The route itself is driven in `insurer-crud.e2e-spec.ts`.)
    await rawPrisma.insurer.update({
      where: { id: insurerC },
      data: { insuranceCompanyId: COMPANY_E },
    });
    expect(await routeOf(line.C)).toMatchObject({
      route: 'DOWNLOAD',
      sentThrough: 'DOWNLOADED_BY_EMPLOYEE',
      gate: null,
    });
    await http()
      .delete(`/insurers/${insurerC}/company-link`)
      .set(bearer(admin.accessToken))
      .send({ reason: 'ربطٌ للاختبار فقط، يُزال بعد التحقّق.' })
      .expect(200);

    // B was sent through the portal. Unlinking B's record does not take the request away from
    // either side: the office still reads it as a portal line and the company still opens it.
    await http()
      .delete(`/insurers/${insurerB}/company-link`)
      .set(bearer(admin.accessToken))
      .send({ reason: 'فكُّ ربطٍ للاختبار، والطلب مفتوح عند الشركة.' })
      .expect(200);
    const kept = await routeOf(line.B);
    expect(kept.route).toBe('PORTAL');
    expect(kept.sentThrough).toBe('PORTAL');
    expect(kept.gate).not.toBeNull();
    expect((await companyView(gate.B, b1)).id).toBe(gate.B);
    // Put back, so the rest of this file reads B as it was.
    await rawPrisma.insurer.update({
      where: { id: insurerB },
      data: { insuranceCompanyId: COMPANY_B },
    });
  });

  it('item 13 — the portal quotations enter the comparison beside a hand-captured one, with no retyping', async () => {
    await http()
      .post('/quotations')
      .set(bearer(office.accessToken))
      .send({
        rfqId,
        insurerId: insurerC,
        premium: '1100.000',
        commissionRatePercent: '10',
        validUntil: day(15),
      })
      .expect(was201);
    const built = await http()
      .post('/comparison-matrices')
      .set(bearer(office.accessToken))
      .send({ rfqId })
      .expect(was201);
    const text = JSON.stringify(built.body);
    for (const id of [insurerA, insurerB, insurerC]) expect(text).toContain(id);
    expect(text).toContain('947.613');
    expect(text).toContain('900');
  });

  it('item 16 — NOT when the employee picks: a recommendation announces nothing', async () => {
    const quoteA = (
      await rawPrisma.quotation.findFirstOrThrow({
        where: { rfqId, insurerId: insurerA, isCurrentVersion: true },
        select: { id: true },
      })
    ).id;
    const drafted = await http()
      .post('/recommendations')
      .set(bearer(office.accessToken))
      .send({
        opportunityId,
        recommendedQuotationId: quoteA,
        rationale: 'A long enough written summary to pass the length check.',
        rationaleFactors: FACTORS,
      })
      .expect(was201);
    await http()
      .post(`/recommendations/${(drafted.body as { id: string }).id}/send`)
      .set(bearer(office.accessToken))
      .expect(was201);
    expect((await companyView(gate.A, a1)).state).toBe('QUOTATION_SENT');
    expect((await companyView(gate.B, b1)).state).toBe('QUOTATION_SENT');
  });

  it('item 16 — AFTER THE CUSTOMER AGREES: the chosen company receives the acceptance text and the others the apology text, byte for byte; «not selected» names no winner and no price', async () => {
    await http()
      .post('/client-decisions')
      .set(bearer(office.accessToken))
      .send({
        opportunityId,
        decision: 'ACCEPT',
        evidenceType: 'e-signature',
        evidenceRef: `m19-${RUN}`,
      })
      .expect(was201);

    const chosen = await companyView(gate.A, a1);
    expect(chosen.state).toBe('SELECTED');
    expect(chosen.stateLabelAr).toBe('تمّ اختيار العرض');
    expect(chosen.events.at(-1)!.message).toBe(ACCEPTANCE_TEXT);

    const other = await companyView(gate.B, b1);
    expect(other.state).toBe('NOT_SELECTED');
    expect(other.stateLabelAr).toBe('لم يُختَر العرض');
    expect(other.events.at(-1)!.message).toBe(APOLOGY_TEXT);
    const body = JSON.stringify(other);
    for (const needle of [
      `${FIXTURE} A`,
      `${FIXTURE} Alpha`,
      'الألف',
      '947.613',
      COMPANY_A,
      insurerA,
    ]) {
      expect(body, needle).not.toContain(needle);
    }
    // 🔴 DECISION 222 RULING 2 — «شركة لم ترسل عرضاً حين اختار العميل غيرها: لا رسالة. يظهر
    // عندها «أُلغي الطلب» فقط.» E was sent the request and never priced it.
    const silent = await companyView(gate.E, e1);
    expect(silent.state).toBe('CANCELLED');
    expect(silent.stateLabelAr).toBe('أُلغي الطلب');
    expect(silent.quotations).toEqual([]);
    expect(silent.events.at(-1)!.toState).toBe('CANCELLED');
    // No message of any kind: not the apology, not the acceptance, nothing written.
    expect(silent.events.every((event) => event.message === null)).toBe(true);
    const silentBody = JSON.stringify(silent);
    expect(silentBody).not.toContain(APOLOGY_TEXT);
    expect(silentBody).not.toContain(ACCEPTANCE_TEXT);
    for (const needle of [
      `${FIXTURE} A`,
      `${FIXTURE} Alpha`,
      'الألف',
      COMPANY_A,
    ]) {
      expect(silentBody, needle).not.toContain(needle);
    }

    // D declined before the choice and stays declined; it receives no letter.
    const declined = await companyView(gate.D, d1);
    expect(declined.state).toBe('DECLINED');
    expect(declined.events.map((e) => e.message)).not.toContain(APOLOGY_TEXT);
  });

  it('item 14 — after selection, no change without a recorded amendment and a new approval', async () => {
    const bare = await http()
      .post(`/company-gate/requests/${gate.A}/quotation-drafts`)
      .set(bearer(a1.accessToken))
      .send(draft({ quotationNumber: `QA-${RUN}`, premium: '940.000' }));
    expect(code(bare)).toBe('GATE_AMENDMENT_NEEDS_A_REASON');

    await price(
      gate.A,
      a1,
      a2,
      draft({
        quotationNumber: `QA-${RUN}`,
        premium: '940.000',
        amendmentReason: 'تصحيح خطأ في احتساب الرسوم بعد المراجعة',
      }),
    );
    const view = await officeView(line.A);
    expect(view.state).toBe('SELECTED');
    expect(view.quotations.map((q) => q.kind)).toEqual([
      'ORIGINAL',
      'REVISION',
      'AMENDMENT',
    ]);
    // The company that was not selected cannot reprice.
    const late = await http()
      .post(`/company-gate/requests/${gate.B}/quotation-drafts`)
      .set(bearer(b1.accessToken))
      .send(draft());
    expect(code(late)).toBe('GATE_REQUEST_NOT_OPEN_FOR_PRICING');
  });

  it('item 17 — the application reaches the chosen company through the portal; OPENING it records the date of receipt that starts the 14 working days; a written refusal there is a written refusal', async () => {
    const wrong = await http()
      .post(`/rfq-gate/rfq-insurers/${line.B}/application`)
      .set(bearer(office.accessToken))
      .send({ requestedStart: day(1), requestedEnd: day(365) });
    expect(code(wrong)).toBe('GATE_APPLICATION_NEEDS_THE_CUSTOMERS_CHOICE');

    await http()
      .post(`/rfq-gate/rfq-insurers/${line.A}/application`)
      .set(bearer(office.accessToken))
      .send({
        applicationReference: `APP-${RUN}`,
        requestedStart: day(1),
        requestedEnd: day(365),
      })
      .expect(was201);
    // Sent is not received: no office application row, no clock.
    expect(
      await rawPrisma.insuranceApplication.count({
        where: { quotation: { rfqId } },
      }),
    ).toBe(0);

    const waiting = await companyView(gate.A, a1);
    const applicationId = waiting.applications[0].id;
    expect(waiting.applications[0].openedAt).toBeNull();
    const early = await http()
      .post(`/company-gate/applications/${applicationId}/respond`)
      .set(bearer(a1.accessToken))
      .send({ kind: 'ACCEPTED' });
    expect(code(early)).toBe('GATE_APPLICATION_NOT_OPENED');

    await http()
      .post(`/company-gate/applications/${applicationId}/open`)
      .set(bearer(a1.accessToken))
      .expect(was201);
    await officeView(line.A);
    const application = await rawPrisma.insuranceApplication.findFirstOrThrow({
      where: { quotation: { rfqId } },
      select: { id: true, receivedByInsurerOn: true, gateApplicationId: true },
    });
    expect(application.gateApplicationId).toBe(applicationId);
    expect(application.receivedByInsurerOn.toISOString().slice(0, 10)).toBe(
      day(0),
    );

    const bare = await http()
      .post(`/company-gate/applications/${applicationId}/respond`)
      .set(bearer(a1.accessToken))
      .send({ kind: 'REFUSED' });
    expect(code(bare)).toBe('GATE_REFUSAL_NEEDS_A_REASON');
    await http()
      .post(`/company-gate/applications/${applicationId}/respond`)
      .set(bearer(a1.accessToken))
      .send({
        kind: 'REFUSED',
        note: 'نعتذر عن قبول الطلب لعدم استيفاء شروط الاكتتاب',
      })
      .expect(was201);
    await officeView(line.A);
    const responses = await rawPrisma.insuranceApplicationResponse.findMany({
      where: { applicationId: application.id },
      select: { kind: true, throughPortal: true, note: true },
    });
    expect(responses).toHaveLength(1);
    expect(responses[0]).toMatchObject({
      kind: 'REFUSED',
      throughPortal: true,
    });
  });

  it("item 18 — a company's figures count only its own rows", async () => {
    const figures = async (actor: Actor) =>
      (
        await http()
          .get('/company-gate/figures')
          .set(bearer(actor.accessToken))
          .expect(200)
      ).body as {
        received: number;
        responseTimeHours: number | null;
        responseRatePercent: number | null;
        informationRequestRatePercent: number | null;
        declineRatePercent: number | null;
      };
    const a = await figures(a1);
    expect(a).toMatchObject({
      received: 1,
      responseRatePercent: 100,
      informationRequestRatePercent: 100,
      declineRatePercent: 0,
    });
    expect(a.responseTimeHours).not.toBeNull();
    const d = await figures(d1);
    expect(d).toMatchObject({
      received: 1,
      responseRatePercent: 0,
      informationRequestRatePercent: 0,
      declineRatePercent: 100,
    });
    const b = await figures(b1);
    expect(b).toMatchObject({
      received: 1,
      responseRatePercent: 100,
      informationRequestRatePercent: 0,
      declineRatePercent: 0,
    });
  });
});
