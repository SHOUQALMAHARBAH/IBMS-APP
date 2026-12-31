import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  removeGateFixture,
  roleWith,
  runTag,
  standUpCompany,
  standUpOffice,
  userIn,
  was201,
} from './utils/gate-fixture';
import {
  GateJourney,
  inDays,
  linkedInsurer,
  otherInsurers,
  readyToTrade,
  type Journey,
} from './utils/gate-journey';

/**
 * MODULE 19, PART 2 — THE INSURER'S PORTAL: ISSUING, over HTTP and the database, in an office and two
 * companies of its own. Each test names the item of the owner's message it proves.
 */

const RUN = runTag();
const TAG = `ZZ-M19I-${RUN}`;
const OFFICE = `zz-m19i-o-${RUN}`;
const COMPANY = `zz-m19i-c-${RUN}`;
const OTHER = `zz-m19i-x-${RUN}`;

let app: INestApplication<App>;
let go: GateJourney;
let office: Actor;
let checker: Actor;
let finance: Actor;
let underwriter: Actor;
let issuer: Actor;
let stranger: Actor;

const code = (res: { body: unknown }) => (res.body as { code?: string }).code;

interface Check {
  check: string;
  passed: boolean;
  differences: { code: string; quoted: string | null; stated: string | null }[];
}
interface Issuance {
  state: string;
  form: Record<string, unknown> | null;
  savedAt: string | null;
  faults: string[];
  checks: Check[];
  issuerIsThePricer: boolean;
  returned: { reason: string } | null;
}

const issuance = async (j: Journey, as: Actor = issuer) =>
  (
    await go
      .get(`/company-gate/requests/${j.requestId}/issuance`, as)
      .expect(200)
  ).body as Issuance;

const officeSide = async (j: Journey) =>
  (
    await go
      .get(`/rfq-gate/rfq-insurers/${j.rfqInsurerId}/issuance`, office)
      .expect(200)
  ).body as {
    state: string;
    canReceive: boolean;
    customerId: string;
    check: { missing: unknown[]; similar: unknown[] } | null;
    canReturn: boolean;
    amendmentToAgreeTo: string | null;
    officePolicy: { id: string; status: string; invoiceId: string | null };
    policies: {
      id: string;
      arrived: boolean;
      premium?: string;
      dueToCompany?: Record<string, string>;
      failedDeliveries: unknown[];
    }[];
  };

const failed = (view: Issuance) =>
  view.checks.filter((c) => !c.passed).map((c) => c.check);

beforeAll(async () => {
  app = await createTestApp();
  const own = await standUpOffice(OFFICE, TAG);
  const company = await standUpCompany(
    COMPANY,
    `شركة الإصدار التجريبية ${RUN}`,
    `${TAG} Issuing`,
  );
  const other = await standUpCompany(
    OTHER,
    `شركة أخرى تجريبية ${RUN}`,
    `${TAG} Other`,
  );
  office = await userIn(app, OFFICE, own.roleId, 'm19i-o');
  await readyToTrade(OFFICE, office.userId);
  checker = await userIn(
    app,
    OFFICE,
    await roleWith(OFFICE, 'CHECK', [
      'policy.read',
      'policy.check',
      'policy.all-owners.read',
    ]),
    'm19i-ch',
  );
  finance = await userIn(
    app,
    OFFICE,
    await roleWith(OFFICE, 'FIN', [
      'invoice.create',
      'invoice.cancel',
      'receipt.record',
    ]),
    'm19i-f',
  );
  underwriter = await userIn(app, COMPANY, company.roleId, 'm19i-u');
  issuer = await userIn(app, COMPANY, company.roleId, 'm19i-i');
  stranger = await userIn(app, OTHER, other.roleId, 'm19i-x');
  go = new GateJourney({
    app,
    office,
    underwriter,
    issuer,
    insurerId: await linkedInsurer(OFFICE, `${TAG} insurer`, COMPANY),
    others: await otherInsurers(OFFICE),
    tag: TAG,
  });
}, 300_000);

