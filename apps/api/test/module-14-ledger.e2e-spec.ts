import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { buildPlainWorkbook } from '../src/common/plain-workbook';
import { chartTemplate } from '../src/modules/ledger/chart-import.config';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  asAppRole,
  bearer,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { codeOf, MoneyOffice, type TestInvoice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay, transferToday } from './utils/transfer';

/**
 * MODULE 14 — the double-entry ledger over HTTP and the database: the chart (1), the posting rules and what waits
 * (2), entries that balance and are never edited (3), a second person for manual ones (4), periods (5), statements
 * computed from the entries (6), the closing of a year (7), the net equity (8), an insurer's statement (9) and
 * money in another currency (10).
 */
let app: INestApplication<App>;
let o: MoneyOffice;
/** Writes: the chart, the rules, requests, closings. */
let books: Actor;
/** Answers, and reopens. */
let boss: Actor;
let reader: Actor;

interface AccountRef {
  id: string;
  code: string;
}
interface Line {
  account: AccountRef;
  part: string | null;
  debit: string;
  credit: string;
  currency: string | null;
  foreignAmount: string | null;
  exchangeRate: string | null;
}
interface Entry {
  id: string;
  series: string;
  year: number;
  sequence: number;
  kind: string;
  eventKind: string | null;
  sourceId: string | null;
  entryDate: string;
  occurredOn: string;
  lines: Line[];
  reversedBy: { id: string } | null;
  reverses: { id: string } | null;
}
interface Request {
  id: string;
  decision: string | null;
  entries: { id: string }[];
  combinedDutyAct: { reason: string } | null;
}
interface Trial {
  rows: ({ account: AccountRef } & Record<string, string>)[];
  totals: Record<string, string>;
  balances: boolean;
  waiting: number;
}
interface Overview {
  closedThrough: string | null;
  years: { id: string; closed: boolean; canBeWithdrawn: boolean }[];
  months: {
    month: string;
    closed: boolean;
    closesYearId: string | null;
    waiting: number;
  }[];
  history: { action: string; month: string; reason: string | null }[];
}

const WHY = 'سبب مكتوب يكفي للاختبار';
const CHART: [string, string, string, string | null][] = [
  ['1', 'الأصول', 'أصول', null],
  ['11', 'حساب الأمانة', 'أصول', '1'],
  ['12', 'ذمم العملاء', 'أصول', '1'],
  ['13', 'عمولات على شركات التأمين', 'أصول', '1'],
  ['14', 'بنك المكتب', 'أصول', '1'],
  ['2', 'الالتزامات', 'التزامات', null],
  ['21', 'شركات التأمين', 'التزامات', '2'],
  ['22', 'ضريبة المبيعات', 'التزامات', '2'],
  ['3', 'أرباح مدوّرة', 'حقوق ملكية', null],
  ['4', 'إيراد العمولة', 'إيرادات', null],
  ['5', 'الإيجار', 'مصروفات', null],
];
const id: Record<string, string> = {};

const ask = <T>(path: string, body: object, who = books) =>
  o.done<T>(`/ledger/${path}`, body, who);
const no = (status: number, path: string, body: object, who = books) =>
  o.refused(status, `/ledger/${path}`, body, who);
const see = <T>(path: string, who = books) => o.read<T>(`/ledger/${path}`, who);
const put = (path: string, body: object, who = books) =>
  request(app.getHttpServer())
    .put(`/ledger/${path}`)
    .set(bearer(who.accessToken))
    .send(body);
async function rule(kind: string, part: string, debit: string, credit: string) {
  const res = await put(`rules/${kind}/${part}`, {
    debitAccountId: id[debit],
    creditAccountId: id[credit],
  });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return (res.body as { posted: number }).posted;
}
const entriesOf = async (query: string) =>
  (await see<{ items: Entry[] }>(`entries?pageSize=200&${query}`)).items;
/** «12>21 1000.000», one for each pair of lines. */
const said = (e: Entry) =>
  Array.from({ length: e.lines.length / 2 }, (_, i) => {
    const [d, c] = [e.lines[i * 2], e.lines[i * 2 + 1]];
    return `${d.account.code}>${c.account.code} ${d.debit}`;
  });
