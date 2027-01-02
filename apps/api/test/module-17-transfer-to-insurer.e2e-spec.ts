import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import { rawPrisma } from './tenant-prisma';
import { createTestApp } from './utils/test-app';
import {
  type Actor,
  asAppRole,
  removeGateFixture,
  roleWith,
  runTag,
  standUpCompany,
  standUpOffice,
  userIn,
} from './utils/gate-fixture';
import {
  GateJourney,
  linkedInsurer,
  otherInsurers,
  readyToTrade,
} from './utils/gate-journey';
import { MoneyOffice, type TestInvoice } from './utils/money-fixture';
import { jordanDay, transferToday } from './utils/transfer';

/**
 * MODULE 17, LEFT FROM MODULE 19 (OWNER DECISION 247/2) — THE INSURER SEES THE TRANSFER MADE TO IT, AND
 * NOTHING ELSE OF THE OFFICE'S MONEY.
 *
 * One office, three insurers: A and B are companies of the portal, and the third is the office's own. Each
 * customer paid, each transfer went; what A reads is A's transfer alone. Proved through the api, at the
 * database as the role row security applies to, and with a policy planted open to show the zeros are its work.
 */
const RUN = runTag();
const TAG = `ZZ-M17T-${RUN}`;
const COMPANY_A = `zz-m17t-ca-${RUN}`;
const COMPANY_B = `zz-m17t-cb-${RUN}`;
const OFFICE_2 = `zz-m17t-o2-${RUN}`;
const TABLES = [
  'GateTransfer',
  'GateTransferLine',
  'GateTransferAnswer',
  'GateTransferReturn',
] as const;

interface Transfer {
  id: string;
  state: string;
  returnedOn: string | null;
  paperCancelled: boolean;
  reference: string;
  transferredOn: string;
  premium: string;
  taxes: string;
  fees: string;
  total: string;
  lines: {
    policyNumber: string | null;
    instalmentNumber: number;
    instalmentCount: number;
    ofEndorsement: boolean;
    endorsementNumber: string | null;
    premium: string;
    taxes: string;
    fees: string;
    total: string;
  }[];
  answers: {
    kind: string;
    arrivedAmount: string | null;
    note: string | null;
  }[];
}
interface Page {
  items: Transfer[];
  total: number;
  counts: Record<string, number>;
}
interface Difference {
  id: string;
  kind: string;
  theirAmount: string;
  ourAmount: string;
  difference: string;
  theirWords: string | null;
  insurerConfirmedLater: boolean;
  closedAt: string | null;
}
interface Booked {
  id: string;
  money: { due: string; received: string; open: string };
  receipts: {
    id: string;
    amount: string;
    receivedOn: string;
    reference: string | null;
    withdrawnAt: string | null;
    withTransfer: boolean;
  }[];
}

let app: INestApplication<App>;
let office: MoneyOffice;
let atA: Actor;
let atB: Actor;
let withoutTheCode: Actor;
/** Issued through the portal by company A. */
let portal: { policyId: string; gatePolicyId: string; customerName: string };
let outside: { policyId: string; customerName: string };
let toA: { reference: string; transferredOn: string; means: string };
/** The cheque of the office that paid it. */
let chequeOfA: string;
let toB: { reference: string; transferredOn: string };

const company = (who = atA, query = '') =>
  office.read<Page>(`/company-gate/transfers${query}`, who);
const answer = (id: string, body: object, who = atA) =>
  office.done<Page>(`/company-gate/transfers/${id}/answer`, body, who);
const book = async () =>
  (await office.read<Booked[]>('/company-gate/policies', atA)).find(
    (p) => p.id === portal.gatePolicyId,
  )!;
const differences = () =>
  office
    .read<{ items: Difference[] }>('/money-differences?pageSize=100')
    .then((p) => p.items.filter((d) => d.kind === 'INSURER_SAYS_IT_DIFFERS'));

async function collected(invoice: TestInvoice): Promise<void> {
  for (const n of invoice.instalments) {
    await office.receipt(invoice, n);
    await office.done(`/invoices/${invoice.id}/reconcile`, {
      instalmentId: n.id,
    });
  }
}
const send = (
  instalmentIds: string[],
  transfer: { reference: string; transferredOn: string },
) =>
  office.done<{ voucherId: string; repeated: boolean }>('/insurer-transfers', {
    instalmentIds,
    ...transfer,
  });
