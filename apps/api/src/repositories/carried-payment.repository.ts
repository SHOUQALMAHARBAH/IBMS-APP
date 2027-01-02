import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { DebtClosureDecision, MoneyMovement, Voucher } from '@ibms/db';
import { compareMoney, MONEY_CURRENCY, sumMoney } from '../common/money.util';
import {
  coveredByWhatWasPaid,
  paidToInsurerTwice,
  payableByOffice,
  type ThreeAmounts,
} from '../modules/finance/insurer-share';
import { PrismaService } from '../prisma/prisma.service';
import {
  findWrittenCheque,
  seriesOfPolicy,
  STANDING_RECEIPT,
  TAKEN_TO_OFFICE,
  tieCheque,
  writeVoucher,
  type MoneyTx,
} from './money-paper';

/** What decides how much of a carried premium the office may pay. */
export const PAYABLE_SELECT = {
  premiumAmount: true,
  taxAmount: true,
  feesAmount: true,
  remittedPremium: true,
  remittedTax: true,
  remittedFees: true,
  receipts: {
    where: STANDING_RECEIPT,
    select: { amount: true },
  },
  directPayments: { select: { amount: true } },
  moneyMovements: { where: TAKEN_TO_OFFICE },
  carriedByOffice: {
    select: {
      id: true,
      way: true,
      amount: true,
      paidToInsurer: true,
      occurredOn: true,
    },
  },
  invoice: {
    select: {
      id: true,
      status: true,
      currency: true,
      insurerShareRule: true,
      customerId: true,
      policyId: true,
      policy: { select: { insurerId: true } },
      openingBalance: { select: { insurerId: true } },
    },
  },
} satisfies Prisma.InvoiceInstalmentSelect;
type PayableRow = Prisma.InvoiceInstalmentGetPayload<{
  select: typeof PAYABLE_SELECT;
}>;

export type WhyNotPaid =
  | 'not_carried'
  | 'cancelled'
  | 'foreign_currency'
  | 'no_insurer'
  | 'nothing_left';

/** What the office may pay of it now, or why it may not. */
export function payableOf(
  n: PayableRow,
): WhyNotPaid | (ThreeAmounts & { total: Prisma.Decimal }) {
  if (n.carriedByOffice?.way !== 'OFFICE_DEBT') return 'not_carried';
  if (n.invoice.status === 'CANCELLED') return 'cancelled';
  if (n.invoice.currency !== MONEY_CURRENCY) return 'foreign_currency';
  if (!insurerOf(n)) return 'no_insurer';
  const payable = payableByOffice(
    n.invoice.insurerShareRule,
    n,
    sumMoney(n.receipts.map((r) => r.amount)),
  );
  return compareMoney(payable.total, '0') > 0 ? payable : 'nothing_left';
}

const insurerOf = (n: PayableRow) =>
  n.invoice.policy?.insurerId ?? n.invoice.openingBalance?.insurerId ?? null;

const REQUEST_INCLUDE = {
  carried: { select: { instalmentId: true, occurredOn: true } },
} satisfies Prisma.CarriedPremiumPaymentInclude;
export type CarriedPaymentRow = Prisma.CarriedPremiumPaymentGetPayload<{
  include: typeof REQUEST_INCLUDE;
}>;

export type CarriedPaymentOutcome =
  | {
      outcome: 'recorded';
      voucher: Voucher;
      movement: MoneyMovement;
      invoiceId: string;
    }
  | {
      outcome:
        | 'not_approved'
        | 'already_paid'
        | 'before_it_was_carried'
        | 'reference_taken';
    }
  | { outcome: 'cheque_not_written'; amount: Prisma.Decimal }
  | { outcome: 'refused'; why: WhyNotPaid };

/**
 * OWNER DECISION 252/8 — the office pays the insurer a premium it carried: asked for by one person, approved by
 * another, and recorded with its day on a numbered paper. ⛔ Out of the office's own money, never the trust account.
 */
