import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { readZip } from '../src/modules/insurer/word-form/zip-reader';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  asAppRole,
  bearer,
  insurerIn,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { codeOf, MoneyOffice, type TestInvoice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/**
 * MODULE 13 part 2 — SHARING A COMMISSION WITH ANOTHER LICENSED BROKER, over HTTP and the database. Two offices of
 * their own, and the second one carries the very licence number of the first one's partner: nothing crosses.
 * Each test names the item of the owner's message it proves; every figure is test data.
 */
let app: INestApplication<App>;
let o: MoneyOffice;
let other: MoneyOffice;
/** Calculates and settles commissions; sees no partner. */
let books: Actor;
/** Ties a policy to an agreement; sees no money. */
let sharer: Actor;
let otherSharer: Actor;
let reader: Actor;
let payer: Actor;
let otherPayer: Actor;
let ledger: Actor;
let reports: Actor;

const WHY = 'سبب مكتوب يكفي للاختبار';

interface Balance {
  partner: { id: string; name: string; licenseNumber: string | null };
  policies: number;
  owed: string;
  paid: string;
  left: string;
  toGiveBack: string;
}
interface Partners {
  mayPay: boolean;
  totals: { owed: string; paid: string; left: string; toGiveBack: string };
  items: Balance[];
}
interface Line {
  id: string;
  kind: string;
  occurredOn: string;
  policyId: string | null;
  commissionAmount: string | null;
  sharePercent: string | null;
  officeAmount: string | null;
  change: string;
  balance: string;
  voucherNumber: string | null;
  payment: {
    id: string;
    cancelled: boolean;
    returned: boolean;
    invoice: {
      number: string;
      issuedOn: string;
      taxAmount: string | null;
      fileName: string | null;
    } | null;
  } | null;
}
interface PartnerStatement {
  totals: {
    commissionReceived: string;
    officeShare: string;
    owed: string;
    paid: string;
    left: string;
    toGiveBack: string;
    withoutInvoice: number;
  };
  items: Line[];
  total: number;
}
interface PolicyShare {
  series: string;
  issued: boolean;
  splits: {
    id: string;
    agreementId: string;
    partner: { id: string; name: string };
    governsFrom: string | null;
    otherSharePercent: string;
    replaced: boolean;
  }[];
  money: {
    commissionReceived: string;
    partnerShare: string;
    officeShare: string;
  } | null;
}
interface Agreement {
  id: string;
  updatedAt: string;
  partner: { id: string; name: string };
  signedOn: string | null;
  ourSharePercent: string | null;
  splitIsFixed: boolean;
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm13p').open();
  other = await new MoneyOffice(app, 'm13q').open();
  for (const office of [o, other]) await office.openTrustAccount();
  const person = async (office: MoneyOffice, code: string, codes: string[]) =>
    userIn(
      app,
      office.id,
      await roleWith(office.id, code, codes),
      code.toLowerCase(),
    );
  const SHARES = ['co-brokerage.manage', 'customer.all-owners.read'];
  const PAYS = ['partner-share.pay', 'cheque.record', 'money-settings.manage'];
  books = await person(o, 'BOOKS', [
    'commission.calculate',
    'commission.reconcile',
    'insurer-agreement.manage',
  ]);
  sharer = await person(o, 'SHARER', SHARES);
  otherSharer = await person(other, 'SHARER', SHARES);
  reader = await person(o, 'READER', ['partner-share.read']);
  payer = await person(o, 'PAYER', PAYS);
  otherPayer = await person(other, 'PAYER', PAYS);
  reports = await person(o, 'REPORTS', ['financial-report.view']);
  ledger = await person(o, 'LEDGER', [
    'ledger.read',
    'ledger.accounts.manage',
    'ledger.entry.prepare',
    'ledger.period.close',
  ]);
}, 180_000);
afterAll(async () => {
  await removeGateFixture([o.id, other.id]);
  await app?.close();
}, 120_000);

let n = 0;
const tag = () => `${o.run}-${++n}`;
/** An insurer of one test alone, at 10% and 16% tax, so that a policy of 1,000 earns 100 + 16. */
async function insurer(): Promise<string> {
  const id = await insurerIn(o.id, `${o.label} شركة ${++n}`, null);
  const line = await o.line();
  await rawPrisma.commissionAgreement.create({
    data: {
      organizationId: o.id,
      insurerId: id,
      insuranceLine: line.nameEn,
      insuranceLineId: line.id,
      ratePercent: '10.00',
      vatRatePercent: '16.00',
      effectiveFrom: new Date('2020-01-01'),
    },
  });
  return id;
}
interface Sold extends TestInvoice {
  policyId: string;
  customerId: string;
  insurerId: string;
}
async function sold(
  insurerId: string,
  input: {
    issuedOn?: string;
    parts?: { amount: string; dueDate: string }[];
    paid?: number;
  } = {},
): Promise<Sold> {
  const { policyId, customerId } = await o.policy({
    insurerId,
    issuedOn: input.issuedOn ?? jordanDay(),
  });
  const invoice = await o.invoice({ policyId, parts: input.parts });
  for (const part of invoice.instalments.slice(0, input.paid ?? 99)) {
    await o.receipt(invoice, part);
  }
  return { ...invoice, policyId, customerId, insurerId };
}
/** Chosen by the office but not issued yet. */
async function placed(insurerId: string) {
  const { policyId, customerId } = await o.policy({ insurerId });
  await rawPrisma.policy.update({
    where: { id: policyId },
    data: { status: 'PLACEMENT_CONFIRMED', issuedOn: null },
  });
  return { policyId, customerId, insurerId };
}
const issue = (policyId: string) =>
  rawPrisma.policy.update({
    where: { id: policyId },
    data: { status: 'ACTIVE', issuedOn: new Date(jordanDay()) },
  });

async function signedPaper(customerId: string, who = sharer): Promise<string> {
  const res = await request(app.getHttpServer())
    .post('/co-brokerage-agreements/papers')
    .set(bearer(who.accessToken))
    .field('customerId', customerId)
    .attach('file', Buffer.from(`%PDF-1.4\n% ${tag()}\n%%EOF\n`), {
      filename: 'agreement.pdf',
      contentType: 'application/pdf',
    });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return (res.body as { documentId: string }).documentId;
}
const LICENCE = `LIC-${Math.random().toString(36).slice(2, 10)}`;
async function agreement(
  about: { customerId: string; insurerId: string },
  over: Record<string, unknown> = {},
  who = sharer,
  office = o,
): Promise<Agreement> {
  return office.done<Agreement>(
    '/co-brokerage-agreements',
    {
      customerId: about.customerId,
      insurerId: about.insurerId,
      subject: 'تأمين مشترك للاختبار',
      otherBrokerName: 'وسيط شريك للاختبار',
      licenseMissingReason: WHY,
      customerConsentMissingReason: WHY,
      insurerConsentMissingReason: WHY,
      agreementDocumentId: await signedPaper(about.customerId, who),
      signedOn: jordanDay(-10),
      ourSharePercent: '60',
      otherSharePercent: '40',
      ...over,
    },
    who,
  );
}
const tiePath = (agreementId: string) =>
  `/co-brokerage-agreements/${agreementId}/policies`;
