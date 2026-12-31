import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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
import { EmailProviderRegistry } from '../src/modules/email/email-provider.registry';
import type { OutboundMessage } from '../src/modules/email/email-provider.types';
import { RenewalService } from '../src/modules/renewal/renewal.service';
import { CustomerMessageRepository } from '../src/repositories/customer-message.repository';
import { EncryptionService } from '../src/modules/security/encryption.service';
import { todayInJordan } from '../src/modules/regulatory-returns/regulatory-shared';

/**
 * LEFT FROM MODULE 18, OVER HTTP AND A REAL DATABASE:
 *
 *   OWNER DECISION 243/2  the customer is sent the end of his policy from the office's mailbox, and
 *                         it is recorded only once the message left
 *   OWNER DECISION 243/3  a statement made by mistake is withdrawn with a reason, and both stay
 *   OWNER DECISION 243/4  the insurer's notice names a cover the old policy did not have
 */
const RUN = runTag();
const FIXTURE = `ZZ-M18D-${RUN}`;
const A = `zz-m18d-a-${RUN}`;
const B = `zz-m18d-b-${RUN}`;
const DAY_MS = 86_400_000;
const OFFICE_NAME = 'مكتب الإرسال للاختبار';
const REASON = 'سُجّل الإقرار على ملف غير هذا';

let app: INestApplication<App>;
const http = () => request(app.getHttpServer());
let a: Actor; // works the renewal and records what was said
let aReader: Actor; // reads renewals, and records nothing
let b: Actor;
let insurer = '';
let insurerB = '';
let line = { id: '', nameAr: '' };
let seq = 0;

const outbox: OutboundMessage[] = [];
/** What the mailbox answers for the next message. */
let answer: 'SENT' | 'SEND_FAILED' | 'THROWS' = 'SENT';

const TODAY = todayInJordan();
const dayPlus = (n: number) => new Date(TODAY.getTime() + n * DAY_MS);
const isoPlus = (n: number) => dayPlus(n).toISOString().slice(0, 10);
const slashed = (n: number) => isoPlus(n).split('-').reverse().join('/');
const messagesOf = (customerId: string) =>
  rawPrisma.customerMessage.findMany({
    where: { customerId },
    orderBy: { claimedAt: 'asc' },
  });
const codeOf = (res: { body: unknown }) => (res.body as { code?: string }).code;
const get = (path: string, as: Actor) =>
  http().get(path).set(bearer(as.accessToken));
const send = (
  method: 'post' | 'patch',
  path: string,
  as: Actor,
  body: object = {},
) => http()[method](path).set(bearer(as.accessToken)).send(body);

