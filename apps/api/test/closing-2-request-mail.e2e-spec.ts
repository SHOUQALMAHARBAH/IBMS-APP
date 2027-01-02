import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readZip } from '../src/modules/insurer/word-form/zip-reader';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  chainIn,
  consentFor,
  insurerIn,
  removeGateFixture,
  roleWith,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import { TestMailbox } from './utils/mailbox';
import { MoneyOffice } from './utils/money-fixture';
import { readProtectedZip } from './utils/protected-zip-reader';
import { createTestApp } from './utils/test-app';

/**
 * THE CLOSING STAGE, SECOND MESSAGE, ITEM 2 (ط٥٩) — a request for quotes leaves from the office's own
 * mailbox with its files, through module 17's outbox. ⛔ Every message lands in a mailbox of this test.
 */
interface Draft {
  addresses: { of: string; name: string | null; email: string }[];
  fromAddress: string | null;
  mayHaveArrived: { at: string; byName: string } | null;
  subject: string;
  body: string;
}
interface Sent {
  outcome: string;
  password: string | null;
}

let app: INestApplication<App>;
let o: MoneyOffice;
let mailbox: TestMailbox;
let placement: Actor;
let messagesReader: Actor;
let stranger: Actor;
let otherOffice = '';
let customerName = '';
const QUOTES = 'quotes@company.example.test';
const DESK = 'desk@company.example.test';

/** One request to one company, whose record holds the two addresses. */
async function aLine(name: string, portal = false) {
  const insurerId = await insurerIn(o.id, `${o.label} ${name}`, null);
  await rawPrisma.insurer.update({
    where: { id: insurerId },
    data: {
      companyEmail: DESK,
      rfqContactName: 'قسم العروض',
      rfqContactEmail: QUOTES,
      ...(portal ? { insuranceCompanyId: otherOffice } : {}),
    },
  });
  // One request per line of insurance and opportunity, so each has a customer of its own.
  const { customerId, opportunityId } = await chainIn(
    o.id,
    placement.userId,
    `${customerName} ${name}`,
  );
  const line = await o.line();
  const rfq = await rawPrisma.rFQ.create({
    data: {
      organizationId: o.id,
      opportunityId,
      insuranceLine: line.nameEn,
      insuranceLineId: line.id,
      followUpThresholdDays: 5,
      issuedByUserId: placement.userId,
      insurerSubmissions: {
        create: [{ organizationId: o.id, insurerId, followUpThresholdDays: 5 }],
      },
    },
    select: { id: true, insurerSubmissions: { select: { id: true } } },
  });
  return {
    insurerId,
    customerId,
    rfqId: rfq.id,
    id: rfq.insurerSubmissions[0].id,
  };
}

const mailOf = (id: string) => `/rfq-insurers/${id}/mail`;
const words = { to: QUOTES, subject: 'طلب عرض سعر', body: 'نرفق لكم الطلب.' };
const rowsAbout = (id: string) =>
  rawPrisma.customerMessage.findMany({
    where: { aboutEntityId: id },
    orderBy: { claimedAt: 'asc' },
  });
const lineRow = (id: string) =>
  rawPrisma.rFQInsurer.findUniqueOrThrow({
    where: { id },
    select: { status: true, sentAt: true, sendChannel: true },
  });
beforeAll(async () => {
  app = await createTestApp();
  mailbox = new TestMailbox(app);
  o = await new MoneyOffice(app, 'c2m').open();
  placement = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'PL', [
      'rfq.insurer.update',
      'customer-file.all-owners.read',
    ]),
    'pl',
  );
  messagesReader = await userIn(
    app,
    o.id,
    await roleWith(o.id, 'MR', [
      'customer-message.read',
      'customer-file.all-owners.read',
    ]),
    'mr',
  );
  const other = await standUpOffice(`zz-c2n-${o.run}`, `ZZ-C2N-${o.run}`);
  otherOffice = other.id;
  stranger = await userIn(
    app,
    other.id,
    await roleWith(other.id, 'ST', ['rfq.insurer.update']),
    'st',
  );
  customerName = `عميل البريد ${o.run}`;
}, 300_000);

afterAll(async () => {
  await app?.close();
  await removeGateFixture([o.id, otherOffice]);
}, 300_000);