const tie = (agreementId: string, policyId: string) =>
  o.done<PolicyShare>(tiePath(agreementId), { policyId }, sharer);
const noTie = (status: number, agreementId: string, policyId: string) =>
  o.refused(status, tiePath(agreementId), { policyId }, sharer);
/** A partner of one test alone, with one policy shared 60 and 40. */
async function shared(
  input: Parameters<typeof sold>[1] = {},
  over: Record<string, unknown> = {},
) {
  const s = await sold(await insurer(), input);
  const a = await agreement(s, {
    otherBrokerName: `وسيط شريك ${tag()}`,
    ...over,
  });
  await tie(a.id, s.policyId);
  return { ...s, agreementId: a.id, partnerId: a.partner.id };
}

const draft = (insurerId: string) =>
  o.read<{ expected: string }>(
    `/commission/settlements/draft?series=GENERAL&insurerId=${insurerId}&day=${jordanDay()}`,
    books,
  );
const settle = async (insurerId: string) =>
  o.done<{ id: string; expected: string }>(
    '/commission/settlements',
    {
      series: 'GENERAL',
      insurerId,
      day: jordanDay(),
      expected: (await draft(insurerId)).expected,
    },
    books,
  );
const came = (settlementId: string, amount: string, receivedOn = jordanDay()) =>
  o.done(
    `/commission/settlements/${settlementId}/receipts`,
    { amount, receivedOn, means: 'bank_transfer', reference: tag() },
    books,
  );
const bring = (policyId: string) =>
  o.done('/commission/entries', { policyId }, books);
const list = (who = reader, series = 'GENERAL') =>
  o.read<Partners>(`/partner-shares?series=${series}`, who);
const statementOf = (partnerId: string, who = reader, series = 'GENERAL') =>
  o.read<PartnerStatement>(
    `/partner-shares/partners/${partnerId}?series=${series}&pageSize=200`,
    who,
  );
const ofPolicy = (policyId: string, who = reader) =>
  o.read<PolicyShare>(`/partner-shares/policies/${policyId}`, who);
const payment = (amount: string, over: object = {}) => ({
  series: 'GENERAL',
  amount,
  occurredOn: jordanDay(),
  means: 'bank_transfer',
  reference: tag(),
  ...over,
});
const pay = (partnerId: string, body: object) =>
  o.done<{ id: string; voucherNumber: string; voucherId: string }>(
    `/partner-shares/partners/${partnerId}/payments`,
    body,
    payer,
  );
const noPay = (status: number, partnerId: string, body: object) =>
  o.refused(
    status,
    `/partner-shares/partners/${partnerId}/payments`,
    body,
    payer,
  );
const halves = () => [
  { amount: '590.000', dueDate: jordanDay(20) },
  { amount: '590.000', dueDate: jordanDay(50) },
];
/** The movements of a partner as the database itself adds them up. */
async function inTheDatabase(partnerId: string) {
  const [row] = await rawPrisma.$queryRaw<
    { commission: string; office: string; partner: string; paid: string }[]
  >`
    SELECT sum("commissionAmount")::text AS commission, sum("officeAmount")::text AS office, sum("partnerAmount")::text AS partner,
           (SELECT COALESCE(sum(CASE WHEN m."toSide" = 'PARTNER' THEN m."amount" ELSE -m."amount" END), 0)::numeric(18,3)::text
              FROM "MoneyMovement" m WHERE m."partnerId" = ${partnerId}) AS paid
      FROM "PartnerShareMovement" WHERE "partnerId" = ${partnerId}`;
  return row;
}

describe('this office’s commission on one policy is split by the signed percentages (item 1)', () => {
  it('60 and 40 of what was received before tax; the insurer still owes the whole to this office', async () => {
    const id = await insurer();
    const s = await sold(id);
    const before = await draft(id);
    const movementsBefore = await rawPrisma.commissionMovement.findMany({
      where: { policyId: s.policyId },
    });
    const a = await agreement(s);
    const tied = await tie(a.id, s.policyId);
    expect(tied.splits).toMatchObject([
      {
        agreementId: a.id,
        governsFrom: null,
        otherSharePercent: '40',
        replaced: false,
      },
    ]);
    // Earned and not received yet: nothing is owed to him.
    expect((await ofPolicy(s.policyId)).money).toMatchObject({
      commissionReceived: '0.000',
      partnerShare: '0.000',
      officeShare: '0.000',
    });
    // ⛔ What the insurer owes, and the commission's own ledger, did not move by a fils.
    expect(await draft(id)).toEqual(before);
    const made = await settle(id);
    expect(made.expected).toBe('116.000');
    await came(made.id, '116.000');
    expect(
      await rawPrisma.commissionMovement.findMany({
        where: { policyId: s.policyId },
      }),
    ).toEqual(movementsBefore);

    expect((await ofPolicy(s.policyId)).money).toMatchObject({
      commissionReceived: '100.000',
      partnerShare: '40.000',
      officeShare: '60.000',
    });
    const mine = (await list()).items.find(
      (i) => i.partner.id === a.partner.id,
    );
    expect(mine).toMatchObject({
      policies: 1,
      owed: '40.000',
      paid: '0.000',
      left: '40.000',
      toGiveBack: '0.000',
    });
    // And nothing of it stands on life's side (art. 17/د).
    expect(
      (await list(reader, 'LIFE')).items.find(
        (i) => i.partner.id === a.partner.id,
      ),
    ).toMatchObject({ policies: 0, owed: '0.000', left: '0.000' });
  });

  it('the insurer’s side says nothing of the partner: its statement, its settlement and its file name nobody', async () => {
    const s = await shared();
    const made = await settle(s.insurerId);
    await came(made.id, '116.000');
    const { name } = (await list()).items.find(
      (i) => i.partner.id === s.partnerId,
    )!.partner;
    for (const path of [
      `/commission/statement/${s.insurerId}?series=GENERAL`,
      `/commission/settlements/${made.id}`,
      `/commission/movements?series=GENERAL&insurerId=${s.insurerId}`,
    ]) {
      const text = JSON.stringify(await o.read(path, books));
      expect(text).not.toContain(name);
      expect(text).not.toContain(s.partnerId);
      // Owner decision 252/15: the office's own screen of the statement says how much of it is his, and no more.
      if (!path.includes('/statement/')) expect(text).not.toContain('40.000');
    }
  });
});

