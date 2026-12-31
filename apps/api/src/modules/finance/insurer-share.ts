import { Prisma } from '@ibms/db';
import {
  addMoney,
  compareMoney,
  quantizeMoney,
  subtractMoney,
  sumMoney,
  type MoneyInput,
} from '../../common/money.util';

/**
 * 🔴 MODULE 8 — WHAT OF AN INSTALMENT IS THE INSURER'S (owner decision 241, point 1).
 *
 * «الضريبة والرسوم كلها لشركة التأمين، وتُورَّد لها مع القسط.» So what is remitted is the premium,
 * the tax and the fees of the instalment, to the fils — and never less the commission
 * (owner decision 225, «قرارات ٩ تشرين الأول» رقم ١).
 *
 * ⚠️ THE OWNER APPROVED THIS ON THE UNDERSTANDING THAT IT MAY CHANGE («لو في المستقبل تغير رح نغيره»).
 * So the rule is written HERE and nowhere else:
 *
 *  - every invoice carries the name of the rule it was raised under (`Invoice.insurerShareRule`),
 *    which the database refuses to change afterwards;
 *  - every reader — the remittance, the insurer accounts, the bank matching, the reports, the
 *    statement — calls `insurerShareOf` with that name;
 *  - a later rule is a new name and a new branch below, and the invoices already raised keep theirs.
 *
 * ⛔ Nothing here reads the commission. The commission is computed on the premium alone
 * (`commissionBaseOf`), never on the tax or the fees, and its calculation is module 9's.
 */
export const INSURER_SHARE_RULES = ['PREMIUM_TAX_FEES'] as const;
export type InsurerShareRule = (typeof INSURER_SHARE_RULES)[number];

/** The rule a new invoice is raised under. */
export const CURRENT_INSURER_SHARE_RULE: InsurerShareRule = 'PREMIUM_TAX_FEES';

/** The three amounts of an instalment or an invoice. */
export interface ThreeAmounts {
  premiumAmount: MoneyInput;
  taxAmount: MoneyInput;
  feesAmount: MoneyInput;
}

/** A share of the three, with its total. */
export interface ShareByPart {
  premium: Prisma.Decimal;
  tax: Prisma.Decimal;
  fees: Prisma.Decimal;
  total: Prisma.Decimal;
}

function share(
  premium: MoneyInput,
  tax: MoneyInput,
  fees: MoneyInput,
): ShareByPart {
  const p = quantizeMoney(premium);
  const t = quantizeMoney(tax);
  const f = quantizeMoney(fees);
  return { premium: p, tax: t, fees: f, total: sumMoney([p, t, f]) };
}

/**
 * What the insurer is owed of these three amounts, under the rule the invoice was raised with.
 *
 * An unknown rule is a programming fault and stops the act: guessing one would send somebody's
 * money to the wrong side.
 */
export function insurerShareOf(rule: string, of: ThreeAmounts): ShareByPart {
  switch (rule as InsurerShareRule) {
    case 'PREMIUM_TAX_FEES':
      return share(of.premiumAmount, of.taxAmount, of.feesAmount);
    default:
      throw new Error(`Unknown insurer-share rule: ${rule}`);
  }
}

/** What has gone to the insurer so far, of each of the three. */
export interface RemittedSoFar {
  remittedPremium: MoneyInput;
  remittedTax: MoneyInput;
  remittedFees: MoneyInput;
}

export function remittedOf(of: RemittedSoFar): ShareByPart {
  return share(of.remittedPremium, of.remittedTax, of.remittedFees);
}

/** What is still to go to the insurer: its share, less what has gone, part by part. */
export function insurerShareLeft(
  rule: string,
  of: ThreeAmounts & RemittedSoFar,
): ShareByPart {
  const owed = insurerShareOf(rule, of);
  return share(
    subtractMoney(owed.premium, of.remittedPremium),
    subtractMoney(owed.tax, of.remittedTax),
    subtractMoney(owed.fees, of.remittedFees),
  );
}

/**
 * What this customer's money covers of the three amounts, the premium first, as an old remittance is read.
 * Asked about a debt two people closed as never to be collected (owner decision 242/2): what he did pay is
 * the insurer's still, and ⛔ never more than he paid is sent, for the rest is other people's money.
 */
export function coveredByWhatWasPaid(
  of: ThreeAmounts,
  received: MoneyInput,
): { [K in keyof ThreeAmounts]: Prisma.Decimal } {
  let left = quantizeMoney(received);
  const take = (amount: MoneyInput) => {
    const taken = compareMoney(amount, left) < 0 ? quantizeMoney(amount) : left;
    left = subtractMoney(left, taken);
    return taken;
  };
  return {
    premiumAmount: take(of.premiumAmount),
    taxAmount: take(of.taxAmount),
    feesAmount: take(of.feesAmount),
  };
}

/** What a customer paid the insurer himself of an instalment. */
export function paidDirectOf(n: {
  directPayments?: readonly { amount: MoneyInput }[];
}): Prisma.Decimal {
  return sumMoney((n.directPayments ?? []).map((d) => d.amount));
}

/**
 * The amounts of an instalment that go to the insurer THROUGH THE OFFICE: what he paid the insurer himself
 * is there already (owner decision 244/4), and of a debt closed short only what the office received may go.
 */
export function throughTheOffice<T extends ThreeAmounts>(
  n: T,
  paid: { received: MoneyInput; direct: MoneyInput; closedShort: boolean },
): T {
  const direct = coveredByWhatWasPaid(n, paid.direct);
  const all = paid.closedShort
    ? coveredByWhatWasPaid(n, addMoney(paid.received, paid.direct))
    : n;
  return {
    ...n,
    premiumAmount: subtractMoney(all.premiumAmount, direct.premiumAmount),
    taxAmount: subtractMoney(all.taxAmount, direct.taxAmount),
    feesAmount: subtractMoney(all.feesAmount, direct.feesAmount),
  };
}

/** Closed uncollected with only a part of it paid: what was paid is what may go. */
export function isClosedShort(of: {
  closedUncollectedAt: Date | null;
  collectedAt: Date | null;
}): boolean {
  return of.closedUncollectedAt !== null && of.collectedAt === null;
}

/** Nothing is left to go. */
export function insurerShareIsSent(
  rule: string,
  of: ThreeAmounts & RemittedSoFar,
): boolean {
  return compareMoney(insurerShareLeft(rule, of).total, '0') <= 0;
}

/** Something has gone and something is left: «باقٍ لشركة التأمين». */
export function insurerShareIsPartlySent(
  rule: string,
  of: ThreeAmounts & RemittedSoFar,
): boolean {
  return (
    compareMoney(remittedOf(of).total, '0') > 0 && !insurerShareIsSent(rule, of)
  );
}

/**
 * The amount a commission is computed on: the premium, alone. ⛔ Never the tax, never the fees.
 * This does not compute a commission — that is module 9's — it only names its base so a test can
 * hold it.
 */
export function commissionBaseOf(of: {
  premiumAmount: MoneyInput;
}): Prisma.Decimal {
  return quantizeMoney(of.premiumAmount);
}