afterAll(async () => {
  await removeGateFixture([OFFICE, COMPANY, OTHER]);
  await app?.close();
}, 300_000);

describe('item 3 — no policy without a request, a valid quotation and the customer’s choice', () => {
  it('nothing is started on a request whose price nobody chose, and the database refuses the row too', async () => {
    const j = await go.chosen();
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      await tx.gateRequest.update({
        where: { id: j.requestId },
        data: { state: 'QUOTATION_SENT' },
      });
    });
    const res = await go.post(
      `/company-gate/requests/${j.requestId}/issuance/start`,
      issuer,
    );
    expect(res.status).toBe(409);
    expect(code(res)).toBe('GATE_REQUEST_NOT_IN_THAT_STATE');
  });

  it('a quotation that ended is extended first, and the extension lets the policy go', async () => {
    const j = await go.accepted();
    const savedAt = await go.fill(j);
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      await tx.gateQuotation.updateMany({
        where: { gateRequestId: j.requestId },
        data: { validUntil: new Date(`${inDays(-2)}T00:00:00.000Z`) },
      });
    });
    const held = await go.issue(j, savedAt);
    expect(held.status).toBe(422);
    expect(code(held)).toBe('GATE_POLICY_DIFFERS_FROM_THE_QUOTATION');
    expect(failed(await issuance(j))).toEqual(['APPROVALS']);

    await go
      .post(`/company-gate/requests/${j.requestId}/extend`, underwriter, {
        validUntil: inDays(15),
      })
      .expect(was201);
    const pending = await rawPrisma.companyQuotationDraft.findFirstOrThrow({
      where: { gateRequestId: j.requestId, kind: 'EXTENSION' },
      select: { id: true, status: true },
    });
    if (pending.status === 'DRAFT') {
      await go
        .post(
          `/company-gate/quotation-drafts/${pending.id}/submit`,
          underwriter,
        )
        .expect(was201);
    }
    await go
      .post(`/company-gate/quotation-drafts/${pending.id}/approve`, issuer)
      .expect(was201);
    const after = await issuance(j);
    expect(after.state).toBe('ISSUANCE_PENDING');
    expect(failed(after)).toEqual([]);
    await go.issue(j, after.savedAt!).expect(was201);
  });
});

