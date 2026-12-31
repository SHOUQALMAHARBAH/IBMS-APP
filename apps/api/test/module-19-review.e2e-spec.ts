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
  OFFER,
  inDays,
  linkedInsurer,
  otherInsurers,
  readyToTrade,
  type Journey,
} from './utils/gate-journey';

/**
 * MODULE 19, PART 2 — WHAT AN INDEPENDENT REVIEW FOUND WHILE EVERY RUN WAS GREEN. One test each, over HTTP
 * and the database; every one of them fails on the code before its repair.
 */

const RUN = runTag();
const TAG = `ZZ-M19R-${RUN}`;
const OFFICE = `zz-m19r-o-${RUN}`;
const COMPANY = `zz-m19r-c-${RUN}`;
const OTHER = `zz-m19r-x-${RUN}`;

let app: INestApplication<App>;
let go: GateJourney;
let office: Actor;
let finance: Actor;
let underwriter: Actor;
let issuer: Actor;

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
    check: { similar: unknown[] } | null;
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

beforeAll(async () => {
  app = await createTestApp();
  const own = await standUpOffice(OFFICE, TAG);
  const company = await standUpCompany(
    COMPANY,
    `شركة الإصدار التجريبية ${RUN}`,
    `${TAG} Issuing`,
  );
  await standUpCompany(OTHER, `شركة أخرى تجريبية ${RUN}`, `${TAG} Other`);
  office = await userIn(app, OFFICE, own.roleId, 'm19r-o');
  await readyToTrade(OFFICE, office.userId);
  finance = await userIn(
    app,
    OFFICE,
    await roleWith(OFFICE, 'FIN', [
      'invoice.create',
      'invoice.cancel',
      'receipt.record',
    ]),
    'm19r-f',
  );
  underwriter = await userIn(app, COMPANY, company.roleId, 'm19r-u');
  issuer = await userIn(app, COMPANY, company.roleId, 'm19r-i');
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

/** A price of the request written again, by whom, and what became of it. */
const revise = async (j: Journey, overrides: object = {}) => {
  const res = await go
    .post(
      `/company-gate/requests/${j.requestId}/quotation-drafts`,
      underwriter,
      {
        ...OFFER,
        premium: '1100.000',
        quotationNumber: `R-${j.requestId.slice(0, 8)}`,
        validUntil: inDays(20),
        ...overrides,
      },
    )
    .expect(was201);
  return (res.body as { drafts: { id: string; status: string }[] }).drafts.find(
    (d) => d.status === 'DRAFT',
  )!.id;
};
const draftPath = (id: string) => `/company-gate/quotation-drafts/${id}`;
const officePolicyOf = (j: Journey) =>
  rawPrisma.policy.findFirstOrThrow({
    where: { opportunityId: j.opportunityId },
    select: { id: true, gatePolicyId: true, status: true },
  });

describe('1 — a price that changed after the customer chose needs his agreement', () => {
  it('a revision written before he chose is an amendment after it, and the database refuses it as anything else', async () => {
    let waiting = '';
    const j = await go.chosen({}, async (requestId) => {
      waiting = await revise({ requestId } as Journey);
    });
    const chosen = await rawPrisma.gateQuotation.findFirstOrThrow({
      where: { gateRequestId: j.requestId },
    });
    expect(chosen.customerAgreedAt).not.toBeNull();
    const refused = await go.post(`${draftPath(waiting)}/submit`, underwriter);
    expect(code(refused)).toBe('GATE_PRICE_IS_AN_AMENDMENT_NOW');

    const figures = {
      ...OFFER,
      premium: '1100.000',
      quotationNumber: `R-${j.requestId.slice(0, 8)}`,
      validUntil: inDays(20),
    };
    const bare = await go.patch(draftPath(waiting), underwriter, figures);
    expect(code(bare)).toBe('GATE_AMENDMENT_NEEDS_A_REASON');
    const saved = await go.patch(draftPath(waiting), underwriter, {
      ...figures,
      amendmentReason: 'أضاف العميل سائقاً ثانياً بعد الاختيار',
    });
    expect(saved.status).toBe(200);
    await go.post(`${draftPath(waiting)}/submit`, underwriter).expect(was201);
    await go.post(`${draftPath(waiting)}/approve`, issuer).expect(was201);
    const [last] = await rawPrisma.gateQuotation.findMany({
      where: { gateRequestId: j.requestId },
      orderBy: { versionNumber: 'desc' },
    });
    expect(last).toMatchObject({ kind: 'AMENDMENT', customerAgreedAt: null });
    expect((await officeSide(j)).amendmentToAgreeTo).toBe(last.id);

    await expect(
      rawPrisma.gateQuotation.create({
        data: {
          officeOrganizationId: last.officeOrganizationId,
          companyOrganizationId: last.companyOrganizationId,
          gateRequestId: j.requestId,
          versionNumber: last.versionNumber + 1,
          kind: 'REVISION',
          quotationNumber: last.quotationNumber,
          premium: '1.000',
          total: '1.000',
          validUntil: last.validUntil,
          approvedAt: new Date(),
        },
      }),
    ).rejects.toThrow(/another price is an amendment/);
  });

  it('one approved at the very moment he chooses does not pass him: submitted before, it is refused after', async () => {
    let waiting = '';
    await go.chosen({}, async (requestId) => {
      waiting = await revise({ requestId } as Journey);
      await go.post(`${draftPath(waiting)}/submit`, underwriter).expect(was201);
    });
    const refused = await go.post(`${draftPath(waiting)}/approve`, issuer);
    expect(code(refused)).toBe('GATE_PRICE_IS_AN_AMENDMENT_NOW');
    // Returned, it is opened again and becomes the amendment it is.
    await go
      .post(`${draftPath(waiting)}/return`, issuer, {
        reason: 'اختار العميل السعر السابق، فاكتب سبب التعديل',
      })
      .expect(was201);
  });
});

describe('2 — whoever wrote the figures last is who prepared the price', () => {
  it('a colleague who rewrites a draft does not approve it', async () => {
    let refused: { body: unknown } = { body: {} };
    let approved = 0;
    await go.chosen({}, async (requestId) => {
      const id = await revise({ requestId } as Journey);
      const saved = await go.patch(draftPath(id), issuer, {
        ...OFFER,
        premium: '1111.000',
        quotationNumber: `R-${requestId.slice(0, 8)}`,
        validUntil: inDays(20),
      });
      expect(saved.status).toBe(200);
      await go.post(`${draftPath(id)}/submit`, issuer).expect(was201);
      refused = await go.post(`${draftPath(id)}/approve`, issuer);
      // …and the one who began it may: the figures are not theirs any more.
      approved = (await go.post(`${draftPath(id)}/approve`, underwriter))
        .status;
    });
    expect(code(refused)).toBe('GATE_APPROVER_IS_THE_PREPARER');
    expect(approved).toBe(201);
  });
});

describe('an extension moves the last day and nothing else', () => {
  it('a price changed on it is refused, and the same figures with a later day are taken', async () => {
    const statuses: Record<string, string | number | undefined> = {};
    await go.chosen({}, async (requestId) => {
      await go
        .post(`/company-gate/requests/${requestId}/extend`, underwriter, {
          validUntil: inDays(25),
        })
        .expect(was201);
      const { id, premium, fees, taxes, ...rest } =
        await rawPrisma.companyQuotationDraft.findFirstOrThrow({
          where: { gateRequestId: requestId, kind: 'EXTENSION' },
        });
      const same = {
        quotationNumber: rest.quotationNumber,
        premium: premium.toFixed(3),
        fees: fees.toFixed(3),
        taxes: taxes.toFixed(3),
        sumsInsured: rest.sumsInsured ?? undefined,
        namedPerils: rest.namedPerils,
        extensions: rest.extensions,
        limits: rest.limits ?? undefined,
        deductible: rest.deductible?.toFixed(3),
        exclusions: rest.exclusions ?? undefined,
        conditions: rest.conditions ?? undefined,
        validUntil: inDays(26),
      };
      statuses.dearer = code(
        await go.patch(draftPath(id), underwriter, {
          ...same,
          premium: '1999.000',
        }),
      );
      statuses.later = (
        await go.patch(draftPath(id), underwriter, same)
      ).status;
      await go.post(`${draftPath(id)}/submit`, underwriter).expect(was201);
      await go.post(`${draftPath(id)}/approve`, issuer).expect(was201);
    });
    expect(statuses).toEqual({
      dearer: 'GATE_EXTENSION_MOVES_ONLY_THE_DATE',
      later: 200,
    });
  });
});

describe('3 — a receive that stopped half way is finished whole', () => {
  it('a policy marked as the company’s with no terms on it gets its terms, its file and its invoice', async () => {
    const j = await go.issued();
    const { id: gatePolicyId } = await go.lastPolicy(j);
    const placed = await go
      .post('/policies', office, {
        opportunityId: j.opportunityId,
        inceptionDate: inDays(0),
        expiryDate: inDays(364),
      })
      .expect(was201);
    const policyId = (placed.body as { id: string }).id;
    // What a stopped receive leaves: the mark, the number and the premium, and no terms, file or invoice.
    const { policyNumber, premium } =
      await rawPrisma.gatePolicy.findUniqueOrThrow({
        where: { id: gatePolicyId },
        select: { policyNumber: true, premium: true },
      });
    await rawPrisma.policy.update({
      where: { id: policyId },
      data: {
        gatePolicyId,
        source: 'INSURER_PORTAL',
        status: 'ISSUED',
        policyNumber,
        issuedPremium: premium,
      },
    });
    await go.receive(gatePolicyId).expect(was201);
    const whole = await rawPrisma.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: {
        status: true,
        schedules: { select: { id: true } },
        invoices: { select: { id: true } },
      },
    });
    expect(whole.status).toBe('ISSUED');
    expect(whole.schedules).toHaveLength(1);
    expect(whole.invoices).toHaveLength(1);
  });

  it('a person added without a name stops the issue at the company, where it can be put right', async () => {
    const j = await go.accepted();
    const savedAt = await go.fill(j, {
      parties: [
        {
          role: 'INSURED',
          fullName: j.customerName,
          address: null,
          sharePercent: null,
        },
        {
          role: 'BENEFICIARY',
          fullName: '',
          address: 'عمّان',
          sharePercent: null,
        },
      ],
    });
    const res = await go.issue(j, savedAt);
    expect(code(res)).toBe('GATE_POLICY_FORM_INCOMPLETE');
    expect((await issuance(j)).faults).toContain('PARTY_WITHOUT_A_NAME');
  });
});