@Injectable()
export class CarriedPaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(id: string): Promise<CarriedPaymentRow | null> {
    return this.prisma.client.carriedPremiumPayment.findUnique({
      where: { id },
      include: REQUEST_INCLUDE,
    });
  }

  /** Another request still open is refused by the database (`CarriedPremiumPayment_one_open_per_premium`). */
  request(input: {
    instalmentId: string;
    reason: string;
    requestedByUserId: string;
  }): Promise<
    | { outcome: 'asked'; id: string; amount: Prisma.Decimal }
    | { outcome: 'refused'; why: WhyNotPaid }
  > {
    return this.prisma.client.$transaction(async (tx) => {
      const n = await locked(tx, input.instalmentId);
      const payable = payableOf(n);
      if (typeof payable === 'string') {
        return { outcome: 'refused' as const, why: payable };
      }
      const row = await tx.carriedPremiumPayment.create({
        data: {
          carriedId: n.carriedByOffice!.id,
          amount: payable.total,
          reason: input.reason,
          requestedByUserId: input.requestedByUserId,
        },
      });
      return { outcome: 'asked' as const, id: row.id, amount: row.amount };
    });
  }

  async decide(input: {
    id: string;
    instalmentId: string;
    decision: DebtClosureDecision;
    decisionReason: string | null;
    decidedByUserId: string;
    combinedDutyActId: string | null;
  }): Promise<'decided' | 'already_decided' | WhyNotPaid> {
    return this.prisma.client.$transaction(async (tx) => {
      const n = await locked(tx, input.instalmentId);
      if (input.decision === 'APPROVED') {
        const payable = payableOf(n);
        if (typeof payable === 'string') return payable;
      }
      const { count } = await tx.carriedPremiumPayment.updateMany({
        where: { id: input.id, decision: null },
        data: {
          decision: input.decision,
          decisionReason: input.decisionReason,
          decidedByUserId: input.decidedByUserId,
          decidedAt: new Date(),
          combinedDutyActId: input.combinedDutyActId,
        },
      });
      return count === 0 ? 'already_decided' : 'decided';
    });
  }

  /** The money left: its paper, its remittance and its movement are one fact. */
  pay(input: {
    id: string;
    instalmentId: string;
    occurredOn: Date;
    means: string;
    meansParty: string | null;
    reference: string;
    recordedByUserId: string;
  }): Promise<CarriedPaymentOutcome> {
    return this.prisma.client.$transaction(async (tx) => {
      const n = await locked(tx, input.instalmentId);
      const asked = await tx.carriedPremiumPayment.findUniqueOrThrow({
        where: { id: input.id },
      });
      if (asked.voucherId !== null) return { outcome: 'already_paid' as const };
      if (asked.decision !== 'APPROVED') {
        return { outcome: 'not_approved' as const };
      }
      const payable = payableOf(n);
      if (typeof payable === 'string') {
        return { outcome: 'refused' as const, why: payable };
      }
      const { carriedByOffice, invoice } = n;
      if (input.occurredOn.getTime() < carriedByOffice!.occurredOn.getTime()) {
        return { outcome: 'before_it_was_carried' as const };
      }
      const insurerId = insurerOf(n)!;
      const taken = await tx.voucher.count({
        where: {
          purpose: 'INSURER_TRANSFER',
          writtenForOldMovement: false,
          cancelledOn: null,
          insurerId,
          reference: input.reference,
        },
      });
      if (taken > 0) return { outcome: 'reference_taken' as const };

      // ⛔ Never more than was approved, and never more than is left: he may have paid since.
      const parts = coveredByWhatWasPaid(payable, asked.amount);
      const amount = sumMoney([
        parts.premiumAmount,
        parts.taxAmount,
        parts.feesAmount,
      ]);
      const byCheque = input.means === 'cheque';
      const cheque = byCheque
        ? await findWrittenCheque(tx, {
            chequeNumber: input.reference,
            amount,
            insurerId,
          })
        : null;
      if (byCheque && !cheque) {
        return { outcome: 'cheque_not_written' as const, amount };
      }
      const voucher = await writeVoucher(tx, {
        book: 'PAYMENT',
        purpose: 'INSURER_TRANSFER',
        series: await seriesOfPolicy(tx, invoice.policyId),
        occurredOn: input.occurredOn,
        means: input.means,
        meansParty: input.meansParty,
        reference: input.reference,
        totalAmount: amount,
        insurerId,
        customerId: invoice.customerId,
        // ⛔ The office's own money: the trust account holds none of it.
        trustAccountId: null,
        recordedByUserId: input.recordedByUserId,
      });
      if (cheque) await tieCheque(tx, cheque, voucher, input.recordedByUserId);
      const remittance = await tx.remittance.create({
        data: {
          // No receipt stands behind it: that is what says the office paid it itself.
          receiptId: null,
          instalmentId: input.instalmentId,
          insurerId,
          amount,
          premiumPart: parts.premiumAmount,
          taxPart: parts.taxAmount,
          feesPart: parts.feesAmount,
          voucherId: voucher.id,
          remittedAt: input.occurredOn,
        },
      });
      const movement = await tx.moneyMovement.create({
        data: {
          kind: 'REMITTANCE',
          fromSide: 'OFFICE',
          toSide: 'INSURER',
          heldFor: null,
          voucherId: voucher.id,
          amount,
          currency: MONEY_CURRENCY,
          amountInJod: amount,
          customerId: invoice.customerId,
          insurerId,
          policyId: invoice.policyId,
          instalmentId: input.instalmentId,
          remittanceId: remittance.id,
          occurredAt: input.occurredOn,
          recordedByUserId: input.recordedByUserId,
        },
      });
      await tx.invoiceInstalment.update({
        where: { id: input.instalmentId },
        data: {
          remittedPremium: { increment: parts.premiumAmount },
          remittedTax: { increment: parts.taxAmount },
          remittedFees: { increment: parts.feesAmount },
        },
      });
      await tx.unpaidPremiumCarriedByOffice.update({
        where: { id: carriedByOffice!.id },
        data: { paidToInsurer: { increment: amount } },
      });
      await tx.carriedPremiumPayment.update({
        where: { id: asked.id },
        data: { voucherId: voucher.id },
      });
      return {
        outcome: 'recorded' as const,
        voucher,
        movement,
        invoiceId: invoice.id,
      };
    });
  }
}