describe('items 1, 2 and 4 — filled, compared and issued', () => {
  it('begins as the quotation; every one of the eight checks stops a policy that differs, on the company’s side', async () => {
    const j = await go.accepted();
    await go
      .post(`/company-gate/requests/${j.requestId}/issuance/start`, issuer)
      .expect(was201);
    const start = await issuance(j);
    expect(start.state).toBe('ISSUANCE_PENDING');
    expect(start.form).toMatchObject({
      premium: '1000.000',
      taxes: '160.000',
      fees: '25.000',
      inceptionDate: inDays(0),
      expiryDate: inDays(364),
    });
    // Only the file is missing, and the number nobody typed yet.
    expect(failed(start)).toEqual(['PAPERS']);
    expect(start.faults).toEqual(['POLICY_NUMBER']);

    const wrong: [string, Record<string, unknown>][] = [
      [
        'CUSTOMER',
        {
          parties: [
            {
              role: 'INSURED',
              fullName: 'شخص آخر',
              address: null,
              sharePercent: null,
            },
          ],
        },
      ],
      ['COVERAGE', { namedPerils: ['FIRE'] }],
      ['LIMITS', { deductible: '100.000' }],
      ['EXCLUSIONS', { exclusions: '' }],
      ['PERIOD', { expiryDate: inDays(300) }],
      [
        'PRICE',
        {
          premium: '990.000',
          instalments: [{ amount: '1175.000', dueDate: inDays(1) }],
        },
      ],
    ];
    for (const [check, change] of wrong) {
      const { form } = await issuance(j);
      const savedAt = await go.fill(j, {
        ...start.form,
        policyNumber: form!.policyNumber || `P-${RUN}-1`,
        ...change,
      });
      const view = await issuance(j);
      expect(failed(view), check).toEqual([check]);
      const res = await go.issue(j, savedAt);
      expect(res.status, check).toBe(422);
      expect(code(res), check).toBe('GATE_POLICY_DIFFERS_FROM_THE_QUOTATION');
    }
    // No policy row, no file at the office, and nothing said there.
    expect(
      await rawPrisma.gatePolicy.count({
        where: { gateRequestId: j.requestId },
      }),
    ).toBe(0);
    expect((await officeSide(j)).policies).toEqual([]);
  });

  it('the one who priced does not issue, until the company declares combined duties', async () => {
    const j = await go.accepted();
    const savedAt = await go.fill(j);
    expect((await issuance(j, underwriter)).issuerIsThePricer).toBe(true);
    const path = `/company-gate/requests/${j.requestId}/issuance/issue`;
    const refused = await go.post(path, underwriter, { savedAt });
    expect(refused.status).toBe(403);
    expect(code(refused)).toBe('GATE_ISSUER_IS_THE_PRICER');
    await rawPrisma.organization.update({
      where: { id: COMPANY },
      data: { pricingApprovalMode: 'COMBINED' },
    });
    try {
      await go.post(path, underwriter, { savedAt }).expect(was201);
    } finally {
      await rawPrisma.organization.update({
        where: { id: COMPANY },
        data: { pricingApprovalMode: 'SEGREGATED' },
      });
    }
  });

  it('two people at once: the second save, and an issue of what changed since, are both refused', async () => {
    const j = await go.accepted();
    const first = await go.fill(j);
    const second = await go.fill(j, { otherwise: undefined });
    expect(second).not.toBe(first);
    const { form } = await issuance(j);
    const stale = await go.put(
      `/company-gate/requests/${j.requestId}/issuance/draft`,
      underwriter,
      { form, savedAt: first },
    );
    expect(stale.status).toBe(409);
    expect(code(stale)).toBe('GATE_POLICY_DRAFT_CHANGED_MEANWHILE');
    const late = await go.issue(j, first);
    expect(late.status).toBe(409);
    expect(code(late)).toBe('GATE_POLICY_DRAFT_CHANGED_MEANWHILE');
    await go.issue(j, second).expect(was201);
  });

  it('each move records who and when, and the state travels to the office by itself', async () => {
    const j = await go.issued();
    const events = await rawPrisma.gateRequestEvent.findMany({
      where: { gateRequestId: j.requestId },
      orderBy: { occurredAt: 'asc' },
      select: { toState: true, actorSide: true, actorName: true },
    });
    expect(events.slice(-3).map((e) => [e.toState, e.actorSide])).toEqual([
      ['ISSUANCE_PENDING', 'COMPANY'],
      ['POLICY_ISSUED', 'COMPANY'],
      ['SENT_TO_BROKER', 'SYSTEM'],
    ]);
    expect(events.at(-2)!.actorName).toBeTruthy();
    expect((await officeSide(j)).state).toBe('SENT_TO_BROKER');
  });
});

