import type {
  CommissionEarning,
  CommissionMovementKind,
  Prisma,
} from '@ibms/db';
import {
  addMoney,
  compareMoney,
  isZeroMoney,
  quantizeMoney,
  subtractMoney,
  sumMoney,
  toMoney,
  type MoneyInput,
} from '../../common/money.util';

/**
 * MODULE 9 — WHAT A POLICY'S COMMISSION LEDGER SHOULD SAY, from what was paid of its premium and what was
 * given back of it. Pure: no clock, no database.
 *
 * Every share is taken off the running total, so the parts of a commission come to it to the fils whatever
 * the instalments are.
 */
export interface AccrualInstalment {
  id: string;
  sequence: number;
  premiumAmount: MoneyInput;
  /** The day nothing more was owed on it, or null. */
  paidOn: Date | null;
  /** The premium really paid of it: all of it, or less where the debt was closed short. */
  premiumPaid: MoneyInput;
}

export interface AccrualReduction {
  endorsementId: string;
  /** The premium given back, above zero. */
  premium: MoneyInput;
  occurredOn: Date;
}

export interface AccrualFacts {
  /** The commission of the whole policy, after an approved override, and the tax of it. */
  commission: MoneyInput;
  tax: MoneyInput;
  premium: MoneyInput;
  earning: CommissionEarning;
  instalments: readonly AccrualInstalment[];
  /** In the order they were recorded. */
  reductions: readonly AccrualReduction[];
  /** MODULE 14 (decision 250) — what endorsements added, each on its own invoice. */
  increases?: readonly AccrualIncrease[];
  /** The insurer had paid the policy's own commission before there was a ledger. */
  paidBeforeLedger?: boolean;
}

/** A premium an endorsement added, billed on an invoice of its own with instalments of its own. */
export interface AccrualIncrease {
  commission: MoneyInput;
  tax: MoneyInput;
  premium: MoneyInput;
  instalments: readonly AccrualInstalment[];
  /** How many of the reductions were recorded before it. */
  after: number;
}

export interface LedgerLine {
  id: string;
  kind: CommissionMovementKind;
  amount: MoneyInput;
  taxAmount: MoneyInput;
  instalmentId: string | null;
  endorsementId: string | null;
  originalId: string | null;
  occurredOn: Date;
}

export interface LineToWrite {
  kind: CommissionMovementKind;
  amount: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  instalmentId: string | null;
  endorsementId: string | null;
  /** The earned line it corrects: one in the ledger, or one of these that is written first (`new:<n>`). */
  originalId: string | null;
  occurredOn: Date;
}

const ZERO = toMoney('0');
const max = (a: Prisma.Decimal, b: Prisma.Decimal) =>
  compareMoney(a, b) >= 0 ? a : b;
const later = (a: Date, b: Date) => (a.getTime() >= b.getTime() ? a : b);

/** `whole × part ÷ all`, to the fils. */
export function shareOf(
  whole: MoneyInput,
  part: MoneyInput,
  all: MoneyInput,
): Prisma.Decimal {
  if (isZeroMoney(all)) return ZERO;
  return quantizeMoney(toMoney(whole).mul(toMoney(part)).div(toMoney(all)));
}

/** The policy as it was issued, or one of its increases: a commission and the premium it is of. */
interface Whole {
  whole: MoneyInput;
  premium: MoneyInput;
}

/**
 * The commission of the premium each reduction gave back, in turn: its share of what the policy came to on
 * that day, with every increase that stood before it.
 */
export function commissionTaken(
  base: Whole,
  reductions: readonly { premium: MoneyInput }[],
  increases: readonly (Whole & { after: number })[] = [],
): Prisma.Decimal[] {
  let of = { whole: toMoney(base.whole), premium: toMoney(base.premium) };
  let left = quantizeMoney(base.premium);
  let kept = quantizeMoney(base.whole);
  return reductions.map((r, i) => {
    for (const more of increases.filter((x) => x.after === i)) {
      kept = addMoney(kept, more.whole);
      left = addMoney(left, more.premium);
      of = { whole: kept, premium: left };
    }
    left = max(ZERO, subtractMoney(left, r.premium));
    const now = shareOf(of.whole, left, of.premium);
    const taken = subtractMoney(kept, now);
    kept = now;
    return taken;
  });
}

