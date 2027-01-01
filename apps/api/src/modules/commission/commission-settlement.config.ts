import type { Prisma } from '@ibms/db';
import {
  addMoney,
  compareMoney,
  formatMoney,
  quantizeMoney,
  subtractMoney,
  sumMoney,
  type MoneyInput,
} from '../../common/money.util';
import { daysBetween } from '../regulatory-returns/regulatory-returns.config';

/**
 * MODULE 9 items 5, 7 and 14 — the arithmetic of a settlement, of the statement and of the settlement's own
 * tax invoice. Pure: everything is computed from the movements, and nothing here is stored.
 */

type Money = Prisma.Decimal;
const zero = () => sumMoney([]);
const isAbove = (a: MoneyInput, b: MoneyInput) => compareMoney(a, b) > 0;
const isBelow = (a: MoneyInput, b: MoneyInput) => compareMoney(a, b) < 0;
const smaller = (a: Money, b: Money) => (isAbove(a, b) ? b : a);

/** A line of the ledger as a settlement holds it. */
export interface SettledLine {
  id: string;
  amount: Money;
  taxAmount: Money;
  occurredOn: Date;
  number: number;
}
export interface MoneyThatCame {
  amount: Money;
  receivedOn: Date;
}
export interface SettlementMoney<R extends MoneyThatCame = MoneyThatCame> {
  setOffAmount: Money;
  closed: boolean;
  receipts: readonly R[];
}
export interface LineStanding {
  /** Of its commission and tax together. */
  received: Money;
  /** Given up when a person closed the settlement's difference with a reason. */
  closed: Money;
  /** The day the last of it came, once it all has. */
  completedOn: Date | null;
}
/** The same, with each piece it came in: of which payment, or null for what was set against it. */
export interface LineInParts<R extends MoneyThatCame> extends LineStanding {
  parts: { amount: Money; from: R | null }[];
}

export const grossOf = (l: { amount: Money; taxAmount: Money }): Money =>
  addMoney(l.amount, l.taxAmount);

/**
 * What came of each line of one settlement: the oldest first. What was taken back in the same settlement and
 * the premiums set against it count before the money, because the insurer pays only what is left.
 */
export function standingOfLines<R extends MoneyThatCame>(
  lines: readonly SettledLine[],
  money: SettlementMoney<R>,
): Map<string, LineInParts<R>> {
  const out = new Map<string, LineInParts<R>>();
  const owed = [...lines].sort(
    (a, b) =>
      a.occurredOn.getTime() - b.occurredOn.getTime() || a.number - b.number,
  );
  const credits = sumMoney(
    owed.filter((l) => isBelow(grossOf(l), '0')).map((l) => grossOf(l).neg()),
  );
  const pots: { left: Money; from: R | null }[] = [
    { left: addMoney(credits, money.setOffAmount), from: null },
    ...[...money.receipts]
      .sort((a, b) => a.receivedOn.getTime() - b.receivedOn.getTime())
      .map((r) => ({ left: r.amount, from: r })),
  ];
  for (const line of owed) {
    const gross = grossOf(line);
    if (!isAbove(gross, '0')) {
      out.set(line.id, {
        received: gross,
        closed: zero(),
        completedOn: null,
        parts: [],
      });
      continue;
    }
    let missing = gross;
    const parts: { amount: Money; from: R | null }[] = [];
    for (const pot of pots) {
      if (!isAbove(missing, '0')) break;
      const taken = smaller(pot.left, missing);
      if (!isAbove(taken, '0')) continue;
      pot.left = subtractMoney(pot.left, taken);
      missing = subtractMoney(missing, taken);
      parts.push({ amount: taken, from: pot.from });
    }
    const complete = !isAbove(missing, '0');
    out.set(line.id, {
      received: subtractMoney(gross, missing),
      closed: money.closed && !complete ? missing : zero(),
      completedOn: complete ? (parts.at(-1)?.from?.receivedOn ?? null) : null,
      parts,
    });
  }
  return out;
}