describe('the partner’s share and the office’s net beside the whole commission (owner decision 252/15)', () => {
  interface Shared {
    net: string;
    due: string;
    left: string;
    partnerShare: string;
    officeNet: string;
  }
  const commissionOf = (insurerId: string) =>
    o.read<{
      totals: Shared;
      items: {
        kind: string;
        owedNet: string;
        partnerShare: string;
        officeNet: string;
      }[];
    }>(`/commission/statement/${insurerId}?series=GENERAL`, books);
  const cardOf = async (insurerId: string) =>
    (
      await o.read<{ items: { insurer: { id: string }; totals: Shared }[] }>(
        '/commission/statement?series=GENERAL',
        books,
      )
    ).items.find((i) => i.insurer.id === insurerId)!.totals;
  interface Rollup {
    netEarned: string;
    partnerShare: string;
    officeNet: string;
  }
  const reportOf = async (insurerId: string) => {
    const { commission } = await o.read<{
      commission: Rollup & { byInsurer: (Rollup & { insurerId: string })[] };
    }>('/financial-report/summary', reports);
    return commission.byInsurer.find((i) => i.insurerId === insurerId)!;
  };

  it('before any of it came, after a part of it and after all: the two always come to the whole', async () => {
    const s = await shared();
    const whole = {
      net: '100.000',
      due: '116.000',
      partnerShare: '40.000',
      officeNet: '60.000',
    };
    const row = {
      owedNet: '100.000',
      partnerShare: '40.000',
      officeNet: '60.000',
    };
    const read = async () => {
      const statement = await commissionOf(s.insurerId);
      expect(statement.totals).toMatchObject(whole);
      expect(statement.items).toMatchObject([row]);
      expect(await cardOf(s.insurerId)).toMatchObject(whole);
      expect(await reportOf(s.insurerId)).toMatchObject({
        netEarned: '100.000',
        partnerShare: '40.000',
        officeNet: '60.000',
      });
    };
    await read();
    const made = await settle(s.insurerId);
    await came(made.id, '33.333');
    await read();
    await came(made.id, '82.667');
    await read();
  });

  it('what is taken back is taken back of both, and an endorsement’s line has its own', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    await o.refund({ amount: '250.000', policyId: s.policyId });
    await bring(s.policyId);
    await statementOf(s.partnerId);
    expect((await commissionOf(s.insurerId)).totals).toMatchObject({
      net: '75.000',
      partnerShare: '30.000',
      officeNet: '45.000',
    });
    expect(await reportOf(s.insurerId)).toMatchObject({
      netEarned: '75.000',
      partnerShare: '30.000',
      officeNet: '45.000',
    });
  });

  it('what came keeps its own agreement, and what is left falls under the later one', async () => {
    const s = await sold(await insurer(), {
      issuedOn: jordanDay(-30),
      parts: halves(),
    });
    const a = await agreement(s, { signedOn: jordanDay(-40) });
    await tie(a.id, s.policyId);
    const made = await settle(s.insurerId);
    await came(made.id, '58.000');
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        'SET LOCAL session_replication_role = replica',
      );
      const on = new Date(jordanDay(-2));
      await tx.commissionReceipt.updateMany({
        where: { settlementId: made.id },
        data: { receivedOn: on },
      });
      await tx.partnerShareMovement.updateMany({
        where: { policyId: s.policyId },
        data: { occurredOn: on },
      });
    });
    const b = await agreement(s, {
      signedOn: jordanDay(-1),
      ourSharePercent: '50',
      otherSharePercent: '50',
    });
    await tie(b.id, s.policyId);
    // 50 that came at 40 per cent, and 50 still to come at 50 per cent.
    expect((await commissionOf(s.insurerId)).totals).toMatchObject({
      net: '100.000',
      partnerShare: '45.000',
      officeNet: '55.000',
    });
  });

  it('a commission nobody shares is the office’s whole, and the insurer’s file says nothing of a share', async () => {
    const alone = await sold(await insurer());
    expect((await commissionOf(alone.insurerId)).totals).toMatchObject({
      net: '100.000',
      partnerShare: '0.000',
      officeNet: '100.000',
    });
    const s = await shared();
    const res = await o
      .get(
        `/commission/statement/${s.insurerId}/file?series=GENERAL&format=xlsx`,
        books,
      )
      .responseType('blob');
    const text = [
      ...readZip(res.body as Buffer, {
        maxEntries: 100,
        maxUnpackedBytes: 5_000_000,
      }).values(),
    ]
      .map((part) => part.toString('utf8'))
      .join('\n');
    expect(text).toContain('116.000');
    expect(text).not.toContain('40.000');
    expect(text).not.toContain('60.000');
  });
});