const trial = (query = '') => see<Trial>(`reports/trial-balance?${query}`);
/** What stands on an account now: above zero is debit. */
async function standing(code: string): Promise<string> {
  const row = (await trial('afterClosing=true')).rows.find(
    (r) => r.account.code === code,
  );
  return (
    Number(row?.closingDebit ?? 0) - Number(row?.closingCredit ?? 0)
  ).toFixed(3);
}
/** The last day of the month so many months back, and the first. */
function month(back: number) {
  const [y, m] = jordanDay().split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 - back, 1));
  const last = new Date(Date.UTC(y, m - back, 0));
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { month: iso(first).slice(0, 7), first: iso(first), last: iso(last) };
}
const rent = (entryDate: string, amount = '300.000', over: object = {}) => ({
  series: 'GENERAL',
  entryDate,
  description: 'إيجار المكتب عن الشهر',
  lines: [
    { accountId: id['5'], debit: amount },
    { accountId: id['14'], credit: amount },
  ],
  ...over,
});
async function posted(body: object): Promise<string> {
  const { id: requestId } = await ask<Request>('requests', body);
  const done = await ask<Request>(
    `requests/${requestId}/decision`,
    { decision: 'APPROVED' },
    boss,
  );
  return done.entries[0].id;
}
/** One person asks with a reason and a second one agrees. */
async function reopened(closed: string): Promise<Overview> {
  const { reopening } = await ask<{ reopening: { id: string } }>(
    'periods/reopen',
    { month: closed, reason: WHY },
  );
  await ask(
    `requests/${reopening.id}/decision`,
    { decision: 'APPROVED' },
    boss,
  );
  return see<Overview>('periods', boss);
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'm14g').open();
  await o.openTrustAccount();
  const person = async (code: string, codes: string[]) =>
    userIn(app, o.id, await roleWith(o.id, code, codes), code.toLowerCase());
  books = await person('BOOKS', [
    'ledger.read',
    'ledger.accounts.manage',
    'ledger.entry.prepare',
    'ledger.period.close',
    'commission.calculate',
  ]);
  boss = await person('BOSS', [
    'ledger.read',
    'ledger.entry.approve',
    'ledger.period.reopen',
    'ledger.entry.prepare',
  ]);
  reader = await person('READER', ['ledger.read']);
}, 180_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

describe('the chart of accounts is the office’s own (1)', () => {
  it('🔴 a new office has no account, no rule and no year; every kind of movement waits for the office', async () => {
    expect(await see('accounts')).toEqual({ items: [] });
    const rules = await see<{
      items: { parts: { rule: unknown }[] }[];
      waiting: number;
    }>('rules');
    expect(rules.items.length).toBeGreaterThan(20);
    expect(rules.items.flatMap((r) => r.parts).every((p) => !p.rule)).toBe(
      true,
    );
    expect(rules.waiting).toBe(0);
    expect((await see<Overview>('periods')).years).toEqual([]);
    // And nobody planted one in the office the seed makes.
    expect(await rawPrisma.ledgerAccount.count()).toBe(0);
    expect(await rawPrisma.postingRule.count()).toBe(0);
    expect(await rawPrisma.ledgerYear.count()).toBe(0);
  });

  const sheet = (rows: string[][]) =>
    buildPlainWorkbook([{ ...chartTemplate(), rows }], 'ACCOUNTS_TEMPLATE');
  const upload = (file: Buffer, who = books) =>
    request(app.getHttpServer())
      .post('/ledger/accounts/import')
      .set(bearer(who.accessToken))
      .attach('file', file, 'chart.xlsx');

  it('comes from Excel whole, or not at all with every fault named by its line', async () => {
    const bad = await upload(
      sheet([
        ['1', 'الأصول', '', 'أصول', ''],
        ['1', 'مكرر', '', 'أصول', ''],
        ['2', '', '', 'شيء آخر', '99'],
      ]),
    ).expect(200);
    expect(bad.body).toMatchObject({ added: 0, read: 3 });
    const { refused } = bad.body as { refused: { reasons: string[] }[] };
    expect(refused.length).toBeGreaterThanOrEqual(2);
    expect(refused.at(-1)!.reasons.length).toBeGreaterThanOrEqual(3);
    expect(await see('accounts')).toEqual({ items: [] });
    expect(codeOf(await upload(Buffer.from('nothing')).expect(422))).toBe(
      'LEDGER_CHART_FILE_NOT_READABLE',
    );

    // The children stand above their parents in the file on purpose.
    const good = await upload(
      sheet(
        [...CHART]
          .reverse()
          .map(([code, name, kind, parent]) => [
            code,
            name,
            '',
            kind,
            parent ?? '',
          ]),
      ),
    ).expect(200);
    expect(good.body).toEqual({ added: 11, read: 11, refused: [] });
    const { items } = await see<{
      items: (AccountRef & { gathers: boolean; depth: number })[];
    }>('accounts');
    for (const a of items) id[a.code] = a.id;
    expect(items.map((a) => a.code)).toEqual(CHART.map(([c]) => c));
    expect(items[0].gathers).toBe(true);
    expect(items[1].depth).toBe(1);
  });

  it('typed, corrected and deleted while it is unused; a number is one account’s', async () => {
    const made = await ask<AccountRef>('accounts', {
      code: '59',
      nameAr: 'مصروف بالخطأ',
      kind: 'EXPENSE',
    });
    expect(
      await no(409, 'accounts', { code: '59', nameAr: 'آخر', kind: 'EXPENSE' }),
    ).toBe('LEDGER_ACCOUNT_CODE_TAKEN');
    expect(
      await no(422, 'accounts', {
        code: '60',
        nameAr: 'تحت نوع آخر',
        kind: 'EXPENSE',
        parentId: id['1'],
      }),
    ).toBe('LEDGER_ACCOUNT_PARENT_OF_ANOTHER_KIND');
    const kept = await put(`accounts/${made.id}`, {
      code: '58',
      nameAr: 'قرطاسية',
      nameEn: 'Stationery',
      kind: 'EXPENSE',
    });
    expect(kept.body).toMatchObject({ code: '58', nameEn: 'Stationery' });
    await request(app.getHttpServer())
      .delete(`/ledger/accounts/${made.id}`)
      .set(bearer(books.accessToken))
      .expect(204);
  });
});

