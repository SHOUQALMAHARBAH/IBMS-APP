import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';
import { buildPlainWorkbook } from '../src/common/plain-workbook';
import { readPlainWorkbook } from '../src/modules/customer/import/import-workbook.reader';
import { rawPrisma } from './tenant-prisma';
import {
  type Actor,
  asAppRole,
  bearer,
  removeGateFixture,
  roleWith,
  userIn,
} from './utils/gate-fixture';
import { codeOf, MoneyOffice } from './utils/money-fixture';
import { createTestApp } from './utils/test-app';
import { jordanDay } from './utils/transfer';

/**
 * OWNER DECISION 252 over the ledger: the balances an office begins with, out of Excel (9); an expense life and
 * general share (11); and a closed month that opens only when a second person agrees (14-أ).
 */
let app: INestApplication<App>;
let o: MoneyOffice;
/** Writes and closes. */
let books: Actor;
/** Answers both kinds. */
let boss: Actor;
/** Approves entries and nothing about months. */
let entriesOnly: Actor;
let reader: Actor;
const id: Record<string, string> = {};

interface JournalRequest {
  id: string;
  kind: string;
  series: string | null;
  lifePercent: string | null;
  decision: string | null;
  total: string;
  shares: { series: string; total: string; lines: object[] }[];
  entries: { id: string; series: string }[];
  combinedDutyAct: { reason: string } | null;
}
interface OpeningAnswer {
  read: number;
  refused: { line: number; reasons: string[] }[];
  request: JournalRequest | null;
}
interface Overview {
  closedThrough: string | null;
  reopening: { id: string; month: string; askedByName: string } | null;
  history: {
    action: string;
    reason: string;
    askedByName: string;
    actedByName: string;
  }[];
}
const WHY = 'سبب مكتوب يكفي للاختبار';
const HEAD = ['رقم الحساب', 'اسم الحساب', 'مدين', 'دائن'];
const ask = <T>(path: string, body: object, who = books) =>
  o.done<T>(`/ledger/${path}`, body, who);
const no = (status: number, path: string, body: object, who = books) =>
  o.refused(status, `/ledger/${path}`, body, who);
const see = <T>(path: string, who = books) => o.read<T>(`/ledger/${path}`, who);
const decide = (
  requestId: string,
  body: object = { decision: 'APPROVED' },
  who = boss,
) => ask<JournalRequest>(`requests/${requestId}/decision`, body, who);

const file = (rows: string[][]) =>
  buildPlainWorkbook([{ name: 'x', header: HEAD, rows }], 'ACCOUNTS_TEMPLATE');
const upload = (bytes: Buffer, over: object = {}, who = books) =>
  request(app.getHttpServer())
    .post('/ledger/opening')
    .set(bearer(who.accessToken))
    .field({
      series: 'GENERAL',
      entryDate: month(2).first,
      description: 'أرصدة البداية من ميزانية المكتب',
      ...over,
    })
    .attach('file', bytes, 'opening.xlsx');
const WHOLE = [
  ['11', 'البنك', '900.000', ''],
  ['12', 'أثاث', '100.5', ''],
  ['21', 'دائنون', '', '200.500'],
  ['31', 'رأس المال', '', '800'],
];

function month(back: number) {
  const [y, m] = jordanDay().split('-').map(Number);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const first = iso(new Date(Date.UTC(y, m - 1 - back, 1)));
  return {
    month: first.slice(0, 7),
    first,
    last: iso(new Date(Date.UTC(y, m - back, 0))),
  };
}
async function standing(code: string, query = ''): Promise<string> {
  const { rows } = await see<{
    rows: ({ account: { code: string } } & Record<string, string>)[];
  }>(`reports/trial-balance?${query}`);
  const row = rows.find((r) => r.account.code === code);
  return (
    Number(row?.closingDebit ?? 0) - Number(row?.closingCredit ?? 0)
  ).toFixed(3);
}

