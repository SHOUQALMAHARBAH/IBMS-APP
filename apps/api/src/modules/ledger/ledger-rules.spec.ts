import { describe, expect, it } from 'vitest';
import { Prisma } from '@ibms/db';
import type { AccountView } from './chart.service';
import {
  chartProblems,
  parentsFirst,
  type ChartRow,
  type KnownAccount,
} from './chart-import.config';
import {
  FOLLOWING_KINDS,
  isRuleKind,
  standingOf,
  type LedgerPart,
  type LiveLine,
  type Rule,
} from './posting.config';
import { balanceSheet, incomeStatement, trialBalance } from './statements';

/** MODULE 14 — what the ledger decides without a database: where a movement goes, a file, and the sums. */
const m = (value: string) => new Prisma.Decimal(value);
const part = (over: Partial<LedgerPart>): LedgerPart => ({
  kind: 'INVOICE_ISSUED',
  sourceId: 'i-1',
  part: 'PREMIUM',
  ruleKind: over.kind ?? 'INVOICE_ISSUED',
  rulePart: over.part ?? 'PREMIUM',
  amount: m('1000.000'),
  currency: null,
  foreignAmount: null,
  exchangeRate: null,
  occurredOn: new Date('2026-03-01'),
  recordedAt: new Date('2026-03-01'),
  series: 'GENERAL',
  customerId: null,
  insurerId: null,
  policyId: null,
  followsKind: null,
  followsSourceId: null,
  waits: null,
  ...over,
});
const knowing = (
  rules: Record<string, Rule>,
  live: Record<string, readonly LiveLine[]> = {},
) => ({
  rule: (kind: string, name: string): Rule | undefined =>
    rules[`${kind}.${name}`],
  live: (kind: string, id: string): readonly LiveLine[] | undefined =>
    live[`${kind}:${id}`],
});
const way = (debit: string, credit: string): Rule => ({
  debitAccountId: debit,
  creditAccountId: credit,
});
const sides = (standing: ReturnType<typeof standingOf>) => {
  expect(standing.state).toBe('READY');
  return standing.state === 'READY'
    ? standing.lines.map((l) => [
        l.debitAccountId,
        l.creditAccountId,
        l.amount.toFixed(3),
      ])
    : [];
};