describe('what the system recorded is posted by the office’s rules (2, 3)', () => {
  let through: TestInvoice;
  let direct: TestInvoice;

  it('🔴 with no rule it waits in «بلا حساب», and the statements say how many wait', async () => {
    through = await o.invoice();
    direct = await o.invoice();
    await o.receipt(through, through.instalments[0]);
    await o.done(`/invoices/${through.id}/reconcile`, {
      instalmentId: through.instalments[0].id,
    });
    await o.done(`/invoices/${through.id}/remittance`, {
      instalmentId: through.instalments[0].id,
      ...transferToday(),
    });
    await o.done(
      `/unpaid-premiums/${direct.instalments[0].id}/direct-payment`,
      {
        paidOn: jordanDay(),
        reference: 'INS-RCPT-14',
        paperId: await o.paper(),
      },
    );
    const waiting = await see<{
      items: { eventKind: string; reason: string }[];
      counts: Record<string, number>;
    }>('waiting?reason=NO_RULE&pageSize=200');
    expect(new Set(waiting.items.map((w) => w.eventKind))).toEqual(
      new Set([
        'INVOICE_ISSUED',
        'PREMIUM_RECEIVED',
        'PREMIUM_SENT',
        'PREMIUM_PAID_DIRECT',
      ]),
    );
    // Two commissions were earned on days of no declared year.
    expect(waiting.counts.NO_YEAR).toBe(2);
    expect((await trial()).waiting).toBe(waiting.counts.NO_RULE + 2);
    expect(await entriesOf('')).toEqual([]);
  });

  it('an invoice waits whole until each of its parts has its accounts', async () => {
    expect(await rule('INVOICE_ISSUED', 'PREMIUM', '12', '21')).toBe(0);
    expect(await rule('INVOICE_ISSUED', 'TAX', '12', '21')).toBe(0);
    expect(await rule('INVOICE_ISSUED', 'FEES', '12', '21')).toBe(2);
    const [e] = await entriesOf(`sourceId=${through.id}`);
    expect(said(e)).toEqual([
      '12>21 20.000',
      '12>21 1000.000',
      '12>21 160.000',
    ]);
    expect(e).toMatchObject({ series: 'GENERAL', kind: 'EVENT' });
  });

  it('🔴 the same 1,180 through the office and straight to the insurer: two correct entries that differ', async () => {
    await rule('PREMIUM_RECEIVED', 'TO_TRUST', '11', '12');
    await rule('PREMIUM_SENT', 'FROM_TRUST', '21', '11');
    await rule('PREMIUM_PAID_DIRECT', 'AMOUNT', '21', '12');
    const kinds = async (k: string) =>
      (await entriesOf(`eventKind=${k}`)).map(said);
    expect(await kinds('PREMIUM_RECEIVED')).toEqual([['11>12 1180.000']]);
    expect(await kinds('PREMIUM_SENT')).toEqual([['21>11 1180.000']]);
    expect(await kinds('PREMIUM_PAID_DIRECT')).toEqual([['21>12 1180.000']]);
    // Both ways end the same: the customer owes nothing, the insurer is owed nothing, nothing is held.
    for (const code of ['11', '12', '21']) {
      expect(await standing(code), code).toBe('0.000');
    }
  });

  it('numbers have no gap, and nothing posted is changed, removed or added to', async () => {
    const all = await entriesOf('series=GENERAL');
    expect(all.map((e) => e.sequence).sort((a, b) => a - b)).toEqual(
      all.map((_, i) => i + 1),
    );
    const [e] = all;
    await expect(
      rawPrisma.journalLine.updateMany({
        where: { entryId: e.id },
        data: { debit: '1.000' },
      }),
    ).rejects.toThrow(/never changed/);
    await expect(
      rawPrisma.journalEntry.delete({ where: { id: e.id } }),
    ).rejects.toThrow(/never changed/);
    await expect(
      rawPrisma.journalLine.create({
        data: {
          organizationId: o.id,
          entryId: e.id,
          position: 99,
          accountId: id['12'],
          debit: '1.000',
        },
      }),
    ).rejects.toThrow(/was posted/);
  });

  it('🔴 the database refuses an entry that does not balance to the fils, whoever writes it', async () => {
    const source = through.id;
    const write = (credit: string) =>
      asAppRole(o.id, [
        `INSERT INTO "JournalEntry" ("id","series","year","number","kind","entryDate","occurredOn","eventKind","sourceId","round")
         VALUES ('zz-planted','GENERAL',0,0,'EVENT','${jordanDay()}','${jordanDay()}','CUSTOMER_FEE','${source}',1)`,
        `INSERT INTO "JournalLine" ("id","entryId","position","accountId","debit","credit") VALUES
           ('zz-d','zz-planted',1,'${id['12']}',10.000,0), ('zz-c','zz-planted',2,'${id['21']}',0,${credit})`,
        `SET CONSTRAINTS ALL IMMEDIATE`,
      ]);
    expect((await write('9.999')).error).toMatch(/does not balance/);
    expect((await write('10.000')).error).toBeNull();
  });

  it('a rule corrected later: the entry is reversed by two people, and the movement posts to the new accounts', async () => {
    const [e] = await entriesOf('eventKind=PREMIUM_PAID_DIRECT');
    const back = { entryDate: jordanDay(), reason: WHY };
    expect(await no(422, `entries/${e.id}/reversal`, back)).toBe(
      'LEDGER_REVERSAL_WOULD_REPEAT',
    );
    await rule('PREMIUM_PAID_DIRECT', 'AMOUNT', '21', '13');
    const asked = await ask<Request>(`entries/${e.id}/reversal`, back);
    expect(await no(409, `entries/${e.id}/reversal`, back)).toBe(
      'LEDGER_REVERSAL_ALREADY_ASKED',
    );
    await ask(`requests/${asked.id}/decision`, { decision: 'APPROVED' }, boss);
    const now = await entriesOf(
      `eventKind=PREMIUM_PAID_DIRECT&sourceId=${e.sourceId}`,
    );
    expect(now).toHaveLength(2);
    const live = now.find((x) => x.reversedBy === null)!;
    expect(said(live)).toEqual(['21>13 1180.000']);
    expect(await standing('12')).toBe('1180.000');
    expect(await no(409, `entries/${e.id}/reversal`, back)).toBe(
      'LEDGER_ENTRY_ALREADY_REVERSED',
    );
    // And back again.
    await rule('PREMIUM_PAID_DIRECT', 'AMOUNT', '21', '12');
    const again = await ask<Request>(`entries/${live.id}/reversal`, back);
    await ask(`requests/${again.id}/decision`, { decision: 'APPROVED' }, boss);
    expect(await standing('12')).toBe('0.000');
  });

  it('an account in use keeps its number and is retired, not deleted; one a rule names is not retired', async () => {
    const res = await put(`accounts/${id['12']}`, {
      code: '120',
      nameAr: 'ذمم العملاء',
      kind: 'ASSET',
      parentId: id['1'],
    });
    expect(codeOf(res)).toBe('LEDGER_ACCOUNT_IN_USE_KEEPS_ITS_PLACE');
    const del = await request(app.getHttpServer())
      .delete(`/ledger/accounts/${id['12']}`)
      .set(bearer(books.accessToken));
    expect(codeOf(del)).toBe('LEDGER_ACCOUNT_IN_USE_IS_RETIRED');
    expect(await no(422, `accounts/${id['12']}/retire`, {})).toBe(
      'LEDGER_ACCOUNT_A_RULE_NAMES_IT',
    );
    // Used by an entry and by no rule any more: retired, and brought back.
    expect(await ask(`accounts/${id['13']}/retire`, {})).toMatchObject({
      code: '13',
    });
    expect(
      await no(422, 'requests', {
        ...rent(jordanDay()),
        lines: [
          { accountId: id['13'], debit: '1.000' },
          { accountId: id['14'], credit: '1.000' },
        ],
      }),
    ).toBe('LEDGER_ACCOUNT_TAKES_NO_ENTRIES');
    await ask(`accounts/${id['13']}/restore`, {});
  });

  it('a kind the office posts nothing for says why, and leaves the list', async () => {
    const before = (await trial()).waiting;
    const res = await put('rules/CUSTOMER_FEE/AMOUNT', {
      noEntryReason: 'يُقيَّد الأجر يدوياً في آخر الشهر',
    });
    expect(res.status).toBe(200);
    const res2 = await put('rules/CUSTOMER_FEE/AMOUNT', {});
    expect(codeOf(res2)).toBe('LEDGER_RULE_NEEDS_TWO_ACCOUNTS');
    expect((await trial()).waiting).toBe(before);
  });
});