describe('his share is a debt from the day the commission came, in proportion (item 2)', () => {
  it('in two parts: each on its own day, and the two come to the whole to the fils', async () => {
    const s = await shared();
    const made = await settle(s.insurerId);
    await came(made.id, '33.333', jordanDay());
    const first = await statementOf(s.partnerId);
    // 33.333 of 116 came: 28.735 of the 100 before tax.
    expect(first.items).toMatchObject([
      { kind: 'DUE', commissionAmount: '28.735', change: '11.494' },
    ]);
    await came(made.id, '82.667');
    const both = await statementOf(s.partnerId);
    expect(both.items.map((l) => l.kind)).toEqual(['DUE', 'DUE']);
    expect(both.totals).toMatchObject({
      commissionReceived: '100.000',
      officeShare: '60.000',
      owed: '40.000',
      left: '40.000',
    });
    // Asked again, and the commission counted again: nothing more is written.
    await bring(s.policyId);
    await statementOf(s.partnerId);
    expect(
      await rawPrisma.partnerShareMovement.count({
        where: { policyId: s.policyId },
      }),
    ).toBe(2);
  });

  it('a policy of two instalments: what came of the first is shared, and the second waits', async () => {
    const s = await shared({ parts: halves(), paid: 1 });
    const made = await settle(s.insurerId);
    expect(made.expected).toBe('58.000');
    await came(made.id, '58.000');
    expect((await statementOf(s.partnerId)).totals.owed).toBe('20.000');
    await o.receipt(s, s.instalments[1]);
    expect((await statementOf(s.partnerId)).totals.owed).toBe('20.000');
    await came((await settle(s.insurerId)).id, '58.000');
    expect((await statementOf(s.partnerId)).totals.owed).toBe('40.000');
  });

  it('a commission taken back takes both shares back, by a line beside the first', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    await o.refund({ amount: '250.000', policyId: s.policyId });
    await bring(s.policyId);
    const now = await statementOf(s.partnerId);
    expect(now.items[0]).toMatchObject({
      kind: 'REVERSED',
      commissionAmount: '-25.000',
      officeAmount: '-15.000',
      change: '-10.000',
      balance: '30.000',
    });
    expect(now.items[1]).toMatchObject({ kind: 'DUE', change: '40.000' });
    expect(now.totals).toMatchObject({
      commissionReceived: '75.000',
      officeShare: '45.000',
      owed: '30.000',
    });
  });

  it('one taken back before any of it came changes what is shared when it comes, and nothing before', async () => {
    const s = await shared();
    await o.refund({ amount: '250.000', policyId: s.policyId });
    await bring(s.policyId);
    expect((await statementOf(s.partnerId)).items).toEqual([]);
    const made = await settle(s.insurerId);
    expect(made.expected).toBe('87.000');
    await came(made.id, '87.000');
    expect((await statementOf(s.partnerId)).totals).toMatchObject({
      commissionReceived: '75.000',
      owed: '30.000',
    });
  });

  it('another policy’s commission taken back in the same settlement is no money: he is owed nothing before the insurer pays', async () => {
    const ofOne = await insurer();
    const s = await sold(ofOne);
    const other = await sold(ofOne);
    const a = await agreement(s, { otherBrokerName: `وسيط ${tag()}` });
    await tie(a.id, s.policyId);
    await o.refund({ amount: '400.000', policyId: other.policyId });
    await bring(other.policyId);
    const made = await settle(ofOne);
    expect(made.expected).toBe('185.600');
    expect((await statementOf(a.partner.id)).items).toEqual([]);
    expect(await noPay(422, a.partner.id, payment('1.000'))).toBe(
      'PARTNER_SHARE_MORE_THAN_OWED',
    );
    await came(made.id, '185.600');
    expect((await statementOf(a.partner.id)).totals).toMatchObject({
      commissionReceived: '100.000',
      owed: '40.000',
    });
  });

  it('an endorsement that raised the premium is shared at the same percentages', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    const raised = await o.raise(s.policyId, '500.000');
    const more = await o.done<TestInvoice>('/invoices', {
      policyId: s.policyId,
      endorsementId: raised,
      taxAmount: '80.000',
      feesAmount: '0.000',
      dueDate: jordanDay(20),
    });
    await o.receipt(more, more.instalments[0]);
    const made = await settle(s.insurerId);
    expect(made.expected).toBe('58.000');
    await came(made.id, '58.000');
    expect((await statementOf(s.partnerId)).totals).toMatchObject({
      commissionReceived: '150.000',
      officeShare: '90.000',
      owed: '60.000',
    });
  });

  it('a withdrawn settlement owes him nothing; the next one that is paid does', async () => {
    const s = await shared();
    const made = await settle(s.insurerId);
    await o.done(
      `/commission/settlements/${made.id}/withdraw`,
      { reason: WHY },
      books,
    );
    expect((await statementOf(s.partnerId)).items).toEqual([]);
    await came((await settle(s.insurerId)).id, '116.000');
    expect((await statementOf(s.partnerId)).totals.owed).toBe('40.000');
  });

  it('a commission paid before there was a ledger is shared, and what is taken back of it goes back', async () => {
    const s = await sold(await insurer(), { paid: 0 });
    await bring(s.policyId);
    await rawPrisma.commissionLedgerEntry.update({
      where: { policyId: s.policyId },
      data: {
        status: 'paid',
        paidAmount: '100.000',
        paidAt: new Date(jordanDay(-20)),
        paymentReference: tag(),
        settledBeforeLedger: true,
      },
    });
    const a = await agreement(s, { otherBrokerName: `وسيط ${tag()}` });
    await tie(a.id, s.policyId);
    expect((await statementOf(a.partner.id)).items).toMatchObject([
      { kind: 'DUE', occurredOn: jordanDay(-20), change: '40.000' },
    ]);
    for (const part of s.instalments) await o.receipt(s, part);
    await o.refund({ amount: '1000.000', policyId: s.policyId });
    await bring(s.policyId);
    expect((await statementOf(a.partner.id)).totals).toMatchObject({
      commissionReceived: '0.000',
      owed: '0.000',
    });
  });
});