describe('item 6 — the number, and the delivery', () => {
  it('a number this company already used is refused; another company may use the same', async () => {
    const number = `P-${RUN}-SAME`;
    await go.issued({ policyNumber: number });
    const second = await go.accepted();
    const res = await go.issue(
      second,
      await go.fill(second, { policyNumber: ` ${number.toLowerCase()} ` }),
    );
    expect(res.status).toBe(409);
    expect(code(res)).toBe('GATE_POLICY_NUMBER_ALREADY_USED');
  });

  it('a file that does not arrive whole is shown to both sides and sent again by a person', async () => {
    const j = await go.accepted();
    const savedAt = await go.fill(j);
    // The sealed bytes the company kept are damaged on their way.
    const draft = await rawPrisma.companyPolicyDraft.findFirstOrThrow({
      where: { gateRequestId: j.requestId },
      select: { fileDocumentId: true },
    });
    await go.issue(j, savedAt).expect(was201);
    expect(draft.fileDocumentId).not.toBeNull();
    const { id } = await go.lastPolicy(j);
    const delivered = await rawPrisma.gatePolicy.findUniqueOrThrow({
      where: { id },
      select: { deliveredAt: true },
    });
    expect(delivered.deliveredAt).not.toBeNull();
    const again = await go.post(
      `/company-gate/policies/${id}/send-again`,
      issuer,
    );
    expect(again.status).toBe(422);
    expect(code(again)).toBe('GATE_POLICY_NOTHING_TO_SEND_AGAIN');

    // The same policy as one whose file was damaged on the way.
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      await tx.gatePolicy.update({
        where: { id },
        data: { deliveredAt: null },
      });
      await tx.gateDelivery.deleteMany({ where: { gatePolicyId: id } });
      await tx.gateRequest.update({
        where: { id: j.requestId },
        data: { state: 'POLICY_ISSUED' },
      });
      await tx.$executeRawUnsafe(
        `UPDATE "GateDocument" SET sha256 = repeat('0', 64) WHERE "gatePolicyId" = $1`,
        id,
      );
    });
    const waiting = await officeSide(j);
    expect(waiting.state).toBe('POLICY_ISSUED');
    expect(waiting.canReceive).toBe(false);
    expect(waiting.policies[0].arrived).toBe(false);
    expect(waiting.policies[0].failedDeliveries).toHaveLength(1);
    // Until it arrives the office is told one is coming, and none of its terms.
    expect(waiting.policies[0].premium).toBeUndefined();
    const early = await go.receive(id);
    expect(early.status).toBe(422);
    expect(code(early)).toBe('GATE_POLICY_HAS_NOT_ARRIVED');

    await go
      .post(`/company-gate/policies/${id}/send-again`, issuer, {
        paperId: await go.upload(issuer),
      })
      .expect(was201);
    const arrived = await officeSide(j);
    expect(arrived.state).toBe('SENT_TO_BROKER');
    expect(arrived.canReceive).toBe(true);
    expect(arrived.customerId).toBe(j.customerId);
  });
});

