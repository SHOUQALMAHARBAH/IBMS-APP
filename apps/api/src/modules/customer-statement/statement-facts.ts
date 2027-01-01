import type { Prisma } from '@ibms/db';
import {
  addMoney,
  compareMoney,
  formatMoney,
  MONEY_CURRENCY,
  subtractMoney,
  sumMoney,
} from '../../common/money.util';
import type { InvoiceNumberView } from '../finance/finance.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

/**
 * MODULE 17 item 2 — THE STATEMENT OF ACCOUNT, FROM THE MOVEMENTS OF MONEY.
 *
 * Pure. What he paid is read from `MoneyMovement` (and what he paid straight to the insurer from its own
 * record), never from a stored total. For every currency:
 *
 *   left at the start + invoiced in the period − paid in the period + receipts cancelled in it
 *     = left at the end.
 *
 * ⛔ No commission, no internal note, and nobody else's row: this file is not given any of them.
 */
type Amount = Prisma.Decimal;

export interface TwoNames {
  ar: string | null;
  en: string;
}

export interface MovementRow {
  id: string;
  kind: string;
  amount: Amount;
  currency: string;
  amountInJod: Amount | null;
  occurredAt: Date;
  instalmentId: string | null;
  refundId: string | null;
  voucher: {
    book: string;
    series: 'GENERAL' | 'LIFE';
    year: number;
    number: number;
    occurredOn: Date;
    means: string | null;
    reference: string | null;
    nonBank: boolean;
    /** Module 14: the office cancelled this paper. */
    cancelledOn: Date | null;
  } | null;
}

export interface PolicyRow {
  id: string;
  number: string | null;
  line: TwoNames;
  insurer: TwoNames;
  startsOn: Date | null;
  endsOn: Date | null;
}

export interface InvoiceRow {
  id: string;
  number: InvoiceNumberView | null;
  isOpeningBalance: boolean;
  /** The invoice of a change that raised what he owes, and not of the policy itself (module 14). */
  isEndorsement: boolean;
  currency: string;
  createdAt: Date;
  policyId: string | null;
  instalments: {
    id: string;
    sequence: number;
    amount: Amount;
    premiumAmount: Amount;
    taxAmount: Amount;
    feesAmount: Amount;
    dueDate: Date;
    /** What he paid the insurer himself, in as many parts as he paid it. */
    directPayments: {
      paidOn: Date;
      amount: Amount;
      reference: string | null;
    }[];
    /** Cheques of his that the office holds and the bank has not paid yet. */
    chequesInHand: { number: string; dueOn: Date; receivedAt: Date }[];
  }[];
}

export interface RefundRow {
  id: string;
  amount: Amount;
  createdAt: Date;
  /** Null until the change it belongs to was applied, which waits for whoever approves the refund. */
  appliedAt: Date | null;
  keptAsBalanceAt: Date | null;
  policyId: string;
}

export interface StatementRows {
  policies: PolicyRow[];
  invoices: InvoiceRow[];
  movements: MovementRow[];
  refunds: RefundRow[];
}

export const PART_STATES = [
  'PAID',
  'PART_PAID',
  'NOT_PAID',
  'NOT_DUE_YET',
] as const;
export type PartState = (typeof PART_STATES)[number];

export interface StatementPart {
  invoiceNumber: InvoiceNumberView | null;
  isOpeningBalance: boolean;
  /** Absent from a statement kept before module 14, as in a payment. */
  isEndorsement?: boolean;
  sequence: number;
  of: number;
  dueOn: string;
  currency: string;
  amount: string;
  premium: string;
  tax: string;
  fees: string;
  paid: string;
  left: string;
  state: PartState;
  cheques: { number: string; dueOn: string }[];
}

export interface StatementPayment {
  on: string;
  /** What it counts for on his instalment, in the invoice's currency. */
  amount: string;
  currency: string;
  /** What he handed over, where it was another currency. */
  handedOver: { amount: string; currency: string } | null;
  way: 'OFFICE' | 'INSURER' | 'HIS_BALANCE';
  means: string | null;
  reference: string | null;
  paper: InvoiceNumberView | null;
  policyNumber: string | null;
  sequence: number;
  /** The office cancelled the receipt: the amount is owed again. Absent from a statement kept before module 14. */
  cancelled?: boolean;
  isEndorsement?: boolean;
}

export interface StatementRefund {
  /** NULL for one that is still his and was not paid. */
  on: string | null;
  amount: string;
  state:
    | 'PAID_TO_HIM'
    /** The cheque it was paid by came back from the bank: the amount is his again. */
    | 'CAME_BACK'
    /** The office cancelled the paper it was paid on: the amount is his again. */
    | 'PAPER_CANCELLED'
    | 'USED_FOR_AN_INSTALMENT'
    | 'KEPT_FOR_HIM'
    | 'TO_BE_PAID';
  means: string | null;
  reference: string | null;
  paper: InvoiceNumberView | null;
  policyNumber: string | null;
}