describe('6 — an insured life is offered on insurance of persons only', () => {
  it('a motor policy with one is refused at the company, not when the office receives it', async () => {
    const j = await go.accepted();
    const person = { address: null, sharePercent: null };
    const savedAt = await go.fill(j, {
      parties: [
        { role: 'INSURED', fullName: j.customerName, ...person },
        { role: 'LIFE_INSURED', fullName: 'شخص مؤمَّن على حياته', ...person },
      ],
    });
    const res = await go.issue(j, savedAt);
    expect(code(res)).toBe('POLICY_LIFE_INSURED_ONLY_FOR_PERSONS');
    expect(
      ((await issuance(j)) as unknown as { mayHaveAnInsuredLife: boolean })
        .mayHaveAnInsuredLife,
    ).toBe(false);
  });
});

describe('7 and 8 — a policy that went back waits for the corrected version', () => {
  it('no invoice is raised on it, nobody receives it, and no check moves it', async () => {
    const j = await go.issued();
    const { id } = await go.lastPolicy(j);
    await go.receive(id).expect(was201);
    const { id: policyId } = await officePolicyOf(j);
    // Its invoice was raised as it landed; the office cancels it, so the policy waits for another.
    const invoice = await rawPrisma.invoice.findFirstOrThrow({
      where: { policyId },
      select: { id: true },
    });
    await go
      .post(`/invoices/${invoice.id}/cancellation`, finance, {
        reason: 'تصدر من جديد بعد مراجعة أرقامها',
      })
      .expect(was201);
    const waiting = async () =>
      JSON.stringify(
        (await go.get('/invoices/policies-to-invoice', finance).expect(200))
          .body,
      );
    expect(await waiting()).toContain(policyId);
    await go
      .post(`/rfq-gate/policies/${id}/return`, office, {
        reason: 'مبلغ الضريبة في الوثيقة غير صحيح',
      })
      .expect(was201);
    expect(await waiting()).not.toContain(policyId);
    const raised = await go.post('/invoices', finance, {
      policyId,
      dueDate: inDays(30),
      taxAmount: '160.000',
    });
    expect(code(raised)).toBe('GATE_POLICY_WAS_RETURNED');
    const received = await go.receive(id);
    expect(code(received)).toBe('GATE_POLICY_WAS_RETURNED');
    await expect(
      rawPrisma.policy.update({
        where: { id: policyId },
        data: { status: 'VERIFIED' },
      }),
    ).rejects.toThrow(/went back to the company/);
  });

  it('two people at once, one receiving and one returning: one of them wins, and the two sides agree', async () => {
    const j = await go.issued();
    const { id } = await go.lastPolicy(j);
    const answers = await Promise.all([
      go.receive(id),
      go.post(`/rfq-gate/policies/${id}/return`, office, {
        reason: 'أُعيدت في اللحظة نفسها التي استُلمت فيها',
      }),
    ]);
    for (const a of answers) expect([201, 409, 422]).toContain(a.status);
    const row = await rawPrisma.gatePolicy.findUniqueOrThrow({ where: { id } });
    const request = await rawPrisma.gateRequest.findUniqueOrThrow({
      where: { id: j.requestId },
    });
    expect(request.state).toBe(
      row.returnedAt !== null ? 'ISSUANCE_PENDING' : 'COMPLETED',
    );
  });
});

