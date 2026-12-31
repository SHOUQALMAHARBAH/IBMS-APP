import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  ALL_GATE_CODES,
  asAppRole,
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
  type Journey,
  linkedInsurer,
  otherInsurers,
  readyToTrade,
} from './utils/gate-journey';

/**
 * MODULE 17, LEFT FROM MODULE 19 (OWNER DECISION 247/1 AND 247/5) — THE COMPANY BEGINS A CANCELLATION OR A
 * CHANGE FROM ITS PORTAL, AND MAY CHOOSE THAT TWO PEOPLE SEND IT.
 *
 * What it began is a NOTICE in the office: read, then recorded as the office's own ordinary endorsement with
 * nothing typed again, or answered with a reason. The office's policy, invoices and movements are compared
 * whole before and after it arrives.
 */
const RUN = runTag();
const TAG = `ZZ-M17N-${RUN}`;
const OFFICE = `zz-m17n-o-${RUN}`;
const OFFICE_2 = `zz-m17n-o2-${RUN}`;
const COMPANY = `zz-m17n-c-${RUN}`;
const OTHER = `zz-m17n-x-${RUN}`;
const REASON = 'تغيّر استعمال المركبة إلى نقل بالأجرة';

let app: INestApplication<App>;
let go: GateJourney;
/** Placed the policy and holds both codes. */
let office: Actor;
let desk: Actor;
/** Holds the two codes, and neither the customer nor the policy is his. */
let bystander: Actor;
/** Reads every policy, and records endorsements but no cancellation. */
let endorser: Actor;
let underwriter: Actor;
let issuer: Actor;
let stranger: Actor;

const code = (res: { body: unknown }) => (res.body as { code?: string }).code;

interface Notice {
  id: string;
  state: string;
  isCancellation: boolean;
  changeType: string;
  reason: string;
  total: string;
  answeredByName: string | null;
  declineReason: string | null;
  documents: { id: string }[];
  policy: { id: string; customerName: string; policyNumber: string | null };
}
interface Row {
  id: string;
  ended: boolean;
  money: { due: string };
  changes: { id: string; state: string; endorsementNumber: string | null }[];
  companyNotices: Omit<Notice, 'policy'>[];
}
interface Draft {
  id: string;
  state: string;
  mine: boolean;
  hasPaper: boolean;
  returnReason: string | null;
  form: Record<string, unknown>;
  policy: { id: string } | null;
}

const inBook = async (gatePolicyId: string) =>
  (
    (await go.get('/company-gate/policies', issuer).expect(200)).body as Row[]
  ).find((r) => r.id === gatePolicyId)!;
const arrived = async (who: Actor, query = '') =>
  (await go.get(`/rfq-gate/company-notices${query}`, who).expect(200)).body as {
    items: Notice[];
    total: number;
    counts: Record<string, number>;
  };
const drafts = async (who: Actor) =>
  (await go.get('/company-gate/change-drafts', who).expect(200))
    .body as Draft[];
const bell = async (who: Actor, kind: string) =>
  (
    (await go.get('/notifications', who).expect(200)).body as {
      items: { kind: string; count: number; href: string }[];
    }
  ).items.find((i) => i.kind === kind);
const chooseTwo = (mode: 'SEGREGATED' | 'COMBINED') =>
  go.post('/company-gate/change-mode', issuer, { mode }).expect(was201);

