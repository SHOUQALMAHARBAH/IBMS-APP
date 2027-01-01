import type { Prisma } from '@ibms/db';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { compareMoney, MONEY_CURRENCY } from '../common/money.util';
import { heldForPaying, type OtherCurrency } from './other-currency';
import type {
  Cheque,
  InvoiceSeries,
  MoneyHolder,
  MoneyMovement,
  MoneyMovementKind,
  MoneySide,
  Voucher,
  VoucherBook,
  VoucherPurpose,
} from '@ibms/db';

/**
 * MODULE 8 — WHAT EVERY MOVEMENT OF MONEY IS WRITTEN WITH, in one place.
 *
 * Each act that moves money (a receipt, a transfer to an insurer, a refund paid out, claim money in
 * and out, an insurer's surplus) runs inside its own `$transaction` and calls these:
 *
 *  - `seriesOfPolicy` — life or general, asked of the database's own function so the invoice's
 *    number and the paper's number can never disagree about the type («قرارات ٩ تشرين الأول» رقم ٤);
 *  - `openTrustAccountId` — the office's open trust account for that type, or null where the
 *    office has registered none. ⛔ A money act is never refused for that: the screen says it;
 *  - `writeMovement` — the movement itself, with its two sides and whose money it is;
 *  - `writeVoucher` — the numbered paper («سند قبض» / «سند صرف», art. 17/أ/٧). The database gives
 *    the year and the number inside this transaction and refuses a day still to come.
 */
export type MoneyTx = TenantTransactionClient;

export async function seriesOfPolicy(
  tx: MoneyTx,
  policyId: string | null,
): Promise<InvoiceSeries> {
  const rows = await tx.$queryRaw<
    { series: InvoiceSeries }[]
  >`SELECT invoice_series_of(${policyId}) AS series`;
  return rows[0].series;
}

export async function openTrustAccountId(
  tx: MoneyTx,
  series: InvoiceSeries,
): Promise<string | null> {
  const account = await tx.trustAccount.findFirst({
    where: { closedOn: null, serves: { in: [series, 'BOTH'] } },
    select: { id: true },
  });
  return account?.id ?? null;
}

export interface VoucherInput {
  book: VoucherBook;
  purpose: VoucherPurpose;
  series: InvoiceSeries;
  /** The day it really happened, as midnight UTC of the office's day. */
  occurredOn: Date;
  /** One of `PAYMENT_MEANS`, or null where the act names none. */
  means: string | null;
  reference: string | null;
  meansParty?: string | null;
  nonBank?: boolean;
  totalAmount: Prisma.Decimal;
  customerId?: string | null;
  insurerId?: string | null;
  partnerId?: string | null;
  trustAccountId: string | null;
  otherPurposeReason?: string | null;
  /** What really moved, where it was not dinars. `writeExchangeDifference` follows once its movements are written. */
  other?: OtherCurrency | null;
  recordedByUserId: string;
}

export async function writeVoucher(
  tx: MoneyTx,
  input: VoucherInput,
): Promise<Voucher> {
  const { other } = input;
  // Paid in a currency the account does not hold that much of: the bank takes its worth in dinars.
  const fromDinars =
    !!other &&
    input.book === 'PAYMENT' &&
    compareMoney(
      (
        await heldForPaying(tx, {
          trustAccountId: input.trustAccountId,
          currency: other.currency,
        })
      )?.amount ?? '0',
      other.currencyAmount,
    ) < 0;
  return tx.voucher.create({
    data: {
      book: input.book,
      purpose: input.purpose,
      series: input.series,
      // Both are the database's: `voucher_takes_its_number` writes them inside this transaction.
      year: 0,
      number: 0,
      occurredOn: input.occurredOn,
      means: input.means,
      reference: input.reference,
      meansParty: input.meansParty ?? null,
      nonBank: input.nonBank ?? false,
      totalAmount: input.totalAmount,
      customerId: input.customerId ?? null,
      insurerId: input.insurerId ?? null,
      partnerId: input.partnerId ?? null,
      trustAccountId: input.trustAccountId,
      otherPurposeReason: input.otherPurposeReason ?? null,
      ...(other ? { ...onlyCurrency(other), fromDinars } : {}),
      recordedByUserId: input.recordedByUserId,
    },
  });
}

/** The five columns a paper or a cheque keeps its currency in. */
export const onlyCurrency = (o: OtherCurrency): OtherCurrency => ({
  currency: o.currency,
  currencyAmount: o.currencyAmount,
  exchangeRate: o.exchangeRate,
  rateDate: o.rateDate,
  rateSource: o.rateSource,
});

/** MODULE 13 part 2 — a partner's share is the office's own money: no side of it is the trust account. */
const TO_A_PARTNER = {
  fromSide: 'OFFICE',
  toSide: 'PARTNER',
  heldFor: null,
} as const;
const FROM_A_PARTNER = {
  fromSide: 'PARTNER',
  toSide: 'OFFICE',
  heldFor: null,
} as const;