describe('where a movement goes (items 2 and 3)', () => {
  const invoice = [
    part({}),
    part({ part: 'TAX', rulePart: 'TAX', amount: m('160.000') }),
  ];

  it('waits whole while one of its parts has no rule, and says which', () => {
    expect(
      standingOf(invoice, knowing({ 'INVOICE_ISSUED.PREMIUM': way('c', 'i') })),
    ).toEqual({
      state: 'WAITS',
      reason: 'NO_RULE',
      missing: ['INVOICE_ISSUED.TAX'],
    });
  });

  it('takes the accounts of the rule, and turns them for an amount below zero', () => {
    const rules = {
      'INVOICE_ISSUED.PREMIUM': way('c', 'i'),
      'INVOICE_ISSUED.TAX': way('c', 't'),
    };
    expect(sides(standingOf(invoice, knowing(rules)))).toEqual([
      ['c', 'i', '1000.000'],
      ['c', 't', '160.000'],
    ]);
    expect(
      sides(standingOf([part({ amount: m('-5.000') })], knowing(rules))),
    ).toEqual([['i', 'c', '5.000']]);
  });

  it('a part the office posts nothing for leaves the rest; all of them so is no entry', () => {
    const nothing: Rule = { debitAccountId: null, creditAccountId: null };
    const rules = {
      'INVOICE_ISSUED.PREMIUM': way('c', 'i'),
      'INVOICE_ISSUED.TAX': nothing,
    };
    expect(sides(standingOf(invoice, knowing(rules)))).toHaveLength(1);
    expect(standingOf([invoice[1]], knowing(rules))).toEqual({
      state: 'NO_ENTRY',
    });
  });

  it('money with no rate, and a commission of no declared year, wait before any rule is read', () => {
    for (const waits of ['NO_RATE', 'NO_YEAR'] as const)
      expect(
        standingOf([part({ waits, amount: null })], knowing({})),
      ).toMatchObject({ reason: waits });
  });

  describe('an opposite', () => {
    const cancelled = part({
      kind: 'PREMIUM_RECEIVED_CANCELLED',
      ruleKind: 'PREMIUM_RECEIVED',
      part: 'TO_TRUST',
      rulePart: 'TO_TRUST',
      followsKind: 'PREMIUM_RECEIVED',
      followsSourceId: 'r-1',
    });
    // The rule was changed after the receipt was posted.
    const now = { 'PREMIUM_RECEIVED.TO_TRUST': way('new-bank', 'c') };
    const entry: LiveLine[] = [
      { part: 'TO_TRUST', accountId: 'old-bank', signed: m('1000') },
      { part: 'TO_TRUST', accountId: 'c', signed: m('-1000') },
    ];

    it('🔴 undoes the accounts its original stands on, not the ones the rule names today', () => {
      expect(
        sides(
          standingOf(
            [cancelled],
            knowing(now, { 'PREMIUM_RECEIVED:r-1': entry }),
          ),
        ),
      ).toEqual([['c', 'old-bank', '1000.000']]);
    });
    it('waits for its original while that one has no entry', () => {
      expect(standingOf([cancelled], knowing(now))).toMatchObject({
        state: 'WAITS',
        reason: 'ORIGINAL_WAITS',
      });
    });
    it('takes back nothing for a part its original posted nothing for, whatever the rule says today', () => {
      const back = [
        part({
          kind: 'INVOICE_CANCELLED',
          ruleKind: 'INVOICE_ISSUED',
          followsKind: 'INVOICE_ISSUED',
          followsSourceId: 'i-1',
        }),
        part({
          kind: 'INVOICE_CANCELLED',
          part: 'FEES',
          ruleKind: 'INVOICE_ISSUED',
          rulePart: 'FEES',
          amount: m('20.000'),
          followsKind: 'INVOICE_ISSUED',
          followsSourceId: 'i-1',
        }),
      ];
      const stands = [
        { part: 'PREMIUM', accountId: 'c', signed: m('1000.000') },
        { part: 'PREMIUM', accountId: 'i', signed: m('-1000.000') },
      ];
      expect(
        sides(
          standingOf(
            back,
            knowing(
              {
                'INVOICE_ISSUED.PREMIUM': way('c', 'i'),
                'INVOICE_ISSUED.FEES': way('c', 'i'),
              },
              { 'INVOICE_ISSUED:i-1': stands },
            ),
          ),
        ),
      ).toEqual([['i', 'c', '1000.000']]);
    });
    it('a debt closed and then corrected keeps the sign of the correction', () => {
      const corrected = (amount: string) =>
        sides(
          standingOf(
            [
              part({
                kind: 'DEBT_CLOSED_CORRECTED',
                part: 'AMOUNT',
                ruleKind: 'DEBT_CLOSED_UNCOLLECTED',
                rulePart: 'AMOUNT',
                amount: m(amount),
                followsKind: 'DEBT_CLOSED_UNCOLLECTED',
                followsSourceId: 'u-1',
              }),
            ],
            knowing(
              { 'DEBT_CLOSED_UNCOLLECTED.AMOUNT': way('i', 'c') },
              {
                'DEBT_CLOSED_UNCOLLECTED:u-1': [
                  { part: 'AMOUNT', accountId: 'i', signed: m('1180.000') },
                  { part: 'AMOUNT', accountId: 'c', signed: m('-1180.000') },
                ],
              },
            ),
          ),
        );
      expect(corrected('-500.000')).toEqual([['c', 'i', '500.000']]);
      expect(corrected('500.000')).toEqual([['i', 'c', '500.000']]);
    });
    it('has no rule of its own to be asked for', () => {
      expect(FOLLOWING_KINDS.filter((k) => isRuleKind(k))).toEqual([]);
    });
  });
});