/** The commission alone in what came of a line, without its tax. */
export function netReceived(line: SettledLine, received: Money): Money {
  const gross = grossOf(line);
  if (compareMoney(gross, '0') === 0) return zero();
  if (compareMoney(received, gross) === 0) return line.amount;
  return quantizeMoney(line.amount.mul(received).div(gross));
}

export type SettlementState =
  | 'WAITING'
  | 'SHORT'
  | 'PAID'
  | 'OVER'
  | 'CLOSED'
  /** Taken back before anything was paid of it: it asks for nothing, and keeps its number. */
  | 'WITHDRAWN';

export interface SettlementStanding {
  expected: Money;
  received: Money;
  /** Received less expected: below zero is still missing, above it came more than was asked for. */
  difference: Money;
  state: SettlementState;
}

export function settlementStanding(s: {
  netAmount: Money;
  taxAmount: Money;
  setOffAmount: Money;
  closedAt: Date | null;
  withdrawnAt: Date | null;
  receipts: readonly { amount: Money }[];
}): SettlementStanding {
  const expected = subtractMoney(
    addMoney(s.netAmount, s.taxAmount),
    s.setOffAmount,
  );
  const received = sumMoney(s.receipts.map((r) => r.amount));
  const difference = subtractMoney(received, expected);
  const state: SettlementState = s.withdrawnAt
    ? 'WITHDRAWN'
    : s.closedAt
      ? 'CLOSED'
      : compareMoney(difference, '0') === 0
        ? 'PAID'
        : isAbove(difference, '0')
          ? 'OVER'
          : compareMoney(received, '0') === 0
            ? 'WAITING'
            : 'SHORT';
  return { expected, received, difference, state };
}

// ── the statement ───────────────────────────────────────────────────────────────────────────────────

export type StatementState =
  /** Its day has not come. */
  | 'DUE'
  | 'LATE'
  | 'RECEIVED'
  /** It came, and part of it was given back since: the office owes that to the insurer. */
  | 'TO_RETURN'
  /** Given back whole before it was paid. */
  | 'REVERSED'
  /** The rest was given up when a person closed the settlement's difference. */
  | 'CLOSED'
  /** No figure in the register and no agreed period: nobody can say when it was due. */
  | 'NO_DATE';

export interface StatementLineInput extends SettledLine {
  originalId: string | null;
  standing: LineStanding | null;
  dueOn: Date | null;
}
export interface StatementRow {
  id: string;
  /** The commission and its tax, after what corrected it. */
  net: Money;
  tax: Money;
  due: Money;
  corrected: Money;
  received: Money;
  closed: Money;
  left: Money;
  dueOn: Date | null;
  state: StatementState;
  /** Days past its day: still running while something is left, or as it was when the money came. */
  daysLate: number;
  receivedOn: Date | null;
}

/**
 * One row for each line that was earned, with what corrected it taken into it, so that every fils of the
 * ledger stands in exactly one row and the rows come to the ledger.
 */
export function statementRows(
  lines: readonly StatementLineInput[],
  asOf: Date,
): StatementRow[] {
  const taken = new Map<string, StatementLineInput[]>();
  const own: StatementLineInput[] = [];
  const ids = new Set(lines.map((l) => l.id));
  for (const l of lines) {
    // A reversal, or a correction downwards, belongs to its original; more commission is owed by itself.
    if (l.originalId && ids.has(l.originalId) && isBelow(grossOf(l), '0')) {
      taken.set(l.originalId, [...(taken.get(l.originalId) ?? []), l]);
    } else {
      own.push(l);
    }
  }
  return own.map((l) => {
    const all = [l, ...(taken.get(l.id) ?? [])];
    const net = sumMoney(all.map((x) => x.amount));
    const tax = sumMoney(all.map((x) => x.taxAmount));
    const due = addMoney(net, tax);
    const received = sumMoney(all.map((x) => x.standing?.received ?? zero()));
    const closed = sumMoney(all.map((x) => x.standing?.closed ?? zero()));
    const left = subtractMoney(subtractMoney(due, received), closed);
    const receivedOn = l.standing?.completedOn ?? null;
    const past = (day: Date) =>
      l.dueOn === null ? 0 : Math.max(0, daysBetween(l.dueOn, day));
    const open = isAbove(left, '0');
    const state: StatementState = open
      ? l.dueOn === null
        ? 'NO_DATE'
        : past(asOf) > 0
          ? 'LATE'
          : 'DUE'
      : isBelow(left, '0')
        ? 'TO_RETURN'
        : isAbove(closed, '0')
          ? 'CLOSED'
          : compareMoney(due, '0') === 0
            ? 'REVERSED'
            : 'RECEIVED';
    return {
      id: l.id,
      net,
      tax,
      due,
      corrected: subtractMoney(due, grossOf(l)),
      received,
      closed,
      left,
      dueOn: l.dueOn,
      state,
      daysLate: open ? past(asOf) : receivedOn ? past(receivedOn) : 0,
      receivedOn: open ? null : receivedOn,
    };
  });
}

