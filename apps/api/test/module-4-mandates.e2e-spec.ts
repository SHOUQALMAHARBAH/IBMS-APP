import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { ISSUANCE_RULES } from './issuance-fixture';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  asAppRole,
  bearer,
  chainIn,
  consentFor,
  insurerIn,
  removeGateFixture,
  roleWith,
  runTag,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { hashToken } from '../src/common/crypto.util';
import { OrgContextService } from '../src/common/org-context/org-context.service';
import type { OutboundMessage } from '../src/modules/email/email-provider.types';
import { EmailProviderRegistry } from '../src/modules/email/email-provider.registry';
import { CustomerMessageRepository } from '../src/repositories/customer-message.repository';
import { DEFAULT_MANDATE_TEXT } from '../src/modules/mandate/mandate.config';
import { officeDefaultDurationRows } from '../src/modules/sla/rfq-quote-response-baseline';
import { EncryptionService } from '../src/modules/security/encryption.service';

/**
 * MODULE 4 — MANDATES AND THE CUSTOMER'S OWN PAGE, OVER HTTP AND DATABASE.
 *
 * Two offices of its own. The mailbox is the one thing replaced: `resolve` answers with a provider that
 * keeps the message instead of sending it, so what is asserted is what a customer would have received.
 */
const RUN = runTag();
const FIXTURE = `ZZ-M4-${RUN}`;
const OFFICE_A = `zz-m4-a-${RUN}`;
const OFFICE_B = `zz-m4-b-${RUN}`;
const CODES = [
  'mandate.read',
  'mandate.request',
  'mandate.withdraw',
  'mandate-text.publish',
  'privacy-notice.notify',
  'privacy-notice.publish',
  'rfq.create',
  'rfq.read',
  'rfq.insurer.update',
  'insurer.read',
  'quotation.capture',
  'policy.issue',
  'policy.read',
  'endorsement.create',
  'claim.read',
  'claim.register',
  'claim.decision.record',
  'customer-file.all-owners.read',
] as const;

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let a: Actor;
let aReader: Actor;
let aNobody: Actor;
let aOther: Actor;
let b: Actor;
let motor = '';
let medical = '';
const outbox: OutboundMessage[] = [];
let connected = false;
/** How many of the next messages the mailbox refuses. */
let refuseNext = 0;

const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;
const get = (path: string, as: Actor) =>
  http().get(path).set(bearer(as.accessToken));
const post = (path: string, as: Actor, body: object = {}) =>
  http().post(path).set(bearer(as.accessToken)).send(body);
/** What the customer's browser sends: no session at all. */
const page = (step: string, body: object) =>
  http().post(`/customer-page/${step}`).send(body);
const PDF = Buffer.from(`%PDF-1.4\n% ${FIXTURE}\n%%EOF\n`, 'latin1');

function encrypt(organizationId: string, value: string, field: string) {
  return app.get(OrgContextService).runAs(organizationId, () =>
    app.get(EncryptionService).encrypt('pii', value, {
      userId: a.userId,
      entityType: 'Customer',
      entityId: 'fixture',
      field,
    }),
  );
}

let seq = 0;
async function customer(
  owner: Actor,
  extra: Record<string, unknown> = {},
): Promise<string> {
  seq += 1;
  const row = await rawPrisma.customer.create({
    data: {
      organizationId: owner.organizationId,
      customerType: 'CORPORATE',
      legalName: `${FIXTURE} عميل ${seq}`,
      // The last four digits stay «4567» whatever the customer.
      registrationNumber: `${String(seq).padStart(4, '0')}4567`,
      ownerUserId: owner.userId,
      contactEmailEnc: await encrypt(
        owner.organizationId,
        `c${seq}@example.test`,
        'contactEmailEnc',
      ),
      ...extra,
    },
    select: { id: true },
  });
  return row.id;
}

function tokenIn(message: OutboundMessage | undefined): string {
  const token = /customer-page#(\S+)/.exec(message?.bodyText ?? '')?.[1];
  if (!token) throw new Error('no customer link in the message');
  return token;
}

interface FileView {
  mandates: {
    id: string;
    state: string;
    onPaper: boolean;
    canWithdraw: boolean;
    textShown: string;
    textVersionNumber: number;
    link: { state: string; sent: boolean } | null;
    events: { kind: string; byName: string | null; note: string | null }[];
  }[];
  warnings: {
    id: string;
    operation: string;
    gap: string;
    reason: string | null;
  }[];
  missing: string[];
  channels: { emailConnected: boolean; smsEnabled: boolean };
}
async function file(customerId: string, as: Actor = a): Promise<FileView> {
  return (await get(`/mandates/customers/${customerId}`, as).expect(200))
    .body as FileView;
}

/** Asks for a mandate and answers with the token the customer received. */
async function ask(
  customerId: string,
  extra: object = {},
  as: Actor = a,
): Promise<{ id: string; token: string }> {
  const res = await post('/mandates', as, {
    customerId,
    kind: 'GENERAL',
    lineIds: [motor],
    ...extra,
  }).expect(201);
  expect(res.body).toMatchObject({ outcome: 'SENT' });
  return {
    id: (res.body as { id: string }).id,
    token: tokenIn(outbox.at(-1)),
  };
}
async function agreed(customerId: string, extra: object = {}) {
  const asked = await ask(customerId, extra);
  await page('answer', {
    token: asked.token,
    digits: '4567',
    answer: 'AGREE',
  }).expect(200);
  return { ...asked, withdrawalToken: tokenIn(outbox.at(-1)) };
}

