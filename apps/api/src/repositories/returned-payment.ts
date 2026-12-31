import type { MoneyMovement, Prisma } from '@ibms/db';
import { compareMoney } from '../common/money.util';
import { writeMovement, type MoneyTx } from './money-paper';
import { refundStanding } from './refund-money.repository';

/** What the bank returned: the payment a cheque of the office had made. */
export interface ReturnedPayment {
  movements: MoneyMovement[];
  /** The invoices that owe the insurer again. */
  invoiceIds: string[];
}

const RETURNED_INCLUDE = {
  remittances: {
    where: { returnsRemittanceId: null },
    include: {
      instalment: {
        select: {
          id: true,
          invoiceId: true,
          invoice: { select: { customerId: true, policyId: true } },
        },
      },
    },
  },
  movements: true,
} satisfies Prisma.VoucherInclude;

/**
 * MODULE 9, LEFT FROM MODULE 8 (owner decision 244/3) — A CHEQUE THE OFFICE WROTE CAME BACK.
 *
 * What it paid is owed again: the remittance, the refund or the claim money. The money is in the trust
 * account again, on the paper it left by, the day the bank returned the cheque. ⛔ The clock is NOT started
 * again: the instalment keeps the day it was collected and the claim money the day it was received, so the
 * working days are counted from there. ⛔ And no difference is raised, for there is none.
 *
 * Runs inside the transaction that marks the cheque.
 */
export async function undoPaymentByCheque(
  tx: MoneyTx,
  input: { voucherId: string; returnedOn: Date; byUserId: string },
): Promise<ReturnedPayment> {
  const paper = await tx.voucher.findUniqueOrThrow({
    where: { id: input.voucherId },
    include: RETURNED_INCLUDE,
  });
  const back = {
    voucher: paper,
    occurredAt: input.returnedOn,
    recordedByUserId: input.byUserId,
  };
  switch (paper.purpose) {
    case 'INSURER_TRANSFER': {
      const invoiceIds = [
        ...new Set(paper.remittances.map((r) => r.instalment.invoiceId)),
      ].sort();
      for (const id of invoiceIds) {
        // The lock every act on an invoice's money takes, one by one in the same order.
        await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${id} FOR UPDATE`;
      }
      const movements: MoneyMovement[] = [];
      for (const went of paper.remittances) {
        const returned = await tx.remittance.create({
          data: {
            returnsRemittanceId: went.id,
            receiptId: went.receiptId,
            instalmentId: went.instalmentId,
            insurerId: went.insurerId,
            amount: went.amount.neg(),
            premiumPart: went.premiumPart.neg(),
            taxPart: went.taxPart.neg(),
            feesPart: went.feesPart.neg(),
            voucherId: paper.id,
            paymentChannelId: went.paymentChannelId,
            remittedAt: input.returnedOn,
          },
        });
        movements.push(
          await writeMovement(tx, {
            ...back,
            kind: 'REMITTANCE_RETURNED',
            amount: went.amount,
            customerId: went.instalment.invoice.customerId,
            insurerId: went.insurerId,
            policyId: went.instalment.invoice.policyId,
            instalmentId: went.instalmentId,
            remittanceId: returned.id,
          }),
        );
        await tx.invoiceInstalment.update({
          where: { id: went.instalmentId },
          data: {
            remittedPremium: { decrement: went.premiumPart },
            remittedTax: { decrement: went.taxPart },
            remittedFees: { decrement: went.feesPart },
            remittedAt: null,
          },
        });
      }
      return { movements, invoiceIds };
    }
    case 'REFUND_PAYOUT': {
      const paid = paper.movements.find((m) => m.kind === 'REFUND');
      if (!paid?.refundId) throw noPayment(paper.id);
      await tx.$queryRaw`SELECT "id" FROM "Refund" WHERE "id" = ${paid.refundId} FOR UPDATE`;
      const movement = await writeMovement(tx, {
        ...back,
        kind: 'REFUND_RETURNED',
        amount: paid.amount,
        customerId: paid.customerId,
        insurerId: paid.insurerId,
        policyId: paid.policyId,
        refundId: paid.refundId,
      });
      const refund = await tx.refund.findUniqueOrThrow({
        where: { id: paid.refundId },
        include: { moneyMovements: true },
      });
      const owed = refundStanding({ ...refund, paidAt: null });
      if (refund.paidAt !== null && compareMoney(owed.left, '0') > 0) {
        await tx.refund.update({
          where: { id: refund.id },
          data: { paidAt: null },
        });
      }
      return { movements: [movement], invoiceIds: [] };
    }
    case 'CLAIM_MONEY_HANDED_OVER': {
      const given = paper.movements.find((m) => m.kind === 'CLAIM_MONEY_OUT');
      if (!given) throw noPayment(paper.id);
      await tx.claimMoney.updateMany({
        where: { handedOverVoucherId: paper.id },
        // The day the law gives was counted from the day it was received, and it stays.
        data: {
          handedOverVoucherId: null,
          handedOverOn: null,
          proofDocumentId: null,
        },
      });
      const movement = await writeMovement(tx, {
        ...back,
        kind: 'CLAIM_MONEY_OUT_RETURNED',
        amount: given.amount,
        customerId: given.customerId,
        insurerId: given.insurerId,
        policyId: given.policyId,
        claimId: given.claimId,
      });
      return { movements: [movement], invoiceIds: [] };
    }
    default:
      // No other payment names a cheque (`tieCheque` has three callers).
      throw noPayment(paper.id);
  }
}

const noPayment = (voucherId: string) =>
  new Error(
    `Voucher ${voucherId} is not a payment a cheque of the office makes.`,
  );
