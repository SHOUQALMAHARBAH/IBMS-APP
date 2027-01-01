import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { Prisma } from '@ibms/db';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  ALL_GATE_CODES,
  removeGateFixture,
  roleWith,
  runTag,
  standUpCompany,
  standUpOffice,
  userIn,
  was201,
} from './utils/gate-fixture';
import {
  activate,
  GateJourney,
  inDays,
  linkedInsurer,
  otherInsurers,
  readyToTrade,
} from './utils/gate-journey';

/**
 * MODULE 19, PART 2 — WHAT COMES AFTER THE POLICY: changes and a cancellation (item 7), the money (8), the
 * papers (9), what the company says of itself (10), its figures (11) and its renewal notice (12).
 */

const RUN = runTag();
const TAG = `ZZ-M19A-${RUN}`;
const OFFICE = `zz-m19a-o-${RUN}`;
const COMPANY = `zz-m19a-c-${RUN}`;
const OTHER = `zz-m19a-x-${RUN}`;
/** A company's own codes without the one a test takes away. */
const without = (...codes: string[]) =>
  ALL_GATE_CODES.filter((c) => !codes.includes(c));

let app: INestApplication<App>;
let go: GateJourney;
let office: Actor;
let desk: Actor;
let finance: Actor;
let underwriter: Actor;
let issuer: Actor;
let stranger: Actor;

const code = (res: { body: unknown }) => (res.body as { code?: string }).code;

interface Row {
  id: string;
  coverage: { sumInsuredKinds: { code: string }[] };
  total: string;
  ended: boolean;
  money: { due: string; received: string; open: string };
  receipts: { id: string; withdrawnReason: string | null }[];
  changes: {
    id: string;
    state: string;
    isCancellation: boolean;
  }[];
}
const book = async (as: Actor = issuer) =>
  (await go.get('/company-gate/policies', as).expect(200)).body as Row[];
const inBook = async (gatePolicyId: string) =>
  (await book()).find((r) => r.id === gatePolicyId)!;

const activePolicy = async (form: Record<string, unknown> = {}) => {
  const j = await go.received(form);
  await activate(go, j.policyId, desk);
  return j;
};