beforeAll(async () => {
  app = await createTestApp();
  o = await new MoneyOffice(app, 'c1l').open();
  const person = async (code: string, codes: string[]) =>
    userIn(app, o.id, await roleWith(o.id, code, codes), code.toLowerCase());
  books = await person('BOOKS', [
    'ledger.read',
    'ledger.accounts.manage',
    'ledger.entry.prepare',
    'ledger.period.close',
  ]);
  boss = await person('BOSS', [
    'ledger.read',
    'ledger.entry.prepare',
    'ledger.entry.approve',
    'ledger.period.reopen',
  ]);
  entriesOnly = await person('ENTRIES', ['ledger.entry.approve']);
  reader = await person('READER', ['ledger.read']);
}, 180_000);
afterAll(async () => {
  await removeGateFixture([o.id]);
  await app?.close();
}, 120_000);

describe('the balances an office begins with (252/9)', () => {
  it('with no chart there is no template; with one, it lists the accounts that take entries', async () => {
    const template = () =>
      o.get('/ledger/opening/template', books).responseType('blob');
    expect((await template()).status).toBe(422);
    for (const [code, nameAr, kind, parent] of [
      ['1', 'الأصول', 'ASSET', null],
      ['11', 'البنك', 'ASSET', '1'],
      ['12', 'أثاث', 'ASSET', '1'],
      ['21', 'دائنون', 'LIABILITY', null],
      ['31', 'رأس المال', 'EQUITY', null],
      ['51', 'الإيجار', 'EXPENSE', null],
    ] as const) {
      id[code] = (
        await ask<{ id: string }>('accounts', {
          code,
          nameAr,
          kind,
          ...(parent ? { parentId: id[parent] } : {}),
        })
      ).id;
    }
    const res = await template();
    expect(res.status).toBe(200);
    const [sheet] = readPlainWorkbook(res.body as Buffer);
    expect(
      sheet.rows.map((r) => [...r.cells.values()].map((c) => c.text)),
    ).toEqual([
      HEAD,
      ['11', 'البنك'],
      ['12', 'أثاث'],
      ['21', 'دائنون'],
      ['31', 'رأس المال'],
      ['51', 'الإيجار'],
    ]);
    expect((await o.get('/ledger/opening/template', reader)).status).toBe(403);
  });

  it('refused whole: each wrong line by its number, a file with no amounts, and one that does not balance', async () => {
    const bad = (
      await upload(
        file([
          ['1', 'الأصول', '5', ''],
          ['99', 'لا وجود له', '5', '5'],
          ...WHOLE,
        ]),
      ).expect(200)
    ).body as OpeningAnswer;
    expect(bad).toEqual({
      read: 6,
      refused: [
        { line: 2, code: '1', name: 'الأصول', reasons: ['ACCOUNT_GATHERS'] },
        {
          line: 3,
          code: '99',
          name: 'لا وجود له',
          reasons: ['CODE_UNKNOWN', 'BOTH_SIDES'],
        },
      ],
      request: null,
    });
    const refused = async (rows: string[][]) =>
      codeOf(await upload(file(rows)).expect(422));
    expect(await refused([['11', 'البنك', '', '']])).toBe(
      'LEDGER_OPENING_HAS_NO_AMOUNTS',
    );
    expect(await refused(WHOLE.slice(0, 3))).toBe(
      'LEDGER_ENTRY_DOES_NOT_BALANCE',
    );
    expect(codeOf(await upload(Buffer.from('no')).expect(422))).toBe(
      'LEDGER_CHART_FILE_NOT_READABLE',
    );
    expect((await see<{ total: number }>('requests', books)).total).toBe(0);
  });

  it('🔴 waits for a second person, stands once for each type, and comes again only after its entry is reversed', async () => {
    const first = (await upload(file(WHOLE)).expect(200)).body as OpeningAnswer;
    expect(first.request).toMatchObject({
      kind: 'OPENING',
      series: 'GENERAL',
      total: '1000.500',
      decision: null,
    });
    // Nothing is in the ledger yet, and nobody asks for them a second time.
    expect(await standing('11')).toBe('0.000');
    expect(codeOf(await upload(file(WHOLE)).expect(409))).toBe(
      'LEDGER_OPENING_ALREADY_ASKED',
    );
    expect(
      (
        await o.post(
          `/ledger/requests/${first.request!.id}/decision`,
          { decision: 'APPROVED' },
          books,
        )
      ).status,
    ).toBe(403);
    await decide(first.request!.id, {
      decision: 'REFUSED',
      decisionReason: WHY,
    });

    const second = (await upload(file(WHOLE)).expect(200))
      .body as OpeningAnswer;
    const done = await decide(second.request!.id);
    expect(await standing('11')).toBe('900.000');
    expect(await standing('31')).toBe('-800.000');
    const entry = await see<object>(`entries/${done.entries[0].id}`);
    expect(entry).toMatchObject({ kind: 'MANUAL', opening: true });
    expect(codeOf(await upload(file(WHOLE)).expect(409))).toBe(
      'LEDGER_OPENING_STANDS_ALREADY',
    );
    // The database says the same to whoever does not come through the api.
    const planted = await asAppRole(o.id, [
      `INSERT INTO "JournalRequest" ("id","kind","series","entryDate","description","requestedByUserId")
       VALUES ('zz-opening','OPENING','GENERAL','${month(2).first}','${WHY}','${books.userId}')`,
    ]);
    expect(planted.error).toMatch(/stand already/);
    // The other type of insurance has its own.
    const life = (await upload(file(WHOLE), { series: 'LIFE' }).expect(200))
      .body as OpeningAnswer;
    await decide(life.request!.id);

    const reversal = await ask<JournalRequest>(
      `entries/${done.entries[0].id}/reversal`,
      { entryDate: jordanDay(), reason: WHY },
    );
    await decide(reversal.id);
    const again = (await upload(file(WHOLE)).expect(200)).body as OpeningAnswer;
    await decide(again.request!.id);
    expect(await standing('11', 'series=GENERAL')).toBe('900.000');
  });

  it('two at the same moment are one', async () => {
    const other = await new MoneyOffice(app, 'c1l2').open();
    const was = [o, books] as const;
    try {
      o = other;
      books = await userIn(
        app,
        other.id,
        await roleWith(other.id, 'B2', [
          'ledger.accounts.manage',
          'ledger.entry.prepare',
        ]),
        'b2',
      );
      for (const [code, kind] of [
        ['11', 'ASSET'],
        ['31', 'EQUITY'],
      ]) {
        await ask('accounts', { code, nameAr: `حساب ${code}`, kind });
      }
      const rows = [
        ['11', '', '5', ''],
        ['31', '', '', '5'],
      ];
      const both = await Promise.all([upload(file(rows)), upload(file(rows))]);
      expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    } finally {
      [o, books] = was;
      await removeGateFixture([other.id]);
    }
  });
});

