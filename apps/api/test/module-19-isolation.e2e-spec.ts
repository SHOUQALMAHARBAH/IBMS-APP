import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ensureRole, rawPrisma, TEST_ORGANIZATION_ID } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  asAppRole,
  bearer,
  chainIn,
  cloneRfqInto,
  consentFor,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpCompany,
  standUpOffice,
  userIn,
  was201,
} from './utils/gate-fixture';

/**
 * MODULE 19, PART 1 — THE ISOLATION PROOF (owner decision 212 ruling 3: «same system, same
 * database, and the first delivery is an isolation test»).
 *
 * TWO OFFICES, THREE COMPANIES, THE SAME CUSTOMER.
 *
 *   office 1 (the seeded office)  →  company A (portal) · company B (portal) · company C (held —
 *                                    its line is still «جاهز للإرسال»)
 *   office 2                      →  company A (portal)
 *
 * Proved TWICE, because the two layers fail differently:
 *
 *   * AT THE DATABASE, over the application role's own connection — the role row-level security
 *     actually applies to. This is the layer that still holds when a future query forgets a
 *     `where`.
 *   * THROUGH THE API, as signed-in people of each organization.
 *
 * AND WITH PLANTED BREAKAGE: the last block removes a policy and shows the database test above it
 * is not passing by accident — with the policy gone, company A reads company B's row.
 */

const RUN = runTag();
const FIXTURE = `ZZ-M19-ISO-${RUN}`;
const OFFICE_2 = `zz-m19-o2-${RUN}`;
const COMPANY_A = `zz-m19-ca-${RUN}`;
const COMPANY_B = `zz-m19-cb-${RUN}`;
const COMPANY_C = `zz-m19-cc-${RUN}`;
const NAME_A = `شركة ألف التجريبية ${RUN}`;
const NAME_B = `شركة باء التجريبية ${RUN}`;
const NAME_C = `شركة جيم التجريبية ${RUN}`;
const CUSTOMER = `${FIXTURE} العميل نفسه`;
/** A figure that appears nowhere else, so finding it in a body is finding the price. */
const B_PREMIUM = '98765.432';
const B_NOTE = `ملاحظة داخلية ${RUN} لا يراها المكتب`;

let app: INestApplication<App> | null = null;
const http = () => request(app!.getHttpServer());

let office1: Actor;
let office2: Actor;
let userA: Actor;
let userA2: Actor;
let userB: Actor;
let userB2: Actor;
let userC: Actor;
let companyARole = '';

let rfq1 = '';
let lineA1 = '';
let lineB1 = '';
let lineC1 = '';
let rfq2 = '';
let lineA2 = '';
let gateA1 = '';
let gateB1 = '';
let gateA2 = '';
let customer1 = '';

const gateIdOfLine = async (rfqInsurerId: string): Promise<string> =>
  (
    await rawPrisma.gateRequest.findUniqueOrThrow({
      where: { rfqInsurerId },
      select: { id: true },
    })
  ).id;

