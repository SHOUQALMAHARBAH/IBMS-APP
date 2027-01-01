import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { ConsentPurpose } from '@prisma/client';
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
import { jordanDay } from './utils/transfer';

/**
 * CLOSING STAGE 1 — PRIV-SOP-04 and PRIV-FRM-05 (a consent taken back, and the customer told), the five
 * things of a privacy notice (PRIV-STD-01 6.5), and a risk accepted until a day (PRIV-SOP-02).
 */
const RUN = runTag();
const A = `zz-c1c-a-${RUN}`;
const B = `zz-c1c-b-${RUN}`;

let app: INestApplication<App>;
let officer: Actor;
let clerk: Actor;
let other: Actor;
let customerId: string;

const call = (method: 'get' | 'post', path: string, as: Actor, body?: object) =>
  request(app.getHttpServer())
    [method](path)
    .set(bearer(as.accessToken))
    .send(body);
async function ok<T>(
  method: 'get' | 'post',
  path: string,
  as: Actor,
  body?: object,
): Promise<T> {
  const res = await call(method, path, as, body);
  if (res.status >= 300) {
    throw new Error(
      `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 400)}`,
    );
  }
  return res.body as T;
}
async function refused(
  path: string,
  as: Actor,
  body: object,
  status: number,
  code: string,
) {
  const res = await call('post', path, as, body);
  expect([res.status, (res.body as { code?: string }).code]).toEqual([
    status,
    code,
  ]);
}

const given = async (purpose: ConsentPurpose, of = customerId) =>
  (
    await rawPrisma.consentRecord.create({
      data: {
        organizationId: A,
        customerId: of,
        purpose,
        isMarketing: purpose === 'MARKETING',
        granted: true,
        consentTextVersion: 'v1',
        channel: 'IN_PERSON',
        capturedByUserId: officer.userId,
        grantedAt: new Date(),
      },
    })
  ).id;
const aCustomer = async () =>
  (
    await rawPrisma.customer.create({
      data: {
        organizationId: A,
        customerType: 'INDIVIDUAL',
        legalName: `عميل ${RUN}`,
        ownerUserId: officer.userId,
      },
    })
  ).id;

interface Consent {
  id: string;
  purpose: string;
  isActive: boolean;
  isForTheContract: boolean;
  withdrawnAt: string | null;
  withdrawalRequestedAt: string | null;
  withdrawalReason: string | null;
  withdrawnByName: string | null;
  withdrawalToldOn: string | null;
  withdrawalToldChannel: string | null;
  withdrawalToldByName: string | null;
}
const consent = (id: string) =>
  ok<Consent>('get', `/consent-records/${id}`, officer);

beforeAll(async () => {
  app = await createTestApp();
  for (const org of [A, B]) await standUpOffice(org, org);
  const codes = [
    'consent.manage',
    'privacy-notice.publish',
    'privacy-notice.read',
    'risk-register.manage',
  ] as const;
  officer = await userIn(app, A, await roleWith(A, 'C1C_OFF', codes), 'c1co');
  clerk = await userIn(
    app,
    A,
    await roleWith(A, 'C1C_CLK', ['dsr.log']),
    'c1cc',
  );
  other = await userIn(app, B, await roleWith(B, 'C1C_OTH', codes), 'c1cx');
  customerId = await aCustomer();
}, 120_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app.close();
});