/** The money of the office, whole: what an answer of a company must leave as it was. */
const moneyOfTheOffice = async () =>
  JSON.stringify(
    await Promise.all([
      rawPrisma.moneyMovement.findMany({
        where: { organizationId: office.id },
        orderBy: { id: 'asc' },
      }),
      rawPrisma.invoice.findMany({
        where: { organizationId: office.id },
        orderBy: { id: 'asc' },
      }),
      rawPrisma.invoiceInstalment.findMany({
        where: { organizationId: office.id },
        orderBy: { id: 'asc' },
      }),
      rawPrisma.remittance.findMany({
        where: { organizationId: office.id },
        orderBy: { id: 'asc' },
      }),
    ]),
  );

beforeAll(async () => {
  app = await createTestApp();
  office = await new MoneyOffice(app, 'm17t').open();
  await standUpOffice(OFFICE_2, `${TAG} 2`);
  const a = await standUpCompany(COMPANY_A, `شركة ألف ${RUN}`, `${TAG} A`);
  const b = await standUpCompany(COMPANY_B, `شركة باء ${RUN}`, `${TAG} B`);
  atA = await userIn(app, COMPANY_A, a.roleId, 'm17t-a');
  const underwriter = await userIn(app, COMPANY_A, a.roleId, 'm17t-u');
  atB = await userIn(app, COMPANY_B, b.roleId, 'm17t-b');
  withoutTheCode = await userIn(
    app,
    COMPANY_A,
    await roleWith(COMPANY_A, 'READER', ['gate.request.read']),
    'm17t-r',
  );
  office.insurerId = await linkedInsurer(office.id, `${TAG} ins A`, COMPANY_A);
  const insurerB = await linkedInsurer(office.id, `${TAG} ins B`, COMPANY_B);
  const placement = await rawPrisma.role.findFirstOrThrow({
    where: { organizationId: office.id, name: { startsWith: 'PLACEMENT_E2E' } },
    select: { id: true },
  });
  const desk = await userIn(app, office.id, placement.id, 'm17t-o');
  await readyToTrade(office.id, desk.userId);
  const go = new GateJourney({
    app,
    office: desk,
    underwriter,
    issuer: atA,
    insurerId: office.insurerId,
    others: await otherInsurers(office.id),
    tag: TAG,
  });
  portal = await go.received();
  outside = await office.policy();

  const [first, second, elsewhere] = [
    await office.invoice({ policyId: portal.policyId }),
    await office.invoice({
      policyId: outside.policyId,
      parts: [
        { amount: '590.000', dueDate: jordanDay(5) },
        { amount: '590.000', dueDate: jordanDay(35) },
      ],
    }),
    await office.invoice({ insurerId: insurerB }),
  ];
  await collected(first);
  await collected(second);
  await collected(elsewhere);
  toA = { ...transferToday('771177'), means: 'cheque' };
  ({ id: chequeOfA } = await office.done<{ id: string }>('/cheques', {
    direction: 'OUTGOING',
    chequeNumber: toA.reference,
    bankName: 'بنك الاختبار',
    amount: '1775.000',
    dueDate: jordanDay(),
    occurredOn: jordanDay(),
    holderName: 'شركة التأمين',
    insurerId: office.insurerId,
  }));
  toB = transferToday(`${TAG}-B`);
  await send([first.instalments[0].id, second.instalments[0].id], toA);
  await send([elsewhere.instalments[0].id], toB);
}, 300_000);

afterAll(async () => {
  await removeGateFixture([office.id, OFFICE_2, COMPANY_A, COMPANY_B]);
  await app?.close();
}, 300_000);

