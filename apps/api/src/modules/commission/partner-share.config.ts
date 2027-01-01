import type { Prisma } from '@ibms/db';
import {
  addMoney,
  compareMoney,
  quantizeMoney,
  subtractMoney,
  sumMoney,
} from '../../common/money.util';
import {
  netReceived,
  standingOfLines,
  type MoneyThatCame,
  type SettledLine,
} from './commission-settlement.config';

/**
 * MODULE 13 part 2 — the partner's share of a commission. Pure, and after the commission: it reads what the
 * commission's ledger says was RECEIVED and splits that. ⛔ It changes no figure of the commission itself.
 *
 * «Received» is before tax: the tax of a commission is no income of either broker.
 */
type Money = Prisma.Decimal;
const zero = () => sumMoney([]);
const isAbove = (a: Money, b: Money) => compareMoney(a, b) > 0;
const isNothing = (a: Money) => compareMoney(a, '0') === 0;
const smaller = (a: Money, b: Money) => (isAbove(a, b) ? b : a);
const notBelowZero = (a: Money) => (compareMoney(a, '0') < 0 ? zero() : a);

export interface Split {
  id: string;
  partnerId: string;
  /** Of a hundred. The office keeps the rest. */
  partnerPercent: Money;
  /** Null: the whole commission of the policy. Otherwise what is received from that day on. */
  governsFrom: Date | null;
}

/** The split a day of receipt is under, or null before the first of them. */
export function splitOn(splits: readonly Split[], day: Date): Split | null {
  return (
    [...splits]
      .sort(
        (a, b) =>
          (b.governsFrom?.getTime() ?? -Infinity) -
          (a.governsFrom?.getTime() ?? -Infinity),
      )
      .find((s) => s.governsFrom === null || s.governsFrom <= day) ?? null
  );
}

export interface ShareLine extends SettledLine {
  originalId: string | null;
}
export interface ShareReceipt extends MoneyThatCame {
  id: string;
}
/** A settlement that holds lines of the policy, with EVERY line of it. */
export interface ShareSettlement {
  id: string;
  /** What was set against a commission came on the day the settlement was prepared. */
  preparedOn: Date;
  setOffAmount: Money;
  closed: boolean;
  receipts: readonly ShareReceipt[];
  lines: readonly SettledLine[];
}

/** Some of a commission that came: of which line, on which day, by which payment. */
export interface Received {
  /** A line of the ledger that corrects no other, or null: paid before there was a ledger. */
  commissionMovementId: string | null;
  amount: Money;
  on: Date;
  settlementId: string | null;
  receiptId: string | null;
}

/**
 * What was received of each commission and stands: the pieces as they came, the oldest first, cut where a later
 * line took some of it back. What is taken back leaves from the latest piece.
 */
export function receivedThatStands(facts: {
  lines: readonly ShareLine[];
  settlements: readonly ShareSettlement[];
  /** Paid before there was a ledger, where it was. */
  before: { amount: Money; on: Date } | null;
}): { pieces: Received[]; correctedOn: Map<string | null, Date> } {
  const byId = new Map(facts.lines.map((l) => [l.id, l]));
  const pieces: Received[] = [];
  const correctedOn = new Map<string | null, Date>();

  const came = new Map<string, { net: Money; pieces: Received[] }>();
  for (const s of facts.settlements) {
    for (const [id, standing] of standingOfLines(s.lines, s)) {
      const line = byId.get(id);
      if (!line) continue;
      let gross = zero();
      let net = zero();
      came.set(id, {
        net: netReceived(line, standing.received),
        pieces: standing.parts.map((part) => {
          gross = addMoney(gross, part.amount);
          const upTo = netReceived(line, gross);
          const amount = subtractMoney(upTo, net);
          net = upTo;
          return {
            commissionMovementId: line.originalId ?? line.id,
            amount,
            on: part.from?.receivedOn ?? s.preparedOn,
            settlementId: s.id,
            receiptId: part.from?.id ?? null,
          };
        }),
      });
    }
  }

  const keep = (key: string | null, of: readonly Received[], most: Money) => {
    let left = notBelowZero(most);
    for (const piece of [...of].sort(
      (a, b) => a.on.getTime() - b.on.getTime(),
    )) {
      const amount = smaller(piece.amount, left);
      if (!isAbove(amount, zero())) continue;
      left = subtractMoney(left, amount);
      pieces.push({ ...piece, amount });
    }
    const back = facts.lines
      .filter((l) => compareMoney(l.amount, '0') < 0 && l.originalId === key)
      .map((l) => l.occurredOn.getTime());
    if (back.length > 0) correctedOn.set(key, new Date(Math.max(...back)));
  };

  const roots = facts.lines.filter(
    (l) => l.originalId === null && compareMoney(l.amount, '0') >= 0,
  );
  for (const root of roots) {
    const family = facts.lines.filter(
      (l) => l.id === root.id || l.originalId === root.id,
    );
    const due = sumMoney(family.map((l) => l.amount));
    const received = sumMoney(family.map((l) => came.get(l.id)?.net ?? zero()));
    keep(
      root.id,
      family.flatMap((l) => came.get(l.id)?.pieces ?? []),
      smaller(due, received),
    );
  }

  // What it takes back names no line of the ledger, for what it takes back was never one.
  const backFromBefore = facts.lines.filter(
    (l) => l.originalId === null && compareMoney(l.amount, '0') < 0,
  );
  if (facts.before) {
    const { amount, on } = facts.before;
    keep(
      null,
      [
        {
          commissionMovementId: null,
          amount,
          on,
          settlementId: null,
          receiptId: null,
        },
      ],
      addMoney(amount, sumMoney(backFromBefore.map((l) => l.amount))),
    );
  }
  return { pieces, correctedOn };
}