describe('a consent taken back', () => {
  it('keeps the reason he gave, when he asked, who carried it out, and that he was told at once', async () => {
    const id = await given('MARKETING');
    await ok('post', `/consent-records/${id}/request-withdrawal`, officer);
    await ok('post', `/consent-records/${id}/confirm-withdrawal`, officer, {
      reason: 'لا يريد رسائل',
      toldChannel: 'PHONE',
    });
    const kept = await consent(id);
    expect(kept).toMatchObject({
      isActive: false,
      withdrawalReason: 'لا يريد رسائل',
      withdrawalToldOn: jordanDay(),
      withdrawalToldChannel: 'PHONE',
    });
    expect(kept.withdrawnByName).not.toBeNull();
    expect(kept.withdrawalToldByName).toBe(kept.withdrawnByName);
    await refused(
      `/consent-records/${id}/withdrawal-told`,
      officer,
      { toldOn: jordanDay(), toldChannel: 'PHONE' },
      409,
      'CONSENT_TOLD_ALREADY_RECORDED',
    );
    const rows = await rawPrisma.auditLogEntry.findMany({
      where: { organizationId: A, entityId: id },
    });
    expect(rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(rows)).not.toContain('لا يريد رسائل');
  });

  it('he need not say why, and the day he was told may come later: after the withdrawal, and never after today', async () => {
    const id = await given('MARKETING');
    const at = `/consent-records/${id}/withdrawal-told`;
    const today = { toldOn: jordanDay(), toldChannel: 'SIGNED_FORM' };
    await refused(at, officer, today, 422, 'CONSENT_TOLD_BEFORE_WITHDRAWN');
    await ok('post', `/consent-records/${id}/confirm-withdrawal`, officer);
    expect(await consent(id)).toMatchObject({
      withdrawalReason: null,
      withdrawalToldOn: null,
    });
    for (const day of [-1, 1])
      await refused(
        at,
        officer,
        { ...today, toldOn: jordanDay(day) },
        422,
        'CONSENT_TOLD_DAY_OUT_OF_RANGE',
      );
    const two = await Promise.all([
      call('post', at, officer, today),
      call('post', at, officer, today),
    ]);
    expect(two.map((r) => r.status).sort()).toEqual([201, 409]);
    await call('post', at, clerk, today).expect(403);
    await call('post', at, other, today).expect(404);
  });

  it('«every consent the contract does not need» takes the ones he was shown, in one act, and leaves the contract’s', async () => {
    const his = await aCustomer();
    const ids = new Map<string, string>();
    for (const purpose of [
      'MARKETING',
      'OTHER',
      'KEEPING_RECORDS_LONGER',
      'UNDERWRITING',
      'CLAIMS',
      'KYC_AML',
      'SHARING_WITH_INSURER',
    ] as const)
      ids.set(purpose, await given(purpose, his));
    const standing = await ok<Consent[]>(
      'get',
      `/consent-records?customerId=${his}`,
      officer,
    );
    const shown = standing.filter((c) => !c.isForTheContract).map((c) => c.id);
    expect(shown.sort()).toEqual(
      ['MARKETING', 'OTHER', 'KEEPING_RECORDS_LONGER']
        .map((p) => ids.get(p))
        .sort(),
    );
    const at = '/consent-records/not-for-contract/withdrawal';
    const act = { customerId: his, consentIds: shown, reason: 'طلب عام' };
    await call('post', at, clerk, act).expect(403);
    await refused(at, other, act, 409, 'CONSENT_LIST_CHANGED_MEANWHILE');
    for (const consentIds of [
      shown.slice(1),
      [...shown, ids.get('UNDERWRITING')],
    ])
      await refused(
        at,
        officer,
        { ...act, consentIds },
        409,
        'CONSENT_LIST_CHANGED_MEANWHILE',
      );
    expect((await consent(shown[0])).isActive).toBe(true);

    const two = await Promise.all([
      call('post', at, officer, act),
      call('post', at, officer, act),
    ]);
    expect(two.map((r) => r.status).sort()).toEqual([201, 409]);
    for (const [purpose, id] of ids) {
      const now = await consent(id);
      expect([purpose, now.isActive]).toEqual([purpose, now.isForTheContract]);
    }
    expect((await consent(shown[0])).withdrawalReason).toBe('طلب عام');
  });
});