describe('a request leaves from the office’s own mailbox', () => {
  let line: Awaited<ReturnType<typeof aLine>>;

  beforeAll(async () => {
    line = await aLine('شركة البريد');
  });

  it('the message is ready to read: the address of its quotations first, no name of the customer in it', async () => {
    const draft = await o.read<Draft>(mailOf(line.id), placement);
    expect(draft.addresses.map((a) => [a.of, a.email])).toEqual([
      ['RFQ', QUOTES],
      ['COMPANY', DESK],
    ]);
    expect(draft.fromAddress).toBeNull();
    expect(`${draft.subject}${draft.body}`).not.toContain(customerName);
    expect(draft.body).toContain('شركة البريد');
  });

  it('⛔ no consent, no mailbox, an address nobody recorded and another office are each refused, and nothing leaves', async () => {
    expect(await o.refused(422, mailOf(line.id), words, placement)).toBe(
      'RFQ_SEND_HELD_NO_CONSENT',
    );
    await consentFor(o.id, line.customerId, line.insurerId);
    expect(await o.refused(422, mailOf(line.id), words, placement)).toBe(
      'RFQ_MAIL_NEEDS_MAILBOX',
    );
    await mailbox.connect(o.id);
    expect(
      await o.refused(
        422,
        mailOf(line.id),
        { ...words, to: 'else@example.test' },
        placement,
      ),
    ).toBe('RFQ_MAIL_ADDRESS_NOT_RECORDED');
    await o.refused(404, mailOf(line.id), words, stranger);
    expect(await rowsAbout(line.id)).toEqual([]);
    expect(mailbox.outbox).toEqual([]);
  });

  it('⛔ a company on the portal keeps the portal', async () => {
    const onPortal = await aLine('شركة البوابة', true);
    await consentFor(o.id, onPortal.customerId, onPortal.insurerId);
    expect(await o.refused(422, mailOf(onPortal.id), words, placement)).toBe(
      'RFQ_MAIL_COMPANY_IS_ON_PORTAL',
    );
    const view = await o.read<{
      mailboxConnected: boolean;
      lines: { onPortal: boolean }[];
    }>(`/rfqs/${onPortal.rfqId}/send-readiness`, placement);
    expect(view.mailboxConnected).toBe(true);
    expect(view.lines.map((l) => l.onPortal)).toEqual([true]);
  });

  it('one the mailbox refused is written as failed, and the request stays to send', async () => {
    mailbox.next = 'SEND_FAILED';
    expect(await o.done<Sent>(mailOf(line.id), words, placement)).toEqual({
      outcome: 'SEND_FAILED',
      password: null,
    });
    expect((await rowsAbout(line.id)).map((m) => m.state)).toEqual(['FAILED']);
    expect(await lineRow(line.id)).toMatchObject({
      status: 'READY_TO_SEND',
      sentAt: null,
    });
  });

  it('it leaves with the locked package, and the request is sent by the act that sends any other', async () => {
    const sent = await o.done<Sent>(mailOf(line.id), words, placement);
    expect(sent.outcome).toBe('SENT');
    const [message] = mailbox.outbox;
    expect(message).toMatchObject({
      to: [QUOTES],
      subject: words.subject,
      bodyText: words.body,
    });
    expect(message.attachments).toHaveLength(1);
    const [file] = message.attachments!;
    expect(file.fileName).toMatch(/\.zip$/);
    expect(file.bytes.includes(Buffer.from(customerName))).toBe(false);
    const inside = readProtectedZip(file.bytes, sent.password!);
    const form = [...inside.values()][0];
    expect(
      readZip(form, { maxEntries: 50, maxUnpackedBytes: 1e7 })
        .get('word/document.xml')!
        .toString('utf8'),
    ).toContain(customerName);
    // ⛔ The word that opens it is in no part of what left.
    expect(JSON.stringify([message.subject, message.bodyText])).not.toContain(
      sent.password,
    );

    const row = await lineRow(line.id);
    expect(row).toMatchObject({
      status: 'SENT',
      sendChannel: 'OFFICE_MAILBOX',
    });
    expect(row.sentAt).not.toBeNull();
    expect(
      await rawPrisma.dataTransferRecord.findMany({
        where: { rfqInsurerId: line.id },
        select: { channel: true, insurerId: true, customerId: true },
      }),
    ).toEqual([
      {
        channel: 'OFFICE_MAILBOX',
        insurerId: line.insurerId,
        customerId: line.customerId,
      },
    ]);
    const last = (await rowsAbout(line.id)).at(-1)!;
    expect(last).toMatchObject({
      state: 'SENT',
      insurerId: line.insurerId,
      toAddress: QUOTES,
      kind: 'rfq_package',
    });
    // The audit names the company by its id, and neither the address nor the customer's name.
    const audit = await rawPrisma.auditLogEntry.findMany({
      where: { organizationId: o.id, entityType: 'OutboundEmail' },
      select: { afterValue: true },
    });
    const said = JSON.stringify(audit);
    expect(said).toContain(line.insurerId);
    expect(said).not.toContain(QUOTES);
    expect(said).not.toContain(customerName);
    expect(said).not.toContain(sent.password);
  });

  it('⛔ it is not sent twice, and it is not listed among the messages of its customer', async () => {
    const before = mailbox.outbox.length;
    expect(await o.refused(409, mailOf(line.id), words, placement)).toBe(
      'RFQ_MAIL_ALREADY_SENT',
    );
    expect(mailbox.outbox).toHaveLength(before);
    const list = await o.read<{ items: unknown[]; counts: { ALL: number } }>(
      '/customer-messages',
      messagesReader,
    );
    expect(list.items).toEqual([]);
    expect(list.counts.ALL).toBe(0);
  });
});

