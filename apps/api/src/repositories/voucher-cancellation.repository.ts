import { Injectable } from '@nestjs/common';
import type {
  DebtClosureDecision,
  MoneyMovement,
  MoneyMovementKind,
  Prisma,
  VoucherCancellation,
} from '@ibms/db';
import { compareMoney, isZeroMoney, subtractMoney } from '../common/money.util';
import {
  paidByOfficeOf,
  remittedOf,
  takenToOfficeOf,
} from '../modules/finance/insurer-share';
import { todayInJordan } from '../modules/regulatory-returns/regulatory-shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  STANDING_RECEIPT,
  TAKEN_TO_OFFICE,
  writeMovement,
  type MoneyTx,
} from './money-paper';
import { heldForPaying } from './other-currency';
import { refundStanding } from './refund-money.repository';
import { undoPayment, type UndonePaper } from './returned-payment';
import { heldInTrust, VOUCHER_INCLUDE } from './trust-account.repository';

const CANCELLATION_INCLUDE = {
  voucher: { include: VOUCHER_INCLUDE },
  combinedDutyAct: true,
} satisfies Prisma.VoucherCancellationInclude;
export type VoucherCancellationRow = Prisma.VoucherCancellationGetPayload<{
  include: typeof CANCELLATION_INCLUDE;
}>;

/** Why a paper cannot be cancelled. Each is a sentence of its own on the screen. */
export type WhyNotCancelled =
  | 'cancelled_already'
  | 'on_a_bank_statement'
  | 'went_by_a_cheque'
  | 'used_his_balance'
  | 'followed_by_a_transfer'
  | 'followed_by_a_settlement'
  | 'open_difference'
  | 'debt_was_closed'
  | 'rest_was_carried'
  | 'money_went_on';

/** The opposite of each movement a paper may carry, but the three `undoPayment` takes back. */
const OPPOSITE: Partial<Record<MoneyMovementKind, MoneyMovementKind>> = {
  RECEIPT: 'RECEIPT_CANCELLED',
  REFUND_FROM_INSURER: 'REFUND_FROM_INSURER_CANCELLED',
  CLAIM_MONEY_IN: 'CLAIM_MONEY_IN_CANCELLED',
  PREMIUM_TAKEN_TO_OFFICE: 'PREMIUM_TAKEN_TO_OFFICE_CANCELLED',
  INSURER_SURPLUS_IN: 'INSURER_SURPLUS_OUT',
  INSURER_SURPLUS_OUT: 'INSURER_SURPLUS_IN',
  OTHER_PURPOSE_IN: 'OTHER_PURPOSE_OUT',
  OTHER_PURPOSE_OUT: 'OTHER_PURPOSE_IN',
  PARTNER_SHARE_PAID: 'PARTNER_SHARE_PAID_RETURNED',
  PARTNER_SHARE_GIVEN_BACK: 'PARTNER_SHARE_GIVEN_BACK_CANCELLED',
  EXCHANGE_DIFFERENCE: 'EXCHANGE_DIFFERENCE_CANCELLED',
};

/**
 * MODULE 14, LEFT FROM MODULE 9 (owner decision 250) — A PAPER IS CANCELLED, NEVER DELETED: one person asks with
 * a reason and another answers. It keeps its number, an opposite movement on the same paper takes its money
 * back, and what it had settled is owed again.
 */
