import type { Prisma } from '@ibms/db';
import {
  addMoney,
  compareMoney,
  quantizeMoney,
  subtractMoney,
  sumMoney,
} from '../../common/money.util';
import {
  grossOf,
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
  recordedAt: Date;
}
export interface ShareReceipt extends MoneyThatCame {
  id: string;
}
/** A settlement that holds lines of the policy, with EVERY line of it, whosever policy they are of. */
export interface ShareSettlement {
  id: string;
  /** A premium set against a commission came on the day the settlement was prepared. */
  preparedOn: Date;
  setOffAmount: Money;
  /** The day a person closed its difference with a reason. */
  closedOn: Date | null;
  receipts: readonly ShareReceipt[];
  lines: readonly ShareLine[];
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

/** A line that took some of a commission back. */
export interface Correction {
  on: Date;
  recordedAt: Date;
}

interface Came {
  net: Money;
  pieces: Omit<Received, 'commissionMovementId'>[];
}

/**
 * What came of each line of one settlement. ⛔ A line taken back is no money: it makes the line it corrects
 * smaller, where both are in the settlement, and otherwise it pays for another line only once the insurer has
 * settled the rest: with its first payment, or when nothing was left for it to pay.
 */
function cameOf(s: ShareSettlement): Map<string, Came> {
  const came = new Map<string, Came>();
  const asked = new Map<string, ShareLine>();
  const isLess = (l: SettledLine) => compareMoney(grossOf(l), '0') < 0;
  for (const line of s.lines) if (!isLess(line)) asked.set(line.id, line);
  const credits: ShareLine[] = [];
  for (const line of s.lines.filter(isLess)) {
    const of = line.originalId === null ? null : asked.get(line.originalId);
    const rest = {
      ...line,
      amount: addMoney(line.amount, of?.amount ?? zero()),
      taxAmount: addMoney(line.taxAmount, of?.taxAmount ?? zero()),
    };
    if (of) asked.delete(of.id);
    if (isLess(rest)) credits.push(rest);
    // Its own day and number stay: they say which line the money reaches first.
    else {
      asked.set(of!.id, {
        ...of!,
        amount: rest.amount,
        taxAmount: rest.taxAmount,
      });
    }
  }

  const credited = sumMoney(credits.map((l) => grossOf(l).neg()));
  const toPay = subtractMoney(
    subtractMoney(sumMoney([...asked.values()].map(grossOf)), credited),
    s.setOffAmount,
  );
  const settledOn =
    s.receipts.length > 0
      ? new Date(Math.min(...s.receipts.map((r) => r.receivedOn.getTime())))
      : isAbove(toPay, zero())
        ? s.closedOn
        : s.preparedOn;
  if (settledOn) {
    for (const line of credits) {
      came.set(line.id, { net: line.amount, pieces: [] });
    }
  }
  const money: (MoneyThatCame & { id: string | null })[] = [
    ...(settledOn
      ? [{ id: null, amount: credited, receivedOn: settledOn }]
      : []),
    ...s.receipts,
  ];
  const standing = standingOfLines([...asked.values()], {
    setOffAmount: s.setOffAmount,
    closed: s.closedOn !== null,
    receipts: money,
  });
  for (const line of asked.values()) {
    const { received, parts } = standing.get(line.id)!;
    let gross = zero();
    let net = zero();
    came.set(line.id, {
      net: netReceived(line, received),
      pieces: parts.map((part) => {
        gross = addMoney(gross, part.amount);
        const upTo = netReceived(line, gross);
        const amount = subtractMoney(upTo, net);
        net = upTo;
        return {
          amount,
          on: part.from?.receivedOn ?? s.preparedOn,
          settlementId: s.id,
          receiptId: part.from?.id ?? null,
        };
      }),
    });
  }
  return came;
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
}): { pieces: Received[]; corrections: Map<string | null, Correction[]> } {
  const pieces: Received[] = [];
  const corrections = new Map<string | null, Correction[]>();
  const came = new Map(facts.settlements.flatMap((s) => [...cameOf(s)]));
  const netOf = (lines: readonly ShareLine[]) =>
    sumMoney(lines.map((l) => came.get(l.id)?.net ?? zero()));
  const piecesOf = (lines: readonly ShareLine[]) =>
    lines.flatMap((l) => came.get(l.id)?.pieces ?? []);
  const dueOf = (lines: readonly ShareLine[]) =>
    sumMoney(lines.map((l) => l.amount));

  const keep = (
    key: string | null,
    of: readonly Came['pieces'][number][],
    due: Money,
    received: Money,
    back: readonly ShareLine[],
  ) => {
    let left = notBelowZero(smaller(due, received));
    for (const piece of [...of].sort(
      (a, b) => a.on.getTime() - b.on.getTime(),
    )) {
      const amount = smaller(piece.amount, left);
      if (!isAbove(amount, zero())) continue;
      left = subtractMoney(left, amount);
      pieces.push({ ...piece, amount, commissionMovementId: key });
    }
    // Only where it is the correction that leaves less, and not that less came.
    if (back.length > 0 && !isAbove(due, received)) {
      corrections.set(
        key,
        back.map((l) => ({ on: l.occurredOn, recordedAt: l.recordedAt })),
      );
    }
  };
  const isBack = (l: ShareLine) => compareMoney(l.amount, '0') < 0;

  // What takes back a commission paid before there was a ledger names no line, for there was none; what later
  // corrects that names it.
  const backFromBefore = facts.lines.filter(
    (l) => l.originalId === null && isBack(l),
  );
  const ofBefore = facts.lines.filter(
    (l) =>
      backFromBefore.includes(l) ||
      backFromBefore.some((b) => b.id === l.originalId),
  );
  let moreDueBack = zero();
  let moreCameBack = zero();
  if (facts.before) {
    const { amount, on } = facts.before;
    const due = addMoney(amount, dueOf(ofBefore));
    const received = addMoney(amount, netOf(ofBefore));
    keep(
      null,
      [
        { amount, on, settlementId: null, receiptId: null },
        ...piecesOf(ofBefore),
      ],
      due,
      received,
      backFromBefore,
    );
    // A policy cancelled whole takes back what was earned since as well, in the one line.
    moreDueBack = notBelowZero(due.neg());
    moreCameBack = notBelowZero(received.neg());
  }

  const roots = facts.lines
    .filter((l) => l.originalId === null && !isBack(l))
    .sort(
      (a, b) =>
        b.occurredOn.getTime() - a.occurredOn.getTime() || b.number - a.number,
    );
  const familyOf = (root: ShareLine) =>
    facts.lines.filter((l) => l.id === root.id || l.originalId === root.id);
  // Taken off another line of the policy before the insurer paid what it corrects: that much never came yet.
  for (const root of roots) {
    moreCameBack = addMoney(
      moreCameBack,
      notBelowZero(netOf(familyOf(root)).neg()),
    );
  }
  for (const root of roots) {
    const family = familyOf(root);
    const due = dueOf(family);
    const received = netOf(family);
    const lessDue = smaller(moreDueBack, notBelowZero(due));
    const lessCame = smaller(moreCameBack, notBelowZero(received));
    moreDueBack = subtractMoney(moreDueBack, lessDue);
    moreCameBack = subtractMoney(moreCameBack, lessCame);
    keep(
      root.id,
      piecesOf(family),
      subtractMoney(due, lessDue),
      subtractMoney(received, lessCame),
      [...family.filter(isBack), ...(isNothing(lessDue) ? [] : backFromBefore)],
    );
  }
  return { pieces, corrections };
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
  recordedAt: Date;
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
  corrections: ReadonlyMap<string | null, readonly Correction[]>;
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
            takenBackOn(
              input.corrections.get(key) ?? [],
              stored.filter((s) => s.commissionMovementId === key),
              today,
            ),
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

/** The day of the correction his ledger has not followed yet; with none, it is today's act that took it back. */
function takenBackOn(
  corrections: readonly Correction[],
  stored: readonly StoredShare[],
  today: Date,
): Date {
  const followed = Math.max(
    -Infinity,
    ...stored.map((s) => s.recordedAt.getTime()),
  );
  const days = corrections
    .filter((c) => c.recordedAt.getTime() > followed)
    .map((c) => c.on.getTime());
  return days.length > 0 ? new Date(Math.max(...days)) : today;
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

// ── the partner's share beside the whole commission, in the reports (owner decision 252/15) ─────────────

/** His part of what has not come yet, by the agreement a payment made today would fall under. */
export function shareOfWhatIsLeft(
  splits: readonly Split[],
  netLeft: Money,
  today: Date,
): Money {
  const split = splitOn(splits, today);
  return split
    ? quantizeMoney(notBelowZero(netLeft).mul(split.partnerPercent).div(100))
    : zero();
}

/** One row of the statement, with the commission of it that came and that is still to come, before tax. */
export interface SharedRow {
  id: string;
  /** The line it corrects upwards, or itself: what came of a family stands in the partner's ledger on the first. */
  rootId: string;
  netReceived: Money;
  netLeft: Money;
}

/**
 * The partner's share of each row: what stands in his own ledger for what came, and his part of the rest. ⛔ The rows
 * of a family come to its figure in the ledger to the fils: the first takes what rounding leaves.
 */
export function partnerShareOfRows(
  rows: readonly SharedRow[],
  shared: {
    splits: readonly Split[];
    owed: ReadonlyMap<string | null, Money>;
  },
  today: Date,
): Map<string, Money> {
  const out = new Map<string, Money>();
  for (const rootId of new Set(rows.map((r) => r.rootId))) {
    const family = rows.filter((r) => r.rootId === rootId);
    const owed = shared.owed.get(rootId) ?? zero();
    const came = sumMoney(family.map((r) => r.netReceived));
    const first = family.find((r) => r.id === rootId) ?? family[0];
    let rest = owed;
    for (const row of family) {
      if (row === first) continue;
      const part = isNothing(came)
        ? zero()
        : quantizeMoney(owed.mul(row.netReceived).div(came));
      rest = subtractMoney(rest, part);
      out.set(row.id, part);
    }
    out.set(first.id, rest);
    for (const row of family) {
      out.set(
        row.id,
        addMoney(
          out.get(row.id)!,
          shareOfWhatIsLeft(shared.splits, row.netLeft, today),
        ),
      );
    }
  }
  return out;
}