describe('commission counts on the basis the office chose for the year', () => {
  it('declared once; earned commission goes in with its tax apart, and never the premium', async () => {
    const [y] = jordanDay().split('-');
    await rule('COMMISSION_EARNED', 'NET', '13', '4');
    await rule('COMMISSION_EARNED', 'TAX', '13', '22');
    expect(await entriesOf('eventKind=COMMISSION_EARNED')).toEqual([]);
    const year = {
      startsOn: `${y}-01-01`,
      endsOn: `${y}-12-31`,
      commissionBasis: 'EARNED',
    };
    expect(await no(422, 'years', { ...year, endsOn: `${y}-01-01` })).toBe(
      'LEDGER_YEAR_DAYS_ARE_WRONG',
    );
    await ask('years', year);
    expect(await no(409, 'years', year)).toBe('LEDGER_YEAR_OVERLAPS');
    const earned = await entriesOf('eventKind=COMMISSION_EARNED');
    expect(earned.map((e) => said(e)[0])).toEqual([
      '13>4 120.000',
      '13>4 120.000',
    ]);
    const income = await see<{
      income: { total: string };
      result: string;
      commission: { commissionBasis: string }[];
    }>(`reports/income-statement?from=${y}-01-01&to=${jordanDay()}`);
    expect(income).toMatchObject({
      income: { total: '240.000' },
      result: '240.000',
      commission: [{ commissionBasis: 'EARNED' }],
    });
    const { years } = await see<Overview>('periods');
    expect(years[0].canBeWithdrawn).toBe(false);
  });
});