@Injectable()
export class VoucherCancellationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(input: {
    waiting: boolean;
    only?: string;
    skip: number;
    take: number;
  }) {
    const where = (waiting: boolean): Prisma.VoucherCancellationWhereInput => ({
      decision: waiting ? null : { not: null },
    });
    const [rows, waiting, answered] = await Promise.all([
      this.prisma.client.voucherCancellation.findMany({
        where: input.only ? { id: input.only } : where(input.waiting),
        include: CANCELLATION_INCLUDE,
        orderBy: [
          input.waiting ? { requestedAt: 'asc' } : { decidedAt: 'desc' },
          { id: 'asc' },
        ],
        skip: input.skip,
        take: input.take,
      }),
      this.prisma.client.voucherCancellation.count({ where: where(true) }),
      this.prisma.client.voucherCancellation.count({ where: where(false) }),
    ]);
    return { rows, counts: { waiting, answered } };
  }

  find(id: string): Promise<VoucherCancellationRow | null> {
    return this.prisma.client.voucherCancellation.findUnique({
      where: { id },
      include: CANCELLATION_INCLUDE,
    });
  }

  /** The transfers whose insurer confirmed that they arrived, and the day it says: its last answer is what holds. */
  async confirmedByInsurer(voucherIds: string[]): Promise<Map<string, Date>> {
    if (voucherIds.length === 0) return new Map();
    const rows = await this.prisma.client.gateTransfer.findMany({
      where: { officeVoucherId: { in: voucherIds } },
      select: {
        officeVoucherId: true,
        answers: {
          orderBy: { answeredAt: 'desc' },
          take: 1,
          select: { arrivedOn: true },
        },
      },
    });
    return new Map(
      rows.flatMap((r) =>
        r.answers[0]?.arrivedOn
          ? [[r.officeVoucherId, r.answers[0].arrivedOn]]
          : [],
      ),
    );
  }

  /** Asked again when it is answered: between the two the paper may have been followed by another. */
  request(input: {
    voucherId: string;
    reason: string;
    requestedByUserId: string;
  }): Promise<
    | { outcome: 'asked'; row: VoucherCancellation }
    | { outcome: 'refused'; why: WhyNotCancelled }
    | { outcome: 'unknown' }
  > {
    return this.prisma.client.$transaction(async (tx) => {
      const paper = await lockPaper(tx, input.voucherId);
      if (!paper) return { outcome: 'unknown' as const };
      const why = await whyNot(tx, paper);
      if (why) return { outcome: 'refused' as const, why };
      const row = await tx.voucherCancellation.create({ data: input });
      return { outcome: 'asked' as const, row };
    });
  }

  /** The approval, the paper's mark and the opposite movement are written together, or none is. */
  decide(input: {
    id: string;
    voucherId: string;
    decision: DebtClosureDecision;
    decisionReason: string | null;
    decidedByUserId: string;
    combinedDutyActId: string | null;
  }): Promise<
    | { outcome: 'decided'; undone: UndonePaper | null }
    | { outcome: 'already_decided' }
    | { outcome: 'refused'; why: WhyNotCancelled }
  > {
    return this.prisma.client.$transaction(async (tx) => {
      const paper = await lockPaper(tx, input.voucherId);
      const asked = await tx.voucherCancellation.findUniqueOrThrow({
        where: { id: input.id },
      });
      if (!paper || asked.decision !== null) {
        return { outcome: 'already_decided' as const };
      }
      const approved = input.decision === 'APPROVED';
      if (approved) {
        const why = await whyNot(tx, paper);
        if (why) return { outcome: 'refused' as const, why };
      }
      const at = new Date();
      await tx.voucherCancellation.update({
        where: { id: input.id },
        data: {
          decision: input.decision,
          decisionReason: input.decisionReason,
          decidedByUserId: input.decidedByUserId,
          decidedAt: at,
          combinedDutyActId: input.combinedDutyActId,
        },
      });
      if (!approved) return { outcome: 'decided' as const, undone: null };
      const today = todayInJordan();
      const undone = await takeBack(tx, paper, {
        on: today,
        at,
        byUserId: input.decidedByUserId,
      });
      await tx.voucher.update({
        where: { id: paper.id },
        data: { cancelledOn: today },
      });
      // Both figures of an open difference about it were the paper's own.
      await tx.moneyDifference.updateMany({
        where: { voucherId: paper.id, closedAt: null },
        data: {
          closedAt: at,
          closedByUserId: input.decidedByUserId,
          closeReason: asked.reason,
        },
      });
      return { outcome: 'decided' as const, undone };
    });
  }
}

const PAPER_INCLUDE = {
  movements: true,
  receipts: { where: STANDING_RECEIPT },
  remittances: { select: { instalmentId: true, receiptId: true } },
  cheques: { select: { id: true } },
  statementMatches: { select: { id: true } },
  claimMoneyIn: true,
  differences: {
    where: { closedAt: null, statementLineId: { not: null } },
    select: { id: true },
  },
} satisfies Prisma.VoucherInclude;
type Paper = Prisma.VoucherGetPayload<{ include: typeof PAPER_INCLUDE }>;

