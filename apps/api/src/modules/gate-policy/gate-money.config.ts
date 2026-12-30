import type { Prisma } from '@prisma/client';
import {
  addMoney,
  compareMoney,
  subtractMoney,
  sumMoney,
  type MoneyInput,
} from '../../common/money.util';

/** What is counted of a change: its own three figures, added or given back. */
export interface CountedChange {
  state: string;
  direction: string;
  total: Prisma.Decimal | null;
}

/** What the confirmed changes add to what is due to the company; below zero when they give back more. */
export function changesTotal(changes: CountedChange[]): Prisma.Decimal {
  return sumMoney(
    changes.flatMap((c) =>
      c.state !== 'CONFIRMED' || c.total === null
        ? []
        : [c.direction === 'NEGATIVE' ? c.total.neg() : c.total],
    ),
  );
}

export interface CompanyMoney {
  /** The policy and its confirmed changes: premium, tax and fees, gross. */
  due: Prisma.Decimal;
  received: Prisma.Decimal;
  open: Prisma.Decimal;
}

/** MODULE 19, PART 2, ITEM 8 — what the company is owed for one policy, by its own rows alone. */
export function companyMoney(
  policyTotal: MoneyInput,
  changes: CountedChange[],
  receipts: { amount: Prisma.Decimal; withdrawnAt: Date | null }[],
): CompanyMoney {
  const due = addMoney(policyTotal, changesTotal(changes));
  const received = sumMoney(
    receipts.filter((r) => r.withdrawnAt === null).map((r) => r.amount),
  );
  return { due, received, open: subtractMoney(due, received) };
}

export interface FigurePolicy {
  requestId: string;
  issuedAt: Date;
  deliveredAt: Date | null;
}

export interface FigureInput {
  /** Requests whose price the customer chose, with the moment he did. */
  chosen: { requestId: string; at: Date }[];
  /** Every version this company issued, returned ones included. */
  policies: FigurePolicy[];
  open: { officeName: string; amount: Prisma.Decimal }[];
}

export interface PolicyFigures {
  /** Chosen prices, and how many of them became a policy. */
  chosen: number;
  issued: number;
  quoteToPolicyPercent: number | null;
  /** Hours from the customer's choice to the first policy issued on it. */
  averageIssueHours: number | null;
  /** Versions issued, and how many the office received whole. */
  versions: number;
  delivered: number;
  deliveryPercent: number | null;
  openReceivables: { officeName: string; amount: string }[];
  openTotal: string;
}

const percent = (part: number, whole: number): number | null =>
  whole === 0 ? null : Math.round((part / whole) * 1000) / 10;

/**
 * ITEM 11 — the source's own four figures (`docs/forms/brokerage-gate-ins-brk-pr-001.md`): policies over
 * accepted prices, the mean time from the choice to the issue, delivered over issued, and what is still
 * open per broker. ⚠️ With nothing to divide by a figure is null and the screen says «لا يوجد بعد».
 */
export function policyFigures(input: FigureInput): PolicyFigures {
  const firstIssue = new Map<string, Date>();
  for (const p of input.policies) {
    const known = firstIssue.get(p.requestId);
    if (known === undefined || p.issuedAt < known) {
      firstIssue.set(p.requestId, p.issuedAt);
    }
  }
  const hours = input.chosen.flatMap((c) => {
    const at = firstIssue.get(c.requestId);
    return at === undefined
      ? []
      : [(at.getTime() - c.at.getTime()) / 3_600_000];
  });
  const delivered = input.policies.filter((p) => p.deliveredAt !== null).length;
  const perOffice = new Map<string, Prisma.Decimal[]>();
  for (const row of input.open) {
    perOffice.set(row.officeName, [
      ...(perOffice.get(row.officeName) ?? []),
      row.amount,
    ]);
  }
  const open = [...perOffice]
    .map(([officeName, amounts]) => ({ officeName, amount: sumMoney(amounts) }))
    .filter((row) => compareMoney(row.amount, '0') !== 0)
    .sort((a, b) => compareMoney(b.amount, a.amount));
  return {
    chosen: input.chosen.length,
    issued: hours.length,
    quoteToPolicyPercent: percent(hours.length, input.chosen.length),
    averageIssueHours:
      hours.length === 0
        ? null
        : Math.round((hours.reduce((a, b) => a + b, 0) / hours.length) * 10) /
          10,
    versions: input.policies.length,
    delivered,
    deliveryPercent: percent(delivered, input.policies.length),
    openReceivables: open.map((row) => ({
      officeName: row.officeName,
      amount: row.amount.toFixed(3),
    })),
    openTotal: sumMoney(open.map((row) => row.amount)).toFixed(3),
  };
}