describe('a manual entry has two people (4), and statements follow the entries (6)', () => {
  it('refused unbalanced, one-sided or on a day to come; posted only when another approves', async () => {
    const bad = (over: object) =>
      no(422, 'requests', rent(jordanDay(), '300.000', over));
    expect(
      await bad({
        lines: [
          { accountId: id['5'], debit: '300.000' },
          { accountId: id['14'], credit: '299.999' },
        ],
      }),
    ).toBe('LEDGER_ENTRY_DOES_NOT_BALANCE');
    expect(
      await bad({
        lines: [
          { accountId: id['5'], debit: '300.000', credit: '300.000' },
          { accountId: id['14'] },
        ],
      }),
    ).toBe('LEDGER_LINE_HAS_ONE_SIDE');
    expect(await no(422, 'requests', rent(jordanDay(1)))).toBe(
      'MONEY_DAY_STILL_TO_COME',
    );
    const before = await trial();
    const asked = await ask<Request>('requests', rent(jordanDay()));
    expect((await trial()).totals).toEqual(before.totals);
    // The one who asked holds no code to answer; and one who holds both does not answer himself.
    expect(
      (
        await o.post(
          `/ledger/requests/${asked.id}/decision`,
          {
            decision: 'APPROVED',
          },
          books,
        )
      ).status,
    ).toBe(403);
    const own = await ask<Request>('requests', rent(jordanDay()), boss);
    expect(
      (
        await o.post(
          `/ledger/requests/${own.id}/decision`,
          {
            decision: 'APPROVED',
          },
          boss,
        )
      ).status,
    ).toBe(403);
    expect(
      await no(
        422,
        `requests/${own.id}/decision`,
        { decision: 'REFUSED' },
        boss,
      ),
    ).toBeDefined();

    const done = await ask<Request>(
      `requests/${asked.id}/decision`,
      { decision: 'APPROVED' },
      boss,
    );
    expect(done.entries).toHaveLength(1);
    const after = await trial();
    // 🔴 No total is stored: a new entry changes the statement.
    expect(Number(after.totals.debit) - Number(before.totals.debit)).toBe(300);
    expect(after.balances).toBe(true);
    expect(
      await no(
        409,
        `requests/${asked.id}/decision`,
        { decision: 'APPROVED' },
        boss,
      ),
    ).toBe('LEDGER_REQUEST_ALREADY_ANSWERED');

    // Under combined duties one person is both, with his reason written.
    await rawPrisma.organization.update({
      where: { id: o.id },
      data: { dutySegregationMode: 'COMBINED' },
    });
    try {
      expect(
        (
          await o.post(
            `/ledger/requests/${own.id}/decision`,
            { decision: 'APPROVED' },
            boss,
          )
        ).status,
      ).toBe(422);
      const both = await ask<Request>(
        `requests/${own.id}/decision`,
        { decision: 'APPROVED', combinedDutyReason: WHY },
        boss,
      );
      expect(both.combinedDutyAct).toMatchObject({ reason: WHY });
    } finally {
      await rawPrisma.organization.update({
        where: { id: o.id },
        data: { dutySegregationMode: 'SEGREGATED' },
      });
    }
    expect(await standing('5')).toBe('600.000');
  });

  it('the balance sheet balances with the result not closed yet, and an account opens its entries', async () => {
    const sheet = await see<{
      balances: boolean;
      openResult: string;
      netEquity: string;
    }>('reports/balance-sheet');
    expect(sheet).toMatchObject({
      balances: true,
      openResult: '-360.000',
      netEquity: '-360.000',
    });
    const ledger = await see<{
      items: { running: string; entry: { id: string } }[];
      closing: string;
      total: number;
    }>(`accounts/${id['1']}/lines?pageSize=2&page=0`);
    expect(ledger.items).toHaveLength(2);
    const last = await see<typeof ledger>(
      `accounts/${id['1']}/lines?pageSize=200`,
    );
    expect(last.items.at(-1)!.running).toBe(ledger.closing);
    expect(last.items).toHaveLength(ledger.total);
    await see(`entries/${last.items[0].entry.id}`);
  });

  it('life and general stand apart in every statement, each with its own numbers', async () => {
    await posted(rent(jordanDay(), '50.000', { series: 'LIFE' }));
    const [life] = await entriesOf('series=LIFE');
    expect(life).toMatchObject({ sequence: 1 });
    const [all, general, alone] = await Promise.all([
      trial(),
      trial('series=GENERAL'),
      trial('series=LIFE'),
    ]);
    expect(alone.totals.debit).toBe('50.000');
    expect(Number(general.totals.debit) + 50).toBe(Number(all.totals.debit));
  });

  it('each statement comes as Excel and as PDF, and only to who may read the ledger', async () => {
    for (const report of [
      'trial-balance',
      'income-statement',
      'balance-sheet',
      'final-accounts',
    ]) {
      const res = await o
        .get(`/ledger/reports/file?report=${report}&format=xlsx`, reader)
        .responseType('blob');
      expect(res.status).toBe(200);
      expect((res.body as Buffer).subarray(0, 2).toString()).toBe('PK');
    }
    const pdf = await o
      .get('/ledger/reports/file?report=final-accounts&format=pdf', reader)
      .responseType('blob');
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');
    expect((await o.get('/ledger/reports/trial-balance')).status).toBe(403);
    expect((await o.post('/ledger/accounts', {}, reader)).status).toBe(403);
  });
});