export interface StatementTotals {
  currency: string;
  leftAtStart: string;
  invoiced: string;
  paidToOffice: string;
  paidToInsurer: string;
  paidFromBalance: string;
  /** Receipts cancelled in the period. Absent from a statement kept before module 14. */
  cancelled?: string;
  leftAtEnd: string;
  dueNow: string;
  notDueYet: string;
}

export interface StatementFacts {
  policies: {
    number: string | null;
    line: TwoNames;
    insurer: TwoNames;
    startsOn: string | null;
    endsOn: string | null;
    parts: StatementPart[];
  }[];
  /** What stood before this system, or on no policy. */
  otherParts: StatementPart[];
  payments: StatementPayment[];
  refunds: StatementRefund[];
  totals: StatementTotals[];
  /** Money of his the office holds at the end of the period, in dinars. */
  keptForHim: string;
  toBePaidToHim: string;
}

const iso = (day: Date) => day.toISOString().slice(0, 10);
const isoOrNull = (day: Date | null) => (day === null ? null : iso(day));
/** The calendar day of an instant in Jordan. A `@db.Date` is already a day, and stays itself. */
const dayOf = (at: Date) => todayInJordan(at);
const before = (a: Date, b: Date) => a.getTime() < b.getTime();
const within = (day: Date, from: Date, to: Date) =>
  !before(day, from) && !before(to, day);

/** Money taken back by an opposite movement on the paper it stood on. */
const OPPOSITES: readonly string[] = [
  'REFUND_RETURNED',
  'RECEIPT_CANCELLED',
  'REFUND_FROM_INSURER_CANCELLED',
];
/** The day of its paper; money that came back stands on the paper it left by, and has its own day. */
const movedOn = (m: MovementRow) =>
  (OPPOSITES.includes(m.kind) ? null : m.voucher?.occurredOn) ??
  dayOf(m.occurredAt);
const paperOf = (m: MovementRow): InvoiceNumberView | null =>
  m.voucher === null
    ? null
    : {
        series: m.voucher.series,
        year: m.voucher.year,
        sequence: m.voucher.number,
      };

interface Paid {
  on: Date;
  amount: Amount;
  view: StatementPayment;
}