describe('a split is signed, comes to a hundred, and stays (item 4)', () => {
  it('two percentages that do not come to a hundred are refused, and so is one alone or a whole for one side', async () => {
    const about = await placed(await insurer());
    for (const [ours, his] of [
      ['60', '41'],
      ['60', '39.99'],
      ['60', null],
      ['100', '0'],
    ]) {
      const res = await o.post(
        '/co-brokerage-agreements',
        {
          customerId: about.customerId,
          insurerId: about.insurerId,
          subject: 'x',
          otherBrokerName: 'وسيط',
          licenseMissingReason: WHY,
          customerConsentMissingReason: WHY,
          insurerConsentMissingReason: WHY,
          agreementMissingReason: WHY,
          ourSharePercent: ours,
          ...(his === null ? {} : { otherSharePercent: his }),
        },
        sharer,
      );
      expect([res.status, codeOf(res)], `${ours} + ${his}`).toEqual([
        422,
        'CO_BROKERAGE_SPLIT_NOT_WHOLE',
      ]);
    }
  });

  it('without its signed paper, its day or its percentages it shares nothing; nor a policy of somebody else', async () => {
    const about = await placed(await insurer());
    const noPaper = await agreement(about, {
      agreementDocumentId: undefined,
      agreementMissingReason: WHY,
    });
    const noDay = await agreement(about, { signedOn: undefined });
    const noSplit = await agreement(about, {
      ourSharePercent: undefined,
      otherSharePercent: undefined,
    });
    for (const a of [noPaper, noDay, noSplit]) {
      expect(await noTie(422, a.id, about.policyId)).toBe(
        'CO_BROKERAGE_NEEDS_SIGNED_SPLIT',
      );
    }
    const good = await agreement(about);
    const stranger = await placed(about.insurerId);
    expect(await noTie(422, good.id, stranger.policyId)).toBe(
      'CO_BROKERAGE_POLICY_OF_ANOTHER',
    );
    const late = await o.post(
      '/co-brokerage-agreements',
      {
        customerId: about.customerId,
        insurerId: about.insurerId,
        subject: 'x',
        otherBrokerName: 'وسيط',
        licenseMissingReason: WHY,
        customerConsentMissingReason: WHY,
        insurerConsentMissingReason: WHY,
        agreementMissingReason: WHY,
        signedOn: jordanDay(1),
      },
      sharer,
    );
    expect(codeOf(late)).toBe('CO_BROKERAGE_SIGNED_DAY_STILL_TO_COME');
  });

  it('before the policy is issued another agreement takes its place, or it is taken off', async () => {
    const about = await placed(await insurer());
    const a = await agreement(about);
    const b = await agreement(about, {
      ourSharePercent: '70',
      otherSharePercent: '30',
    });
    const offered = await o.read<{ id: string; issued: boolean }[]>(
      tiePath(a.id),
      sharer,
    );
    expect(offered).toMatchObject([{ id: about.policyId, issued: false }]);
    expect((await ofPolicy(about.policyId)).series).toBe('GENERAL');
    await tie(a.id, about.policyId);
    expect(await noTie(409, a.id, about.policyId)).toBe(
      'CO_BROKERAGE_POLICY_ALREADY_SHARED',
    );
    const now = await tie(b.id, about.policyId);
    expect(now.splits.map((s) => [s.agreementId, s.replaced])).toEqual([
      [a.id, true],
      [b.id, false],
    ]);
    const split = now.splits[1].id;
    const off = await o.post(`${tiePath(b.id)}/${split}/withdraw`, {}, sharer);
    expect(off.status).toBe(204);
    expect(
      (await ofPolicy(about.policyId)).splits.every((s) => s.replaced),
    ).toBe(true);
  });

  it('a licence number that is another partner’s is refused in words on an agreement a policy is issued under', async () => {
    const about = await placed(await insurer());
    const name = `وسيط ${tag()}`;
    const a = await agreement(about, { otherBrokerName: name });
    await tie(a.id, about.policyId);
    await issue(about.policyId);
    const licence = `LIC-${tag()}`;
    await agreement(about, {
      otherBrokerName: `${name} للوساطة`,
      otherBrokerLicenseNumber: licence,
      otherBrokerLicenseExpiresOn: jordanDay(200),
    });
    const listed = (
      await o.read<{ items: Agreement[] }>(
        `/co-brokerage-agreements?customerId=${about.customerId}`,
        sharer,
      )
    ).items.find((x) => x.id === a.id)!;
    const edit = await request(app.getHttpServer())
      .patch(`/co-brokerage-agreements/${a.id}`)
      .set(bearer(sharer.accessToken))
      .send({
        expectedUpdatedAt: listed.updatedAt,
        otherBrokerLicenseNumber: licence,
        otherBrokerLicenseExpiresOn: jordanDay(200),
      });
    expect([edit.status, codeOf(edit)]).toEqual([
      409,
      'CO_BROKERAGE_SPLIT_IS_FIXED',
    ]);
  });

  it('after it is issued nothing changes it but an agreement signed on a later day, and from that day only', async () => {
    const about = await placed(await insurer());
    const a = await agreement(about, { signedOn: jordanDay(-10) });
    const { splits } = await tie(a.id, about.policyId);
    await issue(about.policyId);
    // Not taken off, not changed on the agreement, and not replaced by one of the same day.
    const off = await o.post(
      `${tiePath(a.id)}/${splits[0].id}/withdraw`,
      {},
      sharer,
    );
    expect([off.status, codeOf(off)]).toEqual([
      409,
      'CO_BROKERAGE_POLICY_IS_ISSUED',
    ]);
    const listed = (
      await o.read<{ items: Agreement[] }>(
        `/co-brokerage-agreements?customerId=${about.customerId}`,
        sharer,
      )
    ).items.find((x) => x.id === a.id)!;
    expect(listed.splitIsFixed).toBe(true);
    const edit = await request(app.getHttpServer())
      .patch(`/co-brokerage-agreements/${a.id}`)
      .set(bearer(sharer.accessToken))
      .send({
        expectedUpdatedAt: listed.updatedAt,
        ourSharePercent: '50',
        otherSharePercent: '50',
      });
    expect([edit.status, codeOf(edit)]).toEqual([
      409,
      'CO_BROKERAGE_SPLIT_IS_FIXED',
    ]);
    const sameDay = await agreement(about, { signedOn: jordanDay(-10) });
    expect(await noTie(409, sameDay.id, about.policyId)).toBe(
      'CO_BROKERAGE_NEEDS_A_LATER_AGREEMENT',
    );

    const invoice = await o.invoice({
      policyId: about.policyId,
      parts: halves(),
    });
    await o.receipt(invoice, invoice.instalments[0]);
    await came((await settle(about.insurerId)).id, '58.000', jordanDay());
    expect((await ofPolicy(about.policyId)).money?.partnerShare).toBe('20.000');

    // ⛔ The database refuses it too, whoever asks.
    await expect(
      rawPrisma.coBrokerageAgreement.update({
        where: { id: a.id },
        data: { ourSharePercent: '50', otherSharePercent: '50' },
      }),
    ).rejects.toThrow(/only by a new signed agreement/);
    await expect(
      rawPrisma.commissionSplit.update({
        where: { id: splits[0].id },
        data: { replacedAt: new Date() },
      }),
    ).rejects.toThrow(/never changed or deleted/);
    await expect(
      rawPrisma.commissionSplit.delete({ where: { id: splits[0].id } }),
    ).rejects.toThrow(/never changed or deleted/);
  });

  it('a later agreement governs what comes from its day on, and what came before keeps the first', async () => {
    const s = await sold(await insurer(), {
      issuedOn: jordanDay(-30),
      parts: halves(),
    });
    const a = await agreement(s, { signedOn: jordanDay(-40) });
    await tie(a.id, s.policyId);
    const first = await settle(s.insurerId);
    await came(first.id, '58.000', jordanDay());
    // Received «yesterday» under the first, as the office's books would hold it.
    await rawPrisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        'SET LOCAL session_replication_role = replica',
      );
      const on = new Date(jordanDay(-2));
      await tx.commissionReceipt.updateMany({
        where: { settlementId: first.id },
        data: { receivedOn: on },
      });
      await tx.partnerShareMovement.updateMany({
        where: { policyId: s.policyId },
        data: { occurredOn: on },
      });
    });
    const b = await agreement(s, {
      signedOn: jordanDay(-1),
      ourSharePercent: '50',
      otherSharePercent: '50',
    });
    const tied = await tie(b.id, s.policyId);
    expect(tied.splits.map((x) => [x.governsFrom, x.replaced])).toEqual([
      [null, false],
      [jordanDay(-1), false],
    ]);
    await came(first.id, '58.000', jordanDay());
    // 50 at 40 per cent and 50 at 50 per cent.
    expect((await ofPolicy(s.policyId)).money).toMatchObject({
      commissionReceived: '100.000',
      partnerShare: '45.000',
      officeShare: '55.000',
    });
  });

  it('the database refuses a split or a share that is not sound, whoever writes it', async () => {
    const s = await shared();
    const about = await placed(await insurer());
    const unsigned = await agreement(about, { signedOn: undefined });
    await expect(
      rawPrisma.commissionSplit.create({
        data: {
          organizationId: o.id,
          policyId: about.policyId,
          agreementId: unsigned.id,
          recordedByUserId: sharer.userId,
        },
      }),
    ).rejects.toThrow(/come to 100/);
    const split = await rawPrisma.commissionSplit.findFirstOrThrow({
      where: { policyId: s.policyId },
    });
    const line = {
      organizationId: o.id,
      kind: 'DUE' as const,
      partnerId: s.partnerId,
      splitId: split.id,
      policyId: s.policyId,
      series: 'GENERAL' as const,
      commissionAmount: '10.000',
      sharePercent: '40.00',
      partnerAmount: '4.000',
      officeAmount: '6.000',
      occurredOn: new Date(jordanDay()),
    };
    await expect(
      rawPrisma.partnerShareMovement.create({
        data: { ...line, officeAmount: '5.000' },
      }),
    ).rejects.toThrow(/PartnerShareMovement_figures/);
    await expect(
      rawPrisma.partnerShareMovement.create({
        data: { ...line, sharePercent: '50.00' },
      }),
    ).rejects.toThrow(/percentage of its own split/);
    await came((await settle(s.insurerId)).id, '116.000');
    const due = await rawPrisma.partnerShareMovement.findFirstOrThrow({
      where: { policyId: s.policyId },
    });
    await expect(
      rawPrisma.partnerShareMovement.create({
        data: {
          ...line,
          kind: 'REVERSED',
          originalId: due.id,
          commissionAmount: '-100.001',
          partnerAmount: '-40.000',
          officeAmount: '-60.001',
        },
      }),
    ).rejects.toThrow(/never more than that line/);
    for (const act of [
      rawPrisma.partnerShareMovement.update({
        where: { id: due.id },
        data: { partnerAmount: '0.000' },
      }),
      rawPrisma.partnerShareMovement.delete({ where: { id: due.id } }),
    ]) {
      await expect(act).rejects.toThrow(/another line corrects it/);
    }
  });
});