/**
 * `total` split between the policy as it was issued and its increases. An approved override below what the
 * increases came to leaves the policy itself nothing, and each increase its share.
 */
export function splitOfIncreases(
  total: MoneyInput,
  increases: readonly MoneyInput[],
): { base: Prisma.Decimal; increases: Prisma.Decimal[] } {
  const sum = sumMoney([...increases]);
  if (compareMoney(total, sum) >= 0) {
    return {
      base: subtractMoney(total, sum),
      increases: increases.map((x) => quantizeMoney(x)),
    };
  }
  let before = ZERO;
  return {
    base: ZERO,
    increases: increases.map((x) => {
      const upTo = addMoney(before, x);
      const mine = subtractMoney(
        shareOf(total, upTo, sum),
        shareOf(total, before, sum),
      );
      before = upTo;
      return mine;
    }),
  };
}

/**
 * The commission two people approved, with the increases as they stand now. `approved` was their figure while the
 * increases came to `then`; what is added later is added to it, and what is taken away is taken away. Where their
 * figure was below the increases it was theirs by proportion (`splitOfIncreases`), so each takes its share with it.
 * ⛔ Counted from the approved figure every time: an increase taken away and billed again leads back to it.
 */
export function approvedWith(
  approved: MoneyInput,
  then: MoneyInput,
  now: MoneyInput,
): Prisma.Decimal {
  return compareMoney(approved, then) < 0 && compareMoney(now, then) < 0
    ? shareOf(approved, now, then)
    : addMoney(approved, subtractMoney(now, then));
}

/** What each instalment earns of `whole`, by its id: only the ones that were paid. */
function earnedOf(
  whole: MoneyInput,
  facts: Pick<AccrualFacts, 'earning' | 'premium' | 'instalments'>,
): Map<string, Prisma.Decimal> {
  const paid = facts.instalments.filter((n) => n.paidOn !== null);
  if (facts.earning === 'WHOLE_ON_FIRST_INSTALMENT') {
    const first = paid
      .filter((n) => compareMoney(n.premiumPaid, n.premiumAmount) >= 0)
      .sort(
        (a, b) =>
          a.paidOn!.getTime() - b.paidOn!.getTime() || a.sequence - b.sequence,
      )[0];
    if (first) return new Map([[first.id, quantizeMoney(whole)]]);
    // Nothing paid whole, and the rest closed as never to be collected: the share of what was really paid.
    return new Map(
      paid.map((n) => [n.id, shareOf(whole, n.premiumPaid, facts.premium)]),
    );
  }
  const out = new Map<string, Prisma.Decimal>();
  let before = ZERO;
  for (const n of [...facts.instalments].sort(
    (a, b) => a.sequence - b.sequence,
  )) {
    const upTo = addMoney(before, n.premiumAmount);
    if (n.paidOn !== null) {
      const share = subtractMoney(
        shareOf(whole, upTo, facts.premium),
        shareOf(whole, before, facts.premium),
      );
      out.set(
        n.id,
        compareMoney(n.premiumPaid, n.premiumAmount) >= 0
          ? share
          : shareOf(share, n.premiumPaid, n.premiumAmount),
      );
    }
    before = upTo;
  }
  return out;
}

type Part = 'commission' | 'tax';

/**
 * What each reduction takes back of what was earned by then: the part above the commission of the premium
 * really kept. ⛔ Not the whole of its share where that share was not earned yet — an instalment nobody paid
 * owes the office nothing, so there is nothing of it to take back.
 */