const change = async (more: Record<string, unknown> = {}) => ({
  changeType: 'sum_insured_increase',
  direction: 'POSITIVE',
  effectiveFrom: inDays(0),
  reason: REASON,
  endorsementNumber: `N-${RUN}`,
  premium: '100.000',
  taxes: '16.000',
  fees: '2.000',
  newCoverage: {
    limits: [{ code: 'المسؤولية تجاه الغير', amount: '50000.000' }],
    sumsInsured: [{ code: 'VEHICLE', amount: '20000.000' }],
    namedPerils: ['FIRE'],
    extensions: ['ROADSIDE_ASSISTANCE'],
  },
  paperId: await go.upload(issuer, 'notice.pdf'),
  ...more,
});
const cancellation = async (more: Record<string, unknown> = {}) => ({
  changeType: 'cancellation',
  basis: 'pro_rata',
  effectiveFrom: inDays(0),
  reason: 'لم تُسدَّد الدفعة خلال المهلة المتفق عليها',
  premium: '900.000',
  taxes: '144.000',
  paperId: await go.upload(issuer, 'cancellation.pdf'),
  ...more,
});
const begin = (
  j: Journey & { gatePolicyId: string },
  body: object,
  who = issuer,
) =>
  go.post(`/company-gate/policies/${j.gatePolicyId}/change-notices`, who, body);

/** Everything of the office a notice must leave as it was. */
const officeWhole = async (policyId: string) =>
  JSON.stringify(
    await Promise.all([
      rawPrisma.policy.findUnique({ where: { id: policyId } }),
      rawPrisma.endorsement.findMany({ where: { policyId } }),
      rawPrisma.invoice.findMany({
        where: { organizationId: OFFICE },
        orderBy: { id: 'asc' },
      }),
      rawPrisma.moneyMovement.findMany({
        where: { organizationId: OFFICE },
        orderBy: { id: 'asc' },
      }),
    ]),
  );
const activePolicy = async () => {
  const j = await go.received();
  await activate(go, j.policyId, desk);
  return j;
};

beforeAll(async () => {
  app = await createTestApp();
  const own = await standUpOffice(OFFICE, TAG);
  await standUpOffice(OFFICE_2, `${TAG} 2`);
  const company = await standUpCompany(
    COMPANY,
    `شركة الإشعارات ${RUN}`,
    `${TAG} Notices`,
  );
  const other = await standUpCompany(OTHER, `شركة أخرى ${RUN}`, `${TAG} Other`);
  office = await userIn(app, OFFICE, own.roleId, 'm17n-o');
  await readyToTrade(OFFICE, office.userId);
  desk = await userIn(
    app,
    OFFICE,
    await roleWith(OFFICE, 'DESK', [
      'policy.read',
      'policy.check',
      'policy.deliver',
      'policy.all-owners.read',
    ]),
    'm17n-d',
  );
  bystander = await userIn(
    app,
    OFFICE,
    await roleWith(OFFICE, 'BYSTANDER', [
      'policy.read',
      'endorsement.create',
      'cancellation.create',
    ]),
    'm17n-b',
  );
  endorser = await userIn(
    app,
    OFFICE,
    await roleWith(OFFICE, 'ENDORSER', [
      'policy.read',
      'policy.all-owners.read',
      'endorsement.create',
    ]),
    'm17n-e',
  );
  underwriter = await userIn(app, COMPANY, company.roleId, 'm17n-u');
  issuer = await userIn(app, COMPANY, company.roleId, 'm17n-i');
  stranger = await userIn(app, OTHER, other.roleId, 'm17n-x');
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
  await removeGateFixture([OFFICE, OFFICE_2, COMPANY, OTHER]);
  await app?.close();
}, 300_000);