describe('he is paid on a numbered paper, out of the office’s own money', () => {
  it('a payment takes its number and its two sides, leaves the trust account alone, and never goes past what is left', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    const trust = (await o.balances()).trustBalance;
    expect(await noPay(422, s.partnerId, payment('40.001'))).toBe(
      'PARTNER_SHARE_MORE_THAN_OWED',
    );
    // His share is owed from the day the commission came: not before it.
    expect(
      await noPay(
        422,
        s.partnerId,
        payment('10.000', { occurredOn: jordanDay(-1) }),
      ),
    ).toBe('PARTNER_SHARE_NOT_OWED_ON_THAT_DAY');
    expect(await noPay(422, s.partnerId, payment('0'))).toBe(
      'COLLECTION_AMOUNT_NOT_POSITIVE',
    );
    expect(
      await noPay(
        422,
        s.partnerId,
        payment('10.000', { occurredOn: jordanDay(1) }),
      ),
    ).toBeDefined();
    const made = await pay(s.partnerId, payment('15.000'));
    expect(made.voucherNumber).toMatch(/\d/);
    const movement = await rawPrisma.moneyMovement.findFirstOrThrow({
      where: { voucherId: made.voucherId },
    });
    expect(movement).toMatchObject({
      kind: 'PARTNER_SHARE_PAID',
      fromSide: 'OFFICE',
      toSide: 'PARTNER',
      heldFor: null,
      customerId: null,
      insurerId: null,
    });
    expect((await o.expectAgrees()).trustBalance).toBe(trust);
    const now = await statementOf(s.partnerId);
    expect(now.totals).toMatchObject({
      owed: '40.000',
      paid: '15.000',
      left: '25.000',
      withoutInvoice: 1,
    });
    expect(now.items[0]).toMatchObject({
      kind: 'PARTNER_SHARE_PAID',
      change: '-15.000',
      balance: '25.000',
    });
    // Its paper prints, and names him.
    const paper = await o
      .get(`/vouchers/${made.voucherId}/paper`)
      .responseType('blob');
    expect(paper.status).toBe(200);
  });

  it('one transfer is one paper: the same reference again is refused, by the api and by the database', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    const once = payment('10.000');
    const made = await pay(s.partnerId, once);
    expect(await noPay(409, s.partnerId, once)).toBe(
      'PARTNER_REFERENCE_ALREADY_RECORDED',
    );
    const both = await Promise.all(
      [payment('5.000'), payment('5.000')].map((p, _i, all) =>
        o.post(
          `/partner-shares/partners/${s.partnerId}/payments`,
          { ...p, reference: all[0].reference },
          payer,
        ),
      ),
    );
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await statementOf(s.partnerId)).totals.paid).toBe('15.000');
    const indexes = await rawPrisma.$queryRaw<{ indexdef: string }[]>`
      SELECT indexdef FROM pg_indexes WHERE indexname = 'Voucher_one_paper_per_partner_reference'`;
    expect(indexes[0].indexdef).toMatch(/UNIQUE.*partnerId.*reference/);
    expect(made.voucherNumber).toMatch(/\d/);
  });

  it('two people at once never pay one share twice', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    const both = await Promise.all(
      [1, 2].map(() =>
        o.post(
          `/partner-shares/partners/${s.partnerId}/payments`,
          payment('40.000'),
          payer,
        ),
      ),
    );
    expect(both.map((r) => r.status).sort()).toEqual([201, 422]);
    expect((await statementOf(s.partnerId)).totals).toMatchObject({
      paid: '40.000',
      left: '0.000',
    });
  });

  it('a payment cancelled by two people, and a cheque that came back, are owed again', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    const body = payment('10.000');
    await pay(s.partnerId, body);
    await o.cancelPaper(body.reference);
    let now = await statementOf(s.partnerId);
    expect(now.totals).toMatchObject({ paid: '0.000', left: '40.000' });
    expect(now.items.map((l) => l.kind)).toEqual([
      'PARTNER_SHARE_PAID_RETURNED',
      'PARTNER_SHARE_PAID',
      'DUE',
    ]);
    expect(now.items[1].payment).toMatchObject({ cancelled: true });

    const byCheque = payment('40.000', { means: 'cheque', reference: tag() });
    expect(await noPay(422, s.partnerId, byCheque)).toBe(
      'PARTNER_CHEQUE_NOT_WRITTEN',
    );
    const cheque = await o.done<{ id: string }>(
      '/cheques',
      {
        direction: 'OUTGOING',
        chequeNumber: byCheque.reference,
        bankName: 'بنك الاختبار',
        amount: '40.000',
        dueDate: jordanDay(),
        occurredOn: jordanDay(),
        holderName: 'وسيط شريك',
        partnerId: s.partnerId,
      },
      payer,
    );
    await pay(s.partnerId, byCheque);
    expect((await statementOf(s.partnerId)).totals.left).toBe('0.000');
    for (const to of ['RETURNED']) {
      await o.done(
        `/cheques/${cheque.id}/steps`,
        { to, occurredOn: jordanDay(), reason: 'بلا رصيد' },
        payer,
      );
    }
    now = await statementOf(s.partnerId);
    expect(now.totals).toMatchObject({
      paid: '0.000',
      left: '40.000',
      withoutInvoice: 0,
    });
    await pay(s.partnerId, payment('40.000'));
  });

  it('paid and then taken back: he owes the office, and what he gives back is a receipt of its own', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    const back = `/partner-shares/partners/${s.partnerId}/given-back`;
    expect(await o.refused(422, back, payment('1.000'), payer)).toBe(
      'PARTNER_SHARE_NOTHING_TO_GIVE_BACK',
    );
    await pay(s.partnerId, payment('40.000'));
    await o.refund({ amount: '250.000', policyId: s.policyId });
    await bring(s.policyId);
    expect((await statementOf(s.partnerId)).totals).toMatchObject({
      owed: '30.000',
      paid: '40.000',
      left: '0.000',
      toGiveBack: '10.000',
    });
    expect(await noPay(422, s.partnerId, payment('1.000'))).toBe(
      'PARTNER_SHARE_MORE_THAN_OWED',
    );
    expect(await o.refused(422, back, payment('10.001'), payer)).toBe(
      'PARTNER_SHARE_MORE_THAN_OWED',
    );
    // His cheque is tied to no paper of ours, so its number is what tells it from itself.
    const cheque = payment('4.000', { means: 'cheque' });
    await o.done(back, cheque, payer);
    expect(await o.refused(409, back, cheque, payer)).toBe(
      'PARTNER_REFERENCE_ALREADY_RECORDED',
    );
    const body = payment('6.000');
    const made = await o.done<{ voucherId: string }>(back, body, payer);
    expect(
      await rawPrisma.voucher.findUniqueOrThrow({
        where: { id: made.voucherId },
        select: { book: true, purpose: true, trustAccountId: true },
      }),
    ).toEqual({
      book: 'RECEIPT',
      purpose: 'PARTNER_SHARE',
      trustAccountId: null,
    });
    expect((await statementOf(s.partnerId)).totals).toMatchObject({
      paid: '30.000',
      toGiveBack: '0.000',
    });
    await o.cancelPaper(body.reference);
    expect((await statementOf(s.partnerId)).totals.toGiveBack).toBe('6.000');
  });

  it('the invoice he issued the office is kept with the payment, once, with its file', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    const made = await pay(s.partnerId, payment('20.000'));
    const at = `/partner-shares/payments/${made.id}/invoice`;
    const res = await request(app.getHttpServer())
      .post('/papers')
      .set(bearer(payer.accessToken))
      .attach('file', Buffer.from('%PDF-1.4\n% invoice\n%%EOF\n'), {
        filename: 'فاتورة.pdf',
        contentType: 'application/pdf',
      });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const invoice = {
      invoiceNumber: 'EIN-77',
      invoiceIssuedOn: jordanDay(),
      invoiceTaxAmount: '3.200',
      invoicePaperId: (res.body as { id: string }).id,
    };
    expect(
      await o.refused(
        422,
        at,
        { ...invoice, invoiceIssuedOn: jordanDay(1) },
        payer,
      ),
    ).toBe('TAX_DOCUMENT_DAY_STILL_TO_COME');
    await o.done(at, invoice, payer);
    expect(await o.refused(409, at, invoice, payer)).toBe(
      'PARTNER_INVOICE_ALREADY_RECORDED',
    );
    const now = await statementOf(s.partnerId);
    expect(now.totals).toMatchObject({ withoutInvoice: 0, left: '20.000' });
    expect(now.items[0].payment?.invoice).toEqual({
      number: 'EIN-77',
      issuedOn: jordanDay(),
      taxAmount: '3.200',
      fileName: 'فاتورة.pdf',
    });
    const file = await o.get(`${at}/file`, reader).responseType('blob');
    expect(file.status).toBe(200);
    expect((file.body as Buffer).toString()).toContain('%PDF');
    // Given with the payment itself.
    await pay(
      s.partnerId,
      payment('20.000', {
        invoiceNumber: 'EIN-78',
        invoiceIssuedOn: jordanDay(),
      }),
    );
    expect((await statementOf(s.partnerId)).totals.withoutInvoice).toBe(0);
    // ⛔ And the database keeps it as it was recorded.
    await expect(
      rawPrisma.partnerPayment.update({
        where: { id: made.id },
        data: { invoiceNumber: 'EIN-79' },
      }),
    ).rejects.toThrow(/recorded on it once/);
  });
});