describe('⛔ never twice in silence', () => {
  async function unanswered(name: string) {
    const line = await aLine(name);
    await consentFor(o.id, line.customerId, line.insurerId);
    mailbox.next = 'NEVER_ANSWERS';
    const first = await o.done<Sent>(mailOf(line.id), words, placement);
    // Whoever holds the file needs what opens it, so it is answered here too.
    expect(first.outcome).toBe('MAY_HAVE_ARRIVED');
    expect(
      readProtectedZip(
        mailbox.outbox.at(-1)!.attachments![0].bytes,
        first.password!,
      ).size,
    ).toBe(1);
    expect((await lineRow(line.id)).status).toBe('READY_TO_SEND');
    const draft = await o.read<Draft>(mailOf(line.id), placement);
    expect(draft.mayHaveArrived?.byName).toBeTruthy();
    const before = mailbox.outbox.length;
    expect(await o.refused(409, mailOf(line.id), words, placement)).toBe(
      'RFQ_MAIL_MAY_HAVE_ARRIVED',
    );
    expect(mailbox.outbox).toHaveLength(before);
    return line;
  }

  it('one whose result never came asks before another, and «send it again» sends one', async () => {
    const line = await unanswered('شركة بلا جواب');
    const again = await o.done<Sent>(
      mailOf(line.id),
      { ...words, evenIfArrived: true },
      placement,
    );
    expect(again.outcome).toBe('SENT');
    const rows = await rowsAbout(line.id);
    expect(rows.map((m) => m.state)).toEqual(['SENDING', 'SENT']);
    expect(rows[0].answeredAt).not.toBeNull();
    expect((await lineRow(line.id)).status).toBe('SENT');
  });

  it('«it arrived» sends nothing, marks the request sent and closes the question', async () => {
    const line = await unanswered('شركة وصلها');
    const before = mailbox.outbox.length;
    await o.done(`${mailOf(line.id)}/arrived`, {}, placement);
    expect(mailbox.outbox).toHaveLength(before);
    expect(await lineRow(line.id)).toMatchObject({
      status: 'SENT',
      sendChannel: 'OFFICE_MAILBOX',
    });
    expect((await rowsAbout(line.id)).map((m) => m.state)).toEqual(['SENT']);
    expect(
      await o.refused(409, `${mailOf(line.id)}/arrived`, {}, placement),
    ).toBe('RFQ_MAIL_NOTHING_TO_ANSWER');
  });

  it('the database keeps an address with its company, and lets neither be rewritten', async () => {
    const line = await unanswered('شركة القاعدة');
    const [row] = await rowsAbout(line.id);
    await expect(
      rawPrisma.customerMessage.update({
        where: { id: row.id },
        data: { toAddress: 'changed@example.test' },
      }),
    ).rejects.toThrow();
    await expect(
      rawPrisma.customerMessage.create({
        data: {
          ...row,
          id: undefined,
          aboutEntityId: 'x',
          insurerId: null,
        },
      }),
    ).rejects.toThrow(/address_is_a_company|request_names_its_company/);
  });
});