async function connect(organizationId: string, on: boolean) {
  await rawPrisma.organizationEmailIntegration.deleteMany({
    where: { organizationId },
  });
  if (on) {
    await rawPrisma.organizationEmailIntegration.create({
      data: {
        organizationId,
        provider: 'MICROSOFT365',
        connectedEmail: 'office@example.test',
        oauthRefreshTokenEnc: 'fixture',
        status: 'ACTIVE',
      },
    });
  }
  connected = on;
}

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(OFFICE_A, `${FIXTURE} A`);
  await standUpOffice(OFFICE_B, `${FIXTURE} B`);
  for (const organizationId of [OFFICE_A, OFFICE_B]) {
    // What registration gives an office: every default duration, the mandate link's seven days included.
    for (const { escalations, ...row } of officeDefaultDurationRows()) {
      await rawPrisma.slaPolicy.create({
        data: {
          organizationId,
          ...row,
          createdByUserId: 'fixture',
          escalations: {
            create: escalations.map((e) => ({ organizationId, ...e })),
          },
        },
      });
    }
  }
  const all = await roleWith(OFFICE_A, 'M4_ALL', CODES);
  a = await userIn(app, OFFICE_A, all, 'm4-a');
  const narrow = await roleWith(OFFICE_A, 'M4_NARROW', [
    'mandate.read',
    'mandate.request',
  ]);
  aOther = await userIn(app, OFFICE_A, narrow, 'm4-other');
  aReader = await userIn(
    app,
    OFFICE_A,
    await roleWith(OFFICE_A, 'M4_READ', [
      'mandate.read',
      'customer.all-owners.read',
    ]),
    'm4-read',
  );
  aNobody = await userIn(
    app,
    OFFICE_A,
    await roleWith(OFFICE_A, 'M4_NONE', ['document.read']),
    'm4-none',
  );
  b = await userIn(
    app,
    OFFICE_B,
    await roleWith(OFFICE_B, 'M4_ALL', CODES),
    'm4-b',
  );
  const lines = await rawPrisma.insuranceLine.findMany({
    where: { code: { in: ['MOTOR_COMPREHENSIVE', 'MEDICAL_HEALTH'] } },
    select: { id: true, code: true },
  });
  motor = lines.find((l) => l.code === 'MOTOR_COMPREHENSIVE')!.id;
  medical = lines.find((l) => l.code === 'MEDICAL_HEALTH')!.id;

  const real = app.get(EmailProviderRegistry);
  const untouched = Object.assign(
    Object.create(EmailProviderRegistry.prototype) as EmailProviderRegistry,
    real,
  );
  vi.spyOn(real, 'resolve').mockImplementation(async (actorUserId: string) => {
    const answer = await untouched.resolve(actorUserId);
    if (!connected) return answer;
    return {
      integration: answer.integration,
      provider: {
        send: (message: OutboundMessage) => {
          if (refuseNext > 0) {
            refuseNext -= 1;
            return Promise.resolve({ outcome: 'SEND_FAILED' as const });
          }
          outbox.push(message);
          return Promise.resolve({ outcome: 'SENT' as const });
        },
      } as unknown as Awaited<
        ReturnType<EmailProviderRegistry['resolve']>
      >['provider'],
    };
  });
  await connect(OFFICE_B, true);
  await connect(OFFICE_A, true);
}, 600_000);

afterAll(async () => {
  vi.restoreAllMocks();
  await app?.close();
  await removeGateFixture([OFFICE_A, OFFICE_B]);
}, 300_000);

describe('items 1, 6 and 8 — asked by e-mail, answered by the customer', () => {
  it('sends a link once, shows the text exactly as it is stored, and records the time and the version', async () => {
    const id = await customer(a);
    const asked = await ask(id, { lineIds: [motor, medical] });
    expect(outbox.at(-1)!.to[0]).toBe(`c${seq}@example.test`);
    expect(outbox.at(-1)!.subject).toContain('مكتب ثانٍ للاختبار');

    let view = await file(id);
    expect(view.mandates[0]).toMatchObject({
      state: 'AWAITING_CUSTOMER',
      onPaper: false,
      link: { state: 'OPEN', sent: true },
    });

    const opened = await page('open', { token: asked.token }).expect(200);
    expect(opened.body).toEqual({ officeName: 'مكتب ثانٍ للاختبار' });
    const shown = await page('view', {
      token: asked.token,
      digits: '٤٥٦٧',
    }).expect(200);
    const stored = await rawPrisma.mandate.findUniqueOrThrow({
      where: { id: asked.id },
    });
    expect(shown.body).toMatchObject({
      purpose: 'CONFIRM',
      text: stored.textShown,
      lines: expect.arrayContaining([expect.any(String)]) as string[],
    });
    expect(stored.textShown).toBe(DEFAULT_MANDATE_TEXT.MANDATE);
    expect((shown.body as { lines: string[] }).lines).toHaveLength(2);
    // Module 12 item 3 (art. 15/س): the three levels, in this office's own name.
    const { complaints } = shown.body as {
      complaints: { lead: string; levels: { level: string }[] };
    };
    expect(complaints.levels.map((level) => level.level)).toEqual([
      'OFFICE',
      'INSURER',
      'CENTRAL_BANK',
    ]);
    expect(complaints.lead).toContain('مكتب ثانٍ للاختبار');

    await page('answer', {
      token: asked.token,
      digits: '4567',
      answer: 'AGREE',
    }).expect(200);
    view = await file(id);
    expect(view.mandates[0]).toMatchObject({
      state: 'IN_FORCE',
      canWithdraw: true,
      textVersionNumber: 1,
      events: [{ kind: 'CONFIRMED_BY_CUSTOMER', byName: null }],
    });
    // Once: the same link opens nothing afterwards.
    const again = await page('open', { token: asked.token }).expect(410);
    expect(codeOf(again)).toBe('CUSTOMER_LINK_NOT_USABLE');
  });

  it('records «لا أوافق» and leaves no mandate in force', async () => {
    const id = await customer(a);
    const asked = await ask(id);
    await page('answer', {
      token: asked.token,
      digits: '4567',
      answer: 'DISAGREE',
    }).expect(200);
    expect((await file(id)).mandates[0]).toMatchObject({
      state: 'DECLINED',
      canWithdraw: false,
    });
  });

  it('⛔ no employee can confirm for the customer — not by a route, not on his page, not in the database', async () => {
    const id = await customer(a);
    const asked = await ask(id);
    const onPage = await http()
      .post('/customer-page/answer')
      .set(bearer(a.accessToken))
      .send({ token: asked.token, digits: '4567', answer: 'AGREE' })
      .expect(403);
    expect(codeOf(onPage)).toBe('CUSTOMER_PAGE_NOT_FOR_EMPLOYEES');
    for (const act of ['confirmation', 'answer', 'confirm']) {
      await post(`/mandates/${asked.id}/${act}`, a).expect(404);
    }
    const planted = await asAppRole(OFFICE_A, [
      `INSERT INTO "MandateEvent" ("id","mandateId","kind","at") VALUES (gen_random_uuid()::text,'${asked.id}','CONFIRMED_BY_CUSTOMER',now())`,
    ]);
    expect(planted.error).not.toBeNull();
    expect((await file(id)).mandates[0].state).toBe('AWAITING_CUSTOMER');
    // Nor after he said no, when the link is an answered one.
    await page('answer', {
      token: asked.token,
      digits: '4567',
      answer: 'DISAGREE',
    }).expect(200);
    const after = await asAppRole(OFFICE_A, [
      `INSERT INTO "MandateEvent" ("id","mandateId","kind","at") VALUES (gen_random_uuid()::text,'${asked.id}','CONFIRMED_BY_CUSTOMER',now())`,
    ]);
    expect(after.error).toContain('already answered');
  });

  it('a mandate for one request names a request of this customer, and nobody else’s', async () => {
    const chain = await chainIn(OFFICE_A, a.userId, `${FIXTURE} طلب واحد`);
    await rawPrisma.customer.update({
      where: { id: chain.customerId },
      data: {
        registrationNumber: '77774567',
        contactEmailEnc: await encrypt(OFFICE_A, 'r@example.test', 'e'),
      },
    });
    await ask(chain.customerId, {
      kind: 'ONE_REQUEST',
      opportunityId: chain.opportunityId,
    });
    const other = await customer(a);
    const refused = await post('/mandates', a, {
      customerId: other,
      kind: 'ONE_REQUEST',
      opportunityId: chain.opportunityId,
      lineIds: [motor],
    }).expect(422);
    expect(codeOf(refused)).toBe('MANDATE_REQUEST_NOT_CHOSEN');
  });

  it('a change is a new row: the old one ends only when the new one is agreed to', async () => {
    const id = await customer(a);
    const first = await agreed(id);
    const second = await ask(id, {
      lineIds: [motor, medical],
      replacesMandateId: first.id,
    });
    let states = new Map(
      (await file(id)).mandates.map((m) => [m.id, m.state] as const),
    );
    expect(states.get(first.id)).toBe('IN_FORCE');
    await page('answer', {
      token: second.token,
      digits: '4567',
      answer: 'AGREE',
    }).expect(200);
    states = new Map(
      (await file(id)).mandates.map((m) => [m.id, m.state] as const),
    );
    expect([states.get(first.id), states.get(second.id)]).toEqual([
      'REPLACED',
      'IN_FORCE',
    ]);
  });

  it.each([
    ['a customer with no e-mail', { contactEmailEnc: null }, 'EMAIL'],
    ['a customer with no number', { registrationNumber: null }, 'IDENTITY'],
  ])('refuses %s, and says what is missing', async (_label, extra, what) => {
    const id = await customer(a, extra);
    expect((await file(id)).missing).toEqual([what]);
    const res = await post('/mandates', a, {
      customerId: id,
      kind: 'GENERAL',
      lineIds: [motor],
    }).expect(422);
    expect(codeOf(res)).toBe(`MANDATE_CUSTOMER_HAS_NO_${what}`);
  });

  it('two employees asking at once: one request, and the second is told', async () => {
    const id = await customer(a);
    const body = { customerId: id, kind: 'GENERAL', lineIds: [motor] };
    const both = await Promise.all([
      post('/mandates', a, body),
      post('/mandates', a, body),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await file(id)).mandates).toHaveLength(1);
  });

  it('refuses an unknown line and an end before the start', async () => {
    const id = await customer(a);
    const base = { customerId: id, kind: 'GENERAL' };
    const line = await post('/mandates', a, {
      ...base,
      lineIds: ['00000000-0000-0000-0000-0000000000ff'],
    }).expect(422);
    expect(codeOf(line)).toBe('MANDATE_LINE_UNKNOWN');
    const dates = await post('/mandates', a, {
      ...base,
      lineIds: [motor],
      startsOn: '2030-02-01',
      endsOn: '2030-01-01',
    }).expect(422);
    expect(codeOf(dates)).toBe('MANDATE_DATES_OUT_OF_ORDER');
  });
});

