import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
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
import { PdfRendererService } from '../src/modules/document-generation/pdf-renderer.service';

/**
 * CLOSING STAGE 1 — PRIV-SOP-05 and PRIV-FRM-01, 02, 03: who asks and by what paper, whose data it is,
 * how he was identified, when the officer had the request, and that he was answered.
 */
const RUN = runTag();
const A = `zz-c1r-a-${RUN}`;
const B = `zz-c1r-b-${RUN}`;

let app: INestApplication<App>;
let clerk: Actor;
let officer: Actor;
let second: Actor;
let other: Actor;
let customerId: string;
const NAME = `ليلى حدّاد ${RUN}`;

type Method = 'get' | 'post';
const call = (method: Method, path: string, as: Actor, body?: object) =>
  request(app.getHttpServer())
    [method](path)
    .set(bearer(as.accessToken))
    .send(body);
async function ok<T = Handling>(
  method: Method,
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
  body: object | undefined,
  status: number,
  code: string,
  method: Method = 'post',
) {
  const res = await call(method, path, as, body);
  expect([res.status, (res.body as { code?: string }).code]).toEqual([
    status,
    code,
  ]);
}

interface Handling {
  id: string;
  status: string;
  recordNumber: string | null;
  requester: { capacity: string; name: string | null; hasPaper: boolean };
  otherSubject: { kind: string; name: string } | null;
  verification: { means: string | null; byName: string | null } | null;
  referredToDpoAt: string | null;
  extension: { noticeSentOn: string; noticeChannel: string } | null;
  legalAdviceNote: string | null;
  answer: { answeredOn: string; channel: string; byName: string } | null;
}
const handling = (id: string, as = officer) =>
  ok('get', `/dsr/${id}/handling`, as);

const ASK = {
  type: 'ACCESS',
  requestText: 'نصّ الطلب كما ورد',
  intakeChannel: 'IN_PERSON',
};
const SEEN = { verificationMeans: 'البطاقة الشخصية' };
const REASON = 'شُرح له أن ملفه يبقى لخدمة وثيقته';

async function paper(as: Actor): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/papers')
    .set(bearer(as.accessToken))
    .attach('file', Buffer.from(`%PDF-1.4\n% ${Math.random()}\n%%EOF\n`), {
      filename: 'وكالة.pdf',
      contentType: 'application/pdf',
    })
    .expect(201);
  return (res.body as { id: string }).id;
}
const ask = (body: object = {}, as = clerk) =>
  ok<Handling & { requesterCapacity: string }>('post', '/dsr', as, {
    customerId,
    ...ASK,
    ...body,
  });
async function inProgress(body: object = {}): Promise<string> {
  const { id } = await ask(body);
  await ok('post', `/dsr/${id}/verify-identity`, officer, SEEN);
  await ok('post', `/dsr/${id}/start`, officer);
  return id;
}

beforeAll(async () => {
  app = await createTestApp();
  for (const org of [A, B]) await standUpOffice(org, org);
  const all = ['dsr.log', 'dsr.handle', 'dsr.close'] as const;
  clerk = await userIn(
    app,
    A,
    await roleWith(A, 'C1R_CLK', ['dsr.log']),
    'c1rc',
  );
  const officers = await roleWith(A, 'C1R_OFF', [...all, 'dpo-workspace.view']);
  officer = await userIn(app, A, officers, 'c1ro');
  second = await userIn(app, A, officers, 'c1rs');
  other = await userIn(app, B, await roleWith(B, 'C1R_OTH', all), 'c1rx');
  customerId = (
    await rawPrisma.customer.create({
      data: {
        organizationId: A,
        customerType: 'INDIVIDUAL',
        legalName: NAME,
        ownerUserId: clerk.userId,
      },
    })
  ).id;
  await rawPrisma.organizationWorkingWeek.create({
    data: {
      organizationId: A,
      restDays: [5, 6],
      effectiveFrom: new Date('2020-01-01'),
      declaredByUserId: officer.userId,
    },
  });
  for (const { escalations, ...row } of officeDefaultDurationRows()) {
    await rawPrisma.slaPolicy.create({
      data: {
        ...row,
        organizationId: A,
        createdByUserId: officer.userId,
        effectiveFrom: new Date('2020-01-01'),
        escalations: {
          create: escalations.map((e) => ({ organizationId: A, ...e })),
        },
      },
    });
  }
}, 120_000);