describe('item 5 — it lands in the office', () => {
  it('as an ordinary policy marked as the company’s, with its file, its instalments and its invoice, nothing retyped', async () => {
    const j = await go.received({
      instalments: [
        { amount: '600.000', dueDate: inDays(1) },
        { amount: '585.000', dueDate: inDays(40) },
      ],
      splitReason: 'طلب العميل الدفع على دفعتين',
    });
    const policy = await rawPrisma.policy.findUniqueOrThrow({
      where: { id: j.policyId },
      include: {
        invoices: {
          include: { instalments: { orderBy: { sequence: 'asc' } } },
        },
        documents: true,
        schedules: true,
        parties: true,
      },
    });
    expect(policy).toMatchObject({
      status: 'ISSUED',
      source: 'INSURER_PORTAL',
      gatePolicyId: j.gatePolicyId,
      placedByUserId: office.userId,
    });
    expect(policy.issuedPremium!.toFixed(3)).toBe('1000.000');
    expect(policy.invoices).toHaveLength(1);
    const [invoice] = policy.invoices;
    expect(invoice.taxAmount.toFixed(3)).toBe('160.000');
    expect(invoice.feesAmount.toFixed(3)).toBe('25.000');
    expect(invoice.totalAmount.toFixed(3)).toBe('1185.000');
    expect(invoice.instalments.map((n) => n.amount.toFixed(3))).toEqual([
      '600.000',
      '585.000',
    ]);
    expect(policy.documents.map((d) => d.category)).toContain('POLICY');
    // Stored as the words of the list, as module 7 stores them.
    expect(JSON.stringify(policy.schedules)).toContain('حريق');
    const view = await officeSide(j);
    expect(view.state).toBe('COMPLETED');
    // Item 8 — three figures and their total, gross; no commission taken off any of them.
    expect(view.policies[0].dueToCompany).toMatchObject({
      premium: '1000',
      tax: '160',
      fees: '25',
      total: '1185',
    });
    const twice = await go.receive(j.gatePolicyId);
    expect(twice.status).toBe(409);
    expect(code(twice)).toBe('GATE_POLICY_ALREADY_RECEIVED');
  });

  it('what art. 7 is missing is said before it is accepted, and asks a reason', async () => {
    const j = await go.issued();
    const { id } = await go.lastPolicy(j);
    const bare = await go.receive(id, { missingContentReason: undefined });
    expect(bare.status).toBeGreaterThanOrEqual(400);
    expect(code(bare)).toMatch(/^POLICY_/);
    // The screen reads what is missing, and that no other policy resembles this one.
    const { check } = await officeSide(j);
    expect(check?.missing).not.toEqual([]);
    expect(check?.similar).toEqual([]);
    expect(
      await rawPrisma.policy.count({
        where: { opportunityId: j.opportunityId, status: 'ISSUED' },
      }),
    ).toBe(0);
    // The same act with the reason goes on from the placement the first one left.
    await go.receive(id).expect(was201);
    expect(
      await rawPrisma.policy.count({
        where: { opportunityId: j.opportunityId },
      }),
    ).toBe(1);
  });

  it('the office’s own check runs against the quotation; what the company stated is not edited, and a mistake goes back with a reason', async () => {
    const j = await go.received();
    const typed = await go.post(`/policies/${j.policyId}/issuance`, office, {
      policyNumber: 'X',
    });
    expect([400, 404, 409, 422]).toContain(typed.status);

    // The database itself refuses to move what the company stated.
    await expect(
      rawPrisma.policy.update({
        where: { id: j.policyId },
        data: { issuedPremium: '900.000' },
      }),
    ).rejects.toThrow(/company/i);

    const short = await go.post(
      `/rfq-gate/policies/${j.gatePolicyId}/return`,
      checker,
      { reason: 'خطأ' },
    );
    expect(short.status).toBe(400);
    await go
      .post(`/rfq-gate/policies/${j.gatePolicyId}/return`, checker, {
        reason: 'رقم الهيكل في الوثيقة ناقص رقماً واحداً',
      })
      .expect(was201);
    const back = await issuance(j);
    expect(back.state).toBe('ISSUANCE_PENDING');
    expect(back.returned?.reason).toBe(
      'رقم الهيكل في الوثيقة ناقص رقماً واحداً',
    );

    // While it is with the company it is not checked or activated here.
    const check = await go.post(
      `/policies/${j.policyId}/checking`,
      checker,
      {},
    );
    expect(check.status).toBeGreaterThanOrEqual(400);

    // A corrected version: the same number, a note of what was corrected, and the same office policy.
    const first = await rawPrisma.gatePolicy.findUniqueOrThrow({
      where: { id: j.gatePolicyId },
      select: { policyNumber: true },
    });
    const bare = await go.issue(
      j,
      await go.fill(j, { policyNumber: first.policyNumber }),
    );
    expect(code(bare)).toBe('GATE_POLICY_FORM_INCOMPLETE');
    await go
      .issue(
        j,
        await go.fill(j, {
          policyNumber: first.policyNumber,
          correctionNote: 'صُحِّح رقم الهيكل كما طلب المكتب',
        }),
      )
      .expect(was201);
    const second = await go.lastPolicy(j);
    expect(second.id).not.toBe(j.gatePolicyId);
    await go.receive(second.id).expect(was201);
    const after = await rawPrisma.policy.findMany({
      where: { opportunityId: j.opportunityId },
      select: { id: true, gatePolicyId: true, invoices: true },
    });
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: j.policyId, gatePolicyId: second.id });
    // The figures did not move, so the invoice is the same one.
    expect(after[0].invoices).toHaveLength(1);
  });

  it('a corrected version with another day of issue takes the commission of that day (module 9)', async () => {
    const j = await go.received();
    const commission = async () => {
      const [entry, invoice] = await Promise.all([
        rawPrisma.commissionLedgerEntry.findUnique({
          where: { policyId: j.policyId },
        }),
        rawPrisma.invoice.findFirstOrThrow({
          where: { policyId: j.policyId, status: { not: 'CANCELLED' } },
        }),
      ]);
      return [
        entry?.ratePercent?.toFixed(2) ?? null,
        entry?.amount.toFixed(3) ?? null,
        invoice.commissionAmount?.toFixed(3) ?? null,
      ];
    };
    expect(await commission()).toEqual(['12.00', '120.000', '120.000']);
    const { insurerId } = await rawPrisma.policy.findUniqueOrThrow({
      where: { id: j.policyId },
      select: { insurerId: true },
    });
    const correct = async (issuedOn: string) => {
      const { id, policyNumber } = await rawPrisma.gatePolicy.findFirstOrThrow({
        where: { gateRequestId: j.requestId },
        orderBy: { versionNumber: 'desc' },
      });
      await go
        .post(`/rfq-gate/policies/${id}/return`, checker, {
          reason: 'يوم إصدار الوثيقة مكتوب خطأ',
        })
        .expect(was201);
      const form = {
        policyNumber,
        issuedOn,
        correctionNote: 'صُحِّح يوم الإصدار',
      };
      await go.issue(j, await go.fill(j, form)).expect(was201);
      await go.receive((await go.lastPolicy(j)).id).expect(was201);
    };
    const window = await rawPrisma.commissionAgreement.findFirstOrThrow({
      where: { insurerId },
    });
    // The rate was another one until the day before yesterday.
    await rawPrisma.commissionAgreement.update({
      where: { id: window.id },
      data: { effectiveFrom: new Date(`${inDays(-1)}T00:00:00.000Z`) },
    });
    const earlier = await rawPrisma.commissionAgreement.create({
      data: {
        organizationId: OFFICE,
        insurerId,
        insuranceLine: window.insuranceLine,
        insuranceLineId: window.insuranceLineId,
        ratePercent: '8.00',
        effectiveFrom: new Date(`${inDays(-6)}T00:00:00.000Z`),
        effectiveTo: new Date(`${inDays(-1)}T00:00:00.000Z`),
      },
    });
    await correct(inDays(-4));
    expect(await commission()).toEqual(['8.00', '80.000', '80.000']);
    // A day with no rate at all: it waits for one again, and the invoice says so.
    await correct(inDays(-20));
    expect(await commission()).toEqual([null, null, null]);
    await rawPrisma.commissionAgreement.delete({ where: { id: earlier.id } });
    await rawPrisma.commissionAgreement.update({
      where: { id: window.id },
      data: { effectiveFrom: new Date(Date.UTC(2020, 0, 1)) },
    });
  });

  it('a policy is not typed by hand once the company has issued it', async () => {
    const j = await go.issued();
    const placed = await go
      .post('/policies', office, {
        opportunityId: j.opportunityId,
        inceptionDate: inDays(0),
        expiryDate: inDays(364),
      })
      .expect(was201);
    const res = await go.post(
      `/policies/${(placed.body as { id: string }).id}/issuance`,
      office,
      {
        policyNumber: `HAND-${RUN}`,
        issuedPremium: '1000.000',
        schedule: {
          limits: {},
          sumsInsured: {},
          namedPerils: [],
          extensions: [],
        },
        documents: [
          {
            category: 'POLICY',
            classification: 'HIGHLY_CONFIDENTIAL',
            paperId: await go.upload(office),
          },
        ],
      },
    );
    expect(code(res)).toBe('POLICY_ARRIVED_FROM_THE_COMPANY');
  });

  it('a policy whose insurer has no recorded rate is invoiced all the same, and its commission waits (module 9 item 13)', async () => {
    await rawPrisma.commissionAgreement.updateMany({
      where: { organizationId: OFFICE },
      data: { effectiveFrom: new Date(`${inDays(30)}T00:00:00.000Z`) },
    });
    const j = await go.issued();
    const { id } = await go.lastPolicy(j);
    const res = await go.receive(id).expect(was201);
    expect(
      (res.body as { invoiceWaitsFor: string | null }).invoiceWaitsFor,
    ).toBe(null);
    await rawPrisma.commissionAgreement.updateMany({
      where: { organizationId: OFFICE },
      data: { effectiveFrom: new Date(Date.UTC(2020, 0, 1)) },
    });
    const invoice = await rawPrisma.invoice.findFirstOrThrow({
      where: { policy: { is: { opportunityId: j.opportunityId } } },
    });
    expect(invoice.commissionAmount).toBeNull();
    expect(invoice.taxAmount.toFixed(3)).toBe('160.000');
    expect(invoice.feesAmount.toFixed(3)).toBe('25.000');
    // Cancelled, it waits with finance again with the company's figures already there.
    await go
      .post(`/invoices/${invoice.id}/cancellation`, finance, {
        reason: 'صدرت الفاتورة بتاريخ استحقاق خطأ',
      })
      .expect(was201);
    const waiting = await go
      .get('/invoices/policies-to-invoice', finance)
      .expect(200);
    expect(JSON.stringify(waiting.body)).toContain('1185');
    // What finance types is not what the invoice carries: the company stated it.
    const raised = await go
      .post('/invoices', finance, {
        policyId: invoice.policyId,
        dueDate: inDays(30),
        taxAmount: '1.000',
        feesAmount: '1.000',
      })
      .expect(was201);
    expect(raised.body).toMatchObject({
      taxAmount: '160.000',
      feesAmount: '25.000',
    });
  });
});

