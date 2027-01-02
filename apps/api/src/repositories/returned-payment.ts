import type { MoneyMovement, Prisma } from '@ibms/db';
import { compareMoney } from '../common/money.util';
import { STANDING_RECEIPT, writeMovement, type MoneyTx } from './money-paper';
import { refundStanding } from './refund-money.repository';

/** What was taken back: a payment whose cheque the bank returned, or a paper that was cancelled. */
export interface UndonePaper {
  movements: MoneyMovement[];
  /** The invoices whose money it was: each owes again what the paper had settled. */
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
          collectedAt: true,
          remittedAt: true,
          _count: { select: { receipts: { where: STANDING_RECEIPT } } },
        },
      },
    },
  },
  movements: true,
} satisfies Prisma.VoucherInclude;

/**
 * A PAYMENT OF THE OFFICE THAT DID NOT STAND: its cheque came back (module 9, owner decision 244/3), or its
 * paper was cancelled by two people (module 14, owner decision 250).
 *
 * What it paid is owed again: the remittance, the refund, the claim money or a partner's share. The money is
 * where it was, in the trust account or the office's own, on the paper it left by, on the day given. ⛔ The clock is NOT started
 * again: the instalment keeps the day it was collected and the claim money the day it was received, so the
 * working days are counted from there. ⛔ And no difference is raised, for there is none.
 *
 * Runs inside the transaction that marks the cheque or the paper.
 */
export async function undoPayment(
  tx: MoneyTx,
  input: { voucherId: string; on: Date; byUserId: string },
): Promise<UndonePaper> {
  const undone = await undoWhatItPaid(tx, input);
  const exchange = await undoExchangeDifference(tx, input);
  if (exchange) undone.movements.push(exchange);
  return undone;
}

/** Owner decision 252/3 — what the payment had gained or lost on its rate goes back with it. */
async function undoExchangeDifference(
  tx: MoneyTx,
  input: { voucherId: string; on: Date; byUserId: string },
): Promise<MoneyMovement | null> {
  const paper = await tx.voucher.findUniqueOrThrow({
    where: { id: input.voucherId },
    include: { movements: { where: { kind: 'EXCHANGE_DIFFERENCE' } } },
  });
  const went = paper.movements[0];
  return went
    ? writeMovement(tx, {
        kind: 'EXCHANGE_DIFFERENCE_CANCELLED',
        amount: went.amount,
        voucher: paper,
        opposes: went,
        occurredAt: input.on,
        recordedByUserId: input.byUserId,
      })
    : null;
}

async function undoWhatItPaid(
  tx: MoneyTx,
  input: { voucherId: string; on: Date; byUserId: string },
): Promise<UndonePaper> {
  const paper = await tx.voucher.findUniqueOrThrow({
    where: { id: input.voucherId },
    include: RETURNED_INCLUDE,
  });
  const back = {
    voucher: paper,
    occurredAt: input.on,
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
            remittedAt: input.on,
          },
        });
        movements.push(
          await writeMovement(tx, {
            ...back,
            kind: 'REMITTANCE_RETURNED',
            amount: went.amount,
            opposes: paper.movements.find((m) => m.remittanceId === went.id),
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
            // All of it paid to the insurer by the customer himself: the insurer has it, whatever came back.
            remittedAt:
              went.instalment.collectedAt !== null &&
              went.instalment._count.receipts === 0
                ? went.instalment.remittedAt
                : null,
            // No receipt stands behind what the office paid out of its own money (owner decision 252/8).
            ...(went.receiptId === null
              ? {
                  carriedByOffice: {
                    update: { paidToInsurer: { decrement: went.amount } },
                  },
                }
              : {}),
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
        opposes: paid,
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
        opposes: given,
      });
      return { movements: [movement], invoiceIds: [] };
    }
    case 'PARTNER_SHARE': {
      // MODULE 13 part 2 — his share is owed to him again, out of the office's own money.
      const paid = paper.movements.find((m) => m.kind === 'PARTNER_SHARE_PAID');
      if (!paid) throw noPayment(paper.id);
      const movement = await writeMovement(tx, {
        ...back,
        kind: 'PARTNER_SHARE_PAID_RETURNED',
        amount: paid.amount,
        opposes: paid,
      });
      return { movements: [movement], invoiceIds: [] };
    }
    default:
      throw noPayment(paper.id);
  }
}

const noPayment = (voucherId: string) =>
  new Error(
    `Voucher ${voucherId} is not a payment that is taken back this way.`,
  );
