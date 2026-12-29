import type { Prisma } from '@ibms/db';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import type {
  InvoiceSeries,
  MoneyHolder,
  Voucher,
  VoucherBook,
  VoucherPurpose,
} from '@ibms/db';

/**
 * MODULE 8 — WHAT EVERY MOVEMENT OF MONEY IS WRITTEN WITH, in one place.
 *
 * Each act that moves money (a receipt, a transfer to an insurer, a refund paid out, claim money in
 * and out, an insurer's surplus) runs inside its own `$transaction` and calls these three:
 *
 *  - `seriesOfPolicy` — life or general, asked of the database's own function so the invoice's
 *    number and the paper's number can never disagree about the type («قرارات ٩ تشرين الأول» رقم ٤);
 *  - `openTrustAccountId` — the office's open trust account for that type, or null where the
 *    office has registered none. ⛔ A money act is never refused for that: the screen says it;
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
  trustAccountId: string | null;
  otherPurposeReason?: string | null;
  recordedByUserId: string;
}

export function writeVoucher(
  tx: MoneyTx,
  input: VoucherInput,
): Promise<Voucher> {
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
      trustAccountId: input.trustAccountId,
      otherPurposeReason: input.otherPurposeReason ?? null,
      recordedByUserId: input.recordedByUserId,
    },
  });
}

/** Whose money a movement through the trust account is. */
export function heldForOf(holder: MoneyHolder): { heldFor: MoneyHolder } {
  return { heldFor: holder };
}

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
