import type { Prisma } from '@ibms/db';
import { compareMoney, sumMoney } from '../../common/money.util';
import { latinDigits } from '../customer/import/import-template.config';

/**
 * MODULE 8 item 14 — THE BANK'S STATEMENT AGAINST THE OFFICE'S NUMBERED PAPERS, GROSS TO GROSS.
 *
 * A line and a paper are the same movement when they carry the same reference, go the same way and are
 * of the same amount to the fils. One line may be several papers (a customer who paid two instalments in
 * one transfer): their amounts together are the line's.
 *
 *  - the same reference and another amount is a DIFFERENCE, never a match;
 *  - a line no reference explains is a DIFFERENCE too, however like a paper its amount is: a person says
 *    which paper it is (`nearest` puts the likely ones first).
 *
 * Pure. ⛔ Nothing here closes anything or drops a fils.
 */
export interface BankLine {
  id: string;
  /** In above zero, out below it. */
  amount: Prisma.Decimal;
  reference: string | null;
  description: string | null;
  bookedOn: Date;
}

export interface NumberedPaper {
  id: string;
  voucherId: string;
  /** Where the bank shows it: a payment whose cheque came back is shown in, on another line. */
  book: 'RECEIPT' | 'PAYMENT';
  /** What the bank shows of it in dinars. */
  totalAmount: Prisma.Decimal;
  /** And in its own currency, where it was not dinars: an account of that currency shows this one. */
  currencyAmount?: Prisma.Decimal | null;
  reference: string | null;
  occurredOn: Date;
  insurerId: string | null;
}

export interface MatchingResult<P extends NumberedPaper = NumberedPaper> {
  matches: { lineId: string; papers: readonly P[] }[];
  differences: {
    kind: 'BANK_LINE_WITHOUT_PAPER' | 'BANK_LINE_AMOUNT_DIFFERS';
    lineId: string;
    /** The one paper of that reference, where there is one. */
    voucherId: string | null;
    theirAmount: Prisma.Decimal;
    ourAmount: Prisma.Decimal;
    insurerId: string | null;
  }[];
}

/** A reference shorter than this is looked for in its own column only, not inside the bank's words. */
const LONG_ENOUGH_FOR_THE_DESCRIPTION = 5;

export function foldReference(reference: string | null): string {
  return latinDigits(reference ?? '')
    .toUpperCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

export function signedAmount(paper: NumberedPaper): Prisma.Decimal {
  return paper.book === 'RECEIPT' ? paper.totalAmount : paper.totalAmount.neg();
}

/** The line is this paper, in dinars or in the currency it moved in. */
export function isOfAmount(
  paper: NumberedPaper,
  amount: Prisma.Decimal,
): boolean {
  return (
    compareMoney(signedAmount(paper), amount) === 0 ||
    (!!paper.currencyAmount &&
      compareMoney(
        signedAmount({ ...paper, totalAmount: paper.currencyAmount }),
        amount,
      ) === 0)
  );
}

export function matchStatement<P extends NumberedPaper>(
  lines: readonly BankLine[],
  papers: readonly P[],
): MatchingResult<P> {
  const result: MatchingResult<P> = { matches: [], differences: [] };
  const free = new Map(papers.map((p) => [p.id, p]));
  for (const line of lines) {
    const mine = foldReference(line.reference);
    const words = wordsOf(line.description);
    const named = [...free.values()].filter((paper) => {
      if ((paper.book === 'RECEIPT') !== line.amount.greaterThan(0)) {
        return false;
      }
      const theirs = foldReference(paper.reference);
      if (theirs === '') return false;
      return (
        theirs === mine ||
        (theirs.length >= LONG_ENOUGH_FOR_THE_DESCRIPTION && words.has(theirs))
      );
    });
    const same = paperOrAll(named, line.amount);
    if (same !== null) {
      result.matches.push({ lineId: line.id, papers: same });
      for (const p of same) free.delete(p.id);
      continue;
    }
    const insurers = new Set(named.map((p) => p.insurerId));
    result.differences.push({
      kind:
        named.length > 0
          ? 'BANK_LINE_AMOUNT_DIFFERS'
          : 'BANK_LINE_WITHOUT_PAPER',
      lineId: line.id,
      voucherId: named.length === 1 ? named[0].voucherId : null,
      theirAmount: line.amount,
      ourAmount: sumMoney(named.map(signedAmount)),
      insurerId: insurers.size === 1 ? [...insurers][0] : null,
    });
  }
  return result;
}

/** One paper of exactly that amount, or all of that reference together. */
function paperOrAll<P extends NumberedPaper>(
  named: readonly P[],
  amount: Prisma.Decimal,
): readonly P[] | null {
  if (named.length === 0) return null;
  const alone = named.filter((p) => isOfAmount(p, amount));
  // Two papers of the same reference and amount: which one is a person's to say.
  if (alone.length === 1) return alone;
  if (alone.length > 1) return null;
  return compareMoney(sumMoney(named.map(signedAmount)), amount) === 0
    ? named
    : null;
}

function wordsOf(description: string | null): ReadonlySet<string> {
  return new Set(
    (description ?? '')
      .split(/[\s,;:()/\\|]+/)
      .map(foldReference)
      .filter((word) => word !== ''),
  );
}

/** The papers a person is offered for a line, the likeliest first: the same amount, then the nearest day. */
export function nearest<P extends NumberedPaper>(
  line: BankLine,
  papers: readonly P[],
): P[] {
  const days = (p: NumberedPaper) =>
    Math.abs(p.occurredOn.getTime() - line.bookedOn.getTime());
  const sameAmount = (p: NumberedPaper) => isOfAmount(p, line.amount);
  return papers
    .filter((p) => (p.book === 'RECEIPT') === line.amount.greaterThan(0))
    .sort(
      (a, b) =>
        Number(sameAmount(b)) - Number(sameAmount(a)) || days(a) - days(b),
    );
}