describe("a file left behind in the company's own form (owner decision 241/5)", () => {
  it('is found again by whoever sent it, and stops waiting once it is saved', async () => {
    const j = await go.accepted();
    await go
      .post(`/company-gate/requests/${j.requestId}/issuance/start`, issuer)
      .expect(was201);
    const id = await go.upload(issuer, 'policy.pdf', {
      formPath: `/company-gate/${j.requestId}?tab=issuance`,
      boxName: 'policyFile',
    });
    const waiting = async () =>
      (await go.get(`/papers/unsaved?ids=${id}`, issuer).expect(200))
        .body as Record<string, unknown>;
    expect(await waiting()).toMatchObject({
      waiting: [{ id, boxName: 'policyFile' }],
      gone: [],
    });
    const view = (
      await go
        .get(`/company-gate/requests/${j.requestId}/issuance`, issuer)
        .expect(200)
    ).body as { form: unknown; savedAt: string | null };
    await go
      .put(`/company-gate/requests/${j.requestId}/issuance/draft`, issuer, {
        form: view.form,
        paperId: id,
        savedAt: view.savedAt,
      })
      .expect(200);
    expect(await waiting()).toEqual({ waiting: [], gone: [id] });
  });
});

describe('another company and another office', () => {
  it('reach none of it, by the same answer as a thing that does not exist', async () => {
    const j = await go.received();
    const missing = '00000000-0000-4000-8000-000000000000';
    for (const [path, body] of [
      [`/company-gate/requests/%/issuance/start`, {}],
      [`/company-gate/policies/%/send-again`, {}],
      [`/company-gate/policies/%/renewal-notices`, { wishesToRenew: false }],
      [
        `/company-gate/policies/%/receipts`,
        { amount: '1.000', receivedOn: inDays(0) },
      ],
    ] as const) {
      const id = path.includes('requests') ? j.requestId : j.gatePolicyId;
      const theirs = await go.post(path.replaceAll('%', id), stranger, body);
      const none = await go.post(path.replaceAll('%', missing), stranger, body);
      expect(theirs.status, path).toBe(404);
      expect(theirs.body, path).toEqual(none.body);
    }
    const book = await go.get('/company-gate/policies', stranger).expect(200);
    expect(book.body).toEqual([]);
  });
});