export function statementFacts(
  rows: StatementRows,
  period: { from: Date; to: Date },
): StatementFacts {
  const { from, to } = period;
  const zero = subtractMoney('0', '0');
  const policies = new Map(rows.policies.map((p) => [p.id, p]));
  const numberOf = (id: string | null) =>
    id === null ? null : (policies.get(id)?.number ?? null);

  const receipts = new Map<string, MovementRow[]>();
  for (const m of rows.movements) {
    if (m.kind !== 'RECEIPT' && m.kind !== 'RECEIPT_CANCELLED') continue;
    if (m.instalmentId === null) continue;
    receipts.set(m.instalmentId, [...(receipts.get(m.instalmentId) ?? []), m]);
  }

  const partsOf = new Map<string | null, StatementPart[]>();
  const payments: Paid[] = [];
  const totals = new Map<
    string,
    Record<keyof Omit<Required<StatementTotals>, 'currency'>, Amount>
  >();

  for (const invoice of rows.invoices) {
    const paidOf = invoice.instalments.map((n): Paid[] => {
      const through = (receipts.get(n.id) ?? []).map((m): Paid => {
        const same = m.currency === invoice.currency;
        const amount = same ? m.amount : (m.amountInJod ?? m.amount);
        const cancelled = m.kind === 'RECEIPT_CANCELLED';
        return {
          on: movedOn(m),
          amount: cancelled ? subtractMoney('0', amount) : amount,
          view: {
            on: iso(movedOn(m)),
            amount: formatMoney(amount),
            currency: invoice.currency,
            handedOver: same
              ? null
              : { amount: formatMoney(m.amount), currency: m.currency },
            way: m.voucher?.nonBank ? 'HIS_BALANCE' : 'OFFICE',
            means: m.voucher?.means ?? null,
            reference: m.voucher?.reference ?? null,
            paper: paperOf(m),
            policyNumber: numberOf(invoice.policyId),
            sequence: n.sequence,
            isEndorsement: invoice.isEndorsement,
            cancelled,
          },
        };
      });
      // Paid, and never as money the office received (owner decision 241/1).
      const direct = n.directPayments.map((d): Paid => ({
        on: d.paidOn,
        amount: d.amount,
        view: {
          on: iso(d.paidOn),
          amount: formatMoney(d.amount),
          currency: invoice.currency,
          handedOver: null,
          way: 'INSURER',
          means: null,
          reference: d.reference,
          paper: null,
          policyNumber: numberOf(invoice.policyId),
          sequence: n.sequence,
          isEndorsement: invoice.isEndorsement,
        },
      }));
      return [...through, ...direct];
    });

    // An invoice stands from the day it was issued, or from the first money on it if that is earlier.
    // An opening balance was owed from its own day, and only written down later.
    const issuedOn = [
      ...paidOf.flat().map((p) => p.on),
      ...(invoice.isOpeningBalance
        ? invoice.instalments.map((n) => dayOf(n.dueDate))
        : []),
    ].reduce((a, b) => (before(b, a) ? b : a), dayOf(invoice.createdAt));
    if (before(to, issuedOn)) continue;

    const sum = totals.get(invoice.currency) ?? {
      leftAtStart: zero,
      invoiced: zero,
      paidToOffice: zero,
      paidToInsurer: zero,
      paidFromBalance: zero,
      cancelled: zero,
      leftAtEnd: zero,
      dueNow: zero,
      notDueYet: zero,
    };
    totals.set(invoice.currency, sum);

    invoice.instalments.forEach((n, i) => {
      const paid = paidOf[i];
      const until = sumMoney(
        paid.filter((p) => !before(to, p.on)).map((p) => p.amount),
      );
      const inPeriod = paid.filter((p) => within(p.on, from, to));
      const left = subtractMoney(n.amount, until);
      const dueOn = dayOf(n.dueDate);
      const isDue = !before(to, dueOn);

      if (before(issuedOn, from)) {
        const earlier = sumMoney(
          paid.filter((p) => before(p.on, from)).map((p) => p.amount),
        );
        sum.leftAtStart = addMoney(
          sum.leftAtStart,
          subtractMoney(n.amount, earlier),
        );
      } else {
        sum.invoiced = addMoney(sum.invoiced, n.amount);
      }
      for (const p of inPeriod) {
        if (p.view.cancelled) {
          sum.cancelled = subtractMoney(sum.cancelled, p.amount);
          continue;
        }
        const key = {
          OFFICE: 'paidToOffice',
          INSURER: 'paidToInsurer',
          HIS_BALANCE: 'paidFromBalance',
        } as const;
        const at = key[p.view.way];
        sum[at] = addMoney(sum[at], p.amount);
      }
      sum.leftAtEnd = addMoney(sum.leftAtEnd, left);
      if (isDue) sum.dueNow = addMoney(sum.dueNow, left);
      else sum.notDueYet = addMoney(sum.notDueYet, left);
      payments.push(...inPeriod);

      const something = compareMoney(left, '0') !== 0;
      if (!something && inPeriod.length === 0 && !within(dueOn, from, to))
        return;
      const part: StatementPart = {
        invoiceNumber: invoice.number,
        isOpeningBalance: invoice.isOpeningBalance,
        isEndorsement: invoice.isEndorsement,
        sequence: n.sequence,
        of: invoice.instalments.length,
        dueOn: iso(dueOn),
        currency: invoice.currency,
        amount: formatMoney(n.amount),
        premium: formatMoney(n.premiumAmount),
        tax: formatMoney(n.taxAmount),
        fees: formatMoney(n.feesAmount),
        paid: formatMoney(until),
        left: formatMoney(left),
        state: !something
          ? 'PAID'
          : compareMoney(until, '0') > 0
            ? 'PART_PAID'
            : isDue
              ? 'NOT_PAID'
              : 'NOT_DUE_YET',
        // ⛔ A cheque in the office's hand is not money until the bank pays it.
        cheques: something
          ? n.chequesInHand
              .filter((c) => !before(to, dayOf(c.receivedAt)))
              .map((c) => ({ number: c.number, dueOn: iso(c.dueOn) }))
          : [],
      };
      const at = policies.has(invoice.policyId ?? '') ? invoice.policyId : null;
      partsOf.set(at, [...(partsOf.get(at) ?? []), part]);
    });
  }

  const inOrder = (parts: StatementPart[]) =>
    [...parts].sort(
      (a, b) => a.dueOn.localeCompare(b.dueOn) || a.sequence - b.sequence,
    );
  const refunds = refundsOf(rows, numberOf, from, to);

  return {
    policies: rows.policies
      .map((p) => ({ policy: p, parts: inOrder(partsOf.get(p.id) ?? []) }))
      .filter(
        ({ policy: p, parts }) =>
          parts.length > 0 ||
          (p.startsOn !== null &&
            !before(to, dayOf(p.startsOn)) &&
            (p.endsOn === null || !before(dayOf(p.endsOn), from))),
      )
      .map(({ policy: p, parts }) => ({
        number: p.number,
        line: p.line,
        insurer: p.insurer,
        startsOn: isoOrNull(p.startsOn && dayOf(p.startsOn)),
        endsOn: isoOrNull(p.endsOn && dayOf(p.endsOn)),
        parts,
      })),
    otherParts: inOrder(partsOf.get(null) ?? []),
    payments: [...payments]
      .sort((a, b) => a.on.getTime() - b.on.getTime())
      .map((p) => p.view),
    ...refunds,
    totals: [...totals.entries()]
      .sort(([a], [b]) =>
        a === MONEY_CURRENCY
          ? -1
          : b === MONEY_CURRENCY
            ? 1
            : a.localeCompare(b),
      )
      .map(([currency, sum]) => ({
        currency,
        leftAtStart: formatMoney(sum.leftAtStart),
        invoiced: formatMoney(sum.invoiced),
        paidToOffice: formatMoney(sum.paidToOffice),
        paidToInsurer: formatMoney(sum.paidToInsurer),
        paidFromBalance: formatMoney(sum.paidFromBalance),
        cancelled: formatMoney(sum.cancelled),
        leftAtEnd: formatMoney(sum.leftAtEnd),
        dueNow: formatMoney(sum.dueNow),
        notDueYet: formatMoney(sum.notDueYet),
      })),
  };
}