describe('an expense life and general share (252/11)', () => {
  const shared = (lifePercent?: string, over: object = {}) => ({
    lifePercent,
    entryDate: jordanDay(),
    description: 'إيجار المكتب عن الشهر',
    lines: [
      { accountId: id['51'], debit: '100.001' },
      { accountId: id['11'], credit: '100.001' },
    ],
    ...over,
  });

  it('🔴 one request, two entries: each balances, and together they are what was typed', async () => {
    const asked = await ask<JournalRequest>('requests', shared('33.33'));
    expect(asked).toMatchObject({
      series: null,
      lifePercent: '33.33',
      total: '100.001',
      shares: [
        { series: 'GENERAL', total: '66.671' },
        { series: 'LIFE', total: '33.330' },
      ],
    });
    const { entries } = await decide(asked.id);
    expect(entries.map((e) => e.series)).toEqual(['GENERAL', 'LIFE']);
    expect(await standing('51', 'series=LIFE')).toBe('33.330');
    expect(await standing('51', 'series=GENERAL')).toBe('66.671');
  });

  it('asks for a type or a percentage, one of the two, and refuses a share of nothing', async () => {
    expect(await no(422, 'requests', shared('40', { series: 'LIFE' }))).toBe(
      'LEDGER_ENTRY_ONE_TYPE_OR_SHARED',
    );
    for (const lifePercent of [undefined, '0', '100', '12.345', '-5']) {
      expect(
        (await o.post('/ledger/requests', shared(lifePercent), books)).status,
      ).toBe(400);
    }
    const tiny = {
      lines: [
        { accountId: id['51'], debit: '0.001' },
        { accountId: id['11'], credit: '0.001' },
      ],
    };
    expect(await no(422, 'requests', shared('10', tiny))).toBe(
      'LEDGER_SHARE_IS_NOTHING',
    );
  });
});