async function connect(organizationId: string, on: boolean) {
  await rawPrisma.organizationEmailIntegration.deleteMany({
    where: { organizationId },
  });
  if (!on) return;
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

/** A policy in force with its customer and its open renewal. */
async function renewalOf(
  input: { office?: string; address?: string | null; premium?: string } = {},
) {
  const office = input.office ?? A;
  const owner = office === A ? a : b;
  seq += 1;
  const address =
    input.address === undefined ? `c${seq}@example.test` : input.address;
  const customer = await rawPrisma.customer.create({
    data: {
      organizationId: office,
      customerType: 'CORPORATE',
      legalName: `${FIXTURE} عميل ${seq}`,
      ownerUserId: owner.userId,
      contactEmailEnc:
        address === null
          ? null
          : await app.get(OrgContextService).runAs(office, () =>
              app.get(EncryptionService).encrypt('pii', address, {
                userId: owner.userId,
                entityType: 'Customer',
                entityId: 'fixture',
                field: 'contactEmailEnc',
              }),
            ),
    },
    select: { id: true, legalName: true },
  });
  const opportunity = await rawPrisma.opportunity.create({
    data: { organizationId: office, customerId: customer.id },
    select: { id: true },
  });
  const policy = await rawPrisma.policy.create({
    data: {
      organizationId: office,
      opportunityId: opportunity.id,
      customerId: customer.id,
      insurerId: office === A ? insurer : insurerB,
      insuranceLine: 'Fire and Allied Perils',
      insuranceLineId: line.id,
      status: 'ACTIVE',
      policyNumber: `${FIXTURE}-P-${seq}`,
      requestedPremium: '1000.000',
      issuedPremium: '1000.000',
      inceptionDate: new Date('2026-09-01'),
      expiryDate: dayPlus(50),
      placedByUserId: owner.userId,
    },
    select: { id: true, policyNumber: true },
  });
  const renewal = await rawPrisma.renewalCase.create({
    data: {
      organizationId: office,
      policyId: policy.id,
      responsibleUserId: owner.userId,
    },
    select: { id: true },
  });
  return {
    id: renewal.id,
    policyId: policy.id,
    policyNumber: policy.policyNumber!,
    customerId: customer.id,
    customerName: customer.legalName,
    address,
  };
}

interface Statement {
  kind: string;
  act: string;
  reason: string | null;
  raisedByNotice: boolean;
  byName: string | null;
  at: string | null;
}
interface Record {
  insurerTermsWorsened: boolean;
  requiresRemarketing: boolean;
  statements: Statement[];
  coverageTerms: Partial<{
    sumInsuredKinds: { nameAr: string }[];
    namedPerils: { nameAr: string }[];
    extensions: { nameAr: string }[];
  }>;
  terms: { kind: string; word: string | null; change: string }[];
}
interface Message {
  mailboxConnected: boolean;
  hasAddress: boolean;
  subject: string;
  body: string;
  mayHaveArrived: { at: string; byName: string } | null;
}
interface Notices {
  notices: { kind: string; channel: string; messageText: string | null }[];
}
const recordOf = async (id: string): Promise<Record> =>
  (await get(`/renewal-cases/${id}`, a).expect(200)).body as Record;
const messageOf = async (policyId: string, kind = 'END_DATE') =>
  (
    await get(
      `/policies/${policyId}/end-notices/message?kind=${kind}`,
      a,
    ).expect(200)
  ).body as Message;
const sendMessage = (policyId: string, body: string, kind = 'END_DATE') =>
  send('post', `/policies/${policyId}/end-notices/send`, a, { kind, body });
const noticesOf = (policyId: string) =>
  rawPrisma.policyEndNotice.findMany({ where: { policyId } });

beforeAll(async () => {
  app = await createTestApp();
  await standUpOffice(A, `${FIXTURE} A`);
  await standUpOffice(B, `${FIXTURE} B`);
  await rawPrisma.organization.update({
    where: { id: A },
    data: { legalNameAr: OFFICE_NAME },
  });
  const all = [
    'renewal.read',
    'renewal.manage',
    'renewal.notice.record',
    'document.read',
  ];
  a = await userIn(app, A, await roleWith(A, 'M18D_ALL', all), 'm18d-a');
  aReader = await userIn(
    app,
    A,
    await roleWith(A, 'M18D_READ', ['renewal.read']),
    'm18d-r',
  );
  b = await userIn(app, B, await roleWith(B, 'M18D_ALL', all), 'm18d-b');
  insurer = await insurerIn(A, `${FIXTURE} insurer`, null);
  insurerB = await insurerIn(B, `${FIXTURE} insurer B`, null);
  line = await rawPrisma.insuranceLine.findFirstOrThrow({
    where: { code: 'FIRE_ALLIED_PERILS' },
    select: { id: true, nameAr: true },
  });

  const registry = app.get(EmailProviderRegistry);
  const untouched = Object.assign(
    Object.create(EmailProviderRegistry.prototype) as EmailProviderRegistry,
    registry,
  );
  vi.spyOn(registry, 'resolve').mockImplementation(async (userId: string) => ({
    integration: (await untouched.resolve(userId)).integration,
    provider: {
      send: (message: OutboundMessage) => {
        if (answer === 'THROWS') return Promise.reject(new Error('mailbox'));
        if (answer === 'SENT') outbox.push(message);
        return Promise.resolve({ outcome: answer });
      },
    } as unknown as Awaited<
      ReturnType<EmailProviderRegistry['resolve']>
    >['provider'],
  }));
  await connect(A, true);
}, 600_000);

afterAll(async () => {
  vi.restoreAllMocks();
  await app?.close();
  await removeGateFixture([A, B]);
}, 300_000);

describe('the customer is sent the end of his policy (owner decision 243/2)', () => {
  it('a ready text is read, changed by the employee and sent; the notice is recorded today, by e-mail, with what he was sent', async () => {
    const of = await renewalOf();
    const ready = await messageOf(of.policyId);
    expect(ready).toMatchObject({ mailboxConnected: true, hasAddress: true });
    for (const said of [
      of.customerName,
      OFFICE_NAME,
      `${FIXTURE} insurer`,
      line.nameAr,
      of.policyNumber,
      slashed(50),
    ])
      expect(ready.body).toContain(said);
    // Reading the text sends nothing and records nothing.
    expect(outbox).toHaveLength(0);
    expect(await noticesOf(of.policyId)).toHaveLength(0);

    const typed = `${ready.body}\nنرجو الاتصال بنا هذا الأسبوع.`;
    const sent = await sendMessage(of.policyId, typed).expect(201);
    expect((sent.body as Notices).notices).toMatchObject([
      { kind: 'END_DATE', channel: 'EMAIL', messageText: typed },
    ]);
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({
      to: [of.address],
      subject: ready.subject,
      bodyText: typed,
    });
    const [stored] = await noticesOf(of.policyId);
    expect(stored).toMatchObject({
      recordedByUserId: a.userId,
      messageText: typed,
    });
    expect(stored.toldOn.toISOString().slice(0, 10)).toBe(isoPlus(0));

    // ⛔ The trail names the record and never the address, his name or the text.
    const trail = JSON.stringify(
      await rawPrisma.auditLogEntry.findMany({
        where: {
          organizationId: A,
          entityType: { in: ['OutboundEmail', 'PolicyEndNotice'] },
        },
        select: { beforeValue: true, afterValue: true },
      }),
    );
    expect(trail).toContain('policy_end_notice');
    expect(trail).toContain(of.customerId);
    for (const his of [of.address!, FIXTURE, 'نرجو الاتصال'])
      expect(trail).not.toContain(his);
  });

  it('the insurer’s wish is sent only after its notice, with the premium it stated', async () => {
    const of = await renewalOf();
    const kind = 'INSURER_WISHES_TO_RENEW';
    for (const early of [
      await get(`/policies/${of.policyId}/end-notices/message?kind=${kind}`, a),
      await sendMessage(of.policyId, 'نصّ أطول من عشرين حرفاً بقليل', kind),
    ])
      expect([early.status, codeOf(early)]).toEqual([
        422,
        'RENEWAL_INTENT_NOT_RECEIVED_YET',
      ]);
    await send('post', `/renewal-cases/${of.id}/insurer-notices`, a, {
      receivedOn: isoPlus(0),
      wishesToRenew: true,
      premium: '1240.500',
    }).expect(201);
    const ready = await messageOf(of.policyId, kind);
    expect(ready.body).toContain('1,240.500 دينار أردني');
    await sendMessage(of.policyId, ready.body, kind).expect(201);
    expect(await noticesOf(of.policyId)).toMatchObject([{ kind }]);
  });

  it('a message that did not leave is told as not sent, and nothing is recorded — and it may be tried again the same day', async () => {
    const of = await renewalOf();
    const { body } = await messageOf(of.policyId);
    for (const failure of ['SEND_FAILED', 'THROWS'] as const) {
      answer = failure;
      const said = await sendMessage(of.policyId, body);
      expect([said.status, codeOf(said)]).toEqual([
        422,
        'POLICY_END_NOTICE_NOT_SENT',
      ]);
    }
    answer = 'SENT';
    expect(await noticesOf(of.policyId)).toHaveLength(0);
    await sendMessage(of.policyId, body).expect(201);
    expect(await noticesOf(of.policyId)).toHaveLength(1);
  });

  it('cut off BEFORE its result was written (247/3): the screen is told he may have it, a second send is refused by name, and only «send it again» sends', async () => {
    const of = await renewalOf();
    const { body } = await messageOf(of.policyId);
    // The office's own act stops between the message and the record of its result.
    const rows = app.get(CustomerMessageRepository);
    const settle = vi
      .spyOn(rows, 'settle')
      .mockRejectedValue(new Error('connection lost'));
    const before = outbox.length;
    const cut = await sendMessage(of.policyId, body);
    settle.mockRestore();
    expect([cut.status, codeOf(cut)]).toEqual([
      409,
      'CUSTOMER_MESSAGE_MAY_HAVE_ARRIVED',
    ]);
    expect(outbox.length - before).toBe(1);
    const [row] = await messagesOf(of.customerId);
    expect(row).toMatchObject({ state: 'SENDING', settledAt: null });
    expect((await messageOf(of.policyId)).mayHaveArrived).toMatchObject({
      byName: row.sentByNameShown,
    });
  });

  it('cut off before the notice was filed: nothing goes out in silence, and the answer closes the old row and opens one', async () => {
    const of = await renewalOf();
    const { body } = await messageOf(of.policyId);
    const file = vi
      .spyOn(app.get(RenewalService), 'fileEndNotice')
      .mockRejectedValue(new Error('connection lost'));
    const before = outbox.length;
    expect(codeOf(await sendMessage(of.policyId, body))).toBe(
      'CUSTOMER_MESSAGE_MAY_HAVE_ARRIVED',
    );
    file.mockRestore();
    expect(await noticesOf(of.policyId)).toHaveLength(0);
    // Pressed again without an answer: refused, and nothing leaves.
    const again = await sendMessage(of.policyId, body);
    expect([again.status, codeOf(again)]).toEqual([
      409,
      'CUSTOMER_MESSAGE_MAY_HAVE_ARRIVED',
    ]);
    expect(outbox.length - before).toBe(1);
    // Two people answer «send it again» together: one message.
    const answers = await Promise.all(
      [1, 2].map(() =>
        send('post', `/policies/${of.policyId}/end-notices/send`, a, {
          kind: 'END_DATE',
          body,
          evenIfArrived: true,
        }),
      ),
    );
    expect(answers.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(outbox.length - before).toBe(2);
    expect(await noticesOf(of.policyId)).toHaveLength(1);
    const rows = await messagesOf(of.customerId);
    expect(rows.map((r) => r.state)).toEqual(['SENDING', 'SENT']);
    expect(rows[0].answeredAt).not.toBeNull();
    expect((await messageOf(of.policyId)).mayHaveArrived).toBeNull();
  });

  it('cut off BEFORE it left: the row stands, and it is asked about in the same way', async () => {
    const of = await renewalOf();
    const { body } = await messageOf(of.policyId);
    // What the process leaves behind when it dies between the row and the mailbox.
    await rawPrisma.customerMessage.create({
      data: {
        organizationId: A,
        customerId: of.customerId,
        kind: 'policy_end_notice',
        aboutEntityType: 'Policy',
        aboutEntityId: `${of.policyId}:END_DATE`,
        sentByUserId: a.userId,
        sentByNameShown: 'موظف الاختبار',
      },
    });
    const before = outbox.length;
    expect((await messageOf(of.policyId)).mayHaveArrived).toMatchObject({
      byName: 'موظف الاختبار',
    });
    expect(codeOf(await sendMessage(of.policyId, body))).toBe(
      'CUSTOMER_MESSAGE_MAY_HAVE_ARRIVED',
    );
    expect(outbox.length).toBe(before);
    // ⛔ The other notice about the same policy is another message.
    expect(
      await rawPrisma.customerMessage.count({
        where: { customerId: of.customerId },
      }),
    ).toBe(1);
  });

  it('two employees pressing together send one message, and the second is told he was told today', async () => {
    const of = await renewalOf();
    const { body } = await messageOf(of.policyId);
    const before = outbox.length;
    const answers = await Promise.all([
      sendMessage(of.policyId, body),
      sendMessage(of.policyId, body),
    ]);
    expect(answers.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(codeOf(answers.find((r) => r.status === 409)!)).toBe(
      'POLICY_END_NOTICE_ALREADY_SENT_TODAY',
    );
    expect(outbox.length - before).toBe(1);
    expect(await noticesOf(of.policyId)).toHaveLength(1);
  });

  it('with no address and with no mailbox the ready text says so, and a send is refused by name', async () => {
    const nowhere = await renewalOf({ address: null });
    const ready = await messageOf(nowhere.policyId);
    expect(ready).toMatchObject({ mailboxConnected: true, hasAddress: false });
    const said = await sendMessage(nowhere.policyId, ready.body);
    expect([said.status, codeOf(said)]).toEqual([
      422,
      'POLICY_END_NOTICE_NEEDS_ADDRESS',
    ]);

    // Office B has connected none.
    const inB = await renewalOf({ office: B });
    const path = `/policies/${inB.policyId}/end-notices`;
    const seen = (await get(`${path}/message?kind=END_DATE`, b).expect(200))
      .body as Message;
    expect(seen).toMatchObject({ mailboxConnected: false, hasAddress: true });
    const off = await send('post', `${path}/send`, b, {
      kind: 'END_DATE',
      body: seen.body,
    });
    expect([off.status, codeOf(off)]).toEqual([
      422,
      'POLICY_END_NOTICE_NEEDS_MAILBOX',
    ]);
    expect(await noticesOf(inB.policyId)).toHaveLength(0);
  });

  it('a text of nineteen characters or of 4001 is refused, a reader who may not record is refused, and another office finds no such policy', async () => {
    const of = await renewalOf();
    for (const body of ['ن'.repeat(19), 'ن'.repeat(4001), ' '.repeat(40)])
      expect((await sendMessage(of.policyId, body)).status).toBe(400);
    const path = `/policies/${of.policyId}/end-notices`;
    const asReader = await send('post', `${path}/send`, aReader, {
      kind: 'END_DATE',
      body: 'ن'.repeat(20),
    });
    expect([asReader.status, codeOf(asReader)]).toEqual([
      403,
      'PERMISSION_IS_NOT_HELD',
    ]);
    await get(`${path}/message?kind=END_DATE`, b).expect(404);
    expect(await noticesOf(of.policyId)).toHaveLength(0);
  });
});

describe('a statement made by mistake is withdrawn (owner decision 243/3)', () => {
  const state = (id: string, flags: object, as: Actor = a) =>
    send('patch', `/renewal-cases/${id}/flags`, as, flags);
  const withdraw = (
    id: string,
    body: object = { kind: 'RISK_CHANGED', reason: REASON },
    as: Actor = a,
  ) => send('post', `/renewal-cases/${id}/statements/withdrawals`, as, body);

  it('stated, withdrawn with its reason, stated again: three rows, each with who and when, and the flag follows the last', async () => {
    const { id } = await renewalOf();
    await state(id, { riskChangedSinceLastRenewal: true }).expect(200);
    // Somebody states it again: what stands is not stated twice.
    await state(id, { riskChangedSinceLastRenewal: true }).expect(200);
    const after = (await withdraw(id).expect(201)).body as Record;
    expect(after.requiresRemarketing).toBe(false);
    expect(after.statements).toMatchObject([
      { kind: 'RISK_CHANGED', act: 'WITHDRAWN', reason: REASON },
      { kind: 'RISK_CHANGED', act: 'STATED', reason: null },
    ]);
    const { fullName } = await rawPrisma.user.findUniqueOrThrow({
      where: { id: a.userId },
      select: { fullName: true },
    });
    for (const row of after.statements) {
      expect(row).toMatchObject({ byName: fullName, raisedByNotice: false });
      expect(row.at).not.toBeNull();
    }
    await state(id, { riskChangedSinceLastRenewal: true }).expect(200);
    const last = await recordOf(id);
    expect(last.requiresRemarketing).toBe(true);
    expect(last.statements.map((s) => s.act)).toEqual([
      'STATED',
      'WITHDRAWN',
      'STATED',
    ]);
  });

  it('worse terms raised by the insurer’s own notice say so, can be withdrawn, and a later notice raises them again', async () => {
    const { id } = await renewalOf();
    const notice = () =>
      send('post', `/renewal-cases/${id}/insurer-notices`, a, {
        receivedOn: isoPlus(0),
        wishesToRenew: true,
        premium: '1300.000',
      }).expect(201);
    const raised = (await notice()).body as Record;
    expect(raised.insurerTermsWorsened).toBe(true);
    expect(raised.statements).toMatchObject([
      { kind: 'TERMS_WORSENED', act: 'STATED', raisedByNotice: true },
    ]);
    await withdraw(id, { kind: 'TERMS_WORSENED', reason: REASON }).expect(201);
    expect((await recordOf(id)).insurerTermsWorsened).toBe(false);
    const again = (await notice()).body as Record;
    expect(again.insurerTermsWorsened).toBe(true);
    expect(again.statements).toHaveLength(3);
  });

  it('refused by name: switching it off without a reason, a reason too short, nothing stated, two at once, after the outcome, and without the code', async () => {
    const { id } = await renewalOf();
    const nothing = await withdraw(id);
    expect([nothing.status, codeOf(nothing)]).toEqual([
      409,
      'RENEWAL_STATEMENT_NOT_STANDING',
    ]);
    await state(id, { riskChangedSinceLastRenewal: true }).expect(200);
    const off = await state(id, { riskChangedSinceLastRenewal: false });
    expect([off.status, codeOf(off)]).toEqual([
      422,
      'RENEWAL_STATEMENT_IS_WITHDRAWN_WITH_A_REASON',
    ]);
    for (const reason of ['قصير جدا', ' '.repeat(20), undefined])
      expect(
        (await withdraw(id, { kind: 'RISK_CHANGED', reason })).status,
      ).toBe(400);
    expect((await withdraw(id, undefined, aReader)).status).toBe(403);
    expect((await withdraw(id, undefined, b)).status).toBe(404);
    expect((await recordOf(id)).requiresRemarketing).toBe(true);

    const two = await Promise.all([withdraw(id), withdraw(id)]);
    expect(two.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(codeOf(two.find((r) => r.status === 409)!)).toBe(
      'RENEWAL_STATEMENT_NOT_STANDING',
    );
    expect((await recordOf(id)).statements).toHaveLength(2);

    await state(id, { riskChangedSinceLastRenewal: true }).expect(200);
    await send('post', `/renewal-cases/${id}/outcome`, a, {
      outcome: 'LOST',
      reason: 'PRICE',
    }).expect(201);
    const late = await withdraw(id);
    expect([late.status, codeOf(late)]).toEqual([
      409,
      'RENEWAL_OUTCOME_ALREADY_RECORDED',
    ]);
  });

  it('AT THE DATABASE: a row is never changed or deleted, a withdrawal needs its reason, and another office reads and writes none', async () => {
    const { id } = await renewalOf();
    await state(id, { insurerTermsWorsened: true }).expect(200);
    const row = await rawPrisma.renewalStatement.findFirstOrThrow({
      where: { renewalCaseId: id },
    });
    await expect(
      rawPrisma.renewalStatement.update({
        where: { id: row.id },
        data: { byUserId: null },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.renewalStatement.delete({ where: { id: row.id } }),
    ).rejects.toThrow();
    const insert = (org: string, reason: string) =>
      `INSERT INTO "RenewalStatement" ("id","organizationId","renewalCaseId","kind","act","reason","byUserId","at")
       VALUES (gen_random_uuid()::text, '${org}', '${id}', 'TERMS_WORSENED', 'WITHDRAWN', ${reason}, '${a.userId}', now()) RETURNING id`;
    for (const reason of ['NULL', `'قصير'`, `'   قصير      '`])
      expect((await asAppRole(A, [insert(A, reason)])).error).toMatch(
        /withdrawal_has_its_reason/,
      );
    // The plant: the same row with its reason is taken.
    expect((await asAppRole(A, [insert(A, `'${REASON}'`)])).error).toBeNull();
    expect((await asAppRole(B, [insert(A, `'${REASON}'`)])).error).toMatch(
      /row-level security/i,
    );
    const count = `SELECT count(*)::int AS n FROM "RenewalStatement" WHERE "renewalCaseId" = '${id}'`;
    expect((await asAppRole(A, [count])).rows[0].n).toBe(1);
    expect((await asAppRole(B, [count])).rows[0].n).toBe(0);
    expect((await asAppRole(null, [count])).rows[0].n).toBe(0);
  });
});

describe('the insurer’s notice names a cover the old policy did not have (owner decision 243/4)', () => {
  it('a new limit, sum insured, peril and extension each stand on a row of their own as better, and ask for no new quotations', async () => {
    const { id, policyId } = await renewalOf();
    const { coverageTerms } = await recordOf(id);
    const sum = coverageTerms.sumInsuredKinds![0].nameAr;
    const [had, peril] = coverageTerms.namedPerils!.map((t) => t.nameAr);
    const extension = coverageTerms.extensions![0].nameAr;
    await rawPrisma.policySchedule.create({
      data: {
        organizationId: A,
        policyId,
        effectiveFrom: new Date('2026-09-01'),
        limits: {},
        sumsInsured: {},
        namedPerils: [had],
        extensions: [],
      },
    });
    const view = (
      await send('post', `/renewal-cases/${id}/insurer-notices`, a, {
        receivedOn: isoPlus(0),
        wishesToRenew: true,
        premium: '1000.000',
        limits: { 'حدّ كل حادث': '5000.000' },
        sumsInsured: { [sum]: '20000.000' },
        namedPerils: [had, peril],
        extensions: [extension],
      }).expect(201)
    ).body as Record;
    for (const [kind, word] of [
      ['LIMIT', 'حدّ كل حادث'],
      ['SUM_INSURED', sum],
      ['PERIL', peril],
      ['EXTENSION', extension],
    ])
      expect(
        view.terms.find((t) => t.kind === kind && t.word === word),
        word,
      ).toMatchObject({ change: 'BETTER' });
    expect(view.insurerTermsWorsened).toBe(false);
    expect(view.statements).toEqual([]);
  });
});