afterAll(async () => {
  await removeGateFixture([A, B]);
  await app.close();
});

describe('who asks, and whose data it is', () => {
  it('whoever asks for another person gives his name and the paper that lets him', async () => {
    const agent = { requesterCapacity: 'AGENT', requesterName: 'سامي المحامي' };
    const needs = 'DSR_REQUESTER_NEEDS_NAME_AND_PAPER';
    const paperId = await paper(clerk);
    for (const part of [
      agent,
      { requesterCapacity: 'HEIR', authorityPaperId: paperId },
      { requesterName: 'سامي المحامي' },
    ])
      await refused('/dsr', clerk, { customerId, ...ASK, ...part }, 422, needs);

    const made = await ask({ ...agent, authorityPaperId: paperId });
    expect(made.requesterCapacity).toBe('AGENT');
    expect((await handling(made.id)).requester).toEqual({
      capacity: 'AGENT',
      name: 'سامي المحامي',
      hasPaper: true,
    });
    // His own paper, on his own request, and nowhere else.
    const res = await call('get', `/dsr/${made.id}/authority-paper`, officer);
    expect(res.status).toBe(200);
    await call('get', `/dsr/${made.id}/authority-paper`, clerk).expect(403);
    await call('get', `/dsr/${made.id}/authority-paper`, other).expect(404);
    const kept = await rawPrisma.document.findUniqueOrThrow({
      where: { id: paperId },
    });
    // It carries his file, so it is erased with him.
    expect([kept.category, kept.customerId]).toEqual([
      'PRIVACY_PAPER',
      customerId,
    ]);
    // One paper, one request.
    await refused(
      '/dsr',
      clerk,
      { customerId, ...ASK, ...agent, authorityPaperId: paperId },
      422,
      'PAPER_NOT_UPLOADED_OR_ALREADY_FILED',
    );
  });

  it('a former employee has a request of his own, by his name', async () => {
    const made = await ask({
      customerId: undefined,
      otherSubjectKind: 'FORMER_EMPLOYEE',
      otherSubjectName: 'رامي العلي',
    });
    expect((await handling(made.id)).otherSubject).toEqual({
      kind: 'FORMER_EMPLOYEE',
      name: 'رامي العلي',
    });
    for (const subject of [
      { customerId: undefined },
      { otherSubjectKind: 'EMPLOYEE', otherSubjectName: 'رامي' },
      { customerId: undefined, otherSubjectKind: 'EMPLOYEE' },
    ])
      await refused(
        '/dsr',
        clerk,
        { customerId, ...ASK, ...subject },
        422,
        'DSR_SUBJECT_EXACTLY_ONE',
      );
  });
});