function takenBack(facts: AccrualFacts, part: Part): Prisma.Decimal[] {
  const increases = facts.increases ?? [];
  const groups = [
    {
      after: 0,
      whole: facts[part],
      earned: facts.paidBeforeLedger
        ? quantizeMoney(facts[part])
        : sumMoney([...earnedOf(facts[part], facts).values()]),
    },
    ...increases.map((x) => ({
      after: x.after,
      whole: x[part],
      earned: sumMoney([
        ...earnedOf(x[part], { ...x, earning: facts.earning }).values(),
      ]),
    })),
  ];
  let given = ZERO;
  let before = ZERO;
  return commissionTaken(
    { whole: facts[part], premium: facts.premium },
    facts.reductions,
    increases.map((x) => ({ ...x, whole: x[part] })),
  ).map((taken, i) => {
    const then = groups.filter((g) => g.after <= i);
    given = addMoney(given, taken);
    const kept = subtractMoney(sumMoney(then.map((g) => g.whole)), given);
    const above = subtractMoney(sumMoney(then.map((g) => g.earned)), kept);
    const share = max(ZERO, subtractMoney(above, before));
    before = addMoney(before, share);
    return share;
  });
}

interface Pair {
  amount: Prisma.Decimal;
  tax: Prisma.Decimal;
}
const totalOf = (
  lines: readonly { amount: MoneyInput; taxAmount: MoneyInput }[],
): Pair => ({
  amount: sumMoney(lines.map((l) => l.amount)),
  tax: sumMoney(lines.map((l) => l.taxAmount)),
});
const nothing = (p: Pair) => isZeroMoney(p.amount) && isZeroMoney(p.tax);

/**
 * The lines to add so that the ledger says what the facts say. ⛔ Only ever adds: a figure that changed gets
 * another line beside it. Run twice on the same facts, the second time it has nothing to add.
 */
export function linesToWrite(
  facts: AccrualFacts,
  ledger: readonly LedgerLine[],
  today: Date,
): LineToWrite[] {
  const out: LineToWrite[] = [];
  // The policy's own instalments, then those of each increase, in the order they were billed.
  const groups = [
    // Paid once, whole, before there was a ledger: no line of it is written now.
    ...(facts.paidBeforeLedger ? [] : [facts]),
    ...(facts.increases ?? []).map((x) => ({ ...x, earning: facts.earning })),
  ];
  const instalments = groups.flatMap((g) =>
    [...g.instalments].sort((a, b) => a.sequence - b.sequence),
  );
  const earnedIn = (part: Part) =>
    new Map(groups.flatMap((g) => [...earnedOf(g[part], g)]));
  const amounts = earnedIn('commission');
  const taxes = earnedIn('tax');
  /** Every earned line, those of the ledger and those written now, with what is left of it. */
  const originals: { id: string; occurredOn: Date; left: Pair }[] = [];

  for (const n of instalments) {
    const should: Pair = {
      amount: amounts.get(n.id) ?? ZERO,
      tax: taxes.get(n.id) ?? ZERO,
    };
    const earned = ledger.find(
      (l) => l.kind === 'EARNED' && l.instalmentId === n.id,
    );
    if (!earned) {
      if (nothing(should)) continue;
      originals.push({
        id: `new:${out.length}`,
        occurredOn: n.paidOn ?? today,
        left: should,
      });
      out.push({
        kind: 'EARNED',
        amount: should.amount,
        taxAmount: should.tax,
        instalmentId: n.id,
        endorsementId: null,
        originalId: null,
        occurredOn: n.paidOn ?? today,
      });
      continue;
    }
    const corrections = ledger.filter((l) => l.originalId === earned.id);
    const is = totalOf([
      earned,
      ...corrections.filter((l) => l.endorsementId === null),
    ]);
    const delta: Pair = {
      amount: subtractMoney(should.amount, is.amount),
      tax: subtractMoney(should.tax, is.tax),
    };
    if (!nothing(delta)) {
      out.push({
        kind: 'ADJUSTED',
        amount: delta.amount,
        taxAmount: delta.tax,
        instalmentId: n.id,
        endorsementId: null,
        originalId: earned.id,
        occurredOn: today,
      });
    }
    const standing = totalOf([earned, ...corrections]);
    originals.push({
      id: earned.id,
      occurredOn: earned.occurredOn,
      left: {
        amount: addMoney(standing.amount, delta.amount),
        tax: addMoney(standing.tax, delta.tax),
      },
    });
  }

  // An instalment that is no longer the policy's (its invoice was cancelled and raised again) earned nothing.
  const present = new Set(instalments.map((n) => n.id));
  for (const gone of ledger) {
    if (
      gone.kind !== 'EARNED' ||
      gone.instalmentId === null ||
      present.has(gone.instalmentId)
    ) {
      continue;
    }
    const is = totalOf([
      gone,
      ...ledger.filter(
        (l) => l.originalId === gone.id && l.endorsementId === null,
      ),
    ]);
    if (nothing(is)) continue;
    out.push({
      kind: 'ADJUSTED',
      amount: subtractMoney(ZERO, is.amount),
      taxAmount: subtractMoney(ZERO, is.tax),
      instalmentId: gone.instalmentId,
      endorsementId: null,
      originalId: gone.id,
      occurredOn: today,
    });
  }

  const back = takenBack(facts, 'commission');
  const taxBack = takenBack(facts, 'tax');
  facts.reductions.forEach((r, i) => {
    const mine = ledger.filter((l) => l.endorsementId === r.endorsementId);
    const is = totalOf(mine);
    const delta: Pair = {
      amount: subtractMoney(subtractMoney(ZERO, back[i]), is.amount),
      tax: subtractMoney(subtractMoney(ZERO, taxBack[i]), is.tax),
    };
    if (nothing(delta)) return;
    const less =
      compareMoney(delta.amount, ZERO) > 0 || compareMoney(delta.tax, ZERO) > 0;
    if (facts.paidBeforeLedger && !less) {
      // What the insurer had paid before there was a ledger has no line in it to name.
      out.push({
        kind: 'REVERSED',
        amount: delta.amount,
        taxAmount: delta.tax,
        instalmentId: null,
        endorsementId: r.endorsementId,
        originalId: null,
        occurredOn: r.occurredOn,
      });
      return;
    }
    if (less && facts.paidBeforeLedger && mine.length > 0) {
      // Its own line names no other, and cannot be named back below zero by one that does not exist: it is
      // corrected by naming it.
      out.push({
        kind: 'ADJUSTED',
        amount: delta.amount,
        taxAmount: delta.tax,
        instalmentId: null,
        endorsementId: r.endorsementId,
        originalId: mine[0].originalId ?? mine[0].id,
        occurredOn: today,
      });
      return;
    }
    if (originals.length === 0) return;
    if (less) {
      // Less is taken back than before: an override changed what the policy earned.
      out.push({
        kind: 'ADJUSTED',
        amount: delta.amount,
        taxAmount: delta.tax,
        instalmentId: null,
        endorsementId: r.endorsementId,
        originalId:
          mine.at(-1)?.originalId ?? originals[originals.length - 1].id,
        occurredOn: today,
      });
      return;
    }
    out.push(...takenFromTheLatest(r, delta, originals));
  });
  return out;
}