describe('a closed month opens when two agree (252/14-أ)', () => {
  const m2 = month(2);
  const wait = async () => (await see<Overview>('periods')).reopening;
  const reopen = (reason = WHY, who = books) =>
    ask<Overview>('periods/reopen', { month: m2.month, reason }, who);

  it('🔴 one asks with a reason and nothing opens; a second agrees and it opens, and the history names both', async () => {
    await ask('periods/close', { month: m2.month });
    expect(
      (await o.post('/ledger/periods/reopen', { month: m2.month }, books))
        .status,
    ).toBe(400);
    const asked = await reopen();
    expect(asked).toMatchObject({
      closedThrough: m2.last,
      reopening: { month: m2.month },
    });
    expect(
      await no(409, 'periods/reopen', { month: m2.month, reason: WHY }),
    ).toBe('LEDGER_REOPENING_ALREADY_ASKED');
    const { id: requestId } = asked.reopening!;
    // Whoever approves entries alone does not open a month.
    expect(
      await no(
        403,
        `requests/${requestId}/decision`,
        { decision: 'APPROVED' },
        entriesOnly,
      ),
    ).toBe('LEDGER_ANSWER_NEEDS_ITS_CODE');
    const done = await decide(requestId);
    expect(done).toMatchObject({ kind: 'REOPEN', decision: 'APPROVED' });
    const now = await see<Overview>('periods');
    expect(now.reopening).toBeNull();
    expect(now.closedThrough! < m2.last).toBe(true);
    expect(now.history[0]).toMatchObject({ action: 'REOPEN', reason: WHY });
    expect(
      await rawPrisma.journalRequest.findUniqueOrThrow({
        where: { id: requestId },
        include: { reopened: true },
      }),
    ).toMatchObject({
      requestedByUserId: books.userId,
      decidedByUserId: boss.userId,
      reopened: { action: 'REOPEN', actedByUserId: boss.userId },
    });
    expect(now.history[0].askedByName).toBeTruthy();
  });

  it('refused it stays closed; asked for by who would agree, it waits for somebody else — or for the declaration of an office of combined duties', async () => {
    await ask('periods/close', { month: m2.month });
    await reopen();
    await decide((await wait())!.id, {
      decision: 'REFUSED',
      decisionReason: WHY,
    });
    expect((await see<Overview>('periods')).closedThrough).toBe(m2.last);

    const own = (await reopen(WHY, boss)).reopening!;
    expect(
      (
        await o.post(
          `/ledger/requests/${own.id}/decision`,
          { decision: 'APPROVED' },
          boss,
        )
      ).status,
    ).toBeGreaterThanOrEqual(400);
    await rawPrisma.organization.update({
      where: { id: o.id },
      data: { dutySegregationMode: 'COMBINED' },
    });
    try {
      const done = await decide(own.id, {
        decision: 'APPROVED',
        combinedDutyReason: WHY,
      });
      expect(done.combinedDutyAct).toMatchObject({ reason: WHY });
    } finally {
      await rawPrisma.organization.update({
        where: { id: o.id },
        data: { dutySegregationMode: 'SEGREGATED' },
      });
    }
  });

  it('another month closed meanwhile: it asks for what is no more, and is refused; the database opens none without an approval', async () => {
    await ask('periods/close', { month: m2.month });
    const { reopening } = await reopen();
    await ask('periods/close', { month: month(1).month });
    expect(
      await no(
        422,
        `requests/${reopening!.id}/decision`,
        { decision: 'APPROVED' },
        boss,
      ),
    ).toBe('LEDGER_ONLY_LAST_MONTH_REOPENS');
    await decide(reopening!.id, { decision: 'REFUSED', decisionReason: WHY });
    const planted = await asAppRole(o.id, [
      `INSERT INTO "LedgerPeriodEvent" ("id","number","action","month","closedThrough","reason","actedByUserId")
       VALUES ('zz-open',0,'REOPEN','${month(1).first}','${month(1).first}','${WHY}','${boss.userId}')`,
    ]);
    expect(planted.error).toMatch(/second person agreed/);
  });
});
