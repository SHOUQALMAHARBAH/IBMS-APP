import type { LedgerEventKind } from '@ibms/db';
import type { Prisma } from '@ibms/db';
import { compareMoney } from '../../common/money.util';

/**
 * MODULE 14 item 2 — what the office maps to its accounts, once: each kind of movement, part by part.
 * A kind that is the opposite or the correction of another has no rule: it goes to the accounts its
 * original went to, the other way round.
 *
 * ⛔ No account is suggested, planted or guessed for any of them.
 */
export const POSTING_PARTS = {
  INVOICE_ISSUED: ['PREMIUM', 'TAX', 'FEES'],
  OPENING_BALANCE: ['OWED_TO_INSURER', 'OWED_TO_OFFICE'],
  PREMIUM_RECEIVED: ['TO_TRUST', 'TO_OFFICE'],
  PREMIUM_PAID_DIRECT: ['AMOUNT'],
  PREMIUM_SENT: ['FROM_TRUST', 'FROM_OFFICE'],
  PREMIUM_CARRIED_AS_DEBT: ['AMOUNT'],
  PREMIUM_SET_OFF: ['OF_DEBT', 'OF_INCOME', 'OF_TAX'],
  PREMIUM_TAKEN_TO_OFFICE: ['AMOUNT'],
  DEBT_CLOSED_UNCOLLECTED: ['AMOUNT', 'OF_OFFICE_DEBT', 'OF_SET_OFF'],
  REFUND_OWED: ['AMOUNT'],
  REFUND_CREDITED: ['AMOUNT'],
  REFUND_PAID: ['AMOUNT'],
  CLAIM_MONEY_RECEIVED: ['AMOUNT'],
  CLAIM_MONEY_HANDED_OVER: ['AMOUNT'],
  INSURER_SURPLUS_RECEIVED: ['AMOUNT'],
  INSURER_SURPLUS_SENT: ['AMOUNT'],
  OTHER_PURPOSE_IN: ['AMOUNT'],
  OTHER_PURPOSE_OUT: ['AMOUNT'],
  INSURER_DIFFERENCE_CLOSED: ['AMOUNT'],
  BANK_DIFFERENCE_CLOSED: ['AMOUNT'],
  COMMISSION_EARNED: ['NET', 'TAX'],
  COMMISSION_RECEIVED: ['OF_DEBT', 'OF_INCOME', 'OF_TAX'],
  COMMISSION_BEFORE_LEDGER: ['NET', 'TAX'],
  COMMISSION_DIFFERENCE_CLOSED: ['OF_DEBT'],
  CUSTOMER_FEE: ['AMOUNT'],
  PARTNER_SHARE_OWED: ['AMOUNT'],
  PARTNER_SHARE_PAID: ['AMOUNT'],
  PARTNER_SHARE_GIVEN_BACK: ['AMOUNT'],
  EXCHANGE_DIFFERENCE: ['GAIN', 'LOSS'],
} as const satisfies Partial<Record<LedgerEventKind, readonly string[]>>;

export type RuleKind = keyof typeof POSTING_PARTS;
export const RULE_KINDS = Object.keys(POSTING_PARTS) as RuleKind[];

export const isRuleKind = (kind: string): kind is RuleKind =>
  Object.hasOwn(POSTING_PARTS, kind);
export const partsOf = (kind: RuleKind): readonly string[] =>
  POSTING_PARTS[kind];

/** The opposites and the corrections: each takes the accounts of what it answers. */
export const FOLLOWING_KINDS = [
  'INVOICE_CANCELLED',
  'PREMIUM_RECEIVED_CANCELLED',
  'PREMIUM_SENT_RETURNED',
  'PREMIUM_SET_OFF_RELEASED',
  'PREMIUM_TAKEN_TO_OFFICE_CANCELLED',
  'PREMIUM_CARRIED_CORRECTED',
  'DEBT_CLOSED_CORRECTED',
  'REFUND_OWED_WITHDRAWN',
  'REFUND_CREDIT_CANCELLED',
  'REFUND_PAID_RETURNED',
  'CLAIM_MONEY_RECEIVED_CANCELLED',
  'CLAIM_MONEY_HANDED_OVER_RETURNED',
  'INSURER_SURPLUS_RECEIVED_CANCELLED',
  'INSURER_SURPLUS_SENT_CANCELLED',
  'OTHER_PURPOSE_IN_CANCELLED',
  'OTHER_PURPOSE_OUT_CANCELLED',
  'BANK_DIFFERENCE_EXPLAINED',
  'COMMISSION_CORRECTED',
  'PARTNER_SHARE_CORRECTED',
  'PARTNER_SHARE_PAID_RETURNED',
  'PARTNER_SHARE_GIVEN_BACK_CANCELLED',
  'EXCHANGE_DIFFERENCE_CANCELLED',
] as const satisfies readonly LedgerEventKind[];

/** One part of one movement, as `ledger_parts()` answers it. */
export interface LedgerPart {
  kind: LedgerEventKind;
  sourceId: string;
  part: string;
  ruleKind: LedgerEventKind;
  rulePart: string;
  amount: Prisma.Decimal | null;
  currency: string | null;
  foreignAmount: Prisma.Decimal | null;
  exchangeRate: Prisma.Decimal | null;
  occurredOn: Date;
  recordedAt: Date;
  series: 'GENERAL' | 'LIFE';
  customerId: string | null;
  insurerId: string | null;
  policyId: string | null;
  followsKind: LedgerEventKind | null;
  followsSourceId: string | null;
  waits: 'NO_RATE' | 'NO_YEAR' | null;
}