describe('the statement of one partner, from the movements (item 5)', () => {
  it('its totals are the database’s own sums, its lines come to its balance, and both files open', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '77.777');
    await o.refund({ amount: '333.333', policyId: s.policyId });
    await bring(s.policyId);
    await pay(s.partnerId, payment('7.000'));
    const now = await statementOf(s.partnerId);
    const own = await inTheDatabase(s.partnerId);
    expect(now.totals).toMatchObject({
      commissionReceived: own.commission,
      officeShare: own.office,
      owed: own.partner,
      paid: own.paid,
      left: (Number(own.partner) - Number(own.paid)).toFixed(3),
    });
    expect(now.items[0].balance).toBe(now.totals.left);
    const added = now.items.reduce(
      (sum, l) => sum + Math.round(Number(l.change) * 1000),
      0,
    );
    expect((added / 1000).toFixed(3)).toBe(now.totals.left);
    for (const format of ['xlsx', 'pdf']) {
      const res = await o
        .get(
          `/partner-shares/partners/${s.partnerId}/file?series=GENERAL&format=${format}`,
          reader,
        )
        .responseType('blob');
      expect(res.status).toBe(200);
      expect((res.body as Buffer).subarray(0, 2).toString()).toBe(
        format === 'pdf' ? '%P' : 'PK',
      );
    }
    expect(
      await rawPrisma.auditLogEntry.count({
        where: {
          organizationId: o.id,
          action: 'EXPORT',
          entityType: 'PartnerShareStatement',
          entityId: s.partnerId,
        },
      }),
    ).toBe(2);
  });

  it('a policy the customer holds through another broker keeps its commission there: none of it is here', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    const before = await statementOf(s.partnerId);
    const line = await o.line();
    await rawPrisma.policyHeldThroughAnotherBroker.create({
      data: {
        organizationId: o.id,
        customerId: s.customerId,
        insurerId: s.insurerId,
        insuranceLineId: line.id,
        policyNumber: `HELD-${tag()}`,
        endsOn: new Date(jordanDay(60)),
        recordedByUserId: sharer.userId,
      },
    });
    expect(await statementOf(s.partnerId)).toEqual(before);
    expect(JSON.stringify(await list())).not.toContain('HELD-');
    // Nor is it offered to be shared: only a policy this office issued is.
    const offered = await o.read<unknown[]>(tiePath(s.agreementId), sharer);
    expect(offered).toEqual([]);
  });
});