describe('item 7 — what the page gives away', () => {
  it('five wrong answers close the link, the office sees it, and a new link starts again', async () => {
    const id = await customer(a);
    const asked = await ask(id);
    for (const left of [4, 3, 2, 1]) {
      const res = await page('view', {
        token: asked.token,
        digits: '0000',
      }).expect(422);
      expect(res.body).toMatchObject({
        code: 'CUSTOMER_LINK_DIGITS_WRONG',
        params: { العدد: left },
      });
    }
    await page('view', { token: asked.token, digits: '0000' }).expect(410);
    // The right digits no longer help.
    await page('view', { token: asked.token, digits: '4567' }).expect(410);
    expect((await file(id)).mandates[0].link?.state).toBe('WRONG_ATTEMPTS');
    await post(`/mandates/${asked.id}/link`, a).expect(201);
    await page('view', {
      token: tokenIn(outbox.at(-1)),
      digits: '4567',
    }).expect(200);
  });

  it('247/3 — a link whose message was cut off is asked about before another leaves, and the one he may hold stays open until then', async () => {
    const id = await customer(a);
    const asked = await ask(id);
    const rows = app.get(CustomerMessageRepository);
    const settle = vi
      .spyOn(rows, 'settle')
      .mockRejectedValue(new Error('connection lost'));
    const cut = await post(`/mandates/${asked.id}/link`, a);
    settle.mockRestore();
    expect([cut.status, (cut.body as { code: string }).code]).toEqual([
      409,
      'CUSTOMER_MESSAGE_MAY_HAVE_ARRIVED',
    ]);
    const held = tokenIn(outbox.at(-1));
    const before = outbox.length;
    await post(`/mandates/${asked.id}/link`, a).expect(409);
    expect(outbox.length).toBe(before);
    await page('view', { token: held, digits: '4567' }).expect(200);

    await http()
      .post(`/mandates/${asked.id}/link`)
      .set(bearer(a.accessToken))
      .send({ evenIfArrived: true })
      .expect(201);
    expect(outbox.length).toBe(before + 1);
    await page('view', { token: held, digits: '4567' }).expect(410);
    await page('view', {
      token: tokenIn(outbox.at(-1)),
      digits: '4567',
    }).expect(200);
  });

  it('twelve guesses sent together are not twelve chances', async () => {
    const id = await customer(a);
    const asked = await ask(id);
    await Promise.all(
      Array.from({ length: 12 }, () =>
        page('view', { token: asked.token, digits: '0000' }),
      ),
    );
    await page('view', { token: asked.token, digits: '4567' }).expect(410);
    const link = await rawPrisma.mandateLink.findFirstOrThrow({
      where: { mandateId: asked.id },
    });
    expect(link).toMatchObject({
      wrongAttempts: 5,
      closeReason: 'WRONG_ATTEMPTS',
    });
  });

  it('an unknown, a used, an expired and a cancelled link give one and the same answer', async () => {
    const used = await agreed(await customer(a));
    const expired = await ask(await customer(a));
    await rawPrisma.mandateLink.updateMany({
      where: { mandateId: expired.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const cancelled = await ask(await customer(a));
    await post(`/mandates/${cancelled.id}/cancellation`, a).expect(204);
    const answers = await Promise.all(
      ['nothing', used.token, expired.token, cancelled.token].map((token) =>
        page('open', { token }),
      ),
    );
    for (const res of answers) {
      expect(res.status).toBe(410);
      expect(res.body).toEqual(answers[0].body);
    }
  });

  it('keeps only a hash of the token, in the database and in the audit trail', async () => {
    const asked = await ask(await customer(a));
    const link = await rawPrisma.mandateLink.findFirstOrThrow({
      where: { mandateId: asked.id },
    });
    expect(link.tokenHash).toBe(hashToken(asked.token));
    const audit = await rawPrisma.auditLogEntry.findMany({
      where: { organizationId: OFFICE_A },
    });
    expect(JSON.stringify(audit)).not.toContain(asked.token);
    expect(
      JSON.stringify(
        await file(
          (
            await rawPrisma.mandate.findUniqueOrThrow({
              where: { id: asked.id },
            })
          ).customerId,
        ),
      ),
    ).not.toContain(link.tokenHash);
  });

  it('a national number is compared the way it is stored: encrypted', async () => {
    const id = await customer(a, {
      customerType: 'INDIVIDUAL',
      registrationNumber: null,
      nationalIdEnc: await encrypt(OFFICE_A, '9871236549', 'nationalIdEnc'),
    });
    const asked = await ask(id);
    await page('view', { token: asked.token, digits: '1234' }).expect(422);
    await page('view', { token: asked.token, digits: '6549' }).expect(200);
  });

  it('a fault of ours spends none of his five attempts', async () => {
    const id = await customer(a, {
      customerType: 'INDIVIDUAL',
      registrationNumber: null,
      nationalIdEnc: 'cannot be read',
    });
    const asked = await ask(id);
    await page('view', { token: asked.token, digits: '6549' }).expect(500);
    const link = await rawPrisma.mandateLink.findFirstOrThrow({
      where: { mandateId: asked.id },
    });
    expect([link.wrongAttempts, link.closedAt]).toEqual([0, null]);
  });

  it('a number too short to prove anything is said before the link is sent, not after', async () => {
    const id = await customer(a, { registrationNumber: '812' });
    expect((await file(id)).missing).toEqual(['IDENTITY']);
    const refused = await post('/mandates', a, {
      customerId: id,
      kind: 'GENERAL',
      lineIds: [motor],
    }).expect(422);
    expect(codeOf(refused)).toBe('MANDATE_CUSTOMER_HAS_NO_IDENTITY');
  });
});

describe('item 9 — the token of one office reads and writes nothing of another', () => {
  it('answers in its own office and leaves the other untouched', async () => {
    const inA = await customer(a);
    const inB = await customer(b);
    const askedB = await ask(inB, {}, b);
    const before = await rawPrisma.mandateEvent.count({
      where: { organizationId: OFFICE_A },
    });
    await page('answer', {
      token: askedB.token,
      digits: '4567',
      answer: 'AGREE',
    }).expect(200);
    const event = await rawPrisma.mandateEvent.findFirstOrThrow({
      where: { mandateId: askedB.id },
    });
    expect(event.organizationId).toBe(OFFICE_B);
    expect(
      await rawPrisma.mandateEvent.count({
        where: { organizationId: OFFICE_A },
      }),
    ).toBe(before);
    // Through the api, and as the application's own database role.
    await get(`/mandates/customers/${inB}`, a).expect(404);
    await get(`/mandates/customers/${inA}`, b).expect(404);
    await post(`/mandates/${askedB.id}/withdrawal`, a).expect(404);
    for (const table of [
      'MandateTextVersion',
      'Mandate',
      'MandateLine',
      'MandateEvent',
      'MandateLink',
      'MandateWarning',
      'PrivacyNoticeDelivery',
    ]) {
      const read = await asAppRole(OFFICE_A, [
        `SELECT count(*)::int AS n FROM "${table}" WHERE "organizationId" = '${OFFICE_B}'`,
      ]);
      expect(read, table).toEqual({ rows: [{ n: 0 }], error: null });
      const [flags] = await rawPrisma.$queryRawUnsafe<
        { on: boolean; forced: boolean }[]
      >(
        `SELECT relrowsecurity AS on, relforcerowsecurity AS forced FROM pg_class WHERE oid = '"${table}"'::regclass`,
      );
      expect(flags, table).toEqual({ on: true, forced: true });
    }
  });
});

describe('item 2 — the text, in versions', () => {
  it('an edit is a new version, and a mandate keeps the text its customer saw', async () => {
    const id = await customer(a);
    const before = await agreed(id);
    const text = `نصّ المكتب ${RUN}`;
    const published = await post('/mandate-text/versions', a, {
      kind: 'MANDATE',
      bodyAr: text,
    }).expect(201);
    expect(published.body).toMatchObject({ versionNumber: 2, bodyAr: text });
    const same = await post('/mandate-text/versions', a, {
      kind: 'MANDATE',
      bodyAr: ` ${text} `,
    }).expect(422);
    expect(codeOf(same)).toBe('MANDATE_TEXT_PUBLISH_CHANGES_NOTHING');
    const after = await ask(id, { lineIds: [medical] });
    const rows = new Map((await file(id)).mandates.map((m) => [m.id, m]));
    expect(rows.get(before.id)).toMatchObject({
      textVersionNumber: 1,
      textShown: DEFAULT_MANDATE_TEXT.MANDATE,
    });
    expect(rows.get(after.id)).toMatchObject({
      textVersionNumber: 2,
      textShown: text,
    });
    const rewrite = await rawPrisma.mandateTextVersion
      .updateMany({
        where: { organizationId: OFFICE_A },
        data: { bodyAr: 'x' },
      })
      .then(() => null)
      .catch((e: Error) => e.message);
    expect(rewrite).not.toBeNull();
  });
});

describe('left for module 7 (owner decision 236)', () => {
  /** Migration 1's own statement, read from its file: the text a real office is given. */
  const publishApproved = () => {
    const sql = readFileSync(
      join(
        __dirname,
        '../../../packages/db/prisma/migrations/20270130100000_module_7_left_from_module_4/migration.sql',
      ),
      'utf8',
    );
    const from = sql.indexOf('INSERT INTO "MandateTextVersion"');
    return rawPrisma.$executeRawUnsafe(sql.slice(from, sql.indexOf(';', from)));
  };
  const series = (organizationId: string) =>
    rawPrisma.mandateTextVersion.findMany({
      where: { organizationId, kind: 'CLAIMS_COLLECTION' },
      orderBy: { versionNumber: 'asc' },
      select: { versionNumber: true, bodyAr: true, publishedByUserId: true },
    });

  it('the approved collection text is a new version for an office that wrote none, and never over one that did', async () => {
    const DAYS = 'وأن يسلّمها لي خلال ثلاثة أيام عمل من استلامها.';
    expect(DEFAULT_MANDATE_TEXT.CLAIMS_COLLECTION.split('\n\n')[0]).toContain(
      DAYS,
    );
    expect(DEFAULT_MANDATE_TEXT.CLAIMS_COLLECTION.split(DAYS)).toHaveLength(2);
    // Both offices stood on the old shipped text; then B wrote its own.
    const old = 'النصّ السابق';
    const start = (await series(OFFICE_A)).length;
    for (const organizationId of [OFFICE_A, OFFICE_B]) {
      await rawPrisma.mandateTextVersion.create({
        data: {
          organizationId,
          kind: 'CLAIMS_COLLECTION',
          versionNumber: (await series(organizationId)).length + 1,
          bodyAr: old,
        },
      });
    }
    // ⛔ The office changes any word, the three days included, and nothing stops it.
    const own = `نصّ مكتبنا: يسلّمها لي خلال عشرة أيام عمل. ${RUN}`;
    await post('/mandate-text/versions', b, {
      kind: 'CLAIMS_COLLECTION',
      bodyAr: own,
    }).expect(201);
    await publishApproved();
    await publishApproved();
    const [first, second, ...more] = (await series(OFFICE_A)).slice(start);
    expect(first.bodyAr).toBe(old);
    expect(second.publishedByUserId).toBeNull();
    // A third row is the statement running twice in this test; its text is the same.
    for (const row of [second, ...more])
      expect(row.bodyAr).toBe(DEFAULT_MANDATE_TEXT.CLAIMS_COLLECTION);
    expect((await series(OFFICE_B)).slice(-2).map((row) => row.bodyAr)).toEqual(
      [old, own],
    );
    // Whoever changes nothing works on ours.
    const read = await get('/mandate-text', a).expect(200);
    const texts = (
      read.body as { texts: { kind: string; series: { bodyAr: string }[] }[] }
    ).texts;
    expect(
      texts.find((text) => text.kind === 'CLAIMS_COLLECTION')!.series[0].bodyAr,
    ).toBe(DEFAULT_MANDATE_TEXT.CLAIMS_COLLECTION);
  });

  it('«about to end» follows the office’s own figure, and a figure switched off does not close the list', async () => {
    const id = await customer(a);
    const day = (n: number) =>
      new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    await agreed(id, { startsOn: day(0), endsOn: day(45) });
    const ending = async () =>
      (await get('/mandates?view=ENDING', a).expect(200)).body as {
        items: { customer: { id: string } }[];
        endingBy: string | null;
      };
    const mine = async () =>
      (await ending()).items.filter((m) => m.customer.id === id).length;
    expect(await mine()).toBe(0);
    const figure = {
      where: {
        organizationId: OFFICE_A,
        processType: 'mandate_ending_soon',
        status: { not: 'SUPERSEDED' as const },
      },
    };
    await rawPrisma.slaPolicy.updateMany({
      ...figure,
      data: { durationValue: 60 },
    });
    expect(await mine()).toBe(1);
    await rawPrisma.slaPolicy.updateMany({
      ...figure,
      data: { status: 'INACTIVE' },
    });
    expect(await ending()).toMatchObject({ items: [], endingBy: null });
    await rawPrisma.slaPolicy.updateMany({
      ...figure,
      data: { status: 'ACTIVE', durationValue: 30 },
    });
  });
});

describe('item 3 — withdrawal, with no condition', () => {
  it('by the customer, from the link that came with his agreement', async () => {
    const id = await customer(a);
    const given = await agreed(id);
    const view = await page('view', {
      token: given.withdrawalToken,
      digits: '4567',
    }).expect(200);
    expect(view.body).toMatchObject({ purpose: 'WITHDRAW' });
    await page('withdrawal', {
      token: given.withdrawalToken,
      digits: '4567',
    }).expect(200);
    expect((await file(id)).mandates[0]).toMatchObject({
      state: 'WITHDRAWN',
      events: [
        { kind: 'CONFIRMED_BY_CUSTOMER' },
        { kind: 'WITHDRAWN_BY_CUSTOMER', byName: null },
      ],
    });
  });

  it('who gave two and takes back one is told what the other still covers', async () => {
    const id = await customer(a);
    const first = await agreed(id);
    const second = await agreed(id, { lineIds: [motor, medical] });
    const one = await page('withdrawal', {
      token: second.withdrawalToken,
      digits: '4567',
    }).expect(200);
    const still = (one.body as { stillInForce: string[] }).stillInForce;
    expect(still).toHaveLength(1);
    const two = await page('withdrawal', {
      token: first.withdrawalToken,
      digits: '4567',
    }).expect(200);
    expect(two.body).toMatchObject({ withdrawn: true, stillInForce: [] });
  });

  it('recorded by an employee without a note, once', async () => {
    const id = await customer(a);
    const given = await agreed(id);
    await post(`/mandates/${given.id}/withdrawal`, a).expect(204);
    const second = await post(`/mandates/${given.id}/withdrawal`, a).expect(
      409,
    );
    expect(codeOf(second)).toBe('MANDATE_NOT_IN_FORCE');
    await page('open', { token: given.withdrawalToken }).expect(410);
  });
});

describe('items 4 and 13 — the signed paper', () => {
  function paper(
    fields: Record<string, string>,
    bytes: Buffer | null = PDF,
    as: Actor = a,
  ) {
    let req = http()
      .post('/mandates/signed-papers')
      .set(bearer(as.accessToken));
    for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
    return bytes === null
      ? req
      : req.attach('file', bytes, { filename: 'mandate.pdf' });
  }

  it('a claims-collection mandate is a signed document, and is never asked for by a link', async () => {
    const id = await customer(a);
    await post('/mandates', a, {
      customerId: id,
      kind: 'CLAIMS_COLLECTION',
      lineIds: [motor],
    }).expect(400);
    const fields = {
      customerId: id,
      kind: 'CLAIMS_COLLECTION',
      lineIds: motor,
    };
    const without = await paper(fields, null).expect(422);
    expect(codeOf(without)).toBe('MANDATE_PAPER_MISSING');
    const wrong = await paper(fields, Buffer.from('hello')).expect(422);
    expect(codeOf(wrong)).toBe('MANDATE_PAPER_NOT_PDF_OR_IMAGE');
    const made = await paper(fields).expect(201);
    const mandateId = (made.body as { id: string }).id;
    expect((await file(id)).mandates[0]).toMatchObject({
      state: 'IN_FORCE',
      onPaper: true,
    });
    const back = await get(`/mandates/${mandateId}/signed-paper`, a)
      .buffer(true)
      .expect(200);
    expect(Buffer.compare(back.body as Buffer, PDF)).toBe(0);
    // The generic register does not serve it.
    const row = await rawPrisma.mandate.findUniqueOrThrow({
      where: { id: mandateId },
    });
    await get(`/documents/${row.signedDocumentId}`, aNobody).expect(404);
  });

  it('for the other two kinds it is open only while the mailbox is not connected, and old papers stay', async () => {
    const id = await customer(a);
    const fields = { customerId: id, kind: 'GENERAL', lineIds: motor };
    await connect(OFFICE_A, false);
    let paperId = '';
    try {
      expect((await file(id)).channels).toEqual({
        emailConnected: false,
        smsEnabled: false,
      });
      const made = await paper(fields).expect(201);
      paperId = (made.body as { id: string }).id;
      // Item 11: nothing is sent, and nobody else's mailbox is used instead.
      const before = outbox.length;
      const other = await customer(a);
      const unsent = await post('/mandates', a, {
        customerId: other,
        kind: 'GENERAL',
        lineIds: [motor],
      }).expect(201);
      expect(unsent.body).toMatchObject({ outcome: 'NOT_CONFIGURED' });
      expect(outbox).toHaveLength(before);
      expect((await file(other)).mandates[0].link).toMatchObject({
        sent: false,
      });
    } finally {
      await connect(OFFICE_A, true);
    }
    const closed = await paper(fields).expect(422);
    expect(codeOf(closed)).toBe('MANDATE_PAPER_CLOSED_MAILBOX_CONNECTED');
    await get(`/mandates/${paperId}/signed-paper`, a).expect(200);
  });
});

describe('items 3 and 5 — work without a mandate is recorded and never held', () => {
  const REASON = 'العميل طلب ذلك بالهاتف';
  let insurerId = '';
  beforeAll(async () => {
    insurerId = await insurerIn(OFFICE_A, `${FIXTURE} insurer`, null);
    await rawPrisma.$transaction(async (tx) => {
      const certificate = await tx.document.create({
        data: {
          organizationId: OFFICE_A,
          category: 'BROKER_LICENSE_CERTIFICATE',
          classification: 'INTERNAL',
          fileName: `${FIXTURE}.pdf`,
          storageRef: `fixture:${FIXTURE}`,
          uploadedByUserId: a.userId,
        },
      });
      await tx.brokerLicense.create({
        data: {
          organizationId: OFFICE_A,
          licenseNumber: FIXTURE,
          issuedAt: new Date('2026-01-01'),
          expiresAt: new Date('2028-12-31'),
          certificateDocumentId: certificate.id,
          scopeLines: {
            create: { organizationId: OFFICE_A, insuranceLineId: motor },
          },
        },
      });
    });
  });

  async function onFile(name: string) {
    const chain = await chainIn(OFFICE_A, a.userId, `${FIXTURE} ${name}`);
    seq += 1;
    await rawPrisma.customer.update({
      where: { id: chain.customerId },
      data: {
        registrationNumber: `${String(seq).padStart(4, '0')}4567`,
        contactEmailEnc: await encrypt(OFFICE_A, 'w@example.test', 'e'),
      },
    });
    return chain;
  }
  async function policyOf(
    chain: { customerId: string; opportunityId: string },
    status: 'ACTIVE' | 'PLACEMENT_CONFIRMED',
  ) {
    seq += 1;
    return rawPrisma.policy.create({
      data: {
        organizationId: OFFICE_A,
        opportunityId: chain.opportunityId,
        customerId: chain.customerId,
        insurerId,
        insuranceLine: 'Motor Comprehensive',
        insuranceLineId: motor,
        status,
        ...(status === 'ACTIVE'
          ? { policyNumber: `${FIXTURE}-${seq}`, issuedPremium: '1000.000' }
          : {}),
        requestedPremium: '1000.000',
        inceptionDate: new Date('2026-01-01'),
        expiryDate: new Date('2027-12-31'),
        placedByUserId: a.userId,
      },
      select: { id: true },
    });
  }
  const standing = async (operation: string, subjectId: string, more = '') =>
    (
      (
        await get(
          `/mandates/standing?operation=${operation}&subjectId=${subjectId}${more}`,
          a,
        ).expect(200)
      ).body as { gap: string | null }
    ).gap;
  const done = (res: { status: number; body: unknown }) =>
    expect(res.status, JSON.stringify(res.body)).toBe(201);

  it('quotes, a quotation and a policy: each goes through, and each is recorded with its reason', async () => {
    const chain = await onFile('ثلاثة أعمال');
    const line = '&insuranceLine=Motor%20Comprehensive';
    expect(await standing('REQUEST_QUOTES', chain.opportunityId, line)).toBe(
      'NEVER_GIVEN',
    );
    const rfq = await post('/rfqs', a, {
      opportunityId: chain.opportunityId,
      insuranceLine: 'Motor Comprehensive',
      insurerIds: [
        insurerId,
        await insurerIn(OFFICE_A, `${FIXTURE} insurer 2`, null),
        await insurerIn(OFFICE_A, `${FIXTURE} insurer 3`, null),
      ],
      mandateReason: REASON,
    });
    done(rfq);
    const rfqId = (rfq.body as { id: string }).id;
    await consentFor(OFFICE_A, chain.customerId, insurerId);
    const row = await rawPrisma.rFQInsurer.findFirstOrThrow({
      where: { rfqId, insurerId },
    });
    done(await post(`/rfq-insurers/${row.id}/mark-sent`, a));
    expect(await standing('RECORD_QUOTATION', rfqId)).toBe('NEVER_GIVEN');
    // The reason is optional to the api: the act stands and the file keeps asking for it.
    done(
      await post('/quotations', a, { rfqId, insurerId, premium: '900.000' }),
    );
    const policy = await policyOf(chain, 'PLACEMENT_CONFIRMED');
    done(
      await post(`/policies/${policy.id}/issuance`, a, {
        policyNumber: `${FIXTURE}-ISSUED`,
        issuedPremium: '1000.000',
        schedule: { limits: { a: 1 }, sumsInsured: { b: 1 } },
        documents: [],
        ...ISSUANCE_RULES,
        mandateReason: REASON,
      }),
    );
    const warnings = (await file(chain.customerId)).warnings;
    expect(warnings.map((w) => [w.operation, w.gap, w.reason]).sort()).toEqual([
      ['ISSUE_POLICY', 'NEVER_GIVEN', REASON],
      ['RECORD_QUOTATION', 'NEVER_GIVEN', null],
      ['REQUEST_QUOTES', 'NEVER_GIVEN', REASON],
    ]);
    const open = warnings.find((w) => w.reason === null)!;
    await post(`/mandates/warnings/${open.id}/reason`, a, {
      reason: 'قصير',
    }).expect(400);
    await post(`/mandates/warnings/${open.id}/reason`, a, {
      reason: 'سبب كُتب لاحقاً',
    }).expect(204);
    const twice = await post(`/mandates/warnings/${open.id}/reason`, a, {
      reason: 'سبب آخر مكتوب هنا',
    }).expect(409);
    expect(codeOf(twice)).toBe('MANDATE_REASON_ALREADY_WRITTEN');
    // Once the customer agrees for this line there is nothing to warn about.
    await agreed(chain.customerId);
    expect(await standing('RECORD_QUOTATION', rfqId)).toBeNull();
  });

  it('on a file that exists it warns only after the customer took the mandate back', async () => {
    const chain = await onFile('بعد السحب');
    const policy = await policyOf(chain, 'ACTIVE');
    expect(await standing('REQUEST_ENDORSEMENT', policy.id)).toBeNull();
    const given = await agreed(chain.customerId);
    await post(`/mandates/${given.id}/withdrawal`, a).expect(204);
    expect(await standing('REQUEST_ENDORSEMENT', policy.id)).toBe('WITHDRAWN');
    done(
      await post(`/policies/${policy.id}/endorsements`, a, {
        type: 'POSITIVE',
        changeType: 'sum_insured_increase',
        premiumAmount: '10.000',
        effectiveFrom: '2026-12-01',
        mandateReason: REASON,
      }),
    );
    const claim = await rawPrisma.claim.create({
      data: {
        organizationId: OFFICE_A,
        policyId: policy.id,
        customerId: chain.customerId,
        status: 'REPORTED',
        lossDate: new Date('2026-11-01'),
        estimatedLoss: '100.000',
      },
    });
    done(await post(`/claims/${claim.id}/sent`, a, { mandateReason: REASON }));
    // Collecting the money is the stricter kind's question: a general mandate would not answer it.
    expect(await standing('CLAIM_APPROVED', claim.id)).toBe('NEVER_GIVEN');
    done(
      await post(`/claims/${claim.id}/company-decisions`, a, {
        decision: 'APPROVED',
        decidedOn: new Date().toISOString().slice(0, 10),
        approvedAmount: '75.000',
        moneyThroughOffice: false,
        // Even a reason somebody sends is not a missing mandate: the company pays the customer.
        mandateReason: REASON,
      }),
    );
    expect(
      (await file(chain.customerId)).warnings.map((w) => w.operation),
    ).not.toContain('CLAIM_APPROVED');
    done(
      await post(`/claims/${claim.id}/company-decisions`, a, {
        decision: 'APPROVED',
        decidedOn: new Date().toISOString().slice(0, 10),
        approvedAmount: '80.000',
        moneyThroughOffice: true,
        correctionReason: 'المبلغ يصل عن طريق المكتب',
      }),
    );
    // No reason came with it, so the corrected decision asks again and what is written is kept.
    expect(await standing('CLAIM_APPROVED', claim.id)).toBe('NEVER_GIVEN');
    done(
      await post(`/claims/${claim.id}/company-decisions`, a, {
        decision: 'APPROVED',
        decidedOn: new Date().toISOString().slice(0, 10),
        approvedAmount: '90.000',
        moneyThroughOffice: true,
        correctionReason: 'الشركة صحّحت مبلغ القرار',
        mandateReason: REASON,
      }),
    );
    // And once it is written nobody is asked for it a second time on the same claim.
    expect(await standing('CLAIM_APPROVED', claim.id)).toBeNull();
    expect(
      (await file(chain.customerId)).warnings
        .map((w) => [w.operation, w.gap, w.reason])
        .sort(),
    ).toEqual([
      ['CLAIM_APPROVED', 'NEVER_GIVEN', REASON],
      ['REQUEST_ENDORSEMENT', 'WITHDRAWN', REASON],
      ['SEND_CLAIM', 'WITHDRAWN', REASON],
    ]);
  });
});

describe('item 15 — telling customers of a changed privacy notice', () => {
  it('lists who was not told, sends once, and writes a row per customer', async () => {
    const publish = (text: string) =>
      post('/privacy-notices', a, {
        touchpoint: 'claims',
        textAr: text,
        textEn: text,
      });
    await publish(`إشعار أول ${RUN}`).expect(201);
    const first = await get('/privacy-notice-deliveries', a).expect(200);
    expect((first.body as { notices: unknown[] }).notices).toHaveLength(0);
    await publish(`إشعار جديد ${RUN}`).expect(201);
    const overview = async () =>
      (await get('/privacy-notice-deliveries', a).expect(200)).body as {
        emailConnected: boolean;
        notices: {
          id: string;
          told: number;
          notTold: number;
          noEmail: number;
        }[];
      };
    const start = (await overview()).notices[0];
    expect(start.told).toBe(0);
    let after: string | null = null;
    let sent = 0;
    do {
      const res = await post(`/privacy-notice-deliveries/${start.id}/send`, a, {
        ...(after === null ? {} : { after }),
      }).expect(200);
      const body = res.body as { sent: number; next: string | null };
      sent += body.sent;
      after = body.next;
    } while (after !== null);
    expect(sent).toBe(start.notTold - start.noEmail);
    expect(outbox.at(-1)!.bodyText).toContain(`إشعار جديد ${RUN}`);
    const end = (await overview()).notices[0];
    expect([end.told, end.notTold]).toEqual([sent, start.noEmail]);
    const again = await post(
      `/privacy-notice-deliveries/${start.id}/send`,
      a,
    ).expect(200);
    expect(again.body).toMatchObject({ sent: 0, next: null });
  });

  it('two employees pressing at once: each customer is sent one message, and a failure is sent again', async () => {
    const publish = (text: string) =>
      post('/privacy-notices', a, {
        touchpoint: 'renewal_cross_sell',
        textAr: text,
        textEn: text,
      }).expect(201);
    await publish(`إشعار تجديد ${RUN}`);
    await publish(`إشعار تجديد جديد ${RUN}`);
    const overview = async () =>
      (
        (await get('/privacy-notice-deliveries', a).expect(200)).body as {
          notices: { id: string; touchpoint: string; notTold: number }[];
        }
      ).notices.find((n) => n.touchpoint === 'renewal_cross_sell')!;
    const { id } = await overview();
    const all = async () => {
      let after: string | null = null;
      let failed = 0;
      do {
        const res = await post(
          `/privacy-notice-deliveries/${id}/send`,
          a,
          after === null ? {} : { after },
        ).expect(200);
        const body = res.body as { failed: number; next: string | null };
        failed += body.failed;
        after = body.next;
      } while (after !== null);
      return failed;
    };
    const before = outbox.length;
    refuseNext = 1;
    const failed = (await Promise.all([all(), all(), all()])).reduce(
      (x, y) => x + y,
    );
    expect(failed).toBe(1);
    await all();
    const sentTo = outbox.slice(before).map((message) => message.to);
    expect(sentTo.length).toBeGreaterThan(10);
    expect(new Set(sentTo).size).toBe(sentTo.length);
  });

  it('a customer with no e-mail is recorded as told another way: how, when and by whom, once', async () => {
    const id = await customer(a, { contactEmailEnc: null });
    const { notices } = (await get('/privacy-notice-deliveries', a).expect(200))
      .body as { notices: { id: string; touchpoint: string }[] };
    const notice = notices.find(
      (n) => n.touchpoint === 'renewal_cross_sell',
    )!.id;
    const url = `/privacy-notice-deliveries/${notice}/customers/${id}/told`;
    const today = new Date().toLocaleDateString('en-CA', {
      timeZone: 'Asia/Amman',
    });
    // ⛔ WhatsApp is not an approved way of telling a customer (decision 132).
    await post(url, a, { channel: 'WHATSAPP', toldOn: today }).expect(400);
    for (const toldOn of ['2020-01-01', '2099-01-01'])
      expect(
        codeOf(await post(url, a, { channel: 'PHONE', toldOn }).expect(422)),
      ).toBe('PRIVACY_NOTICE_TOLD_DAY_NOT_POSSIBLE');
    await post(url, b, { channel: 'PHONE', toldOn: today }).expect(404);
    const [one, two] = await Promise.all([
      post(url, a, { channel: 'PHONE', toldOn: today }),
      post(url, a, { channel: 'LETTER', toldOn: today }),
    ]);
    expect([one.status, two.status].sort()).toEqual([201, 409]);
    const told = (
      await get(
        `/privacy-notice-deliveries/${notice}/customers?view=TOLD&page=0`,
        a,
      ).expect(200)
    ).body as {
      items: { id: string; toldBy: string; toldByName: string | null }[];
    };
    const row = await rawPrisma.privacyNoticeDelivery.findFirstOrThrow({
      where: { privacyNoticeId: notice, customerId: id },
    });
    expect(row).toMatchObject({ state: 'TOLD', sentByUserId: a.userId });
    expect(row.sentAt!.toISOString().slice(0, 10)).toBe(today);
    expect(told.items.length).toBeGreaterThan(0);
  });

  it('⛔ a claim nobody answered is not sent a second time, and it says so', async () => {
    const id = await customer(a);
    const { notices } = (await get('/privacy-notice-deliveries', a).expect(200))
      .body as { notices: { id: string; touchpoint: string }[] };
    const notice = notices.find(
      (n) => n.touchpoint === 'renewal_cross_sell',
    )!.id;
    await rawPrisma.privacyNoticeDelivery.create({
      data: {
        organizationId: OFFICE_A,
        privacyNoticeId: notice,
        customerId: id,
        channel: 'EMAIL',
        state: 'SENDING',
        claimedAt: new Date(Date.now() - 3_600_000),
        sentByUserId: a.userId,
        sentByNameShown: 'x',
      },
    });
    const before = outbox.length;
    await post(`/privacy-notice-deliveries/${notice}/send`, a).expect(200);
    expect(outbox).toHaveLength(before);
    const list = (
      await get(
        `/privacy-notice-deliveries/${notice}/customers?view=NOT_TOLD&page=0`,
        a,
      ).expect(200)
    ).body as { items: { id: string; delivery: string }[] };
    expect(list.items.find((row) => row.id === id)?.delivery).toBe(
      'INTERRUPTED',
    );
    await post(`/privacy-notice-deliveries/${notice}/customers/${id}/told`, a, {
      channel: 'IN_PERSON',
      toldOn: new Date().toLocaleDateString('en-CA', {
        timeZone: 'Asia/Amman',
      }),
    }).expect(201);
  });

  it('⛔ no customer’s address stands in the audit trail, which nobody can correct or erase', async () => {
    const rows = await rawPrisma.auditLogEntry.findMany({
      where: {
        entityType: 'OutboundEmail',
        userId: { in: [a.userId, aOther.userId] },
      },
      select: { afterValue: true },
    });
    const kinds = new Set(
      rows.map((r) => (r.afterValue as { template: string }).template),
    );
    expect([...kinds].sort()).toEqual([
      'mandate_request',
      'privacy_notice_change',
    ]);
    for (const { afterValue } of rows) {
      expect(afterValue).toHaveProperty('toCustomerId');
      expect(JSON.stringify(afterValue)).not.toMatch(/c\d+@example\.test/);
    }
  });
});

describe('who may do what', () => {
  it('reads with the read code, and is refused every act without its own', async () => {
    const id = await customer(a);
    const given = await agreed(id);
    await get(`/mandates/customers/${id}`, aReader).expect(200);
    const list = await get('/mandates?view=ALL', aReader).expect(200);
    const { total, counts } = list.body as {
      total: number;
      counts: Record<'WAITING' | 'ENDING' | 'ALL', number>;
    };
    expect(total).toBeGreaterThan(3);
    // The three figures come together, and the open view's own total is one of them.
    expect(counts.ALL).toBe(total);
    const waiting = await get('/mandates?view=WAITING', aReader).expect(200);
    expect(waiting.body).toMatchObject({ total: counts.WAITING, counts });
    await post(`/mandates/${given.id}/withdrawal`, aReader).expect(403);
    await post('/mandates', aReader, {}).expect(403);
    await post('/mandate-text/versions', aReader, {}).expect(403);
    for (const path of [
      '/mandates',
      `/mandates/customers/${id}`,
      '/mandate-text',
      '/privacy-notice-deliveries',
    ]) {
      await get(path, aNobody).expect(403);
    }
    // A colleague's customer is not his: he is told it is not there.
    await get(`/mandates/customers/${id}`, aOther).expect(404);
    expect(
      (await get('/mandates?view=ALL', aOther).expect(200)).body,
    ).toMatchObject({
      total: 0,
      counts: { WAITING: 0, ENDING: 0, ALL: 0 },
    });
  });
});