async function locked(tx: MoneyTx, instalmentId: string): Promise<PayableRow> {
  const { invoiceId } = await tx.invoiceInstalment.findUniqueOrThrow({
    where: { id: instalmentId },
    select: { invoiceId: true },
  });
  // The lock every act on this invoice's money takes (`writePremiumReceipt`).
  await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${invoiceId} FOR UPDATE`;
  return tx.invoiceInstalment.findUniqueOrThrow({
    where: { id: instalmentId },
    select: PAYABLE_SELECT,
  });
}

/**
 * The instalments with a request that waits for its second person, or that was approved and not paid yet. One
 * approved of which nothing is left to pay, because the customer paid since, waits for nobody.
 */
export async function carriedWaiting(
  db: Pick<MoneyTx, 'carriedPremiumPayment'>,
  approved: boolean,
): Promise<string[]> {
  const rows = await db.carriedPremiumPayment.findMany({
    where: {
      voucherId: null,
      decision: approved ? 'APPROVED' : null,
      carried: { instalment: { invoice: { status: { not: 'CANCELLED' } } } },
    },
    select: {
      carried: {
        select: { instalmentId: true, instalment: { select: PAYABLE_SELECT } },
      },
    },
  });
  return rows
    .filter(
      (r) => !approved || payableOf(r.carried.instalment) !== 'nothing_left',
    )
    .map((r) => r.carried.instalmentId);
}

/** The instalments the insurer was paid twice: by the office, and then by the customer himself. */
export async function carriedPaidTwice(
  db: Pick<MoneyTx, 'invoiceInstalment'>,
): Promise<string[]> {
  const rows = await db.invoiceInstalment.findMany({
    where: {
      carriedByOffice: { is: { paidToInsurer: { gt: 0 } } },
      directPayments: { some: {} },
      invoice: { status: { not: 'CANCELLED' } },
    },
    select: { id: true, ...PAYABLE_SELECT },
  });
  return rows
    .filter(
      (n) =>
        compareMoney(paidToInsurerTwice(n.invoice.insurerShareRule, n), '0') >
        0,
    )
    .map((n) => n.id);
}