/** A line of what the partner is owed, as it is stored. */
export interface StoredShare {
  id: string;
  kind: 'DUE' | 'REVERSED';
  splitId: string;
  commissionMovementId: string | null;
  settlementId: string | null;
  commissionReceiptId: string | null;
  originalId: string | null;
  commissionAmount: Money;
  partnerAmount: Money;
  occurredOn: Date;
}
export interface ShareToWrite {
  kind: 'DUE' | 'REVERSED';
  split: Split;
  commissionMovementId: string | null;
  settlementId: string | null;
  commissionReceiptId: string | null;
  originalId: string | null;
  commissionAmount: Money;
  partnerAmount: Money;
  officeAmount: Money;
  occurredOn: Date;
}

/**
 * What the partners' ledger lacks: a line for each piece received and not shared yet, and one below zero for
 * what was shared and does not stand any more. Asked twice, it answers nothing the second time.
 */
export function sharesToWrite(input: {
  splits: readonly Split[];
  pieces: readonly Received[];
  correctedOn: ReadonlyMap<string | null, Date>;
  stored: readonly StoredShare[];
  today: Date;
}): ShareToWrite[] {
  const { splits, stored, today } = input;
  const under = input.pieces.flatMap((piece) => {
    const split = splitOn(splits, piece.on);
    return split ? [{ piece, split }] : [];
  });
  const keys = [
    ...new Set([
      ...stored.map((s) => s.commissionMovementId),
      ...under.map((u) => u.piece.commissionMovementId),
    ]),
  ];
  const back: ShareToWrite[] = [];
  const more: ShareToWrite[] = [];

  for (const split of splits) {
    for (const key of keys) {
      const should = under.filter(
        (u) => u.split.id === split.id && u.piece.commissionMovementId === key,
      );
      const is = stored.filter(
        (s) => s.splitId === split.id && s.commissionMovementId === key,
      );
      const wanted = sumMoney(should.map((u) => u.piece.amount));
      const have = sumMoney(is.map((s) => s.commissionAmount));
      if (isAbove(have, wanted)) {
        back.push(
          ...takenBack(
            split,
            is,
            subtractMoney(have, wanted),
            input.correctedOn.get(key) ?? today,
          ),
        );
      }
      let skip = have;
      const lastBack = Math.max(
        -Infinity,
        ...is
          .filter((s) => s.kind === 'REVERSED')
          .map((s) => s.occurredOn.getTime()),
      );
      for (const { piece } of should) {
        const shared = smaller(skip, piece.amount);
        skip = subtractMoney(skip, shared);
        const amount = subtractMoney(piece.amount, shared);
        if (!isAbove(amount, zero())) continue;
        more.push({
          kind: 'DUE',
          split,
          commissionMovementId: piece.commissionMovementId,
          settlementId: piece.settlementId,
          commissionReceiptId: piece.receiptId,
          originalId: null,
          commissionAmount: amount,
          partnerAmount: zero(),
          officeAmount: zero(),
          // What was taken back and stands again stands again after it was taken back.
          occurredOn: new Date(Math.max(piece.on.getTime(), lastBack)),
        });
      }
    }
  }

  // His part is of the running total of the split, so that parts of a sum come to the part of the sum.
  more.sort((a, b) => a.occurredOn.getTime() - b.occurredOn.getTime());
  for (const split of splits) {
    const of = [...stored, ...back].filter(
      (s) => ('split' in s ? s.split.id : s.splitId) === split.id,
    );
    let commission = sumMoney(of.map((s) => s.commissionAmount));
    let partner = sumMoney(of.map((s) => s.partnerAmount));
    for (const line of more.filter((m) => m.split.id === split.id)) {
      commission = addMoney(commission, line.commissionAmount);
      const upTo = quantizeMoney(commission.mul(split.partnerPercent).div(100));
      line.partnerAmount = smaller(
        notBelowZero(subtractMoney(upTo, partner)),
        line.commissionAmount,
      );
      line.officeAmount = subtractMoney(
        line.commissionAmount,
        line.partnerAmount,
      );
      partner = addMoney(partner, line.partnerAmount);
    }
  }
  return [...back, ...more];
}

/** From the latest line back, each by a line of its own that names it: both parts go back in its proportion. */
function takenBack(
  split: Split,
  lines: readonly StoredShare[],
  wanted: Money,
  on: Date,
): ShareToWrite[] {
  const out: ShareToWrite[] = [];
  let left = wanted;
  const due = lines
    .filter((l) => l.kind === 'DUE')
    .sort((a, b) => b.occurredOn.getTime() - a.occurredOn.getTime());
  for (const line of due) {
    if (!isAbove(left, zero())) break;
    const gone = lines.filter((l) => l.originalId === line.id);
    const commission = sumMoney([line, ...gone].map((l) => l.commissionAmount));
    const partner = sumMoney([line, ...gone].map((l) => l.partnerAmount));
    const amount = smaller(commission, left);
    if (!isAbove(amount, zero())) continue;
    const his = isNothing(subtractMoney(amount, commission))
      ? partner
      : quantizeMoney(partner.mul(amount).div(commission));
    left = subtractMoney(left, amount);
    out.push({
      kind: 'REVERSED',
      split,
      commissionMovementId: line.commissionMovementId,
      settlementId: line.settlementId,
      commissionReceiptId: line.commissionReceiptId,
      originalId: line.id,
      commissionAmount: amount.neg(),
      partnerAmount: his.neg(),
      officeAmount: subtractMoney(amount, his).neg(),
      occurredOn: on > line.occurredOn ? on : line.occurredOn,
    });
  }
  return out;
}