describe('from the clerk to the officer', () => {
  it('numbers each request in its year, two at once included', async () => {
    const two = await Promise.all([ask(), ask()]);
    const [a, b] = two.map((d) => d.recordNumber);
    expect(a).toMatch(/^\d{4}\/\d+$/);
    expect(a).not.toBe(b);
  });

  it('is referred by whoever received it, once, and the officer sees how long it waited', async () => {
    const now = await ask({ referToOfficer: true });
    expect(now.referredToDpoAt).not.toBeNull();
    const later = await ask();
    expect(later.referredToDpoAt).toBeNull();
    const first = await ok('post', `/dsr/${later.id}/refer`, clerk);
    expect(first.referredToDpoAt).not.toBeNull();
    const again = await ok('post', `/dsr/${later.id}/refer`, clerk);
    expect(again.referredToDpoAt).toBe(first.referredToDpoAt);
    await call('post', `/dsr/${later.id}/refer`, other).expect(404);

    const { dsrReferral } = await ok<{
      dsrReferral: {
        referred: number;
        waiting: number;
        averageMinutes: number | null;
      };
    }>('get', '/dpo-workspace/summary', officer);
    expect(dsrReferral.referred).toBeGreaterThanOrEqual(2);
    expect(dsrReferral.waiting).toBeGreaterThanOrEqual(1);
    expect(dsrReferral.averageMinutes).not.toBeNull();
  });

  it('says how he was identified and by whom; a request nobody referred was referred by that', async () => {
    const { id } = await ask();
    await call('post', `/dsr/${id}/verify-identity`, officer, {}).expect(400);
    await call('post', `/dsr/${id}/verify-identity`, clerk, SEEN).expect(403);
    await ok('post', `/dsr/${id}/verify-identity`, officer, SEEN);
    const seen = await handling(id);
    expect(seen.verification).toMatchObject({ means: 'البطاقة الشخصية' });
    expect(seen.verification?.byName).not.toBeNull();
    expect(seen.referredToDpoAt).not.toBeNull();
  });
});

describe('the longer period and the legal adviser', () => {
  it('is taken only with the day he was told in writing', async () => {
    const id = await inProgress();
    const at = `/dsr/${id}/apply-extension`;
    const reason = 'سجلات سنوات عديدة';
    await call('post', at, officer, { reason }).expect(400);
    await call('post', at, officer, {
      reason,
      noticeSentOn: jordanDay(),
      noticeChannel: 'TELEPHONE',
    }).expect(400);
    for (const day of [-1, 1])
      await refused(
        at,
        officer,
        { reason, noticeSentOn: jordanDay(day), noticeChannel: 'POST' },
        422,
        'DSR_TOLD_DAY_OUT_OF_RANGE',
      );
    await rawPrisma.dataSubjectRequest.update({
      where: { id },
      data: {
        receivedAt: new Date(Date.now() - 40 * 86_400_000),
        slaDueAt: new Date(Date.now() - 2 * 86_400_000),
      },
    });
    await refused(
      at,
      officer,
      { reason, noticeSentOn: jordanDay(), noticeChannel: 'POST' },
      422,
      'DSR_EXTENSION_TOLD_TOO_LATE',
    );
    await ok('post', at, officer, {
      reason,
      noticeSentOn: jordanDay(-3),
      noticeChannel: 'POST',
    });
    expect((await handling(id)).extension).toMatchObject({
      noticeSentOn: jordanDay(-3),
      noticeChannel: 'POST',
    });
  });

  it('keeps what the legal adviser answered, until the request is closed', async () => {
    const id = await inProgress();
    const legalAdviceNote = 'يُحفَظ ملف المطالبة حتى ينتهي النزاع';
    await ok('post', `/dsr/${id}/legal-advice`, officer, { legalAdviceNote });
    expect((await handling(id)).legalAdviceNote).toBe(legalAdviceNote);
    await call('post', `/dsr/${id}/legal-advice`, clerk, {
      legalAdviceNote,
    }).expect(403);
  });
});