/** What was given back, off the earned lines from the latest one back, each named by its own reversal. */
function takenFromTheLatest(
  r: AccrualReduction,
  delta: Pair,
  originals: { id: string; occurredOn: Date; left: Pair }[],
): LineToWrite[] {
  const wanted = delta.amount.abs();
  const pieces: { from: (typeof originals)[number]; amount: Prisma.Decimal }[] =
    [];
  let left = wanted;
  for (const from of [...originals].reverse()) {
    if (compareMoney(left, ZERO) <= 0) break;
    const amount =
      compareMoney(from.left.amount, left) < 0 ? from.left.amount : left;
    if (compareMoney(amount, ZERO) <= 0) continue;
    pieces.push({ from, amount });
    left = subtractMoney(left, amount);
  }
  if (pieces.length === 0) {
    pieces.push({ from: originals[originals.length - 1], amount: ZERO });
  }
  const tax = delta.tax.abs();
  let taxLeft = tax;
  return pieces.map(({ from, amount }, i) => {
    const part =
      i === pieces.length - 1 ? taxLeft : shareOf(tax, amount, wanted);
    taxLeft = subtractMoney(taxLeft, part);
    from.left = {
      amount: subtractMoney(from.left.amount, amount),
      tax: subtractMoney(from.left.tax, part),
    };
    return {
      kind: 'REVERSED',
      amount: subtractMoney(ZERO, amount),
      taxAmount: subtractMoney(ZERO, part),
      instalmentId: null,
      endorsementId: r.endorsementId,
      originalId: from.id,
      occurredOn: later(r.occurredOn, from.occurredOn),
    };
  });
}