describe('247/1 — the company begins it', () => {
  it('a change lands as a notice that changes nothing, and is recorded as an ordinary endorsement with nothing typed again', async () => {
    const j = await activePolicy();
    const before = await officeWhole(j.policyId);
    const bellBefore = (await bell(office, 'company_notice_new'))?.count ?? 0;
    await begin(j, await change()).expect(was201);

    // It arrived, and nothing of the office moved by it.
    const waiting = await arrived(office, '?state=SENT');
    const notice = waiting.items.find((n) => n.policy.id === j.policyId)!;
    expect(notice).toMatchObject({
      state: 'SENT',
      isCancellation: false,
      changeType: 'sum_insured_increase',
      reason: REASON,
      total: '118',
      policy: { customerName: j.customerName },
    });
    expect(notice.documents).toHaveLength(1);
    expect(await officeWhole(j.policyId)).toBe(before);
    expect(await bell(office, 'company_notice_new')).toMatchObject({
      count: bellBefore + 1,
      href: '/rfq-gate-replies?tab=notices',
    });
    expect((await inBook(j.gatePolicyId)).money.due).toBe('1185.000');
    // Its paper opens for the office.
    await go
      .get(
        `/rfq-gate/company-notices/${notice.id}/papers/${notice.documents[0].id}/file`,
        office,
      )
      .expect(200);

    const recorded = await go
      .post(`/rfq-gate/company-notices/${notice.id}/recording`, office, {
        mandateReason: 'أبلغنا العميل بالهاتف قبل التسجيل',
      })
      .expect(was201);
    const { endorsementId } = recorded.body as { endorsementId: string };
    const landed = await go
      .get(`/endorsements/${endorsementId}`, office)
      .expect(200);
    expect(landed.body).toMatchObject({
      status: 'INSURER_CONFIRMED',
      changeType: 'sum_insured_increase',
      premiumAdjustment: '100.000',
    });
    const kept = await rawPrisma.endorsement.findUniqueOrThrow({
      where: { id: endorsementId },
      select: { targetCoverage: true, requestedByUserId: true },
    });
    expect(kept).toMatchObject({
      requestedByUserId: office.userId,
      targetCoverage: {
        sumsInsured: { 'قيمة المركبة': '20000.000' },
        namedPerils: ['حريق'],
        extensions: ['مساعدة على الطريق'],
      },
    });
    const row = await inBook(j.gatePolicyId);
    expect(row.money.due).toBe('1303.000');
    expect(row.companyNotices[0]).toMatchObject({ state: 'RECORDED' });
    expect(row.changes[0]).toMatchObject({
      state: 'CONFIRMED',
      endorsementNumber: `N-${RUN}`,
    });
    // ⛔ The company never learns which record of the office it became.
    expect(JSON.stringify(row)).not.toContain(endorsementId);

    const again = await go.post(
      `/rfq-gate/company-notices/${notice.id}/recording`,
      office,
    );
    expect(code(again)).toBe('GATE_COMPANY_NOTICE_ALREADY_ANSWERED');
    expect(
      await rawPrisma.endorsement.count({ where: { policyId: j.policyId } }),
    ).toBe(1);
  }, 120_000);

  it('a cancellation: declined with a reason the company reads, then sent again and recorded, and the policy ends by the office’s own way', async () => {
    const j = await activePolicy();
    await begin(j, await cancellation()).expect(was201);
    const second = await begin(j, await cancellation());
    expect(code(second)).toBe('GATE_COMPANY_NOTICE_CANCELLATION_WAITS');
    const mine = async () =>
      (await arrived(office, '?state=SENT')).items.find(
        (n) => n.policy.id === j.policyId,
      )!;
    const first = await mine();
    const mute = await go.post(
      `/rfq-gate/company-notices/${first.id}/decline`,
      office,
      { reason: 'لا' },
    );
    expect(mute.status).toBe(400);
    await go
      .post(`/rfq-gate/company-notices/${first.id}/decline`, office, {
        reason: 'سدّد العميل الدفعة في موعدها، والإيصال مرفق بملفه',
      })
      .expect(was201);
    expect((await inBook(j.gatePolicyId)).companyNotices[0]).toMatchObject({
      state: 'DECLINED',
      declineReason: 'سدّد العميل الدفعة في موعدها، والإيصال مرفق بملفه',
    });
    expect(
      await rawPrisma.endorsement.count({ where: { policyId: j.policyId } }),
    ).toBe(0);

    await begin(j, await cancellation()).expect(was201);
    const notice = await mine();
    // Two of the office press at the same moment: one endorsement.
    const pair = await Promise.all([
      go.post(`/rfq-gate/company-notices/${notice.id}/recording`, office),
      go.post(`/rfq-gate/company-notices/${notice.id}/recording`, office),
    ]);
    expect(pair.map((r) => r.status).sort()).toEqual([201, 409]);
    const [row] = await rawPrisma.endorsement.findMany({
      where: { policyId: j.policyId },
    });
    expect(row).toMatchObject({
      changeType: 'cancellation',
      status: 'INSURER_CONFIRMED',
      gateCompanyNoticeId: notice.id,
    });
    expect((await inBook(j.gatePolicyId)).ended).toBe(true);
    const late = await begin(j, await change());
    expect(code(late)).toBe('GATE_POLICY_HAS_ENDED');
  }, 120_000);

  it('a recording cut after the endorsement goes on with it and never makes a second one', async () => {
    const j = await activePolicy();
    await begin(j, await change({ newCoverage: undefined })).expect(was201);
    const notice = (await arrived(office, '?state=SENT')).items.find(
      (n) => n.policy.id === j.policyId,
    )!;
    // The state the cut leaves: the endorsement stands and the notice still waits.
    await rawPrisma.endorsement.create({
      data: {
        organizationId: OFFICE,
        policyId: j.policyId,
        type: 'POSITIVE',
        changeType: 'sum_insured_increase',
        premiumAdjustment: '100.000',
        effectiveFrom: new Date(`${inDays(0)}T00:00:00.000Z`),
        requestedByUserId: office.userId,
        gateCompanyNoticeId: notice.id,
      },
    });
    const decline = await go.post(
      `/rfq-gate/company-notices/${notice.id}/decline`,
      office,
      { reason: 'محاولة رفض بعد أن كُتب على الوثيقة' },
    );
    expect(code(decline)).toBe('GATE_COMPANY_NOTICE_HALF_RECORDED');
    await go
      .post(`/rfq-gate/company-notices/${notice.id}/recording`, office)
      .expect(was201);
    const rows = await rawPrisma.endorsement.findMany({
      where: { policyId: j.policyId },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('INSURER_CONFIRMED');
  }, 120_000);

  it('says what is wrong with a notice, each with its own code', async () => {
    const j = await activePolicy();
    const outside = await begin(
      j,
      await change({ effectiveFrom: inDays(900) }),
    );
    expect(code(outside)).toBe('GATE_COMPANY_NOTICE_OUTSIDE_THE_PERIOD');
    const cover = await begin(
      j,
      await change({
        newCoverage: {
          limits: [{ code: 'المسؤولية تجاه الغير', amount: '50000.000' }],
          sumsInsured: [{ code: 'مبلغ لا يعرفه الفرع', amount: '1.000' }],
          namedPerils: [],
          extensions: [],
        },
      }),
    );
    expect(code(cover)).toBe('GATE_COMPANY_NOTICE_COVER_INVALID');
    for (const wrong of [
      { reason: 'قصير' },
      { paperId: undefined },
      { direction: undefined },
      { changeType: 'change_beneficiary' },
    ]) {
      expect((await begin(j, await change(wrong))).status).toBe(400);
    }
    expect((await begin(j, await change(), stranger)).status).toBe(404);
    expect((await inBook(j.gatePolicyId)).companyNotices).toEqual([]);
    // The office asked first: the company answers that request instead.
    const asked = await go
      .post(`/policies/${j.policyId}/cancellation`, office, {
        reason: 'باع العميل المركبة',
        basis: 'pro_rata',
        effectiveFrom: inDays(0),
      })
      .expect(was201);
    const { id } = asked.body as { id: string };
    await begin(j, await cancellation()).expect(was201);
    const notice = (await arrived(office, '?state=SENT')).items.find(
      (n) => n.policy.id === j.policyId,
    )!;
    const underWay = await go.post(
      `/rfq-gate/company-notices/${notice.id}/recording`,
      office,
    );
    expect(code(underWay)).toBe('GATE_COMPANY_NOTICE_CANCELLATION_UNDER_WAY');
    await go
      .post(`/rfq-gate/company-notices/${notice.id}/decline`, office, {
        reason: 'طلبنا الإلغاء من قبل، فأجيبوا عن طلبنا',
      })
      .expect(was201);
    await go.post(`/rfq-gate/endorsements/${id}/send`, office).expect(was201);
    const after = await begin(j, await cancellation());
    expect(code(after)).toBe('GATE_CANCELLATION_ALREADY_ASKED');
  }, 120_000);

  it('is for whoever holds the policy, each kind by its own code, and nobody of another office or company', async () => {
    const j = await activePolicy();
    await begin(j, await cancellation()).expect(was201);
    const notice = (await arrived(office, '?state=SENT')).items.find(
      (n) => n.policy.id === j.policyId,
    )!;
    const path = `/rfq-gate/company-notices/${notice.id}`;
    expect((await arrived(bystander)).items).toEqual([]);
    expect(await bell(bystander, 'company_notice_new')).toBeUndefined();
    expect((await go.post(`${path}/recording`, bystander)).status).toBe(404);
    expect(
      (await go.get(`${path}/papers/${notice.documents[0].id}/file`, bystander))
        .status,
    ).toBe(404);
    expect((await arrived(endorser)).items.map((n) => n.id)).toContain(
      notice.id,
    );
    expect(await bell(endorser, 'company_notice_new')).toBeUndefined();
    const needs = await go.post(`${path}/recording`, endorser);
    expect(code(needs)).toBe('GATE_COMPANY_NOTICE_NEEDS_ITS_CODE');
    expect((await go.get('/rfq-gate/company-notices', desk)).status).toBe(403);

    // At the database: another office and another company read none, and nobody writes the office's side.
    const seen = async (org: string) =>
      (
        await asAppRole(org, [
          `SELECT "id" FROM "GateCompanyNotice" WHERE "id" = '${notice.id}'`,
        ])
      ).rows.length;
    expect(await seen(OFFICE_2)).toBe(0);
    expect(await seen(OTHER)).toBe(0);
    expect(await seen(COMPANY)).toBe(1);
    const rewritten = await asAppRole(COMPANY, [
      `UPDATE "GateCompanyNotice" SET "reason" = 'سبب آخر كُتب بعد الإرسال' WHERE "id" = '${notice.id}' RETURNING "id"`,
    ]);
    expect(rewritten.rows).toEqual([]);
  }, 120_000);
});

describe('247/5 — a second person at the company, where it chose one', () => {
  it('is off by default, and only whoever holds the setting changes it', async () => {
    const mode = await go.get('/company-gate/change-mode', issuer).expect(200);
    expect(mode.body).toMatchObject({ mode: 'COMBINED', declaredAt: null });
    const only = await userIn(
      app,
      COMPANY,
      await roleWith(COMPANY, 'ISSUER_ONLY', [
        'gate.request.read',
        'gate.policy.issue',
      ]),
      'm17n-io',
    );
    await go.get('/company-gate/change-mode', only).expect(200);
    expect(
      (await go.post('/company-gate/change-mode', only, { mode: 'SEGREGATED' }))
        .status,
    ).toBe(403);
    expect(ALL_GATE_CODES).toContain('gate.pricing-mode.declare');
  });

  it('a notice and a confirmation wait for a colleague; the writer cannot send his own; a returned one comes back to him', async () => {
    const j = await activePolicy();
    await chooseTwo('SEGREGATED');
    try {
      const body = await change();
      const wrote = await begin(j, body).expect(was201);
      expect(wrote.body).toEqual({ waitsForSecondPerson: true });
      // Nothing reached the office.
      expect((await inBook(j.gatePolicyId)).companyNotices).toEqual([]);
      const [draft] = await drafts(underwriter);
      expect(draft).toMatchObject({
        state: 'WAITING',
        mine: false,
        hasPaper: true,
        policy: { id: j.gatePolicyId },
        form: { reason: REASON, premium: '100.000' },
      });
      expect(await bell(underwriter, 'gate_change_to_confirm')).toMatchObject({
        count: 1,
      });
      expect(await bell(issuer, 'gate_change_to_confirm')).toBeUndefined();
      const path = `/company-gate/change-drafts/${draft.id}`;
      const own = await go.post(`${path}/confirmation`, issuer);
      expect(code(own)).toBe('GATE_CHANGE_NEEDS_ANOTHER_PERSON');
      // The database refuses it too, whoever asks.
      await expect(
        rawPrisma.companyChangeDraft.update({
          where: { id: draft.id },
          data: {
            state: 'SENT',
            decidedAt: new Date(),
            decidedByUserId: issuer.userId,
            decidedByName: 'x',
          },
        }),
      ).rejects.toThrow();

      await go
        .post(`${path}/return`, underwriter, {
          reason: 'القسط لا يطابق ورقة الملحق',
        })
        .expect(was201);
      expect(await drafts(underwriter)).toEqual([]);
      expect((await drafts(issuer))[0]).toMatchObject({
        state: 'RETURNED',
        returnReason: 'القسط لا يطابق ورقة الملحق',
      });
      expect(await bell(issuer, 'gate_change_to_confirm')).toMatchObject({
        count: 1,
      });
      await go.post(`${path}/seen`, issuer).expect(was201);
      expect(await drafts(issuer)).toEqual([]);

      // Written again with the same paper, and sent by the colleague.
      await begin(j, { ...body, premium: '90.000' }).expect(was201);
      const [again] = await drafts(underwriter);
      const pair = await Promise.all([
        go.post(
          `/company-gate/change-drafts/${again.id}/confirmation`,
          underwriter,
        ),
        go.post(
          `/company-gate/change-drafts/${again.id}/confirmation`,
          underwriter,
        ),
      ]);
      expect(pair.map((r) => r.status).sort()).toEqual([201, 409]);
      expect((await inBook(j.gatePolicyId)).companyNotices).toHaveLength(1);

      // The office's own request: a confirmation waits, and meanwhile nobody refuses it.
      const asked = await go
        .post(`/policies/${j.policyId}/endorsements`, office, {
          type: 'NEGATIVE',
          changeType: 'remove_vehicle',
          premiumAmount: '10.000',
          effectiveFrom: inDays(0),
        })
        .expect(was201);
      const { id } = asked.body as { id: string };
      await go.post(`/rfq-gate/endorsements/${id}/send`, office).expect(was201);
      const sent = (await inBook(j.gatePolicyId)).changes.find(
        (c) => c.state === 'SENT',
      )!;
      const answer = `/company-gate/changes/${sent.id}/answer`;
      await go
        .post(answer, underwriter, {
          answer: 'CONFIRMED',
          endorsementNumber: `W-${RUN}`,
          issuedOn: inDays(0),
          premium: '10.000',
          taxes: '1.600',
          fees: '0',
        })
        .expect(was201);
      const refused = await go.post(answer, issuer, {
        answer: 'REFUSED',
        reason: 'رفض بينما ينتظر التأكيد زميلاً',
      });
      expect(code(refused)).toBe('GATE_CHANGE_WAITS_FOR_SECOND_PERSON');
      const [waits] = await drafts(issuer);
      await go
        .post(`/company-gate/change-drafts/${waits.id}/confirmation`, issuer)
        .expect(was201);
      const landed = await go.get(`/endorsements/${id}`, office).expect(200);
      expect(landed.body).toMatchObject({ status: 'INSURER_CONFIRMED' });
    } finally {
      await chooseTwo('COMBINED');
    }
  }, 180_000);
});