describe('the answer', () => {
  it('is never before the day the request was decided', async () => {
    const id = await inProgress();
    await rawPrisma.dataSubjectRequest.update({
      where: { id },
      data: { receivedAt: new Date(Date.now() - 40 * 86_400_000) },
    });
    await ok('post', `/dsr/${id}/reject`, officer, { reason: REASON });
    // The decision is moved back, as if it was taken five days ago.
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SET LOCAL session_replication_role = replica`,
      );
      await tx.dataSubjectRequestOutcome.updateMany({
        where: { dsrId: id },
        data: { recordedAt: new Date(Date.now() - 5 * 86_400_000) },
      });
    });
    const on = (day: number) => ({
      answeredOn: jordanDay(day),
      answeredChannel: 'POST',
    });
    for (const day of [-30, -6])
      await refused(
        `/dsr/${id}/answer`,
        officer,
        on(day),
        422,
        'DSR_ANSWER_BEFORE_ITS_DECISION',
      );
    await ok('post', `/dsr/${id}/answer`, officer, on(-5));
    expect((await handling(id)).answer?.answeredOn).toBe(jordanDay(-5));
  });

  it('every kind is closed only after the day and the way he was answered', async () => {
    for (const type of [
      'ACCESS',
      'CORRECTION',
      'DELETION',
      'OBJECTION',
      'RESTRICTION',
      'CONSENT_WITHDRAWAL',
    ]) {
      const id = await inProgress({ type });
      const answer = { answeredOn: jordanDay(), answeredChannel: 'POST' };
      const early = 'DSR_ANSWER_NEEDS_AN_OUTCOME';
      await refused(`/dsr/${id}/answer`, officer, answer, 422, early);
      await refused(`/dsr/${id}/reply`, officer, undefined, 422, early, 'get');
      await ok('post', `/dsr/${id}/reject`, officer, { reason: REASON });
      await refused(
        `/dsr/${id}/close`,
        second,
        {},
        422,
        'DSR_CLOSE_NEEDS_THE_ANSWER',
      );
      await refused(
        `/dsr/${id}/answer`,
        officer,
        { ...answer, answeredOn: jordanDay(1) },
        422,
        'DSR_TOLD_DAY_OUT_OF_RANGE',
      );
      // Two at once: one writes it, and the other is told that it is written.
      const two = await Promise.all([
        call('post', `/dsr/${id}/answer`, officer, answer),
        call('post', `/dsr/${id}/answer`, second, answer),
      ]);
      expect(two.map((r) => r.status).sort()).toEqual([201, 409]);
      await ok('post', `/dsr/${id}/close`, officer, {}).then(
        () => expect.unreachable('the maker closed his own'),
        () => undefined,
      );
      await ok('post', `/dsr/${id}/close`, second, {});
      const closed = await handling(id);
      expect([type, closed.status]).toEqual([type, 'CLOSED']);
      expect(closed.answer?.answeredOn).toBe(jordanDay());
      await refused(
        `/dsr/${id}/legal-advice`,
        officer,
        { legalAdviceNote: REASON },
        422,
        'DSR_CLOSED_TAKES_NOTHING_MORE',
      );
    }
  });

  it('is a letter in the office’s name, addressed to whoever asked, and printing it is not handing over a copy', async () => {
    const id = await inProgress({
      requesterCapacity: 'GUARDIAN',
      requesterName: 'أم ليلى',
      authorityPaperId: await paper(clerk),
    });
    await ok('post', `/dsr/${id}/partially-fulfil`, officer, {
      retentionScheduleReference: 'ملف المطالبة',
      partialFulfilmentJustification: REASON,
    });
    const drawn = vi.spyOn(app.get(PdfRendererService), 'renderHtmlToPdf');
    const res = await call('get', `/dsr/${id}/reply`, officer);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    const html = drawn.mock.calls[0][0];
    drawn.mockRestore();
    const { recordNumber } = await handling(id);
    const office = await rawPrisma.organization.findUniqueOrThrow({
      where: { id: A },
    });
    for (const word of [
      office.legalNameAr ?? office.legalName,
      'أم ليلى',
      NAME,
      REASON,
      recordNumber ?? 'none',
    ])
      expect(html).toContain(word);
    const rows = await rawPrisma.auditLogEntry.findMany({
      where: { organizationId: A, entityId: id },
    });
    expect(rows.some((r) => r.action === 'EXPORT')).toBe(false);
    expect(JSON.stringify(rows)).not.toContain('أم ليلى');
    expect(JSON.stringify(rows)).not.toContain(REASON);
    await call('get', `/dsr/${id}/reply`, clerk).expect(403);
    await call('get', `/dsr/${id}/reply`, other).expect(404);
  });
});