describe('periods (5) and the closing of a year (7, 8)', () => {
  it('🔴 a closed month takes nothing; a late movement counts on the first open day and keeps its own', async () => {
    const m2 = month(2);
    const m1 = month(1);
    await posted(rent(m2.last, '10.000'));
    expect(await no(422, 'periods/close', { month: month(0).month })).toBe(
      'LEDGER_MONTH_HAS_NOT_ENDED',
    );
    await ask('periods/close', { month: m2.month });
    expect(await no(409, 'periods/close', { month: m2.month })).toBe(
      'LEDGER_MONTH_IS_CLOSED',
    );
    expect(await no(422, 'requests', rent(m2.last))).toBe(
      'LEDGER_PERIOD_IS_CLOSED',
    );
    const planted = await asAppRole(o.id, [
      `INSERT INTO "JournalEntry" ("id","series","year","number","kind","entryDate","occurredOn","eventKind","sourceId","round")
       VALUES ('zz-late','GENERAL',0,0,'EVENT','${m2.last}','${m2.last}','CUSTOMER_FEE','${o.id}',1)`,
    ]);
    expect(planted.error).toMatch(/closed period/);

    // A premium the customer says he paid the insurer in the closed month.
    const invoice = await o.invoice();
    await rawPrisma.invoice.update({
      where: { id: invoice.id },
      data: { createdAt: new Date(`${m2.last}T09:00:00Z`) },
    });
    const [e] = await entriesOf(`sourceId=${invoice.id}`);
    expect(e).toMatchObject({ entryDate: m1.first, occurredOn: m2.last });

    // Whoever closes may ask; the last closed month alone opens, and only when a second person agrees (252/14-أ).
    expect(
      (
        await o.post(
          '/ledger/periods/reopen',
          { month: m2.month, reason: WHY },
          reader,
        )
      ).status,
    ).toBe(403);
    expect(
      await no(422, 'periods/reopen', { month: m1.month, reason: WHY }),
    ).toBe('LEDGER_ONLY_LAST_MONTH_REOPENS');
    const open = await reopened(m2.month);
    expect(open.history[0]).toMatchObject({ action: 'REOPEN', reason: WHY });
    await posted(rent(m2.last, '10.000'));
  });

  it('a year that ended is closed to equity with its last month; reopening undoes both; the capital is only shown', async () => {
    const office = await new MoneyOffice(app, 'm14y').open();
    try {
      const was = [o, books, boss] as const;
      const role = async (code: string, codes: string[]) =>
        userIn(
          app,
          office.id,
          await roleWith(office.id, code, codes),
          code.toLowerCase(),
        );
      o = office;
      books = await role('B', [
        'ledger.read',
        'ledger.accounts.manage',
        'ledger.entry.prepare',
        'ledger.period.close',
      ]);
      boss = await role('M', [
        'ledger.read',
        'ledger.entry.approve',
        'ledger.period.reopen',
      ]);
      const kept = { ...id };
      try {
        for (const [code, nameAr, kind] of [
          ['14', 'البنك', 'ASSET'],
          ['3', 'أرباح مدوّرة', 'EQUITY'],
          ['4', 'إيراد', 'INCOME'],
          ['5', 'إيجار', 'EXPENSE'],
        ]) {
          id[code] = (
            await ask<AccountRef>('accounts', { code, nameAr, kind })
          ).id;
        }
        const end = month(2);
        const start = month(13);
        const { years } = await ask<Overview>('years', {
          startsOn: start.first,
          endsOn: end.last,
          commissionBasis: 'RECEIVED',
        });
        await posted({
          ...rent(end.first),
          lines: [
            { accountId: id['14'], debit: '1000.000' },
            { accountId: id['4'], credit: '1000.000' },
          ],
        });
        await posted(rent(end.last));
        await posted(rent(end.last, '100.000', { series: 'LIFE' }));
        expect(await no(422, 'periods/close', { month: end.month })).toBe(
          'LEDGER_MONTH_CLOSES_WITH_ITS_YEAR',
        );
        const close = `years/${years[0].id}/close`;
        expect(await no(422, close, { equityAccountId: id['14'] })).toBe(
          'LEDGER_YEAR_CLOSES_TO_EQUITY',
        );
        const closed = await ask<Overview>(close, { equityAccountId: id['3'] });
        expect(closed).toMatchObject({
          closedThrough: end.last,
          years: [{ closed: true }],
        });
        // One entry for each type, and the result stands in equity: 1,000 − 300 − 100.
        const closings = await entriesOf('kind=YEAR_CLOSE');
        expect(closings.map((e) => e.series).sort()).toEqual([
          'GENERAL',
          'LIFE',
        ]);
        expect(await standing('4')).toBe('0.000');
        expect(await standing('5')).toBe('0.000');
        const range = `from=${start.first}&to=${end.last}`;
        // The year's own statement still says what it earned and spent.
        expect(await see(`reports/income-statement?${range}`)).toMatchObject({
          income: { total: '1000.000' },
          expense: { total: '400.000' },
          result: '600.000',
        });
        const sheet = await see<{
          equity: { total: string };
          openResult: string;
        }>(`reports/balance-sheet?to=${end.last}`);
        expect(sheet).toMatchObject({
          equity: { total: '600.000' },
          openResult: '0.000',
        });

        const first = await see<{ last: object | null; required: null }>(
          'net-equity',
        );
        expect(first).toMatchObject({
          required: null,
          last: { netEquity: '600.000', sentOn: null, percentOfRequired: null },
        });
        await ask('required-capital', { amount: '1200.000' });
        const now = await see<object>('net-equity');
        expect(now).toMatchObject({
          required: { amount: '1200.000' },
          last: { percentOfRequired: '50.00' },
        });
        // ⛔ No verdict: a number beside a number.
        expect(JSON.stringify(now)).not.toMatch(/meets|breach|compliant/i);

        await reopened(end.month);
        expect(await standing('4')).toBe('-1000.000');
        expect((await see<Overview>('periods')).years[0].closed).toBe(false);
        await posted(rent(end.last, '50.000'));
        await ask(close, { equityAccountId: id['3'] });
        expect(await standing('3')).toBe('-550.000');
      } finally {
        [o, books, boss] = was;
        Object.assign(id, kept);
      }
    } finally {
      await removeGateFixture([office.id]);
    }
  }, 60_000);
});