beforeAll(async () => {
  app = await createTestApp();
  const own = await standUpOffice(OFFICE, TAG);
  const company = await standUpCompany(
    COMPANY,
    `شركة ما بعد الإصدار ${RUN}`,
    `${TAG} After`,
  );
  const other = await standUpCompany(OTHER, `شركة أخرى ${RUN}`, `${TAG} Other`);
  office = await userIn(app, OFFICE, own.roleId, 'm19a-o');
  await readyToTrade(OFFICE, office.userId);
  desk = await userIn(
    app,
    OFFICE,
    await roleWith(OFFICE, 'DESK', [
      'policy.read',
      'policy.check',
      'policy.deliver',
      'policy.all-owners.read',
      'customer-file.all-owners.read',
      'claim.medical-document.read',
      'rfq.read',
      'renewal.read',
      'renewal.manage',
    ]),
    'm19a-d',
  );
  finance = await userIn(
    app,
    OFFICE,
    await roleWith(OFFICE, 'FIN', ['invoice.create', 'receipt.record']),
    'm19a-f',
  );
  underwriter = await userIn(app, COMPANY, company.roleId, 'm19a-u');
  issuer = await userIn(app, COMPANY, company.roleId, 'm19a-i');
  stranger = await userIn(app, OTHER, other.roleId, 'm19a-x');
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

describe('item 7 — a change and a cancellation go through the same path', () => {
  it('a change is asked for in the office, answered by the company with its own figures, and lands on the office’s endorsement', async () => {
    const j = await activePolicy();
    const asked = await go
      .post(`/policies/${j.policyId}/endorsements`, office, {
        type: 'POSITIVE',
        changeType: 'sum_insured_increase',
        premiumAmount: '999.000',
        effectiveFrom: inDays(0),
        targetCoverage: {
          limits: { 'المسؤولية تجاه الغير': '50000.000' },
          sumsInsured: { 'قيمة المركبة': '20000.000' },
          namedPerils: ['حريق', 'سرقة'],
          extensions: ['مساعدة على الطريق'],
        },
      })
      .expect(was201);
    const { id } = asked.body as { id: string };

    // By hand it does not move: the company is on the portal.
    const byHand = await go.post(`/endorsements/${id}/advance`, office);
    expect(code(byHand)).toBe('ENDORSEMENT_GOES_THROUGH_THE_PORTAL');

    const transfers = await rawPrisma.dataTransferRecord.count({
      where: { customerId: j.customerId },
    });
    const sent = await go
      .post(`/rfq-gate/endorsements/${id}/send`, office)
      .expect(was201);
    expect(sent.body).toMatchObject({ status: 'SUBMITTED_TO_INSURER' });
    const again = await go.post(`/rfq-gate/endorsements/${id}/send`, office);
    expect(code(again)).toBe('GATE_CHANGE_ALREADY_SENT');
    // His data left, so a row says what of it.
    const rows = await rawPrisma.dataTransferRecord.findMany({
      where: { customerId: j.customerId },
      orderBy: { sentAt: 'desc' },
    });
    expect(rows).toHaveLength(transfers + 1);
    expect(rows[0]).toMatchObject({
      kind: 'POLICY_CHANGE',
      channel: 'PORTAL',
      sentBoxLabels: ['REQUESTED_COVERAGE'],
    });

    const [change] = (await inBook(j.gatePolicyId)).changes;
    expect(change).toMatchObject({ state: 'SENT', isCancellation: false });
    // The office's own expected figure is not the company's to read, nor which record of its asked.
    const seen = JSON.stringify(await inBook(j.gatePolicyId));
    // Asked for as an amount: three digits alone may stand inside a random id.
    expect(seen).not.toMatch(/"999(\.0+)?"/);
    expect(seen).not.toContain(id);
    // The office reads the same change against its own endorsement.
    const mine = await go
      .get(`/rfq-gate/office-policies/${j.policyId}`, office)
      .expect(200);
    expect(mine.body).toMatchObject({
      changes: [{ id: change.id, state: 'SENT', officeEndorsementId: id }],
    });

    const path = `/company-gate/changes/${change.id}/answer`;
    const theirs = await go.post(path, stranger, {
      answer: 'REFUSED',
      reason: 'ليست وثيقتنا أصلاً',
    });
    expect(theirs.status).toBe(404);
    const bare = await go.post(path, issuer, { answer: 'CONFIRMED' });
    expect(code(bare)).toBe('GATE_CHANGE_NEEDS_ITS_NUMBER');
    await go
      .post(path, issuer, {
        answer: 'CONFIRMED',
        endorsementNumber: `E-${RUN}`,
        issuedOn: inDays(0),
        premium: '100.000',
        taxes: '16.000',
        fees: '2.000',
        paperId: await go.upload(issuer, 'endorsement.pdf'),
      })
      .expect(was201);
    const twice = await go.post(path, underwriter, {
      answer: 'REFUSED',
      reason: 'جواب ثانٍ على الطلب نفسه',
    });
    expect(code(twice)).toBe('GATE_CHANGE_ALREADY_ANSWERED');

    const landed = await go.get(`/endorsements/${id}`, office).expect(200);
    expect(landed.body).toMatchObject({
      status: 'INSURER_CONFIRMED',
      premiumAdjustment: '100.000',
    });
    // Item 8 — premium, tax and fees of the change are the company's too.
    expect((await inBook(j.gatePolicyId)).money).toEqual({
      due: '1303.000',
      received: '0.000',
      open: '1303.000',
    });
    const page = await go
      .get(`/rfq-gate/office-policies/${j.policyId}`, office)
      .expect(200);
    expect(page.body).toMatchObject({ dueFromChanges: '118' });

    // Module 14 (owner decision 250/1) — once applied, the change waits for its own invoice, and that invoice
    // carries the company's three figures: whatever the office sends for the tax and the fees.
    const waits = async () =>
      (
        (await go.get('/invoices/endorsements-to-invoice', finance).expect(200))
          .body as { items: { id: string; statedByCompany: object | null }[] }
      ).items.find((row) => row.id === id);
    expect(await waits()).toBeUndefined();
    await go
      .post(`/endorsements/${id}/calculate-adjustment`, office, {
        premiumAmount: '100.000',
      })
      .expect(was201);
    await go.post(`/endorsements/${id}/apply`, office, {}).expect(was201);
    expect(await waits()).toMatchObject({
      statedByCompany: { taxes: '16.000', fees: '2.000' },
    });
    const billed = await go
      .post('/invoices', finance, {
        policyId: j.policyId,
        endorsementId: id,
        dueDate: inDays(30),
        taxAmount: '1.000',
        feesAmount: '7.000',
      })
      .expect(was201);
    const { id: invoiceId } = billed.body as { id: string };
    expect(
      await rawPrisma.invoice.findUniqueOrThrow({
        where: { id: invoiceId },
        select: {
          endorsementId: true,
          premiumAmount: true,
          taxAmount: true,
          feesAmount: true,
          totalAmount: true,
        },
      }),
    ).toEqual({
      endorsementId: id,
      premiumAmount: new Prisma.Decimal(100),
      taxAmount: new Prisma.Decimal(16),
      feesAmount: new Prisma.Decimal(2),
      totalAmount: new Prisma.Decimal(118),
    });
    expect(await waits()).toBeUndefined();
  });

  it('🔴 a change that adds fees and no premium is billed too, and earns no commission (module 14)', async () => {
    const j = await activePolicy();
    const asked = await go
      .post(`/policies/${j.policyId}/endorsements`, office, {
        type: 'POSITIVE',
        changeType: 'sum_insured_increase',
        premiumAmount: '10.000',
        effectiveFrom: inDays(0),
        targetCoverage: {
          limits: { 'المسؤولية تجاه الغير': '50000.000' },
          sumsInsured: { 'قيمة المركبة': '20000.000' },
          namedPerils: ['حريق'],
          extensions: ['مساعدة على الطريق'],
        },
      })
      .expect(was201);
    const { id } = asked.body as { id: string };
    await go.post(`/rfq-gate/endorsements/${id}/send`, office).expect(was201);
    const [change] = (await inBook(j.gatePolicyId)).changes;
    await go
      .post(`/company-gate/changes/${change.id}/answer`, issuer, {
        answer: 'CONFIRMED',
        endorsementNumber: `F-${RUN}`,
        issuedOn: inDays(0),
        premium: '0',
        taxes: '0',
        fees: '15.000',
        paperId: await go.upload(issuer, 'fees.pdf'),
      })
      .expect(was201);
    await go
      .post(`/endorsements/${id}/calculate-adjustment`, office, {
        premiumAmount: '0',
      })
      .expect(was201);
    await go.post(`/endorsements/${id}/apply`, office, {}).expect(was201);
    // The company's book says it is owed fifteen more, so the office has something to bill.
    expect((await inBook(j.gatePolicyId)).money.due).toBe('1200.000');
    const waits = async () =>
      (
        (await go.get('/invoices/endorsements-to-invoice', finance).expect(200))
          .body as { items: { id: string; premium: string }[] }
      ).items.find((row) => row.id === id);
    expect(await waits()).toMatchObject({
      premium: '0.000',
      statedByCompany: { taxes: '0.000', fees: '15.000' },
    });
    const billed = await go
      .post('/invoices', finance, {
        policyId: j.policyId,
        endorsementId: id,
        dueDate: inDays(30),
        taxAmount: '0',
        feesAmount: '0',
      })
      .expect(was201);
    expect(billed.body).toMatchObject({
      premiumAmount: '0.000',
      feesAmount: '15.000',
      totalAmount: '15.000',
    });
    expect(await waits()).toBeUndefined();
    const { id: invoiceId } = billed.body as { id: string };
    expect(
      await rawPrisma.invoiceInstalment.findMany({
        where: { invoiceId },
        select: { amount: true, premiumAmount: true, feesAmount: true },
      }),
    ).toEqual([
      {
        amount: new Prisma.Decimal(15),
        premiumAmount: new Prisma.Decimal(0),
        feesAmount: new Prisma.Decimal(15),
      },
    ]);
    await go
      .post(`/invoices/${invoiceId}/receipt`, finance, {
        amount: '15.000',
        method: 'bank_transfer',
        receivedAt: inDays(0),
        reference: `FEES-${RUN}`,
      })
      .expect(was201);
    expect(
      await rawPrisma.commissionMovement.count({
        where: { policyId: j.policyId, instalment: { invoiceId } },
      }),
    ).toBe(0);
  });

  it('a cancellation goes the same way, refused with a reason or confirmed; the office learns either by itself', async () => {
    const j = await activePolicy();
    const cancel = async () => {
      const res = await go
        .post(`/policies/${j.policyId}/cancellation`, office, {
          reason: 'باع العميل المركبة',
          basis: 'pro_rata',
          effectiveFrom: inDays(0),
        })
        .expect(was201);
      const { id } = res.body as { id: string };
      await go.post(`/rfq-gate/endorsements/${id}/send`, office).expect(was201);
      const change = (await inBook(j.gatePolicyId)).changes.find(
        (c) => c.state === 'SENT',
      )!;
      return { id, change };
    };
    const first = await cancel();
    expect(first.change.isCancellation).toBe(true);
    const path = (id: string) => `/company-gate/changes/${id}/answer`;
    const mute = await go.post(path(first.change.id), issuer, {
      answer: 'REFUSED',
    });
    expect(code(mute)).toBe('GATE_CHANGE_REFUSAL_NEEDS_A_REASON');
    await go
      .post(path(first.change.id), issuer, {
        answer: 'REFUSED',
        reason: 'يلزم إرجاع بطاقة التأمين الأصلية أولاً',
      })
      .expect(was201);
    const page = (
      await go
        .get(`/rfq-gate/office-policies/${j.policyId}`, office)
        .expect(200)
    ).body as { changes: { state: string; refusalReason: string }[] };
    expect(page.changes[0]).toMatchObject({
      state: 'REFUSED',
      refusalReason: 'يلزم إرجاع بطاقة التأمين الأصلية أولاً',
    });
    // A refused one is put away by the office, and asked for again.
    await go
      .post(`/endorsements/${first.id}/discard`, office, {
        reason: 'رفضته الشركة وسيُطلب من جديد',
      })
      .expect(was201);
    const second = await cancel();
    await go
      .post(path(second.change.id), issuer, {
        answer: 'CONFIRMED',
        endorsementNumber: `C-${RUN}`,
        issuedOn: inDays(0),
        premium: '900.000',
        taxes: '144.000',
        fees: '0',
      })
      .expect(was201);
    const row = await inBook(j.gatePolicyId);
    expect(row.ended).toBe(true);
    expect(row.money.due).toBe('141.000');
    // An ended policy gets no renewal notice.
    const late = await go.post(
      `/company-gate/policies/${j.gatePolicyId}/renewal-notices`,
      issuer,
      { wishesToRenew: false },
    );
    expect(code(late)).toBe('GATE_POLICY_HAS_ENDED');
  });
});

describe('item 8 — each side its own amount', () => {
  it('the company writes what it received against what it is owed, and reads nothing of the office’s commission or its customer’s payments', async () => {
    const j = await go.received();
    const path = `/company-gate/policies/${j.gatePolicyId}/receipts`;
    const over = await go.post(path, issuer, {
      amount: '1185.001',
      receivedOn: inDays(0),
    });
    expect(code(over)).toBe('GATE_RECEIPT_ABOVE_WHAT_IS_DUE');
    const ahead = await go.post(path, issuer, {
      amount: '1.000',
      receivedOn: inDays(3),
    });
    expect(code(ahead)).toBe('GATE_RECEIPT_IN_THE_FUTURE');
    // Two people at once do not write down more than is due.
    const pair = await Promise.all(
      [issuer, underwriter].map((who) =>
        go.post(path, who, { amount: '700.000', receivedOn: inDays(0) }),
      ),
    );
    expect(pair.map((r) => r.status).sort()).toEqual([201, 422]);
    let row = await inBook(j.gatePolicyId);
    expect(row.money).toEqual({
      due: '1185.000',
      received: '700.000',
      open: '485.000',
    });
    const withdrawal = `/company-gate/receipts/${row.receipts[0].id}/withdrawal`;
    expect(
      (await go.post(withdrawal, stranger, { reason: 'ليس لنا هذا المبلغ' }))
        .status,
    ).toBe(404);
    await go
      .post(withdrawal, issuer, { reason: 'سُجّل على وثيقة أخرى خطأً' })
      .expect(was201);
    row = await inBook(j.gatePolicyId);
    expect(row.money.open).toBe('1185.000');
    expect(row.receipts).toHaveLength(1);

    const everything = JSON.stringify([
      await book(),
      (
        await go
          .get(`/company-gate/requests/${j.requestId}`, issuer)
          .expect(200)
      ).body,
      (
        await go
          .get(`/company-gate/requests/${j.requestId}/issuance`, issuer)
          .expect(200)
      ).body,
      (await go.get('/company-gate/policy-figures', issuer).expect(200)).body,
    ]);
    expect(everything).not.toMatch(/commission|invoice|collected|remit/i);
    expect(everything).not.toMatch(/officePolicyId/);
    // …and the office reads nothing of what the company wrote for itself.
    const officeReads = JSON.stringify([
      (
        await go
          .get(`/rfq-gate/rfq-insurers/${j.rfqInsurerId}/issuance`, office)
          .expect(200)
      ).body,
      (
        await go
          .get(`/rfq-gate/office-policies/${j.policyId}`, office)
          .expect(200)
      ).body,
    ]);
    expect(officeReads).not.toMatch(/receipt|سُجّل على وثيقة أخرى/i);
  });
});

describe('an independent review — a change that stopped half way, and a figure that is the company’s', () => {
  const asked = async (policyId: string) => {
    const res = await go
      .post(`/policies/${policyId}/endorsements`, office, {
        type: 'POSITIVE',
        changeType: 'sum_insured_increase',
        premiumAmount: '90.000',
        effectiveFrom: inDays(0),
        targetCoverage: {
          limits: { 'المسؤولية تجاه الغير': '50000.000' },
          sumsInsured: { 'قيمة المركبة': '20000.000' },
          namedPerils: ['حريق', 'سرقة'],
          extensions: ['مساعدة على الطريق'],
        },
      })
      .expect(was201);
    return (res.body as { id: string }).id;
  };
  /** What a request that died after the change left, and before the office's own mark, leaves behind. */
  const forgetTheMark = (id: string) =>
    rawPrisma.endorsement.update({
      where: { id },
      data: { status: 'REQUESTED', submittedToInsurerAt: null },
    });

  it('it left and the office’s own mark did not: pressed again it is marked and not sent twice; answered first, the answer lands', async () => {
    const j = await activePolicy();
    const first = await asked(j.policyId);
    await go
      .post(`/rfq-gate/endorsements/${first}/send`, office)
      .expect(was201);
    await forgetTheMark(first);
    const again = await go
      .post(`/rfq-gate/endorsements/${first}/send`, office)
      .expect(was201);
    expect(again.body).toMatchObject({ status: 'SUBMITTED_TO_INSURER' });
    const { changes } = await inBook(j.gatePolicyId);
    expect(changes).toHaveLength(1);

    await forgetTheMark(first);
    await go
      .post(`/company-gate/changes/${changes[0].id}/answer`, issuer, {
        answer: 'CONFIRMED',
        endorsementNumber: `EH-${RUN}`,
        issuedOn: inDays(0),
        premium: '100.000',
      })
      .expect(was201);
    const landed = await go.get(`/endorsements/${first}`, office).expect(200);
    expect(landed.body).toMatchObject({
      status: 'INSURER_CONFIRMED',
      premiumAdjustment: '100.000',
    });

    // The figure is the company's: another is refused by name, its own is taken.
    const path = `/endorsements/${first}/calculate-adjustment`;
    const other = await go.post(path, office, { premiumAmount: '40.000' });
    expect(code(other)).toBe('ENDORSEMENT_FIGURE_IS_THE_COMPANYS');
    await go.post(path, office, { premiumAmount: '100.000' }).expect(was201);
  });
});

describe('item 9 — a missing paper through the portal', () => {
  it('the company names it, the office uploads it, a transfer row names it, and a medical one opens only by its code', async () => {
    const j = await go.chosen();
    await go
      .post(
        `/company-gate/requests/${j.requestId}/information-requests`,
        underwriter,
        {
          items: [
            { kind: 'DOCUMENT', label: 'رخصة المركبة' },
            { kind: 'DOCUMENT', label: 'تقرير طبي للسائق' },
          ],
        },
      )
      .expect(was201);
    const { id: asked } =
      await rawPrisma.gateInformationRequest.findFirstOrThrow({
        where: { gateRequestId: j.requestId },
        select: { id: true },
      });
    const answer = {
      answers: [],
      papers: [
        {
          label: 'رخصة المركبة',
          paperId: await go.upload(office, 'licence.pdf'),
          isMedical: false,
        },
        {
          label: 'تقرير طبي للسائق',
          paperId: await go.upload(office, 'medical.pdf'),
          isMedical: true,
        },
      ],
    };
    // The customer's consent for this company is asked again at the moment his paper leaves.
    const consent = await rawPrisma.consentRecord.findFirstOrThrow({
      where: { customerId: j.customerId, insurerId: go.cast.insurerId },
      select: { id: true },
    });
    await rawPrisma.consentRecord.update({
      where: { id: consent.id },
      data: { withdrawnAt: new Date() },
    });
    const path = `/rfq-gate/information-requests/${asked}/answer`;
    const held = await go.post(path, office, answer);
    expect(code(held)).toBe('RFQ_SEND_HELD_NO_CONSENT');
    await rawPrisma.consentRecord.update({
      where: { id: consent.id },
      data: { withdrawnAt: null },
    });
    await go.post(path, office, answer).expect(was201);

    const transfer = await rawPrisma.dataTransferRecord.findFirstOrThrow({
      where: { customerId: j.customerId },
      orderBy: { sentAt: 'desc' },
    });
    expect(transfer.sentBoxLabels).toEqual(
      expect.arrayContaining(['رخصة المركبة', 'تقرير طبي للسائق']),
    );
    expect(transfer.dataCategories).toContain('HEALTH');

    const papers = await rawPrisma.gateDocument.findMany({
      where: { gateRequestId: j.requestId },
      select: { id: true, isMedical: true, bytes: true },
    });
    const plain = papers.find((p) => !p.isMedical)!;
    const medical = papers.find((p) => p.isMedical)!;
    // Encrypted in the store, whole when opened.
    expect(Buffer.from(plain.bytes).toString('latin1')).not.toContain('%PDF');
    const opened = await go
      .get(`/company-gate/documents/${plain.id}/file`, underwriter)
      .expect(200);
    expect(opened.headers['content-type']).toContain('application/pdf');

    const reader = await userIn(
      app,
      COMPANY,
      await roleWith(
        COMPANY,
        'NO_MEDICAL',
        without('gate.medical-document.read'),
      ),
      'm19a-nm',
    );
    const refused = await go.get(
      `/company-gate/documents/${medical.id}/file`,
      reader,
    );
    expect(refused.status).toBe(403);
    expect(code(refused)).toBe('GATE_MEDICAL_PAPER_NEEDS_ITS_CODE');
    // It is listed for them all the same.
    const listed = await go
      .get(`/company-gate/requests/${j.requestId}`, reader)
      .expect(200);
    expect(JSON.stringify(listed.body)).toContain('تقرير طبي للسائق');
    await go
      .get(`/company-gate/documents/${medical.id}/file`, underwriter)
      .expect(200);
    // At the office: the same rule, by the office's own code.
    const officeFile = `/rfq-gate/documents/${medical.id}/file`;
    expect((await go.get(officeFile, office)).status).toBe(403);
    await go.get(officeFile, desk).expect(200);
    // Another company gets what a paper that does not exist gets.
    expect(
      (await go.get(`/company-gate/documents/${plain.id}/file`, stranger))
        .status,
    ).toBe(404);
  });
});

describe('items 10 and 11 — what the company says of itself, and its figures', () => {
  it('edits its own days off and its details, and only with the code', async () => {
    const reader = await userIn(
      app,
      COMPANY,
      await roleWith(
        COMPANY,
        'NO_CARD',
        without('gate.company-profile.manage'),
      ),
      'm19a-nc',
    );
    const card = {
      address: 'عمّان، شارع مكة',
      phone: '065550000',
      email: 'info@example.com',
      website: null,
      quotationEmail: null,
      claimsEmail: 'claims@example.com',
      companyRestDays: [6, 5],
    };
    expect((await go.put('/company-gate/card', reader, card)).status).toBe(403);
    const saved = await go.put('/company-gate/card', issuer, card).expect(200);
    expect(saved.body).toMatchObject({
      address: 'عمّان، شارع مكة',
      companyRestDays: [5, 6],
    });
    const all = await go.put('/company-gate/card', issuer, {
      ...card,
      companyRestDays: [0, 1, 2, 3, 4, 5, 6],
    });
    expect(all.status).toBe(400);
    const theirs = await go.get('/company-gate/card', stranger).expect(200);
    expect(JSON.stringify(theirs.body)).not.toContain('شارع مكة');
  });

  it('counts its own rows only', async () => {
    const before = (
      await go.get('/company-gate/policy-figures', issuer).expect(200)
    ).body as {
      chosen: number;
      issued: number;
      delivered: number;
      openTotal: string;
    };
    await go.chosen();
    await go.received();
    const after = (
      await go.get('/company-gate/policy-figures', issuer).expect(200)
    ).body as typeof before;
    expect(after.chosen - before.chosen).toBe(2);
    expect(after.issued - before.issued).toBe(1);
    expect(after.delivered - before.delivered).toBe(1);
    expect(Number(after.openTotal) - Number(before.openTotal)).toBe(1185);
    const theirs = await go
      .get('/company-gate/policy-figures', stranger)
      .expect(200);
    expect(theirs.body).toMatchObject({
      chosen: 0,
      issued: 0,
      quoteToPolicyPercent: null,
      openReceivables: [],
      openTotal: '0.000',
    });
  });
});

describe('item 12 — the company sends its renewal notice', () => {
  it('waits for the office’s renewal, lands as the insurer’s notice on the day it was sent, and changes nothing by itself', async () => {
    const period = { requestedStart: inDays(-320), requestedEnd: inDays(45) };
    const j = await go.accepted(period);
    await go.issue(j, await go.fill(j)).expect(was201);
    const { id: gatePolicyId } = await go.lastPolicy(j);
    await go.receive(gatePolicyId).expect(was201);
    const { id: policyId } = await rawPrisma.policy.findFirstOrThrow({
      where: { opportunityId: j.opportunityId },
      select: { id: true },
    });
    await activate(go, policyId, desk);
    // What the form offers to choose from comes with the policy.
    expect(
      (await inBook(gatePolicyId)).coverage.sumInsuredKinds.map((k) => k.code),
    ).toContain('VEHICLE');
    const path = `/company-gate/policies/${gatePolicyId}/renewal-notices`;
    const poor = await go.post(path, issuer, {
      wishesToRenew: true,
      premium: '1100.000',
    });
    expect(code(poor)).toBe('GATE_RENEWAL_TERMS_INVALID');
    // A name with a telephone in it is refused where it is typed: the office's record would not take it.
    const terms = {
      wishesToRenew: true,
      premium: '1100.000',
      sumsInsured: [{ code: 'VEHICLE', amount: '17000.000' }],
      limits: [{ code: 'لكل حادث 962790000000', amount: '50000.000' }],
      namedPerils: ['FIRE', 'THEFT'],
      extensions: [],
    };
    const numbered = await go.post(path, issuer, terms);
    expect(code(numbered)).toBe('GATE_RENEWAL_TERMS_INVALID');
    // One that got past it all the same is written straight into the table: it holds up none after it.
    const parties = await rawPrisma.gatePolicy.findUniqueOrThrow({
      where: { id: gatePolicyId },
      select: {
        officeOrganizationId: true,
        companyOrganizationId: true,
        gateRequestId: true,
      },
    });
    await rawPrisma.gateRenewalNotice.create({
      data: { ...parties, ...terms, gatePolicyId, sentByUserId: issuer.userId },
    });
    await go
      .post(path, issuer, {
        wishesToRenew: true,
        premium: '1100.000',
        taxes: '176.000',
        fees: '25.000',
        deductible: '300.000',
        sumsInsured: [{ code: 'VEHICLE', amount: '17000.000' }],
        limits: [{ code: 'المسؤولية تجاه الغير', amount: '50000.000' }],
        namedPerils: ['FIRE', 'THEFT'],
        extensions: [],
        conditions: 'فحص المركبة قبل التجديد',
      })
      .expect(was201);
    expect(
      await rawPrisma.renewalInsurerNotice.count({
        where: { organizationId: OFFICE },
      }),
    ).toBe(0);

    await go.post('/renewal-cases/detect', desk).expect(was201);
    const { id: caseId } = await rawPrisma.renewalCase.findUniqueOrThrow({
      where: { policyId },
      select: { id: true },
    });
    // The sweep that opened the renewal took in what the company had already sent.
    const record = (await go.get(`/renewal-cases/${caseId}`, desk).expect(200))
      .body as {
      status: string;
      insurerNotices: Record<string, unknown>[];
      statements: Record<string, unknown>[];
    };
    expect(record.insurerNotices).toHaveLength(1);
    expect(record.insurerNotices[0]).toMatchObject({
      receivedOn: inDays(0),
      wishesToRenew: true,
      premium: '1100.000',
      taxes: '176.000',
      fees: '25.000',
      fromCompany: true,
      recordedByName: null,
    });
    expect(record.insurerNotices[0].sentAt).toBeTruthy();
    // Its dearer price is said to be worse, and no employee of the office is said to have recorded it.
    expect(record.statements).toMatchObject([
      {
        kind: 'TERMS_WORSENED',
        raisedByNotice: true,
        raisedByCompany: true,
        byName: null,
      },
    ]);
    const status = record.status;
    const again = (await go.get(`/renewal-cases/${caseId}`, desk).expect(200))
      .body as typeof record;
    expect(again.insurerNotices).toHaveLength(1);
    expect(again.status).toBe(status);
    // The company learns nothing of the office's window or of the renewal it opened.
    expect(JSON.stringify(await book())).not.toMatch(/renewalCase|window/i);
  });
});