/** The two sides of a movement, and whose money it is while it stands in the trust account.
 * The database checks the same pairs (`MoneyMovement_sides_of_its_kind`). */
const SIDES_OF: Record<
  MoneyMovementKind,
  { fromSide: MoneySide; toSide: MoneySide; heldFor: MoneyHolder | null }
> = {
  RECEIPT: {
    fromSide: 'CUSTOMER',
    toSide: 'TRUST_ACCOUNT',
    heldFor: 'CUSTOMER',
  },
  REMITTANCE: {
    fromSide: 'TRUST_ACCOUNT',
    toSide: 'INSURER',
    heldFor: 'CUSTOMER',
  },
  REMITTANCE_RETURNED: {
    fromSide: 'INSURER',
    toSide: 'TRUST_ACCOUNT',
    heldFor: 'CUSTOMER',
  },
  REFUND_RETURNED: {
    fromSide: 'CUSTOMER',
    toSide: 'TRUST_ACCOUNT',
    heldFor: 'CUSTOMER',
  },
  CLAIM_MONEY_OUT_RETURNED: {
    fromSide: 'CUSTOMER',
    toSide: 'TRUST_ACCOUNT',
    heldFor: 'CUSTOMER',
  },
  REFUND: {
    fromSide: 'TRUST_ACCOUNT',
    toSide: 'CUSTOMER',
    heldFor: 'CUSTOMER',
  },
  REFUND_FROM_INSURER: {
    fromSide: 'INSURER',
    toSide: 'TRUST_ACCOUNT',
    heldFor: 'CUSTOMER',
  },
  CLAIM_MONEY_IN: {
    fromSide: 'INSURER',
    toSide: 'TRUST_ACCOUNT',
    heldFor: 'CUSTOMER',
  },
  CLAIM_MONEY_OUT: {
    fromSide: 'TRUST_ACCOUNT',
    toSide: 'CUSTOMER',
    heldFor: 'CUSTOMER',
  },
  INSURER_SURPLUS_IN: {
    fromSide: 'INSURER',
    toSide: 'TRUST_ACCOUNT',
    heldFor: 'INSURER',
  },
  INSURER_SURPLUS_OUT: {
    fromSide: 'TRUST_ACCOUNT',
    toSide: 'INSURER',
    heldFor: 'INSURER',
  },
  OTHER_PURPOSE_IN: {
    fromSide: 'OFFICE',
    toSide: 'TRUST_ACCOUNT',
    heldFor: 'OFFICE',
  },
  OTHER_PURPOSE_OUT: {
    fromSide: 'TRUST_ACCOUNT',
    toSide: 'OFFICE',
    heldFor: 'OFFICE',
  },
  // MODULE 14 (owner decision 250). It leaves the customer's money, for the premium it stood for was paid
  // out of the office's commission before he paid it.
  PREMIUM_TAKEN_TO_OFFICE: {
    fromSide: 'TRUST_ACCOUNT',
    toSide: 'OFFICE',
    heldFor: 'CUSTOMER',
  },
  PREMIUM_TAKEN_TO_OFFICE_CANCELLED: {
    fromSide: 'OFFICE',
    toSide: 'TRUST_ACCOUNT',
    heldFor: 'CUSTOMER',
  },
  RECEIPT_CANCELLED: {
    fromSide: 'TRUST_ACCOUNT',
    toSide: 'CUSTOMER',
    heldFor: 'CUSTOMER',
  },
  REFUND_FROM_INSURER_CANCELLED: {
    fromSide: 'TRUST_ACCOUNT',
    toSide: 'INSURER',
    heldFor: 'CUSTOMER',
  },
  CLAIM_MONEY_IN_CANCELLED: {
    fromSide: 'TRUST_ACCOUNT',
    toSide: 'INSURER',
    heldFor: 'CUSTOMER',
  },
  PARTNER_SHARE_PAID: TO_A_PARTNER,
  PARTNER_SHARE_PAID_RETURNED: FROM_A_PARTNER,
  PARTNER_SHARE_GIVEN_BACK: FROM_A_PARTNER,
  PARTNER_SHARE_GIVEN_BACK_CANCELLED: TO_A_PARTNER,
  // Owner decision 252/3 — written by `writeExchangeDifference`, which knows which way it went; this is a gain.
  EXCHANGE_DIFFERENCE: {
    fromSide: 'EXCHANGE',
    toSide: 'TRUST_ACCOUNT',
    heldFor: 'OFFICE',
  },
  EXCHANGE_DIFFERENCE_CANCELLED: {
    fromSide: 'TRUST_ACCOUNT',
    toSide: 'EXCHANGE',
    heldFor: 'OFFICE',
  },
};

/** One movement in dinars, on its paper. Its day and its account are the
 * paper's own. */