export interface StatementTotals {
  due: string;
  received: string;
  closed: string;
  left: string;
  late: string;
  lateCount: number;
  mostDaysLate: number;
  toReturn: string;
  withoutADate: number;
}

export function statementTotals(
  rows: readonly StatementRow[],
): StatementTotals {
  const of = (pick: (r: StatementRow) => Money, only = rows) =>
    formatMoney(sumMoney(only.map(pick)));
  const late = rows.filter((r) => r.state === 'LATE');
  return {
    due: of((r) => r.due),
    received: of((r) => r.received),
    closed: of((r) => r.closed),
    left: of(
      (r) => r.left,
      rows.filter((r) => isAbove(r.left, '0')),
    ),
    late: of((r) => r.left, late),
    lateCount: late.length,
    mostDaysLate: Math.max(0, ...late.map((r) => r.daysLate)),
    toReturn: of(
      (r) => r.left.neg(),
      rows.filter((r) => isBelow(r.left, '0')),
    ),
    withoutADate: rows.filter((r) => r.state === 'NO_DATE').length,
  };
}

// ── the settlement's own tax invoice (owner decision 244/6) ─────────────────────────────────────────

export interface TaxLine {
  id: string;
  amount: Money;
  taxAmount: Money;
  /** The settlement its original stands in, for a correction; null where it corrects nothing or that one waits. */
  originalSettlementId: string | null;
  originalId: string | null;
}
export interface TaxFigures {
  net: Money;
  tax: Money;
  total: Money;
}
const figures = (lines: readonly TaxLine[], sign: 1 | -1): TaxFigures => {
  const net = sumMoney(lines.map((l) => l.amount)).mul(sign);
  const tax = sumMoney(lines.map((l) => l.taxAmount)).mul(sign);
  return { net, tax, total: addMoney(net, tax) };
};

/**
 * What the invoice of a settlement says: its lines, less what corrects a line of the SAME settlement. What
 * corrects an earlier settlement's line is not on it: that one's invoice was issued, and a credit note is.
 */
export function taxInvoiceOf(
  settlementId: string,
  lines: readonly TaxLine[],
): TaxFigures {
  return figures(
    lines.filter(
      (l) =>
        !isBelow(grossOf(l), '0') || l.originalSettlementId === settlementId,
    ),
    1,
  );
}

/** What was taken back of a settlement's lines outside it, less the credit notes recorded for it. */
export function creditNoteOwed(
  settlementId: string,
  correctionsOfItsLines: readonly (TaxLine & { settlementId: string | null })[],
  recorded: readonly { netAmount: Money; taxAmount: Money }[],
): TaxFigures | null {
  const all = figures(
    correctionsOfItsLines.filter(
      (l) => isBelow(grossOf(l), '0') && l.settlementId !== settlementId,
    ),
    -1,
  );
  const net = subtractMoney(
    all.net,
    sumMoney(recorded.map((r) => r.netAmount)),
  );
  const tax = subtractMoney(
    all.tax,
    sumMoney(recorded.map((r) => r.taxAmount)),
  );
  const total = addMoney(net, tax);
  return isAbove(total, '0') ? { net, tax, total } : null;
}