async function lockPaper(tx: MoneyTx, id: string): Promise<Paper | null> {
  const named = await tx.voucher.findUnique({
    where: { id },
    select: {
      receipts: { select: { invoiceId: true } },
      movements: { select: { instalment: { select: { invoiceId: true } } } },
    },
  });
  if (!named) return null;
  // The invoices first and in one order, as every act on an invoice's money takes them.
  const invoiceIds = [
    ...new Set(
      [
        ...named.receipts.map((r) => r.invoiceId),
        ...named.movements.map((m) => m.instalment?.invoiceId),
      ].filter((x) => x !== undefined),
    ),
  ].sort();
  for (const invoiceId of invoiceIds) {
    await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${invoiceId} FOR UPDATE`;
  }
  await tx.$queryRaw`SELECT "id" FROM "Voucher" WHERE "id" = ${id} FOR UPDATE`;
  // A settlement of the commission this money earned is made under its insurer's lock (`CommissionSettlement`).
  await tx.$queryRaw`
    SELECT s."id" FROM "Insurer" s WHERE s."id" IN (
      SELECT p."insurerId" FROM "Invoice" i JOIN "Policy" p ON p."id" = i."policyId" WHERE i."id" = ANY(${invoiceIds}))
     ORDER BY s."id" FOR NO KEY UPDATE`;
  return tx.voucher.findUnique({ where: { id }, include: PAPER_INCLUDE });
}

async function whyNot(
  tx: MoneyTx,
  paper: Paper,
): Promise<WhyNotCancelled | null> {
  if (paper.cancelledOn) return 'cancelled_already';
  if (paper.statementMatches.length > 0 || paper.differences.length > 0) {
    return 'on_a_bank_statement';
  }
  // The cheque has its own steps, and the bank's answer to it takes the money back by itself.
  if (paper.cheques.length > 0) return 'went_by_a_cheque';
  if (paper.nonBank) return 'used_his_balance';

  for (const went of paper.remittances) {
    if (went.receiptId !== null) continue;
    // The office paid this premium itself, and the customer's money for it went to the office since.
    const n = await tx.invoiceInstalment.findUniqueOrThrow({
      where: { id: went.instalmentId },
      select: { moneyMovements: { where: TAKEN_TO_OFFICE } },
    });
    if (!isZeroMoney(takenToOfficeOf(n))) return 'followed_by_a_transfer';
  }
  for (const receipt of paper.receipts) {
    const why = await whyNotTheReceipt(
      tx,
      receipt.instalmentId,
      paper.createdAt,
    );
    if (why) return why;
  }
  // The dollars he paid were exchanged or sent on since: taken back now, they would be another customer's.
  if (
    paper.book === 'RECEIPT' &&
    paper.purpose !== 'CURRENCY_EXCHANGE' &&
    paper.trustAccountId !== null &&
    paper.currencyAmount !== null
  ) {
    const held = await heldForPaying(tx, {
      trustAccountId: paper.trustAccountId,
      currency: paper.currency,
    });
    if (!held || compareMoney(held.amount, paper.currencyAmount) < 0) {
      return 'money_went_on';
    }
  }
  if (paper.claimMoneyIn.some((part) => part.handedOverOn !== null)) {
    return 'money_went_on';
  }
  const credit = paper.movements.find((m) => m.kind === 'REFUND_FROM_INSURER');
  if (credit?.refundId) {
    await tx.$queryRaw`SELECT "id" FROM "Refund" WHERE "id" = ${credit.refundId} FOR UPDATE`;
    const refund = await tx.refund.findUniqueOrThrow({
      where: { id: credit.refundId },
      include: { moneyMovements: true },
    });
    if (
      refund.keptAsBalanceAt !== null ||
      !isZeroMoney(refundStanding(refund).out)
    ) {
      return 'money_went_on';
    }
  }
  for (const m of paper.movements) {
    if (m.kind !== 'INSURER_SURPLUS_IN' && m.kind !== 'OTHER_PURPOSE_IN') {
      continue;
    }
    await tx.$queryRaw`SELECT "id" FROM "TrustAccount" ORDER BY "id" FOR UPDATE`;
    const held = await heldInTrust(
      tx,
      m.kind === 'OTHER_PURPOSE_IN'
        ? { holder: 'OFFICE' }
        : { holder: 'INSURER', partyId: m.insurerId ?? '' },
    );
    // ⛔ What is short would come out of the customers' money.
    if (compareMoney(held, m.amountInJod ?? m.amount) < 0) {
      return 'money_went_on';
    }
  }
  return null;
}

/** A premium received: nothing may have followed it. */
async function whyNotTheReceipt(
  tx: MoneyTx,
  instalmentId: string,
  receivedAt: Date,
): Promise<WhyNotCancelled | null> {
  const n = await tx.invoiceInstalment.findUniqueOrThrow({
    where: { id: instalmentId },
    include: {
      moneyMovements: { where: TAKEN_TO_OFFICE },
      exceptions: { where: { status: { not: 'resolved' } } },
      invoice: { select: { status: true } },
      carriedByOffice: {
        select: {
          recordedAt: true,
          way: true,
          amount: true,
          paidToInsurer: true,
        },
      },
    },
  });
  // What the office paid the insurer out of its own money never was this customer's: nothing of his went on.
  const wentOn = subtractMoney(remittedOf(n).total, paidByOfficeOf(n));
  if (!isZeroMoney(wentOn) || !isZeroMoney(takenToOfficeOf(n))) {
    return 'followed_by_a_transfer';
  }
  // The commission it earned stands on a settlement: that one is withdrawn first, where it still may be.
  const settled = await tx.commissionSettlementLine.count({
    where: {
      releasedAt: null,
      movement: {
        OR: [{ instalmentId }, { original: { instalmentId } }],
      },
    },
  });
  if (settled > 0) return 'followed_by_a_settlement';
  if (n.exceptions.length > 0 || n.invoice.status === 'EXCEPTION_RAISED') {
    return 'open_difference';
  }
  // The office took the rest on itself, or the insurer took it off the commission: it was the rest because of this.
  if (n.carriedByOffice && n.carriedByOffice.recordedAt > receivedAt) {
    return 'rest_was_carried';
  }
  // The debt was closed on what was unpaid with this money in hand. Money that came after it changes nothing of that.
  return n.closedUncollectedAt && n.closedUncollectedAt > receivedAt
    ? 'debt_was_closed'
    : null;
}

async function takeBack(
  tx: MoneyTx,
  paper: Paper,
  act: { on: Date; at: Date; byUserId: string },
): Promise<UndonePaper> {
  switch (paper.purpose) {
    case 'INSURER_TRANSFER':
    case 'REFUND_PAYOUT':
    case 'CLAIM_MONEY_HANDED_OVER':
      return undoPayment(tx, {
        voucherId: paper.id,
        on: act.on,
        byUserId: act.byUserId,
      });
    default:
  }
  const movements: MoneyMovement[] = [];
  const invoiceIds = new Set<string>();
  for (const went of paper.movements) {
    const kind = OPPOSITE[went.kind];
    if (!kind) {
      throw new Error(`Voucher ${paper.id}: no opposite of ${went.kind}.`);
    }
    const receipt = paper.receipts.find((r) => r.id === went.receiptId);
    let cancelling: string | null = null;
    if (receipt) {
      await tx.receipt.update({
        where: { id: receipt.id },
        data: { cancelledAt: act.at },
      });
      const back = await tx.receipt.create({
        data: {
          cancelsReceiptId: receipt.id,
          invoiceId: receipt.invoiceId,
          instalmentId: receipt.instalmentId,
          amount: receipt.amount.neg(),
          method: receipt.method,
          paymentChannelId: receipt.paymentChannelId,
          voucherId: paper.id,
          receivedAt: act.at,
        },
      });
      cancelling = back.id;
      invoiceIds.add(receipt.invoiceId);
      await tx.invoiceInstalment.update({
        where: { id: receipt.instalmentId },
        data: { collectedAt: null, reconciledAt: null, remittedAt: null },
      });
    }
    if (went.kind === 'PREMIUM_TAKEN_TO_OFFICE' && went.instalmentId) {
      const n = await tx.invoiceInstalment.update({
        where: { id: went.instalmentId },
        data: { remittedAt: null },
      });
      invoiceIds.add(n.invoiceId);
    }
    if (went.kind === 'REFUND_FROM_INSURER' && went.refundId) {
      await withoutTheCredit(tx, went.refundId);
    }
    movements.push(
      await writeMovement(tx, {
        kind,
        amount: went.amount,
        voucher: paper,
        opposes: went,
        occurredAt: act.on,
        recordedByUserId: act.byUserId,
        ...(cancelling ? { receiptId: cancelling } : {}),
      }),
    );
  }
  await tx.claimMoney.updateMany({
    where: { receivedVoucherId: paper.id },
    data: { cancelledOn: act.on },
  });
  return { movements, invoiceIds: [...invoiceIds] };
}

/** The refund owes the amount the office calculated again, and an approval given to another figure is asked
 * for again. */
async function withoutTheCredit(tx: MoneyTx, refundId: string): Promise<void> {
  const refund = await tx.refund.findUniqueOrThrow({
    where: { id: refundId },
    include: { endorsement: { select: { premiumAdjustment: true } } },
  });
  const amount = refund.endorsement.premiumAdjustment
    ? refund.endorsement.premiumAdjustment.abs()
    : refund.amount;
  await tx.refund.update({
    where: { id: refundId },
    data: {
      amount,
      creditPremium: null,
      creditTax: null,
      creditFees: null,
      ...(compareMoney(amount, refund.amount) !== 0
        ? {
            approvedByUserId: null,
            approvalThresholdMatrixLevel: null,
            combinedDutyActId: null,
          }
        : {}),
    },
  });
}