interface Notice {
  id: string;
  contents: string[];
  missingContents: string[];
}
describe('the five things a privacy notice says', () => {
  const text = {
    touchpoint: 'claims',
    textAr: 'نصّ تجريبي',
    textEn: 'A sample text',
  };
  it('is published with what its publisher ticked, and says what it was published without', async () => {
    const part = await ok<Notice>('post', '/privacy-notices', officer, {
      ...text,
      contents: ['RIGHTS', 'WHO_WE_ARE'],
    });
    expect(part.missingContents).toEqual([
      'PURPOSES',
      'RECIPIENTS',
      'RETENTION',
    ]);
    const { notice } = await ok<{ notice: Notice }>(
      'get',
      '/privacy-notices/current?touchpoint=claims',
      officer,
    );
    expect(notice.missingContents).toHaveLength(3);
    const [row] = await rawPrisma.auditLogEntry.findMany({
      where: { organizationId: A, entityId: part.id },
    });
    expect(JSON.stringify(row.afterValue)).toContain('RECIPIENTS');
    for (const contents of [['SOMETHING_ELSE'], ['RIGHTS', 'RIGHTS']])
      await call('post', '/privacy-notices', officer, {
        ...text,
        contents,
      }).expect(400);
  });
});

interface Risk {
  id: string;
  status: string;
  acceptance: string;
  acceptedUntil: string | null;
  acceptedReason: string | null;
  acceptedByName: string | null;
  mitigationAction: string | null;
}
describe('a risk accepted until a day', () => {
  const logged = (more: object = {}) =>
    ok<Risk>('post', '/risk-register', officer, {
      riskType: 'cyber',
      description: `حقل لا يمكن تشفيره في نظام قديم ${RUN}`,
      ...more,
    });
  const why = { reason: 'النظام القديم لا يقبل التشفير على مستوى الحقل' };

  it('asks for a day still to come and for a plan, and stands until that day', async () => {
    const { id } = await logged();
    const at = `/risk-register/${id}/accept`;
    await refused(
      at,
      officer,
      { ...why, acceptedUntil: jordanDay(), mitigationAction: 'خطة' },
      422,
      'RISK_ACCEPTED_UNTIL_A_LATER_DAY',
    );
    const act = { ...why, acceptedUntil: jordanDay(30) };
    await refused(at, officer, act, 422, 'RISK_ACCEPTANCE_NEEDS_A_PLAN');
    await call('post', at, clerk, act).expect(403);
    await call('post', at, other, act).expect(404);
    const kept = await ok<Risk>('post', at, officer, {
      ...act,
      mitigationAction: 'يُستبدل النظام قبل نهاية السنة',
    });
    expect(kept).toMatchObject({
      acceptance: 'STANDS',
      acceptedUntil: jordanDay(30),
      acceptedReason: why.reason,
      mitigationAction: 'يُستبدل النظام قبل نهاية السنة',
    });
    expect(kept.acceptedByName).not.toBeNull();
  });

  it('comes back to the top of the list once its day has passed, and is answered by a new day, by taking it back or by closing it', async () => {
    const { id } = await logged({ mitigationAction: 'خطة مسجّلة' });
    await ok('post', `/risk-register/${id}/accept`, officer, {
      ...why,
      acceptedUntil: jordanDay(1),
    });
    await logged();
    const passed = () =>
      rawPrisma.riskRegisterItem.update({
        where: { id },
        data: { acceptedUntil: new Date(jordanDay(-1)) },
      });
    const first = async () =>
      (await ok<Risk[]>('get', '/risk-register', officer))[0];
    await passed();
    expect(await first()).toMatchObject({ id, acceptance: 'ENDED' });
    await ok('post', `/risk-register/${id}/accept`, officer, {
      ...why,
      acceptedUntil: jordanDay(10),
    });
    expect((await first()).id).not.toBe(id);
    await passed();
    const back = `/risk-register/${id}/accept/withdraw`;
    const two = await Promise.all([
      call('post', back, officer),
      call('post', back, officer),
    ]);
    expect(two.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      await ok<Risk>('get', `/risk-register/${id}`, officer),
    ).toMatchObject({ acceptance: 'NONE', acceptedReason: null });
    await ok('post', `/risk-register/${id}/close`, officer);
    await refused(
      `/risk-register/${id}/accept`,
      officer,
      { ...why, acceptedUntil: jordanDay(10) },
      409,
      'RISK_ANSWERED_MEANWHILE',
    );
  });
});