describe('the office’s own accounts out of a file (item 1)', () => {
  const row = (line: number, over: Partial<ChartRow>): ChartRow => ({
    line,
    code: String(1000 + line),
    nameAr: 'حساب',
    nameEn: null,
    kind: 'ASSET',
    kindWord: 'أصول',
    parentCode: null,
    ...over,
  });
  const has = (over: Partial<KnownAccount>): KnownAccount => ({
    code: '9',
    kind: 'ASSET',
    retired: false,
    takesEntriesAlready: false,
    ...over,
  });

  it('a file with nothing wrong is taken, and what gathers is written before what stands under it', () => {
    const rows = [
      row(2, { parentCode: '1004' }),
      row(3, { parentCode: '1002' }),
      row(4, {}),
    ];
    expect(chartProblems(rows, []).size).toBe(0);
    expect(parentsFirst(rows).map((r) => r.line)).toEqual([4, 2, 3]);
  });

  it('each line says everything that is wrong with it at once', () => {
    const wrong = (rows: ChartRow[], known: KnownAccount[] = []) =>
      Object.fromEntries(chartProblems(rows, known));
    expect(
      wrong([row(2, { code: '', nameAr: '', kind: null, kindWord: 'شيء' })]),
    ).toEqual({ 2: ['CODE_MISSING', 'NAME_MISSING', 'KIND_UNKNOWN'] });
    expect(wrong([row(2, {}), row(3, { code: '1002' })])).toEqual({
      3: ['CODE_TWICE_IN_THE_FILE'],
    });
    expect(wrong([row(2, { code: '9' })], [has({})])).toEqual({
      2: ['CODE_TAKEN'],
    });
    expect(
      wrong(
        [row(2, { parentCode: '9' }), row(3, { parentCode: '8' })],
        [has({ kind: 'INCOME', takesEntriesAlready: true })],
      ),
    ).toEqual({
      2: ['PARENT_KIND_DIFFERS', 'PARENT_HAS_ENTRIES'],
      3: ['PARENT_UNKNOWN'],
    });
    expect(
      wrong([row(2, { parentCode: '1003' }), row(3, { parentCode: '1002' })]),
    ).toEqual({ 2: ['UNDER_ITSELF'], 3: ['UNDER_ITSELF'] });
  });
});

describe('the statements are added up from the entries (item 6)', () => {
  const account = (
    id: string,
    kind: AccountView['kind'],
    over: Partial<AccountView> = {},
  ) =>
    ({
      id,
      code: id,
      nameAr: id,
      nameEn: null,
      kind,
      parentId: null,
      depth: 0,
      gathers: false,
      ...over,
    }) as AccountView;
  const accounts = [
    account('assets', 'ASSET', { gathers: true }),
    account('bank', 'ASSET', { parentId: 'assets', depth: 1 }),
    account('customers', 'ASSET', { parentId: 'assets', depth: 1 }),
    account('insurers', 'LIABILITY'),
    account('capital', 'EQUITY'),
    account('commission', 'INCOME'),
    account('rent', 'EXPENSE'),
  ];
  const sum = (
    accountId: string,
    opening: [string, string],
    moved: [string, string],
  ) => ({
    accountId,
    openingDebit: m(opening[0]),
    openingCredit: m(opening[1]),
    debit: m(moved[0]),
    credit: m(moved[1]),
  });
  const sums = [
    sum('bank', ['500', '0'], ['1180', '1250.500']),
    sum('customers', ['0', '0'], ['1180', '1180']),
    sum('insurers', ['0', '0'], ['1000', '1180']),
    sum('capital', ['0', '500'], ['0', '0']),
    sum('commission', ['0', '0'], ['0', '120']),
    sum('rent', ['0', '0'], ['370.500', '0']),
  ];

  it('a trial balance balances, and a total counts no account twice', () => {
    const { rows, totals, balances } = trialBalance(accounts, sums);
    expect(balances).toBe(true);
    expect(totals.debit.toFixed(3)).toBe('3730.500');
    expect(totals.closingDebit.toFixed(3)).toBe('800.000');
    const gathers = rows.find((r) => r.account.id === 'assets')!;
    expect(gathers.closingDebit.toFixed(3)).toBe('429.500');
    // A plant: one side of one entry is lost, and the statement says so.
    expect(trialBalance(accounts, sums.slice(1)).balances).toBe(false);
  });

  it('income less expenses is the result, and it stands with the owners until the year is closed', () => {
    const { income, expense, result } = incomeStatement(accounts, sums);
    expect([income.total, expense.total, result].map(String)).toEqual([
      '120',
      '370.5',
      '-250.5',
    ]);
    const sheet = balanceSheet(accounts, sums);
    expect(sheet.balances).toBe(true);
    expect(sheet.assets.total.toFixed(3)).toBe('429.500');
    expect(sheet.liabilities.total.toFixed(3)).toBe('180.000');
    expect(sheet.netEquity.toFixed(3)).toBe('249.500');
  });
});