describe('what the company reads', () => {
  it('its transfer: amount, reference, day, and each policy and instalment in premium, tax and fees', async () => {
    const { items, total, counts } = await company();
    expect(total).toBe(1);
    expect(counts).toEqual({ SENT: 1, DIFFERS: 0, CONFIRMED: 0, RETURNED: 0 });
    const [mine] = items;
    expect(mine).toMatchObject({
      state: 'SENT',
      reference: toA.reference,
      transferredOn: toA.transferredOn,
      total: '1775.000',
      answers: [],
    });
    expect(mine.lines).toHaveLength(2);
    const [byPortal, byOffice] = [
      mine.lines.find((l) => l.total === '1185.000'),
      mine.lines.find((l) => l.total === '590.000'),
    ];
    expect(byPortal).toMatchObject({
      premium: '1000.000',
      taxes: '160.000',
      fees: '25.000',
      instalmentNumber: 1,
      instalmentCount: 1,
    });
    expect(byOffice).toMatchObject({ instalmentNumber: 1, instalmentCount: 2 });
    const { policyNumber } = await rawPrisma.policy.findUniqueOrThrow({
      where: { id: outside.policyId },
      select: { policyNumber: true },
    });
    expect(byOffice?.policyNumber).toBe(policyNumber);
    const bell = await office.read<{
      items: { kind: string; count: number }[];
    }>('/notifications', atA);
    expect(bell.items).toContainEqual(
      expect.objectContaining({ kind: 'gate_transfer_new', count: 1 }),
    );
  });

  it('no customer, no payment of his, no commission, no number of the office’s paper, and no other company’s transfer', async () => {
    const body = JSON.stringify(await company());
    expect(body).toContain(toA.reference);
    for (const secret of [
      portal.customerName,
      outside.customerName,
      toB.reference,
      `${office.label}-R-`, // the reference of what a customer paid
    ]) {
      expect(body).not.toContain(secret);
    }
    expect(body).not.toMatch(
      /customer|commission|voucher|receipt|collected|insurerId|officeOrganization/i,
    );
    expect(JSON.stringify(await company(atB))).toContain(toB.reference);
    expect(JSON.stringify(await company(atB))).not.toContain(toA.reference);
  });

  it('is refused to a person of the company without the code, and the office reads it by its own route', async () => {
    const refused = await office.get('/company-gate/transfers', withoutTheCode);
    expect(refused.status).toBe(403);
    const mine = await office.read<Page>('/rfq-gate/transfers');
    expect(mine.total).toBe(2);
    const wrongSide = await office.get('/rfq-gate/transfers', atA);
    expect(wrongSide.status).toBe(403);
  });
});