describe('10 — a receipt belongs to the policy, not to one version of it', () => {
  it('what the company received before a correction is still received after it', async () => {
    const j = await go.received();
    await go
      .post(`/company-gate/policies/${j.gatePolicyId}/receipts`, issuer, {
        amount: '700.000',
        receivedOn: inDays(0),
      })
      .expect(was201);
    await go
      .post(`/rfq-gate/policies/${j.gatePolicyId}/return`, office, {
        reason: 'اسم المستفيد مكتوب بغير ما في الهوية',
      })
      .expect(was201);
    await go
      .issue(
        j,
        await go.fill(j, { correctionNote: 'صُحِّح الاسم كما طلب المكتب' }),
      )
      .expect(was201);
    const second = await go.lastPolicy(j);
    const mine = (
      (await go.get('/company-gate/policies', issuer).expect(200)).body as {
        id: string;
        money: Record<string, string>;
      }[]
    ).find((p) => p.id === second.id)!;
    expect(mine.money).toEqual({
      due: '1185.000',
      received: '700.000',
      open: '485.000',
    });
    const over = await go.post(
      `/company-gate/policies/${second.id}/receipts`,
      issuer,
      { amount: '500.000', receivedOn: inDays(0) },
    );
    expect(code(over)).toBe('GATE_RECEIPT_ABOVE_WHAT_IS_DUE');
  });
});

describe('12 — a paper of the portal is a paper of a customer', () => {
  it('whoever may not open the customer does not open his paper by its number', async () => {
    const j = await go.issued();
    const paper = await rawPrisma.gateDocument.findFirstOrThrow({
      where: { gateRequestId: j.requestId },
      select: { id: true },
    });
    const elsewhere = await userIn(
      app,
      OFFICE,
      await roleWith(OFFICE, 'OWN', ['rfq.read']),
      'm19r-own',
    );
    expect(
      (await go.get(`/rfq-gate/documents/${paper.id}/file`, elsewhere)).status,
    ).toBe(404);
    expect(
      (await go.get(`/rfq-gate/documents/${paper.id}/file`, office)).status,
    ).toBe(200);
  });
});