describe('Module 19 part 1 — isolation between offices and insurance companies (e2e)', () => {
  beforeAll(async () => {
    app = await createTestApp();

    const placement = await ensureRole('PLACEMENT_TECHNICAL_OFFICER');
    office1 = await userIn(app, TEST_ORGANIZATION_ID, placement.id, 'm19-o1');
    const second = await standUpOffice(OFFICE_2, FIXTURE);
    office2 = await userIn(app, OFFICE_2, second.roleId, 'm19-o2');

    const a = await standUpCompany(COMPANY_A, NAME_A, `${FIXTURE} Alpha`);
    const b = await standUpCompany(COMPANY_B, NAME_B, `${FIXTURE} Beta`);
    const c = await standUpCompany(COMPANY_C, NAME_C, `${FIXTURE} Gamma`);
    companyARole = a.roleId;
    userA = await userIn(app, COMPANY_A, a.roleId, 'm19-a');
    userA2 = await userIn(app, COMPANY_A, a.roleId, 'm19-a2');
    userB = await userIn(app, COMPANY_B, b.roleId, 'm19-b');
    userB2 = await userIn(app, COMPANY_B, b.roleId, 'm19-b2');
    userC = await userIn(app, COMPANY_C, c.roleId, 'm19-c');

    // Office 1: one customer, one request, three companies.
    const chain1 = await chainIn(
      TEST_ORGANIZATION_ID,
      office1.userId,
      CUSTOMER,
    );
    customer1 = chain1.customerId;
    const iA = await insurerIn(TEST_ORGANIZATION_ID, `${FIXTURE} A`, COMPANY_A);
    const iB = await insurerIn(TEST_ORGANIZATION_ID, `${FIXTURE} B`, COMPANY_B);
    const iC = await insurerIn(TEST_ORGANIZATION_ID, `${FIXTURE} C`, COMPANY_C);
    for (const insurerId of [iA, iB]) {
      await consentFor(TEST_ORGANIZATION_ID, chain1.customerId, insurerId);
    }
    const created = await http()
      .post('/rfqs')
      .set(bearer(office1.accessToken))
      .send({
        opportunityId: chain1.opportunityId,
        insuranceLine: 'Motor Comprehensive',
        insurerIds: [iA, iB, iC],
      })
      .expect(was201);
    rfq1 = (created.body as { id: string }).id;
    const lines = await rawPrisma.rFQInsurer.findMany({
      where: { rfqId: rfq1 },
      select: { id: true, insurerId: true },
    });
    lineA1 = lines.find((l) => l.insurerId === iA)!.id;
    lineB1 = lines.find((l) => l.insurerId === iB)!.id;
    lineC1 = lines.find((l) => l.insurerId === iC)!.id;

    // Office 2: THE SAME CUSTOMER by name, its own request, to company A.
    const chain2 = await chainIn(OFFICE_2, office2.userId, CUSTOMER);
    const jA = await insurerIn(OFFICE_2, `${FIXTURE} A at office 2`, COMPANY_A);
    await consentFor(OFFICE_2, chain2.customerId, jA);
    const cloned = await cloneRfqInto(rfq1, {
      organizationId: OFFICE_2,
      opportunityId: chain2.opportunityId,
      insurerId: jA,
    });
    rfq2 = cloned.rfqId;
    lineA2 = cloned.rfqInsurerId;

    // The sends. Company C's line is NOT sent: the customer never agreed to it.
    await http()
      .post(`/rfq-gate/rfq-insurers/${lineA1}/send`)
      .set(bearer(office1.accessToken))
      .expect(was201);
    await http()
      .post(`/rfq-gate/rfq-insurers/${lineB1}/send`)
      .set(bearer(office1.accessToken))
      .expect(was201);
    await http()
      .post(`/rfq-gate/rfq-insurers/${lineA2}/send`)
      .set(bearer(office2.accessToken))
      .expect(was201);
    gateA1 = await gateIdOfLine(lineA1);
    gateB1 = await gateIdOfLine(lineB1);
    gateA2 = await gateIdOfLine(lineA2);

    // Company B works on its request: a note, and a price that is NOT yet approved.
    await http()
      .post(`/company-gate/requests/${gateB1}/move`)
      .set(bearer(userB.accessToken))
      .send({ to: 'UNDER_REVIEW' })
      .expect(was201);
    await http()
      .post(`/company-gate/requests/${gateB1}/notes`)
      .set(bearer(userB.accessToken))
      .send({ body: B_NOTE })
      .expect(was201);
    await http()
      .post(`/company-gate/requests/${gateB1}/quotation-drafts`)
      .set(bearer(userB.accessToken))
      .send({
        quotationNumber: `Q-B-${RUN}`,
        premium: B_PREMIUM,
        validUntil: new Date(Date.now() + 20 * 86_400_000)
          .toISOString()
          .slice(0, 10),
      })
      .expect(was201);
  }, 300_000);

  afterAll(async () => {
    await app?.close();
    app = null;
    await removeGateFixture([OFFICE_2, COMPANY_A, COMPANY_B, COMPANY_C]);
  }, 300_000);

  /* ───────────────────────────── AT THE DATABASE ───────────────────────────── */

  describe('at the database, as the application role', () => {
    const idsSeenBy = async (organizationId: string | null) => {
      const { rows, error } = await asAppRole(organizationId, [
        `SELECT id FROM "GateRequest" WHERE id IN ('${gateA1}','${gateB1}','${gateA2}') ORDER BY id`,
      ]);
      expect(error).toBeNull();
      return rows.map((r) => r.id as string).sort();
    };

    it('each party reads exactly the requests it is a party to — and nobody reads without an organization', async () => {
      expect(await idsSeenBy(COMPANY_A)).toEqual([gateA1, gateA2].sort());
      expect(await idsSeenBy(COMPANY_B)).toEqual([gateB1]);
      expect(await idsSeenBy(COMPANY_C)).toEqual([]);
      expect(await idsSeenBy(TEST_ORGANIZATION_ID)).toEqual(
        [gateA1, gateB1].sort(),
      );
      expect(await idsSeenBy(OFFICE_2)).toEqual([gateA2]);
      // The non-vacuity half: with NO organization set, the same query reads nothing at all.
      expect(await idsSeenBy(null)).toEqual([]);
    });

    it('a company reads NO office table: not the request, its lines, the customer, the quotations or the insurers', async () => {
      for (const table of [
        'RFQ',
        'RFQInsurer',
        'Customer',
        'Quotation',
        'Insurer',
        'Opportunity',
        'ConsentRecord',
        'DataTransferRecord',
        'CommissionAgreement',
        'CommissionLedgerEntry',
      ]) {
        const { rows, error } = await asAppRole(COMPANY_A, [
          `SELECT count(*)::int AS n FROM "${table}"`,
        ]);
        expect(error, table).toBeNull();
        expect(rows[0].n, `company A reads ${table}`).toBe(0);
      }
      // …and the same nine are NOT empty for the office that owns them, so the zeros mean something.
      const { rows } = await asAppRole(TEST_ORGANIZATION_ID, [
        `SELECT count(*)::int AS n FROM "RFQInsurer" WHERE "rfqId" = '${rfq1}'`,
      ]);
      expect(rows[0].n).toBe(3);
    });

    it('an office reads NO company-only table: not the internal notes, not the unapproved price', async () => {
      for (const table of ['CompanyRequestNote', 'CompanyQuotationDraft']) {
        const mine = await asAppRole(COMPANY_B, [
          `SELECT count(*)::int AS n FROM "${table}" WHERE "gateRequestId" = '${gateB1}'`,
        ]);
        expect(mine.rows[0].n, `${table} exists for company B`).toBe(1);
        for (const other of [TEST_ORGANIZATION_ID, OFFICE_2, COMPANY_A]) {
          const theirs = await asAppRole(other, [
            `SELECT count(*)::int AS n FROM "${table}" WHERE "gateRequestId" = '${gateB1}'`,
          ]);
          expect(theirs.rows[0].n, `${other} reads ${table}`).toBe(0);
        }
      }
    });

    it("a company cannot write a request, cannot write on another company's request, and nobody deletes one", async () => {
      // A company INSERTING a request addressed to itself: refused by the INSERT policy.
      const planted = await asAppRole(COMPANY_C, [
        `INSERT INTO "GateRequest" ("id","officeOrganizationId","companyOrganizationId","rfqInsurerId","requestNumber","officeNameAr","officeNameEn","customerName","formTitle","formBoxes","sentByUserId","sentByName","stateChangedAt")
         VALUES (gen_random_uuid(), '${TEST_ORGANIZATION_ID}', '${COMPANY_C}', '${lineC1}', 'RFQ-PLANTED', 'x', 'x', 'x', 'x', '[]'::jsonb, '${userC.userId}', 'x', now())`,
      ]);
      expect(planted.error).not.toBeNull();

      // Company A writing an event onto company B's request: refused.
      const event = await asAppRole(COMPANY_A, [
        `INSERT INTO "GateRequestEvent" ("id","gateRequestId","officeOrganizationId","companyOrganizationId","toState","actorSide","actorUserId","actorName")
         VALUES (gen_random_uuid(), '${gateB1}', '${TEST_ORGANIZATION_ID}', '${COMPANY_A}', 'DECLINED', 'COMPANY', '${userA.userId}', 'x')`,
      ]);
      expect(event.error).not.toBeNull();

      // Company A updating company B's request: zero rows, because it cannot see it.
      const update = await asAppRole(COMPANY_A, [
        `UPDATE "GateRequest" SET "state" = 'DECLINED', "declineReason" = 'planted by another company' WHERE id = '${gateB1}' RETURNING id`,
      ]);
      expect(update.rows).toEqual([]);

      // And a party cannot delete its own request either: there is no DELETE policy.
      const del = await asAppRole(COMPANY_B, [
        `DELETE FROM "GateRequest" WHERE id = '${gateB1}' RETURNING id`,
      ]);
      expect(del.error === null ? del.rows : []).toEqual([]);
      const still = await rawPrisma.gateRequest.count({
        where: { id: gateB1 },
      });
      expect(still).toBe(1);
    });

    it('a request can only name the company its own line belongs to, in the office that owns the line', async () => {
      // The OFFICE itself, addressing company C's line to company A: refused by the trigger.
      const crossed = await asAppRole(TEST_ORGANIZATION_ID, [
        `INSERT INTO "GateRequest" ("id","officeOrganizationId","companyOrganizationId","rfqInsurerId","requestNumber","officeNameAr","officeNameEn","customerName","formTitle","formBoxes","sentByUserId","sentByName","stateChangedAt")
         SELECT gen_random_uuid(), '${TEST_ORGANIZATION_ID}', '${COMPANY_A}', '${lineC1}', "requestNumber","officeNameAr","officeNameEn","customerName","formTitle","formBoxes","sentByUserId","sentByName", now()
           FROM "GateRequest" WHERE id = '${gateA1}'`,
      ]);
      expect(crossed.error).toMatch(/GateRequest/);
    });

    it('the tenant policy of NO existing table was widened: no policy outside the gate tables mentions a gate column', async () => {
      const rows = await rawPrisma.$queryRawUnsafe<
        { tablename: string; policyname: string }[]
      >(
        `SELECT tablename, policyname FROM pg_policies
          WHERE schemaname = 'public'
            AND tablename NOT LIKE 'Gate%'
            AND (coalesce(qual,'') || coalesce(with_check,'')) ~ 'officeOrganizationId|companyOrganizationId|gate_current_org'`,
      );
      expect(rows).toEqual([]);
      const gate = await rawPrisma.$queryRawUnsafe<{ n: number }[]>(
        `SELECT count(*)::int AS n FROM pg_policies WHERE schemaname = 'public' AND tablename LIKE 'Gate%'`,
      );
      expect(gate[0].n).toBeGreaterThanOrEqual(6);
    });
  });

  /* ───────────────────────────── THROUGH THE API ───────────────────────────── */

  describe('through the api', () => {
    const listFor = async (actor: Actor) => {
      const res = await http()
        .get('/company-gate/requests')
        .set(bearer(actor.accessToken))
        .expect(200);
      return res.body as { id: string }[];
    };

    it('company A sees only the requests sent to it — one from each office — and company C, whose line is still «جاهز للإرسال», sees none', async () => {
      expect((await listFor(userA)).map((r) => r.id).sort()).toEqual(
        [gateA1, gateA2].sort(),
      );
      expect((await listFor(userB)).map((r) => r.id)).toEqual([gateB1]);
      expect(await listFor(userC)).toEqual([]);
    });

    it("company A cannot open company B's request, and the refusal is the same as for a request that does not exist", async () => {
      const theirs = await http()
        .get(`/company-gate/requests/${gateB1}`)
        .set(bearer(userA.accessToken))
        .expect(404);
      const none = await http()
        .get('/company-gate/requests/00000000-0000-4000-8000-000000000000')
        .set(bearer(userA.accessToken))
        .expect(404);
      expect((theirs.body as { message: string }).message).toBe(
        (none.body as { message: string }).message,
      );
      // …and it cannot act on it either.
      for (const [path, body] of [
        [`requests/${gateB1}/move`, { to: 'UNDER_REVIEW' }],
        [`requests/${gateB1}/notes`, { body: 'planted' }],
        [
          `requests/${gateB1}/quotation-drafts`,
          { quotationNumber: 'X-1', premium: '1', validUntil: '2099-01-01' },
        ],
      ] as const) {
        await http()
          .post(`/company-gate/${path}`)
          .set(bearer(userA.accessToken))
          .send(body)
          .expect(404);
      }
    });

    it('what company A is sent names no other company, no count of companies, no line id of the office, no commission and no price of anybody', async () => {
      const list = await http()
        .get('/company-gate/requests')
        .set(bearer(userA.accessToken))
        .expect(200);
      const detail = await http()
        .get(`/company-gate/requests/${gateA1}`)
        .set(bearer(userA.accessToken))
        .expect(200);
      const figures = await http()
        .get('/company-gate/figures')
        .set(bearer(userA.accessToken))
        .expect(200);
      const everything = JSON.stringify([list.body, detail.body, figures.body]);
      // Its own request IS there, so the absences below are absences from a real body.
      expect(everything).toContain(gateA1);
      expect(everything).toContain(CUSTOMER);
      for (const needle of [
        NAME_B,
        NAME_C,
        `${FIXTURE} Beta`,
        `${FIXTURE} Gamma`,
        `${FIXTURE} B`,
        `${FIXTURE} C`,
        COMPANY_B,
        COMPANY_C,
        gateB1,
        lineA1,
        lineB1,
        lineC1,
        rfq1,
        customer1,
        B_PREMIUM,
        B_NOTE,
        'commission',
        'insurerCount',
        'rfqInsurerId',
        'officeOrganizationId',
      ]) {
        expect(everything, needle).not.toContain(needle);
      }
    });

    it('a company holds no office route: the request, the comparison, the customer, the commission and the register all refuse it', async () => {
      for (const path of [
        `/rfqs/${rfq1}`,
        '/rfqs',
        `/rfqs/${rfq1}/send-readiness`,
        `/rfq-gate/rfqs/${rfq1}/routes`,
        `/rfq-gate/rfq-insurers/${lineA1}`,
        `/quotations?rfqId=${rfq1}`,
        `/customers/${customer1}`,
        '/customers',
        '/data-transfers',
        '/insurers',
        '/commission-rates',
      ]) {
        const res = await http().get(path).set(bearer(userA.accessToken));
        expect([403, 404], `${path} → ${res.status}`).toContain(res.status);
      }
    });

    it('…and it stays so when a company role is HANDED the office codes in the database: its tenant holds no such row', async () => {
      // The planted breakage of the permission layer: grant company A the broker's read codes
      // behind the api's back. The routes open — and return nothing of office 1.
      const planted = await roleWith(COMPANY_A, 'PLANTED', [
        'rfq.read',
        'customer.read',
        'quotation.read',
        'insurer.read',
        'data-transfer.read',
      ]);
      const intruder = await userIn(app!, COMPANY_A, planted, 'm19-a-planted');
      await http()
        .get(`/rfqs/${rfq1}`)
        .set(bearer(intruder.accessToken))
        .expect(404);
      const customer = await http()
        .get(`/customers/${customer1}`)
        .set(bearer(intruder.accessToken));
      expect([403, 404]).toContain(customer.status);
      expect(JSON.stringify(customer.body)).not.toContain(CUSTOMER);
      const everything: string[] = [];
      for (const path of [
        '/rfqs',
        '/customers',
        '/insurers',
        '/data-transfers',
      ]) {
        const res = await http().get(path).set(bearer(intruder.accessToken));
        expect(res.status, path).toBe(200);
        everything.push(JSON.stringify(res.body));
      }
      const body = everything.join('\n');
      for (const needle of [
        rfq1,
        customer1,
        CUSTOMER,
        NAME_B,
        lineB1,
        FIXTURE,
      ]) {
        expect(body, needle).not.toContain(needle);
      }
    });

    it('the office sees that company B is working, and sees neither its internal note nor its unapproved price', async () => {
      const view = await http()
        .get(`/rfq-gate/rfq-insurers/${lineB1}`)
        .set(bearer(office1.accessToken))
        .expect(200);
      const text = JSON.stringify(view.body);
      expect((view.body as { state: string }).state).toBe('UNDER_REVIEW');
      expect(text).not.toContain(B_PREMIUM);
      expect(text).not.toContain(B_NOTE);
      expect(text).not.toContain(`Q-B-${RUN}`);
      expect((view.body as { quotations: unknown[] }).quotations).toEqual([]);
      // No office quotation exists for that line either.
      const landed = await rawPrisma.quotation.count({
        where: { rfqId: rfq1, source: 'INSURER_PORTAL' },
      });
      expect(landed).toBe(0);
    });

    it('the price reaches the office only when a SECOND person of the company approves it — and company A still sees none of it', async () => {
      const detail = await http()
        .get(`/company-gate/requests/${gateB1}`)
        .set(bearer(userB.accessToken))
        .expect(200);
      const draftId = (detail.body as { drafts: { id: string }[] }).drafts[0]
        .id;
      await http()
        .post(`/company-gate/quotation-drafts/${draftId}/submit`)
        .set(bearer(userB.accessToken))
        .expect(was201);
      // Submitted is not approved: still nothing at the office.
      const pending = await http()
        .get(`/rfq-gate/rfq-insurers/${lineB1}`)
        .set(bearer(office1.accessToken))
        .expect(200);
      expect(JSON.stringify(pending.body)).not.toContain(B_PREMIUM);

      const self = await http()
        .post(`/company-gate/quotation-drafts/${draftId}/approve`)
        .set(bearer(userB.accessToken))
        .expect(403);
      expect((self.body as { code: string }).code).toBe(
        'GATE_APPROVER_IS_THE_PREPARER',
      );
      await http()
        .post(`/company-gate/quotation-drafts/${draftId}/approve`)
        .set(bearer(userB2.accessToken))
        .expect(was201);

      const after = await http()
        .get(`/rfq-gate/rfq-insurers/${lineB1}`)
        .set(bearer(office1.accessToken))
        .expect(200);
      expect(JSON.stringify(after.body)).toContain('98765.432');
      const landed = await rawPrisma.quotation.findMany({
        where: { rfqId: rfq1, source: 'INSURER_PORTAL' },
        select: { id: true },
      });
      expect(landed).toHaveLength(1);

      // Company A, after all of it: nothing of B.
      const a = await http()
        .get(`/company-gate/requests/${gateA1}`)
        .set(bearer(userA2.accessToken))
        .expect(200);
      const text = JSON.stringify(a.body);
      expect(text).not.toContain(B_PREMIUM);
      expect(text).not.toContain(NAME_B);
    });

    it("an office never sees another office's request, and cannot act on it", async () => {
      await http()
        .get(`/rfq-gate/rfq-insurers/${lineA1}`)
        .set(bearer(office2.accessToken))
        .expect(404);
      await http()
        .get(`/rfq-gate/rfqs/${rfq1}/routes`)
        .set(bearer(office2.accessToken))
        .expect(404);
      await http()
        .post(`/rfq-gate/rfq-insurers/${lineC1}/send`)
        .set(bearer(office2.accessToken))
        .expect(404);
      await http()
        .get(`/rfq-gate/rfq-insurers/${lineA2}`)
        .set(bearer(office1.accessToken))
        .expect(404);
      // Its own is there.
      const own = await http()
        .get(`/rfq-gate/rfq-insurers/${lineA2}`)
        .set(bearer(office2.accessToken))
        .expect(200);
      expect(JSON.stringify(own.body)).not.toContain(rfq1);
      void rfq2;
    });

    it('an office person is refused every company route, whatever they hold', async () => {
      for (const path of [
        '/company-gate/requests',
        `/company-gate/requests/${gateA1}`,
        '/company-gate/figures',
      ]) {
        await http().get(path).set(bearer(office1.accessToken)).expect(403);
      }
      // …and when the codes are planted on an office role, the service still refuses by TYPE.
      const planted = await roleWith(OFFICE_2, 'PLANTED_GATE', [
        'gate.request.read',
        'gate.request.handle',
      ]);
      const intruder = await userIn(app!, OFFICE_2, planted, 'm19-o2-planted');
      const res = await http()
        .get('/company-gate/requests')
        .set(bearer(intruder.accessToken))
        .expect(403);
      expect((res.body as { code: string }).code).toBe(
        'GATE_ONLY_FOR_AN_INSURANCE_COMPANY',
      );
    });

    it("«قرارات ٩ تشرين الأول» رقم ٣٣ — a company cannot be granted a broker's code, and a brokerage cannot be granted a company's", async () => {
      const admin = await roleWith(COMPANY_A, 'ADMIN', [
        'role.read',
        'role.update',
        'permission.read',
      ]);
      const companyAdmin = await userIn(app!, COMPANY_A, admin, 'm19-a-admin');
      const refused = await http()
        .put(`/rbac/roles/${companyARole}/permissions`)
        .set(bearer(companyAdmin.accessToken))
        .send({ permissionCodes: ['gate.request.read', 'customer.read'] });
      expect(refused.status).toBe(422);
      expect((refused.body as { code: string }).code).toBe(
        'CODE_NOT_FOR_AN_INSURANCE_COMPANY',
      );

      const catalogue = await http()
        .get('/rbac/permissions')
        .set(bearer(companyAdmin.accessToken))
        .expect(200);
      const offered = (catalogue.body as { code: string; scope: string }[]).map(
        (p) => p.code,
      );
      expect(offered).toContain('gate.quotation.approve');
      expect(offered).toContain('user.manage');
      expect(offered).not.toContain('customer.read');
      expect(offered).not.toContain('rfq.read');
      expect(offered).not.toContain('commission-rate.read');
      // Exactly the company set: the twelve gate codes and the eight administration codes.
      expect(offered).toHaveLength(20);
      expect(offered.filter((c) => c.startsWith('gate.'))).toHaveLength(12);

      const officeAdmin = await roleWith(OFFICE_2, 'ADMIN', [
        'role.read',
        'role.update',
        'permission.read',
      ]);
      const office2Admin = await userIn(
        app!,
        OFFICE_2,
        officeAdmin,
        'm19-o2-adm',
      );
      const target = await roleWith(OFFICE_2, 'TARGET', ['rfq.read']);
      const crossed = await http()
        .put(`/rbac/roles/${target}/permissions`)
        .set(bearer(office2Admin.accessToken))
        .send({ permissionCodes: ['rfq.read', 'gate.request.read'] });
      expect(crossed.status).toBe(422);
      expect((crossed.body as { code: string }).code).toBe(
        'INSURANCE_COMPANY_CODE_CANNOT_BE_GRANTED',
      );
      const officeCatalogue = await http()
        .get('/rbac/permissions')
        .set(bearer(office2Admin.accessToken))
        .expect(200);
      expect(
        (officeCatalogue.body as { code: string }[]).filter((p) =>
          p.code.startsWith('gate.'),
        ),
      ).toEqual([]);
    });
  });

  /* ───────────────────────────── PLANTED BREAKAGE ───────────────────────────── */

  describe('planted breakage — the database test is not passing by accident', () => {
    it("with the read policy replaced by one that admits everybody, company A reads company B's request; restored, it does not", async () => {
      const probe = [`SELECT id FROM "GateRequest" WHERE id = '${gateB1}'`];
      expect((await asAppRole(COMPANY_A, probe)).rows).toEqual([]);
      const written = async (): Promise<string> => {
        const rows = await rawPrisma.$queryRawUnsafe<{ qual: string }[]>(
          `SELECT qual FROM pg_policies WHERE tablename = 'GateRequest' AND policyname = 'GateRequest_two_party_read'`,
        );
        return rows[0].qual;
      };
      // What the migrations left, read and not retyped: a later one adds to it, and a typed copy
      // put the older rule back under every spec that ran after this one.
      const theMigrations = await written();
      expect(theMigrations).toContain('officeErasedAt');

      await rawPrisma.$executeRawUnsafe(
        `ALTER POLICY "GateRequest_two_party_read" ON "GateRequest" USING (true)`,
      );
      try {
        const broken = await asAppRole(COMPANY_A, probe);
        expect(broken.rows.map((r) => r.id)).toEqual([gateB1]);
      } finally {
        await rawPrisma.$executeRawUnsafe(
          `ALTER POLICY "GateRequest_two_party_read" ON "GateRequest" USING (${theMigrations})`,
        );
      }
      expect((await asAppRole(COMPANY_A, probe)).rows).toEqual([]);
      // And the restored policy is byte-for-byte the migration's.
      expect(await written()).toBe(theMigrations);
    });

    it("with the api's own party filter bypassed, the database still refuses: a raw read as company A of B's notes is empty", async () => {
      const { rows } = await asAppRole(COMPANY_A, [
        `SELECT body FROM "CompanyRequestNote"`,
      ]);
      expect(rows.map((r) => r.body)).not.toContain(B_NOTE);
      const mine = await asAppRole(COMPANY_B, [
        `SELECT body FROM "CompanyRequestNote"`,
      ]);
      expect(mine.rows.map((r) => r.body)).toContain(B_NOTE);
    });
  });
});