describe('at the database, as the role the policies apply to', () => {
  const count = async (org: string, table: string) => {
    const { rows, error } = await asAppRole(org, [
      `SELECT count(*)::int AS n FROM "${table}"`,
    ]);
    expect(error).toBeNull();
    return rows[0].n as number;
  };
  const attempt = async (org: string, sql: string) => {
    const { rows, error } = await asAppRole(org, [sql]);
    return error === null ? rows.length : 'refused';
  };

  it('each company reads its own, the office both, and a stranger none', async () => {
    for (const [table, a, b] of [
      ['GateTransfer', 1, 1],
      ['GateTransferLine', 2, 1],
    ] as const) {
      expect(await count(COMPANY_A, table), table).toBe(a);
      expect(await count(COMPANY_B, table), table).toBe(b);
      expect(await count(office.id, table), table).toBe(a + b);
      expect(await count(OFFICE_2, table), table).toBe(0);
    }
    // The office's own money is not the company's to read, whatever the transfer says.
    for (const table of [
      'Voucher',
      'Remittance',
      'Receipt',
      'MoneyMovement',
      'Invoice',
      'InvoiceInstalment',
      'MoneyDifference',
      'CommissionAgreement',
    ]) {
      expect(await count(COMPANY_A, table), table).toBe(0);
    }
  });

  it('the zeros are the policies’ work: with one planted open, the other company reads the row', async () => {
    for (const table of ['GateTransfer', 'GateTransferLine'] as const) {
      const seen = await rawPrisma
        .$transaction(async (tx) => {
          await tx.$executeRawUnsafe(
            `CREATE POLICY "planted_open" ON "${table}" FOR SELECT USING (true)`,
          );
          await tx.$executeRawUnsafe(`SET LOCAL ROLE ibms_app`);
          await tx.$executeRawUnsafe(
            `SELECT set_config('app.current_org_id', '${COMPANY_B}', true)`,
          );
          const [row] = await tx.$queryRawUnsafe<{ n: number }[]>(
            `SELECT count(*)::int AS n FROM "${table}" WHERE "companyOrganizationId" = '${COMPANY_A}'`,
          );
          throw Object.assign(new Error('__rollback__'), { n: row.n });
        })
        .catch((err: unknown) => {
          if ((err as Error).message !== '__rollback__') throw err;
          return (err as { n: number }).n;
        });
      expect(seen, table).toBeGreaterThan(0);
    }
  });

  it('forces row security on each table, and neither side writes the other’s part or edits what was sent', async () => {
    const forced = await rawPrisma.$queryRawUnsafe<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM pg_class WHERE relname = ANY($1) AND relrowsecurity AND relforcerowsecurity`,
      [...TABLES],
    );
    expect(forced[0].n).toBe(TABLES.length);
    const { id } = await rawPrisma.gateTransfer.findFirstOrThrow({
      where: { companyOrganizationId: COMPANY_A },
      select: { id: true },
    });
    const parties = `"officeOrganizationId","companyOrganizationId"`;
    const both = `'${office.id}','${COMPANY_A}'`;
    // The office does not answer for the company, and the company sends itself nothing.
    expect(
      await attempt(
        office.id,
        `INSERT INTO "GateTransferAnswer" ("id",${parties},"gateTransferId","kind","arrivedOn","answeredByUserId") VALUES (gen_random_uuid(),${both},'${id}','ARRIVED',current_date,'x') RETURNING id`,
      ),
    ).toBe('refused');
    expect(
      await attempt(
        COMPANY_A,
        `INSERT INTO "GateTransfer" ("id",${parties},"officeVoucherId","reference","transferredOn","premium","taxes","fees","total") VALUES (gen_random_uuid(),${both},'x','x',current_date,1,0,0,1) RETURNING id`,
      ),
    ).toBe('refused');
    expect(
      await attempt(
        COMPANY_B,
        `INSERT INTO "GateTransferAnswer" ("id",${parties},"gateTransferId","kind","arrivedOn","answeredByUserId") VALUES (gen_random_uuid(),'${office.id}','${COMPANY_B}','${id}','ARRIVED',current_date,'x') RETURNING id`,
      ),
    ).toBe('refused');
    // An office's transfer to B is not sent to A, whoever asks.
    const paperOfB = await rawPrisma.gateTransfer.findFirstOrThrow({
      where: { companyOrganizationId: COMPANY_B },
    });
    expect(
      await attempt(
        office.id,
        `INSERT INTO "GateTransfer" ("id",${parties},"officeVoucherId","reference","transferredOn","premium","taxes","fees","total") VALUES (gen_random_uuid(),${both},'${paperOfB.officeVoucherId}','${paperOfB.reference}','${toB.transferredOn}',${paperOfB.premium.toFixed(3)},${paperOfB.taxes.toFixed(3)},${paperOfB.fees.toFixed(3)},${paperOfB.total.toFixed(3)}) RETURNING id`,
      ),
    ).toBe('refused');
    for (const org of [office.id, COMPANY_A]) {
      expect([0, 'refused']).toContain(
        await attempt(
          org,
          `UPDATE "GateTransfer" SET "total" = 1, "premium" = 1, "taxes" = 0, "fees" = 0 WHERE id = '${id}' RETURNING id`,
        ),
      );
      expect([0, 'refused']).toContain(
        await attempt(
          org,
          `DELETE FROM "GateTransferLine" WHERE "gateTransferId" = '${id}' RETURNING id`,
        ),
      );
    }
  });
});

describe('what the company answers', () => {
  let id = '';
  let before = '';

  it('refuses a day still to come, one before it left, and another company', async () => {
    id = (await company()).items[0].id;
    before = await moneyOfTheOffice();
    const at = `/company-gate/transfers/${id}/answer`;
    expect(
      await office.refused(
        422,
        at,
        { answer: 'ARRIVED', arrivedOn: jordanDay(1) },
        atA,
      ),
    ).toBe('GATE_TRANSFER_ARRIVES_IN_THE_FUTURE');
    expect(
      await office.refused(
        422,
        at,
        { answer: 'ARRIVED', arrivedOn: jordanDay(-1) },
        atA,
      ),
    ).toBe('GATE_TRANSFER_ARRIVED_BEFORE_IT_LEFT');
    await office.refused(
      400,
      at,
      { answer: 'DIFFERS', arrivedAmount: '1', note: 'قصير' },
      atA,
    );
    await office.refused(
      404,
      at,
      { answer: 'ARRIVED', arrivedOn: jordanDay() },
      atB,
    );
    expect((await company()).items[0].state).toBe('SENT');
  });

  it('«it differs» stands in the office’s list of differences with the company’s words, and moves no money', async () => {
    const said = 'الوثيقة الثانية ليست لشركتنا';
    const page = await answer(id, {
      answer: 'DIFFERS',
      arrivedAmount: '1775.000',
      note: said,
    });
    expect(page.items[0]).toMatchObject({ state: 'DIFFERS' });
    const [open] = await differences();
    // The amount may be right and the transfer wrong all the same.
    expect(open).toMatchObject({
      theirAmount: '1775.000',
      ourAmount: '1775.000',
      difference: '0.000',
      theirWords: said,
      insurerConfirmedLater: false,
      closedAt: null,
    });
    expect(await moneyOfTheOffice()).toBe(before);
    expect((await book()).money.received).toBe('0.000');
    // Pressed twice it is one difference.
    expect(
      await office.refused(
        409,
        `/company-gate/transfers/${id}/answer`,
        { answer: 'DIFFERS', arrivedAmount: '1775', note: said },
        atA,
      ),
    ).toBe('GATE_TRANSFER_ANSWER_ALREADY_STANDS');
    await office.read('/rfq-gate/transfers');
    expect(await differences()).toHaveLength(1);
  });

  it('refuses to write the same money twice where it was typed by hand', async () => {
    const typed = await office.done<Booked[]>(
      `/company-gate/policies/${portal.gatePolicyId}/receipts`,
      { amount: '500.000', receivedOn: jordanDay() },
      atA,
    );
    expect(
      await office.refused(
        422,
        `/company-gate/transfers/${id}/answer`,
        { answer: 'ARRIVED', arrivedOn: jordanDay() },
        atA,
      ),
    ).toBe('GATE_TRANSFER_ALREADY_WRITTEN_BY_HAND');
    // The refusal left the answer that stood, and nothing half written.
    expect((await company()).items[0]).toMatchObject({ state: 'DIFFERS' });
    const receipt = typed.find((p) => p.id === portal.gatePolicyId)!
      .receipts[0];
    await office.done(
      `/company-gate/receipts/${receipt.id}/withdrawal`,
      { reason: 'كُتب باليد قبل التأكيد' },
      atA,
    );
  });

  it('«it arrived» becomes its receipt with nothing typed again; the difference waits for a person', async () => {
    const page = await answer(id, {
      answer: 'ARRIVED',
      arrivedOn: jordanDay(),
    });
    expect(page.items[0]).toMatchObject({ state: 'CONFIRMED' });
    const mine = await book();
    expect(mine.money).toEqual({
      due: '1185.000',
      received: '1185.000',
      open: '0.000',
    });
    const [receipt] = mine.receipts.filter((r) => r.withdrawnAt === null);
    expect(receipt).toMatchObject({
      amount: '1185.000',
      receivedOn: jordanDay(),
      reference: toA.reference,
      withTransfer: true,
    });
    // It is corrected where it came from, and not alone.
    expect(
      await office.refused(
        422,
        `/company-gate/receipts/${receipt.id}/withdrawal`,
        { reason: 'محاولة سحبه وحده' },
        atA,
      ),
    ).toBe('GATE_RECEIPT_CAME_WITH_A_TRANSFER');
    expect(await moneyOfTheOffice()).toBe(before);

    const [open] = await differences();
    expect(open).toMatchObject({ closedAt: null, insurerConfirmedLater: true });
    await office.done(`/money-differences/${open.id}/closing`, {
      reason: 'صحّحت الشركة جوابها وأكّدت',
    });
    expect((await differences())[0].closedAt).not.toBeNull();
    // Why the office closed it is the office's.
    expect(JSON.stringify(await company())).not.toContain(
      'صحّحت الشركة جوابها',
    );
  });

  it('a second «it differs» takes back what the confirmation wrote', async () => {
    await answer(id, {
      answer: 'DIFFERS',
      arrivedAmount: '1000.000',
      note: 'عاد البنك فخصم جزءاً منه',
    });
    const mine = await book();
    expect(mine.money).toMatchObject({ received: '0.000', open: '1185.000' });
    const open = (await differences()).filter((d) => d.closedAt === null);
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({
      theirAmount: '1000.000',
      ourAmount: '1775.000',
      difference: '-775.000',
    });
    expect((await company()).items[0].answers).toHaveLength(3);
    expect(await moneyOfTheOffice()).toBe(before);
  });

  it('two confirmations at one moment write one receipt', async () => {
    const at = `/company-gate/transfers/${id}/answer`;
    const body = { answer: 'ARRIVED', arrivedOn: jordanDay() };
    const both = await Promise.all([
      office.post(at, body, atA),
      office.post(at, body, atA),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      (await book()).receipts.filter((r) => r.withdrawnAt === null),
    ).toHaveLength(1);
  });

  it('the same transfer recorded again reaches the company once', async () => {
    const invoices = await rawPrisma.remittance.findMany({
      where: {
        organizationId: office.id,
        voucher: { reference: toB.reference },
      },
      select: { instalmentId: true },
    });
    const again = await send(
      invoices.map((r) => r.instalmentId),
      toB,
    );
    expect(again.repeated).toBe(true);
    expect((await company(atB)).total).toBe(1);
  });
});

describe('the cheque that paid it comes back from the bank (owner decision 244/3)', () => {
  const insertReturn = (transferId: string, companyId: string) =>
    `INSERT INTO "GateTransferReturn" ("id","officeOrganizationId","companyOrganizationId","gateTransferId","returnedOn") VALUES (gen_random_uuid(),'${office.id}','${companyId}','${transferId}','${jordanDay()}') RETURNING id`;

  it('🔴 the company is told, its receipt stands no more, and it is not asked to answer', async () => {
    const [sent] = (await company()).items;
    expect(sent).toMatchObject({ state: 'CONFIRMED', returnedOn: null });
    expect((await book()).money.received).toBe('1185.000');
    // ⛔ Nobody says it of a transfer whose money did not come back.
    expect(
      (await asAppRole(office.id, [insertReturn(sent.id, COMPANY_A)])).error,
    ).not.toBeNull();

    await office.done(`/cheques/${chequeOfA}/steps`, {
      to: 'RETURNED',
      occurredOn: jordanDay(),
      reason: 'رجع الشيك من البنك بلا رصيد كاف',
    });
    expect((await book()).money).toEqual({
      due: '1185.000',
      received: '0.000',
      open: '1185.000',
    });
    const page = await company(atA, '?state=RETURNED');
    expect(page.counts).toEqual({
      SENT: 0,
      DIFFERS: 0,
      CONFIRMED: 0,
      RETURNED: 1,
    });
    // What was sent is still read as it was sent, in its parts, with the day the bank gave it back.
    expect(page.items[0]).toEqual({
      ...sent,
      state: 'RETURNED',
      returnedOn: jordanDay(),
    });
    expect((await company(atA, '?state=CONFIRMED')).items).toEqual([]);
    for (const body of [
      { answer: 'ARRIVED', arrivedOn: jordanDay() },
      { answer: 'DIFFERS', arrivedAmount: '0', note: 'لم يصلنا منه شيء' },
    ]) {
      expect(
        await office.refused(
          409,
          `/company-gate/transfers/${sent.id}/answer`,
          body,
          atA,
        ),
      ).toBe('GATE_TRANSFER_CAME_BACK');
    }
    expect(
      (await office.read<Page>('/rfq-gate/transfers?state=RETURNED')).items.map(
        (t) => t.id,
      ),
    ).toEqual([sent.id]);
    // ⛔ The other company learns nothing of it, and neither company writes it.
    expect((await company(atB)).counts.RETURNED).toBe(0);
    const rows = await asAppRole(COMPANY_B, [
      'SELECT "id" FROM "GateTransferReturn"',
    ]);
    expect(rows).toMatchObject({ error: null, rows: [] });
    expect(
      (await asAppRole(COMPANY_A, [insertReturn(sent.id, COMPANY_A)])).error,
    ).not.toBeNull();
  });

  it('the office pays again, and that is another transfer to confirm', async () => {
    const instalments = await rawPrisma.remittance.findMany({
      where: {
        organizationId: office.id,
        returnsRemittanceId: null,
        voucher: { reference: toA.reference },
      },
      select: { instalmentId: true },
    });
    const again = transferToday(`${TAG}-AGAIN`);
    await send(
      instalments.map((r) => r.instalmentId),
      again,
    );
    const waiting = await company(atA, '?state=SENT');
    expect(waiting.items).toMatchObject([
      { reference: again.reference, total: '1775.000', returnedOn: null },
    ]);
    await answer(waiting.items[0].id, {
      answer: 'ARRIVED',
      arrivedOn: jordanDay(),
    });
    expect((await book()).money.received).toBe('1185.000');
  });
});

describe('the office cancels the paper of a transfer (module 14, owner decision 250)', () => {
  const instalmentsOf = async (reference: string) =>
    (
      await rawPrisma.remittance.findMany({
        where: {
          organizationId: office.id,
          returnsRemittanceId: null,
          voucher: { reference },
        },
        select: { instalmentId: true },
      })
    ).map((r) => r.instalmentId);

  it('🔴 the company is told that it was cancelled, and never that a cheque came back', async () => {
    const reference = `${TAG}-AGAIN`;
    await office.cancelPaper(reference);
    const { items } = await company(atA, '?state=RETURNED');
    const mine = items.find((t) => t.reference === reference)!;
    expect(mine).toMatchObject({
      state: 'RETURNED',
      returnedOn: jordanDay(),
      paperCancelled: true,
    });
    expect(
      items.find((t) => t.reference === toA.reference)?.paperCancelled,
    ).toBe(false);
    expect((await book()).money.received).toBe('0.000');
    expect(
      await office.refused(
        409,
        `/company-gate/transfers/${mine.id}/answer`,
        { answer: 'ARRIVED', arrivedOn: jordanDay() },
        atA,
      ),
    ).toBe('GATE_TRANSFER_WAS_CANCELLED');
  });

  it('🔴 a payment for a change says so, and whoever approves its cancelling reads that it arrived', async () => {
    const endorsementId = await office.raise(portal.policyId, '100.000');
    const bill = await office.done<{ id: string }>('/invoices', {
      policyId: portal.policyId,
      endorsementId,
      dueDate: jordanDay(10),
      taxAmount: '16.000',
      feesAmount: '2.000',
    });
    const [instalment] = await rawPrisma.invoiceInstalment.findMany({
      where: { invoiceId: bill.id },
      select: { id: true },
    });
    await office.done(`/invoices/${bill.id}/receipt`, {
      instalmentId: instalment.id,
      amount: '118.000',
      method: 'bank_transfer',
      receivedAt: jordanDay(),
      reference: `${TAG}-CHANGE-IN`,
    });
    await office.done(`/invoices/${bill.id}/reconcile`, {
      instalmentId: instalment.id,
    });
    const paid = transferToday(`${TAG}-CHANGE`);
    await send([instalment.id], paid);
    const sent = (await company()).items.find(
      (t) => t.reference === paid.reference,
    )!;
    // «Instalment 1 of 1» is the policy's own too, so the line says which invoice it is of.
    expect(sent.lines).toMatchObject([
      { instalmentNumber: 1, ofEndorsement: true, endorsementNumber: null },
    ]);
    expect(
      (await company()).items.find((t) => t.reference === toA.reference)!
        .lines[0],
    ).toMatchObject({ ofEndorsement: false });

    await answer(sent.id, { answer: 'ARRIVED', arrivedOn: jordanDay() });
    const { id } = await rawPrisma.voucher.findFirstOrThrow({
      where: { organizationId: office.id, reference: paid.reference },
      select: { id: true },
    });
    await office.done(`/trust-account/vouchers/${id}/cancellation`, {
      reason: 'كُتب هذا السند بالخطأ',
    });
    const waiting = await office.read<{
      items: { id: string; insurerConfirmedOn: string | null }[];
    }>('/trust-account/voucher-cancellations?state=waiting');
    expect(waiting.items).toHaveLength(1);
    expect(waiting.items[0].insurerConfirmedOn).toBe(jordanDay());
    await office.done(
      `/trust-account/voucher-cancellations/${waiting.items[0].id}/decision`,
      { decision: 'REFUSED', decisionReason: 'أكّدت الشركة وصول المبلغ' },
      office.manager,
    );
  });

  it('🔴 an answer that lands after the paper was cancelled opens no difference', async () => {
    const before = (await differences()).length;
    const late = transferToday(`${TAG}-LATE`);
    await send(await instalmentsOf(`${TAG}-AGAIN`), late);
    const sent = (await company()).items.find(
      (t) => t.reference === late.reference,
    )!;
    await office.cancelPaper(late.reference);
    // The company pressed while the office cancelled: its answer is written and had not landed.
    const row = await rawPrisma.gateTransferAnswer.create({
      data: {
        officeOrganizationId: office.id,
        companyOrganizationId: COMPANY_A,
        gateTransferId: sent.id,
        kind: 'DIFFERS',
        arrivedAmount: '1000.000',
        note: 'وصل أقل من المبلغ المكتوب',
        answeredByUserId: atA.userId,
      },
      select: { id: true },
    });
    await office.read('/rfq-gate/transfers');
    expect(
      await rawPrisma.gateTransferAnswer.findUniqueOrThrow({
        where: { id: row.id },
        select: { landedAt: true },
      }),
    ).not.toEqual({ landedAt: null });
    expect(await differences()).toHaveLength(before);
  });

  it('a premium the office carried and paid itself reaches its insurer as any transfer (owner decision 252/8)', async () => {
    const reference = `${TAG}-OWN`;
    const invoice = await office.invoice();
    const at = `/unpaid-premiums/${invoice.instalments[0].id}`;
    await office.done(`${at}/carrying`, {
      way: 'OFFICE_DEBT',
      occurredOn: jordanDay(),
      declarationReason: 'تأخر العميل والشركة تطلب القسط',
      declarationAcknowledged: true,
    });
    const { carried } = await office.done<{
      carried: { payments: { id: string }[] };
    }>(`${at}/insurer-payments`, { reason: 'تطلبه الشركة هذا الأسبوع' });
    const payment = `/unpaid-premiums/insurer-payments/${carried.payments[0].id}`;
    await office.done(
      `${payment}/decision`,
      { decision: 'APPROVED' },
      office.manager,
    );
    await office.done(`${payment}/payment`, {
      occurredOn: jordanDay(),
      means: 'bank_transfer',
      reference,
    });
    const shown = (await company()).items.find(
      (t) => t.reference === reference,
    );
    expect(shown).toMatchObject({ total: '1180.000' });
    // ⛔ Whose money it was is the office's own affair.
    expect(JSON.stringify(shown)).not.toMatch(/OFFICE_DEBT|carried|receipt/i);
  });

  it('one paid in dollars tells its insurer the dollars, beside the dinars it pays (owner decision 252/3)', async () => {
    const reference = `${TAG}-USD`;
    const invoice = await office.invoice();
    await collected(invoice);
    await office.done('/insurer-transfers', {
      instalmentIds: invoice.instalments.map((n) => n.id),
      transferredOn: jordanDay(),
      reference,
      means: 'bank_transfer',
      currency: 'USD',
      currencyAmount: '1475.000',
      exchangeRate: '0.8',
      rateDate: jordanDay(),
      rateSource: 'بنك الاختبار',
    });
    await office.read('/rfq-gate/transfers');
    const { items } = (await company()) as unknown as {
      items: { reference: string; total: string; otherCurrency: object }[];
    };
    expect(items.find((t) => t.reference === reference)).toMatchObject({
      total: '1180.000',
      otherCurrency: {
        currency: 'USD',
        amount: '1475.000',
        exchangeRate: '0.8',
      },
    });
  });

  it('one cancelled before its insurer could read it never reaches it', async () => {
    const link = (insuranceCompanyId: string | null) =>
      rawPrisma.insurer.update({
        where: { id: office.insurerId },
        data: { insuranceCompanyId },
      });
    const { insuranceCompanyId } = await rawPrisma.insurer.findUniqueOrThrow({
      where: { id: office.insurerId },
      select: { insuranceCompanyId: true },
    });
    const unseen = transferToday(`${TAG}-UNSEEN`);
    await link(null);
    await send(await instalmentsOf(`${TAG}-AGAIN`), unseen);
    await office.cancelPaper(unseen.reference);
    await link(insuranceCompanyId);
    await office.read('/rfq-gate/transfers');
    expect(JSON.stringify(await company())).not.toContain(unseen.reference);
  });
});