describe('if the partner is another office here, nothing crosses (item 3)', () => {
  it('an office with the partner’s own licence number sees nothing, through the api, its export and the database', async () => {
    await rawPrisma.organization.update({
      where: { id: other.id },
      data: { brokerLicenseNumber: LICENCE },
    });
    const counts = async () => ({
      partners: await rawPrisma.partnerBroker.count({
        where: { organizationId: other.id },
      }),
      splits: await rawPrisma.commissionSplit.count({
        where: { organizationId: other.id },
      }),
      shares: await rawPrisma.partnerShareMovement.count({
        where: { organizationId: other.id },
      }),
      payments: await rawPrisma.partnerPayment.count({
        where: { organizationId: other.id },
      }),
      movements: await rawPrisma.moneyMovement.count({
        where: { organizationId: other.id },
      }),
      commissions: await rawPrisma.commissionMovement.count({
        where: { organizationId: other.id },
      }),
      timers: await rawPrisma.slaTimer.count({
        where: { organizationId: other.id },
      }),
    });
    const before = await counts();
    const s = await shared(
      {},
      {
        otherBrokerLicenseNumber: LICENCE,
        otherBrokerLicenseExpiresOn: jordanDay(300),
        licenseMissingReason: undefined,
      },
    );
    await came((await settle(s.insurerId)).id, '116.000');
    const made = await pay(s.partnerId, payment('40.000'));
    expect(await counts()).toEqual(before);
    expect(before).toMatchObject({ partners: 0, splits: 0, shares: 0 });

    // His own screens are empty, and a guessed address is «not found», never «not yours».
    expect(
      await other.read<Partners>('/partner-shares?series=GENERAL', otherPayer),
    ).toMatchObject({ items: [], totals: { owed: '0.000', left: '0.000' } });
    for (const path of [
      `/partner-shares/partners/${s.partnerId}?series=GENERAL`,
      `/partner-shares/partners/${s.partnerId}/file?series=GENERAL&format=xlsx`,
      `/partner-shares/policies/${s.policyId}`,
      `/partner-shares/payments/${made.id}/invoice/file`,
    ]) {
      expect((await other.get(path, otherPayer)).status, path).toBe(404);
    }
    expect((await other.get(tiePath(s.agreementId), otherSharer)).status).toBe(
      404,
    );
    for (const [path, body, who] of [
      [
        `/partner-shares/partners/${s.partnerId}/payments`,
        payment('1.000'),
        otherPayer,
      ],
      [
        `/partner-shares/partners/${s.partnerId}/given-back`,
        payment('1.000'),
        otherPayer,
      ],
      [
        `/partner-shares/payments/${made.id}/invoice`,
        { invoiceNumber: 'X', invoiceIssuedOn: jordanDay() },
        otherPayer,
      ],
      [tiePath(s.agreementId), { policyId: s.policyId }, otherSharer],
    ] as const) {
      expect((await other.post(path, body, who)).status, path).toBe(404);
    }
    // At the database, under his own office and under none.
    for (const office of [other.id, null]) {
      for (const table of [
        'PartnerBroker',
        'CommissionSplit',
        'PartnerShareMovement',
        'PartnerPayment',
      ]) {
        const { rows, error } = await asAppRole(office, [
          `SELECT count(*)::int AS n FROM "${table}" WHERE "organizationId" = '${o.id}'`,
        ]);
        expect([error, rows[0]?.n], `${table} as ${office}`).toEqual([null, 0]);
      }
    }
    // The plant: under this office the same question finds them.
    const own = await asAppRole(o.id, [
      `SELECT count(*)::int AS n FROM "PartnerShareMovement"`,
    ]);
    expect(Number(own.rows[0].n)).toBeGreaterThan(0);
    // And no column of his record points at an office of the platform.
    const columns = await rawPrisma.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns WHERE table_name = 'PartnerBroker' ORDER BY column_name`;
    expect(columns.map((c) => c.column_name)).toEqual([
      'id',
      'licenseNumber',
      'name',
      'organizationId',
      'recordedAt',
      'recordedByUserId',
      'taxNumber',
    ]);
  });
});

describe('who may do what', () => {
  it('reading does not pay, tying does not read the money, and books see no partner', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    expect((await ofPolicy(s.policyId, sharer)).money).toBeNull();
    expect((await o.get('/partner-shares?series=GENERAL', sharer)).status).toBe(
      403,
    );
    expect((await o.get('/partner-shares?series=GENERAL', books)).status).toBe(
      403,
    );
    const at = `/partner-shares/partners/${s.partnerId}`;
    expect(
      (await o.post(`${at}/payments`, payment('1.000'), reader)).status,
    ).toBe(403);
    expect(
      (await o.post(tiePath(s.agreementId), { policyId: s.policyId }, reader))
        .status,
    ).toBe(403);
    expect((await list()).mayPay).toBe(false);
    expect((await list(payer)).mayPay).toBe(true);
    // The bell of whoever pays counts the partners his list shows something left for.
    const bell = await o.read<{ items: { kind: string; count: number }[] }>(
      '/notifications',
      payer,
    );
    const waiting = (await list()).items.filter((i) => Number(i.left) > 0);
    expect(bell.items.find((a) => a.kind === 'partner_share_owed')?.count).toBe(
      waiting.length,
    );
  });
});

describe('module 14 posts them: owed, taken back, paid, returned, given back', () => {
  it('each has its two accounts once its rule is set, and the two accounts of the debt come to what is left', async () => {
    const s = await shared();
    await came((await settle(s.insurerId)).id, '116.000');
    const body = payment('40.000');
    await pay(s.partnerId, body);
    await o.cancelPaper(body.reference);
    await pay(s.partnerId, payment('40.000'));
    await o.refund({ amount: '250.000', policyId: s.policyId });
    await bring(s.policyId);
    await o.done(
      `/partner-shares/partners/${s.partnerId}/given-back`,
      payment('10.000'),
      payer,
    );
    const account = async (code: string, name: string, kind: string) =>
      (
        await o.done<{ id: string }>(
          '/ledger/accounts',
          { code, nameAr: name, kind },
          ledger,
        )
      ).id;
    const bank = await account('14', 'بنك المكتب', 'ASSET');
    const debt = await account('23', 'حصص وسطاء شركاء', 'LIABILITY');
    const expense = await account('51', 'حصة الشركاء من العمولة', 'EXPENSE');
    for (const [kind, debitAccountId, creditAccountId] of [
      ['PARTNER_SHARE_OWED', expense, debt],
      ['PARTNER_SHARE_PAID', debt, bank],
      ['PARTNER_SHARE_GIVEN_BACK', bank, debt],
    ]) {
      const res = await request(app.getHttpServer())
        .put(`/ledger/rules/${kind}/AMOUNT`)
        .set(bearer(ledger.accessToken))
        .send({ debitAccountId, creditAccountId });
      expect(res.status, JSON.stringify(res.body)).toBe(200);
    }
    const year = jordanDay().slice(0, 4);
    await o.done(
      '/ledger/years',
      {
        startsOn: `${year}-01-01`,
        endsOn: `${year}-12-31`,
        commissionBasis: 'RECEIVED',
      },
      ledger,
    );
    // Every partner of this office: the debt's account says what the partners' accounts say.
    const { totals } = await list();
    const { rows } = await o.read<{
      rows: {
        account: { code: string };
        closingDebit: string;
        closingCredit: string;
      }[];
    }>('/ledger/reports/trial-balance', ledger);
    const debtRow = rows.find((r) => r.account.code === '23');
    expect(
      (
        Number(debtRow?.closingCredit ?? 0) - Number(debtRow?.closingDebit ?? 0)
      ).toFixed(3),
    ).toBe((Number(totals.left) - Number(totals.toGiveBack)).toFixed(3));
    const sides = await rawPrisma.$queryRaw<{ kind: string; amount: string }[]>`
      SELECT p."kind"::text AS kind, sum(p."amount")::text AS amount FROM ledger_parts() p
       WHERE p."kind"::text LIKE 'PARTNER_SHARE%'
         AND (p."sourceId" IN (SELECT m."id" FROM "MoneyMovement" m WHERE m."partnerId" = ${s.partnerId})
           OR p."sourceId" IN (SELECT x."id" FROM "PartnerShareMovement" x WHERE x."partnerId" = ${s.partnerId}))
       GROUP BY 1 ORDER BY 1`;
    expect(Object.fromEntries(sides.map((x) => [x.kind, x.amount]))).toEqual({
      PARTNER_SHARE_OWED: '40.000',
      PARTNER_SHARE_CORRECTED: '-10.000',
      PARTNER_SHARE_PAID: '80.000',
      PARTNER_SHARE_PAID_RETURNED: '-40.000',
      PARTNER_SHARE_GIVEN_BACK: '10.000',
    });
  });
});