export function writeMovement(
  tx: MoneyTx,
  input: {
    kind: MoneyMovementKind;
    amount: Prisma.Decimal;
    voucher: Voucher;
    customerId?: string | null;
    insurerId?: string | null;
    policyId?: string | null;
    instalmentId?: string | null;
    receiptId?: string | null;
    remittanceId?: string | null;
    refundId?: string | null;
    claimId?: string | null;
    partnerId?: string | null;
    /** Another day than the paper's: the money of a returned cheque comes back on its own day. */
    occurredAt?: Date;
    /** The movement it takes back: the money goes the other way, in the same currency at the same rate. */
    opposes?: MoneyMovement;
    recordedByUserId: string;
  },
): Promise<MoneyMovement> {
  const { voucher, kind, amount, opposes, ...rest } = input;
  return tx.moneyMovement.create({
    data: {
      kind,
      ...SIDES_OF[kind],
      amount,
      currency: MONEY_CURRENCY,
      amountInJod: amount,
      voucherId: voucher.id,
      trustAccountId: voucher.trustAccountId,
      occurredAt: voucher.occurredOn,
      ...(opposes
        ? {
            fromSide: opposes.toSide,
            toSide: opposes.fromSide,
            heldFor: opposes.heldFor,
            trustAccountId: opposes.trustAccountId,
            amount: opposes.amount,
            currency: opposes.currency,
            amountInJod: opposes.amountInJod,
            exchangeRate: opposes.exchangeRate,
            rateDate: opposes.rateDate,
            rateSource: opposes.rateSource,
            customerId: opposes.customerId,
            insurerId: opposes.insurerId,
            policyId: opposes.policyId,
            instalmentId: opposes.instalmentId,
            refundId: opposes.refundId,
            claimId: opposes.claimId,
            partnerId: opposes.partnerId,
          }
        : {}),
      ...rest,
    },
  });
}

/** A receipt that stands: neither one whose paper was cancelled nor the row that took it back (module 14). A sum
 * over all the rows of an instalment comes to the same figure; a list, a day or a count reads these alone. */
export const STANDING_RECEIPT = {
  cancelledAt: null,
  cancelsReceiptId: null,
} as const satisfies Prisma.ReceiptWhereInput;

/** The kinds that say what of an instalment went to the office's own money. */
export const TAKEN_TO_OFFICE = {
  kind: {
    in: ['PREMIUM_TAKEN_TO_OFFICE', 'PREMIUM_TAKEN_TO_OFFICE_CANCELLED'],
  },
} satisfies Prisma.MoneyMovementWhereInput;

/** A paper's number as it is read: «2026/14». */
export function voucherNumberText(voucher: {
  year: number;
  number: number;
}): string {
  return `${voucher.year}/${voucher.number}`;
}

/** The office's calendar day of an instant, as midnight UTC of that day. */
export function jordanDayOf(at: Date): Date {
  const text = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
  return new Date(`${text}T00:00:00.000Z`);
}

/** The cheque the office wrote for this payment: its number, its amount and its party, not yet handed
 * over for another. ⛔ A payment by cheque is written against a cheque that was recorded first. */
export async function findWrittenCheque(
  tx: MoneyTx,
  input: {
    chequeNumber: string | null;
    amount: Prisma.Decimal;
    /** Written in another currency: that amount of it, whatever it comes to in dinars today. */
    other?: OtherCurrency | null;
    customerId?: string;
    insurerId?: string;
    partnerId?: string;
  },
): Promise<Cheque | null> {
  if (!input.chequeNumber) return null;
  const cheque = await tx.cheque.findFirst({
    where: {
      direction: 'OUTGOING',
      voucherId: null,
      status: { not: 'VOIDED' },
      chequeNumber: input.chequeNumber,
      ...(input.other
        ? {
            currency: input.other.currency,
            currencyAmount: input.other.currencyAmount,
          }
        : { currency: MONEY_CURRENCY, amount: input.amount }),
      customerId: input.customerId,
      insurerId: input.insurerId,
      partnerId: input.partnerId,
    },
    orderBy: { createdAt: 'asc' },
  });
  if (!cheque) return null;
  // Two payments naming one cheque take turns, and the second finds it taken.
  await tx.$queryRaw`SELECT "id" FROM "Cheque" WHERE "id" = ${cheque.id} FOR UPDATE`;
  const now = await tx.cheque.findUniqueOrThrow({ where: { id: cheque.id } });
  return now.voucherId === null && now.status !== 'VOIDED' ? now : null;
}

/** The cheque is handed over for this payment. */
export async function tieCheque(
  tx: MoneyTx,
  cheque: Cheque,
  voucher: Voucher,
  byUserId: string,
): Promise<void> {
  const handsOver = cheque.status === 'WRITTEN';
  await tx.cheque.update({
    where: { id: cheque.id },
    data: {
      voucherId: voucher.id,
      ...(handsOver ? { status: 'HANDED_OVER' } : {}),
    },
  });
  if (handsOver) {
    await tx.chequeEvent.create({
      data: {
        chequeId: cheque.id,
        toStatus: 'HANDED_OVER',
        occurredOn: voucher.occurredOn,
        byUserId,
      },
    });
  }
}