describe('an insurer’s statement (9) and another currency (10)', () => {
  interface Statement {
    books: {
      book: string;
      closing: string;
      items: { eventKind: string; amount: string; running: string }[];
    }[];
  }
  const statement = async (insurerId: string) =>
    Object.fromEntries(
      (
        await see<Statement>(`insurers/${insurerId}/statement?series=GENERAL`)
      ).books.map((b) => [b.book, b]),
    );

  it('🔴 equals the trust account of module 8 and the commission ledger of module 9', async () => {
    const held = await o.invoice({ insurerId: o.otherInsurerId });
    await o.receipt(held, held.instalments[0]);
    await o.invoice({ insurerId: o.otherInsurerId });
    for (const insurerId of [o.insurerId, o.otherInsurerId]) {
      const s = await statement(insurerId);
      const held = await o.read<{ rows: { outstandingAmount: string }[] }>(
        `/insurer-accounting/payables?insurerId=${insurerId}`,
      );
      expect(s.TRUST.closing).toBe(held.rows[0]?.outstandingAmount ?? '0.000');
      const theirs = await o.read<{ totals: { left: string } }>(
        `/commission/statement/${insurerId}?series=GENERAL`,
        books,
      );
      expect(s.COMMISSION.closing).toBe(theirs.totals.left);
    }
    // And the insurers' statements come to the balance of the trust account itself.
    const both = await Promise.all(
      [o.insurerId, o.otherInsurerId].map(statement),
    );
    expect(
      both.reduce((sum, x) => sum + Number(x.TRUST.closing), 0).toFixed(3),
    ).toBe((await o.balances()).trustBalance);
    // One collected and held, one not paid yet: both are owed to him from the day they were issued.
    const s = await statement(o.otherInsurerId);
    expect(s.PREMIUMS.closing).toBe('2360.000');
    expect(s.TRUST.closing).toBe('1180.000');
    for (const format of ['xlsx', 'pdf']) {
      const res = await o
        .get(
          `/ledger/insurers/${o.otherInsurerId}/statement/file?series=GENERAL&format=${format}`,
          reader,
        )
        .responseType('blob');
      expect(res.status).toBe(200);
    }
  });

  it('dollars are posted at the rate stored on the movement, and keep it', async () => {
    const invoice = await o.invoice();
    await o.receipt(invoice, invoice.instalments[0], {
      amount: '1000.000',
      currency: 'USD',
      exchangeRate: '0.709',
      rateDate: jordanDay(-1),
      rateSource: 'نشرة البنك المركزي الأردني',
    });
    const e = (await entriesOf('eventKind=PREMIUM_RECEIVED')).find(
      (x) => x.lines[0].currency === 'USD',
    )!;
    expect(said(e)).toEqual(['11>12 709.000']);
    expect(e.lines[0]).toMatchObject({
      foreignAmount: '1000.000',
      exchangeRate: '0.709',
    });
  });
});
