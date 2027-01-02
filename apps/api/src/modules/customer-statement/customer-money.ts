import type { Prisma } from '@ibms/db';
import {
  addMoney,
  formatMoney,
  subtractMoney,
  sumMoney,
} from '../../common/money.util';
import {
  statementFacts,
  type PolicyRow,
  type StatementFacts,
  type StatementRows,
  type TwoNames,
} from './statement-facts';

/**
 * ط٢١٦ (owner decision 253) — THE MONEY OF ONE CUSTOMER, BY INSURANCE.
 *
 * ⛔ Nothing is added up here that the statement of account adds up: every figure is `statementFacts` over the rows
 * of one policy, from before his first day until today. That is why the two can never differ.
 */
export interface MoneyOfOne {
  currency: string;
  asked: string;
  paid: string;
  left: string;
  /** What is left of parts whose day has passed. A part due today is not late. */
  late: string;
}

/** ⛔ Counts and amounts only: nothing of what happened, nor of anyone's health. */
export interface ClaimFigures {
  open: number;
  finished: number;
  /** What the companies decided for him, by their last word. */
  decided: string;
  /** What reached him: straight from the company, or handed over by the office. */
  paid: string;
  /** Received for him and still with the office. */
  held: string;
  left: string;
}

export interface ClaimMoneyOfPolicy {
  policyId: string;
  open: boolean;
  decided: Prisma.Decimal;
  paid: Prisma.Decimal;
  held: Prisma.Decimal;
  left: Prisma.Decimal;
}

export interface CustomerMoney {
  policies: {
    policyId: string;
    number: string | null;
    line: TwoNames;
    insurer: TwoNames;
    money: MoneyOfOne[];
    claims: ClaimFigures | null;
  }[];
  /** What stood before this system, or on no policy of his. */
  other: MoneyOfOne[];
  total: {
    money: MoneyOfOne[];
    claims: ClaimFigures | null;
    keptForHim: string;
    toBePaidToHim: string;
  };
}

/** Before any row of his, so that nothing stands «at the start». */
const FROM_THE_BEGINNING = new Date(0);

export function customerMoney(
  rows: StatementRows,
  /** NULL for a reader who may open no claim. */
  claims: readonly ClaimMoneyOfPolicy[] | null,
  today: Date,
): CustomerMoney {
  const period = { from: FROM_THE_BEGINNING, to: today };
  const all = statementFacts(rows, period);
  const known = new Set(rows.policies.map((p) => p.id));
  const ofPolicy = (policy: PolicyRow | null) => {
    const invoices = rows.invoices.filter((i) =>
      policy === null ? !known.has(i.policyId ?? '') : i.policyId === policy.id,
    );
    return money(
      statementFacts(
        {
          policies: policy === null ? [] : [policy],
          invoices,
          movements: rows.movements,
          refunds: [],
        },
        period,
      ),
      today,
    );
  };
  return {
    policies: rows.policies.map((p) => ({
      policyId: p.id,
      number: p.number,
      line: p.line,
      insurer: p.insurer,
      money: ofPolicy(p),
      claims: claims && claimFigures(claims.filter((c) => c.policyId === p.id)),
    })),
    other: ofPolicy(null),
    total: {
      money: money(all, today),
      claims: claims && claimFigures(claims),
      keptForHim: all.keptForHim,
      toBePaidToHim: all.toBePaidToHim,
    },
  };
}

function money(facts: StatementFacts, today: Date): MoneyOfOne[] {
  const day = today.toISOString().slice(0, 10);
  const parts = [
    ...facts.policies.flatMap((p) => p.parts),
    ...facts.otherParts,
  ];
  return facts.totals.map((sum) => ({
    currency: sum.currency,
    asked: formatMoney(addMoney(sum.leftAtStart, sum.invoiced)),
    paid: formatMoney(
      subtractMoney(
        sumMoney([sum.paidToOffice, sum.paidToInsurer, sum.paidFromBalance]),
        sum.cancelled ?? '0',
      ),
    ),
    left: sum.leftAtEnd,
    late: formatMoney(
      sumMoney(
        parts
          .filter((p) => p.currency === sum.currency && p.dueOn < day)
          .map((p) => p.left),
      ),
    ),
  }));
}

function claimFigures(rows: readonly ClaimMoneyOfPolicy[]): ClaimFigures {
  const sum = (key: 'decided' | 'paid' | 'held' | 'left') =>
    formatMoney(sumMoney(rows.map((r) => r[key])));
  const open = rows.filter((r) => r.open).length;
  return {
    open,
    finished: rows.length - open,
    decided: sum('decided'),
    paid: sum('paid'),
    held: sum('held'),
    left: sum('left'),
  };
}