/** What went back to him in the period, and what is his and was not paid at its end. */
function refundsOf(
  rows: StatementRows,
  numberOf: (policyId: string | null) => string | null,
  from: Date,
  to: Date,
): Pick<StatementFacts, 'refunds' | 'keptForHim' | 'toBePaidToHim'> {
  const out: StatementRefund[] = [];
  let kept = subtractMoney('0', '0');
  let toBePaid = kept;
  for (const refund of rows.refunds) {
    const policyNumber = numberOf(refund.policyId);
    const until = rows.movements.filter(
      (m) => m.refundId === refund.id && !before(to, movedOn(m)),
    );
    const paid = until.filter((m) => m.kind === 'REFUND');
    const back = until.filter((m) => m.kind === 'REFUND_RETURNED');
    for (const m of [...paid, ...back].filter((p) =>
      within(movedOn(p), from, to),
    )) {
      out.push({
        on: iso(movedOn(m)),
        amount: formatMoney(m.amount),
        state:
          m.kind === 'REFUND_RETURNED'
            ? m.voucher?.cancelledOn
              ? 'PAPER_CANCELLED'
              : 'CAME_BACK'
            : m.voucher?.nonBank
              ? 'USED_FOR_AN_INSTALMENT'
              : 'PAID_TO_HIM',
        means: m.voucher?.means ?? null,
        reference: m.voucher?.reference ?? null,
        paper: paperOf(m),
        policyNumber,
      });
    }
    // ⛔ Nothing is promised before the change is applied: until then a second person may still refuse it.
    if (
      until.length === 0 &&
      (refund.appliedAt === null || before(to, dayOf(refund.appliedAt)))
    ) {
      continue;
    }
    const ofKind = (kind: string) =>
      sumMoney(until.filter((m) => m.kind === kind).map((m) => m.amount));
    const credited = subtractMoney(
      ofKind('REFUND_FROM_INSURER'),
      ofKind('REFUND_FROM_INSURER_CANCELLED'),
    );
    const given = subtractMoney(
      sumMoney(paid.map((m) => m.amount)),
      sumMoney(back.map((m) => m.amount)),
    );
    // What the insurer gave back is his; before it did, what the office calculated.
    const his =
      compareMoney(credited, '0') > 0
        ? credited
        : paid.length > 0 && back.length === 0
          ? given
          : refund.amount;
    const left = subtractMoney(his, given);
    if (compareMoney(left, '0') <= 0) continue;
    const isKept =
      refund.keptAsBalanceAt !== null &&
      !before(to, dayOf(refund.keptAsBalanceAt));
    if (isKept) kept = addMoney(kept, left);
    else toBePaid = addMoney(toBePaid, left);
    out.push({
      on: null,
      amount: formatMoney(left),
      state: isKept ? 'KEPT_FOR_HIM' : 'TO_BE_PAID',
      means: null,
      reference: null,
      paper: null,
      policyNumber,
    });
  }
  return {
    refunds: out.sort((a, b) => (a.on ?? '9999').localeCompare(b.on ?? '9999')),
    keptForHim: formatMoney(kept),
    toBePaidToHim: formatMoney(toBePaid),
  };
}