export interface Rule {
  debitAccountId: string | null;
  creditAccountId: string | null;
}
export interface LiveLine {
  part: string | null;
  accountId: string;
  /** Above zero on the debit side, below it on the credit side. */
  signed: Prisma.Decimal;
}

/** Why a movement has no entry yet. */
export type WaitReason =
  /** 🔴 «بلا حساب»: the office has not said where it goes. */
  | 'NO_RULE'
  /** Money in another currency whose rate was never stored. ⛔ None is fetched. */
  | 'NO_RATE'
  /** A commission on a day of no declared financial year, so of no known basis. */
  | 'NO_YEAR'
  /** The opposite of a movement that has no entry itself. */
  | 'ORIGINAL_WAITS';

export interface EventLine {
  part: string;
  debitAccountId: string;
  creditAccountId: string;
  /** Always above zero: a part below zero has its two sides turned. */
  amount: Prisma.Decimal;
  currency: string | null;
  foreignAmount: Prisma.Decimal | null;
  exchangeRate: Prisma.Decimal | null;
}
export type Standing =
  | { state: 'READY'; lines: EventLine[] }
  | { state: 'WAITS'; reason: WaitReason; missing: string[] }
  /** The office decided, with a reason, that nothing is posted for any part of it. */
  | { state: 'NO_ENTRY' };

export const eventKey = (kind: string, sourceId: string) =>
  `${kind}:${sourceId}`;

/** The two sides a part went to in an entry that stands. */
function sidesIn(lines: readonly LiveLine[], part: string): Rule | null {
  const own = lines.filter((l) => l.part === part);
  const debit = own.find((l) => compareMoney(l.signed, '0') > 0);
  const credit = own.find((l) => compareMoney(l.signed, '0') < 0);
  return debit && credit
    ? { debitAccountId: debit.accountId, creditAccountId: credit.accountId }
    : null;
}

type Way = Rule | 'NO_RULE' | 'ORIGINAL_WAITS';

/** Which account is debited and which is credited for one part of a movement. */
function wayOf(
  p: LedgerPart,
  rule: Rule | undefined,
  original: readonly LiveLine[] | undefined,
): Way {
  const turn = (r: Rule): Rule => ({
    debitAccountId: r.creditAccountId,
    creditAccountId: r.debitAccountId,
  });
  const belowZero = compareMoney(p.amount!, '0') < 0;
  if (p.followsKind !== null) {
    if (original === undefined) {
      if (rule === undefined) return 'NO_RULE';
      // An original the office posts nothing for has an opposite with nothing to post.
      return rule.debitAccountId === null ? rule : 'ORIGINAL_WAITS';
    }
    const sides = sidesIn(original, p.rulePart);
    // A correction (of a commission, of a debt that was closed, of what a customer is owed) has a sign of its own;
    // anything else is the whole of its original taken back, whatever side that stood on.
    const corrects =
      p.kind === 'COMMISSION_CORRECTED' ||
      p.kind === 'DEBT_CLOSED_CORRECTED' ||
      p.kind === 'PREMIUM_CARRIED_CORRECTED' ||
      p.part === 'DIFFERENCE';
    if (sides !== null) return corrects && !belowZero ? sides : turn(sides);
    // The original stands without this part: the office posted nothing for it then, so nothing is taken back.
    if (!corrects) return { debitAccountId: null, creditAccountId: null };
  }
  if (rule === undefined) return 'NO_RULE';
  return belowZero ? turn(rule) : rule;
}

/**
 * Where one movement goes, or why it waits. All its parts or none: an invoice whose premium has an account and
 * whose tax has none waits whole, so no entry says half of what happened.
 */
export function standingOf(
  parts: readonly LedgerPart[],
  known: {
    rule: (kind: string, part: string) => Rule | undefined;
    /** The lines of the entry another movement stands in, or undefined while it has none. */
    live: (kind: string, sourceId: string) => readonly LiveLine[] | undefined;
  },
): Standing {
  const waits = parts.find((p) => p.waits !== null)?.waits;
  if (waits) return { state: 'WAITS', reason: waits, missing: [] };
  const ways = parts.map((p) => ({
    p,
    way: wayOf(
      p,
      known.rule(p.ruleKind, p.rulePart),
      p.followsKind === null
        ? undefined
        : known.live(p.followsKind, p.followsSourceId!),
    ),
  }));
  const missing = ways.filter((w) => w.way === 'NO_RULE');
  if (missing.length > 0) {
    return {
      state: 'WAITS',
      reason: 'NO_RULE',
      missing: missing.map((w) => `${w.p.ruleKind}.${w.p.rulePart}`),
    };
  }
  if (ways.some((w) => w.way === 'ORIGINAL_WAITS')) {
    return { state: 'WAITS', reason: 'ORIGINAL_WAITS', missing: [] };
  }
  const lines = ways.flatMap(({ p, way }): EventLine[] => {
    const { debitAccountId, creditAccountId } = way as Rule;
    if (debitAccountId === null || creditAccountId === null) return [];
    return [
      {
        part: p.part,
        debitAccountId,
        creditAccountId,
        amount: p.amount!.abs(),
        currency: p.currency,
        foreignAmount: p.foreignAmount?.abs() ?? null,
        exchangeRate: p.exchangeRate,
      },
    ];
  });
  return lines.length === 0 ? { state: 'NO_ENTRY' } : { state: 'READY', lines };
}

/** The parts of each movement together, in the order they are posted: the day it happened, then as recorded. */
export function movementsOf(
  parts: readonly LedgerPart[],
): Map<string, LedgerPart[]> {
  const out = new Map<string, LedgerPart[]>();
  for (const p of parts) {
    const key = eventKey(p.kind, p.sourceId);
    out.set(key, [...(out.get(key) ?? []), p]);
  }
  return out;
}
