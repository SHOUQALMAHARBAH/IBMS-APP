import type { LedgerAccountKind, Prisma } from '@ibms/db';
import { compareMoney, subtractMoney, sumMoney } from '../../common/money.util';
import type { AccountSums } from '../../repositories/ledger-report.repository';
import type { AccountView } from './chart.service';

/**
 * MODULE 14 item 6 — the arithmetic of the statements, pure: sums of entries in, rows out. An account that
 * gathers others shows what they come to; a total adds the accounts that take entries, and no other.
 */
type Money = Prisma.Decimal;
const nil = () => sumMoney([]);
const debitOf = (net: Money) => (compareMoney(net, '0') > 0 ? net : nil());
const creditOf = (net: Money) =>
  compareMoney(net, '0') < 0 ? net.neg() : nil();

export interface TrialRow<M = Money> {
  account: AccountView;
  openingDebit: M;
  openingCredit: M;
  debit: M;
  credit: M;
  closingDebit: M;
  closingCredit: M;
}
export const TRIAL_FIGURES = [
  'openingDebit',
  'openingCredit',
  'debit',
  'credit',
  'closingDebit',
  'closingCredit',
] as const;
type Figures = Record<(typeof TRIAL_FIGURES)[number], Money>;

/** The accounts under each account, itself included, that take entries. */
function gathered(accounts: readonly AccountView[]): Map<string, string[]> {
  const out = new Map<string, string[]>(accounts.map((a) => [a.id, []]));
  const byId = new Map(accounts.map((a) => [a.id, a]));
  for (const a of accounts) {
    if (a.gathers) continue;
    for (
      let up: AccountView | undefined = a;
      up;
      up = up.parentId ? byId.get(up.parentId) : undefined
    ) {
      out.get(up.id)!.push(a.id);
    }
  }
  return out;
}

const add = (rows: readonly Figures[]): Figures =>
  Object.fromEntries(
    TRIAL_FIGURES.map((f) => [f, sumMoney(rows.map((r) => r[f]))]),
  ) as Figures;

export function trialBalance(
  accounts: readonly AccountView[],
  sums: readonly AccountSums[],
): { rows: TrialRow[]; totals: Figures; balances: boolean } {
  const own = new Map<string, Figures>(
    sums.map((s) => {
      const opening = subtractMoney(s.openingDebit, s.openingCredit);
      const closing = opening.plus(s.debit).minus(s.credit);
      return [
        s.accountId,
        {
          openingDebit: debitOf(opening),
          openingCredit: creditOf(opening),
          debit: s.debit,
          credit: s.credit,
          closingDebit: debitOf(closing),
          closingCredit: creditOf(closing),
        },
      ];
    }),
  );
  const under = gathered(accounts);
  const rows = accounts.flatMap((account) => {
    const parts = under.get(account.id)!.flatMap((id) => own.get(id) ?? []);
    return parts.length === 0 ? [] : [{ account, ...add(parts) }];
  });
  const totals = add([...own.values()]);
  return {
    rows,
    totals,
    balances:
      compareMoney(totals.openingDebit, totals.openingCredit) === 0 &&
      compareMoney(totals.debit, totals.credit) === 0 &&
      compareMoney(totals.closingDebit, totals.closingCredit) === 0,
  };
}

export interface AmountRow<M = Money> {
  account: AccountView;
  amount: M;
}
/** Assets and expenses stand on the debit side; the rest on the credit side. */
export const standsOnDebit = (kind: LedgerAccountKind) =>
  kind === 'ASSET' || kind === 'EXPENSE';

/** The accounts of one kind, each with its amount on its own side, and what they come to. */
export function section(
  accounts: readonly AccountView[],
  net: ReadonlyMap<string, Money>,
  kind: LedgerAccountKind,
): { rows: AmountRow[]; total: Money } {
  const own = accounts.filter((a) => a.kind === kind);
  const under = gathered(own);
  const side = (id: string) => {
    const n = net.get(id) ?? nil();
    return standsOnDebit(kind) ? n : n.neg();
  };
  return {
    rows: own.flatMap((account) => {
      const ids = under.get(account.id)!.filter((id) => net.has(id));
      return ids.length === 0
        ? []
        : [{ account, amount: sumMoney(ids.map(side)) }];
    }),
    total: sumMoney(own.filter((a) => net.has(a.id)).map((a) => side(a.id))),
  };
}

/** What the range itself moved, account by account: debit less credit. */
export const movedIn = (sums: readonly AccountSums[]) =>
  new Map(sums.map((s) => [s.accountId, subtractMoney(s.debit, s.credit)]));

/** What stands on each account at the end: everything before the range and in it. */
export const standingAt = (sums: readonly AccountSums[]) =>
  new Map(
    sums.map((s) => [
      s.accountId,
      s.openingDebit.minus(s.openingCredit).plus(s.debit).minus(s.credit),
    ]),
  );

export function incomeStatement(
  accounts: readonly AccountView[],
  sums: readonly AccountSums[],
) {
  const net = movedIn(sums);
  const income = section(accounts, net, 'INCOME');
  const expense = section(accounts, net, 'EXPENSE');
  return {
    income,
    expense,
    result: subtractMoney(income.total, expense.total),
  };
}

export function balanceSheet(
  accounts: readonly AccountView[],
  sums: readonly AccountSums[],
) {
  const net = standingAt(sums);
  const assets = section(accounts, net, 'ASSET');
  const liabilities = section(accounts, net, 'LIABILITY');
  const equity = section(accounts, net, 'EQUITY');
  // Income and expenses of years not closed yet belong to the owners, and stand apart until they are.
  const openResult = subtractMoney(
    section(accounts, net, 'INCOME').total,
    section(accounts, net, 'EXPENSE').total,
  );
  const netEquity = equity.total.plus(openResult);
  return {
    assets,
    liabilities,
    equity,
    openResult,
    netEquity,
    balances:
      compareMoney(assets.total, liabilities.total.plus(netEquity)) === 0,
  };
}
