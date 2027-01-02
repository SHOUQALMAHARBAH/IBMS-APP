import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { MoneyMovement, Voucher } from '@ibms/db';
import {
  addMoney,
  compareMoney,
  MONEY_CURRENCY,
  subtractMoney,
  sumMoney,
} from '../common/money.util';
import { PrismaService } from '../prisma/prisma.service';
import { movedInDinars } from '../modules/finance/instalments';
import { filePaper } from '../modules/paper/file-paper';
import type { DeclaredActRow } from './declared-act.repository';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import {
  writePremiumReceipt,
  type PremiumReceiptOutcome,
} from './invoice.repository';
import {
  findWrittenCheque,
  openTrustAccountId,
  seriesOfPolicy,
  tieCheque,
  writeMovement,
  writeVoucher,
  type MoneyTx,
} from './money-paper';
import { writeExchangeDifference, type OtherCurrency } from './other-currency';
import { writeDifference } from './trust-account.repository';

const REFUND_MONEY_INCLUDE = {
  moneyMovements: {
    orderBy: { occurredAt: 'asc' },
    include: {
      voucher: {
        select: {
          year: true,
          number: true,
          means: true,
          reference: true,
          nonBank: true,
        },
      },
    },
  },
  endorsement: {
    select: {
      id: true,
      status: true,
      changeType: true,
      policy: {
        select: {
          id: true,
          policyNumber: true,
          customerId: true,
          insurerId: true,
          customer: { select: { id: true, legalName: true } },
          insurer: { select: INSURER_IDENTITY_SELECT },
          insuranceLine: true,
          ...INSURANCE_LINE_NAME_INCLUDE,
        },
      },
    },
  },
} satisfies Prisma.RefundInclude;
export type RefundMoneyRow = Prisma.RefundGetPayload<{
  include: typeof REFUND_MONEY_INCLUDE;
}>;

/** What the insurer gave back on a refund, what went out of it, and what is still the customer's. */
export function refundStanding(refund: {
  amount: Prisma.Decimal;
  paidAt: Date | null;
  moneyMovements: readonly { kind: string; amount: Prisma.Decimal }[];
}) {
  const of = (kind: string) =>
    sumMoney(
      refund.moneyMovements.filter((m) => m.kind === kind).map((m) => m.amount),
    );
  const credited = subtractMoney(
    of('REFUND_FROM_INSURER'),
    of('REFUND_FROM_INSURER_CANCELLED'),
  );
  // What a returned cheque had paid did not leave after all.
  const out = subtractMoney(of('REFUND'), of('REFUND_RETURNED'));
  const isCredited = compareMoney(credited, '0') > 0;
  // Before the insurer's credit the office may pay the amount it calculated; after it, what is his is
  // what the insurer gave back.
  const owed = isCredited
    ? credited
    : refund.paidAt === null
      ? refund.amount
      : out;
  const left = subtractMoney(owed, out);
  return {
    credited,
    out,
    isCredited,
    left: compareMoney(left, '0') > 0 ? left : subtractMoney(left, left),
  };
}

export type RefundMoneyState = 'to_pay' | 'kept' | 'paid';

/**
 * MODULE 8 item 11 — the money of a refund: what the insurer gives back, what is paid out to the
 * customer, and what he asked the office to keep. ⛔ Never subtracted from the next premium in one figure.
 */
@Injectable()
export class RefundMoneyRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(id: string): Promise<RefundMoneyRow | null> {
    return this.prisma.client.refund.findUnique({
      where: { id },
      include: REFUND_MONEY_INCLUDE,
    });
  }

  async list(input: {
    state: RefundMoneyState;
    search?: string;
    only?: string;
    skip: number;
    take: number;
  }): Promise<{
    rows: RefundMoneyRow[];
    total: number;
    counts: Record<RefundMoneyState, number>;
  }> {
    const states: Record<RefundMoneyState, Prisma.RefundWhereInput> = {
      to_pay: { paidAt: null, keptAsBalanceAt: null },
      kept: { paidAt: null, keptAsBalanceAt: { not: null } },
      paid: { paidAt: { not: null } },
    };
    const policy: Prisma.PolicyWhereInput = input.search
      ? {
          OR: [
            { policyNumber: { contains: input.search, mode: 'insensitive' } },
            {
              customer: {
                legalName: { contains: input.search, mode: 'insensitive' },
              },
            },
          ],
        }
      : {};
    const where = (state: RefundMoneyState): Prisma.RefundWhereInput => ({
      ...states[state],
      endorsement: { discardedAt: null, policy },
    });
    const count = (state: RefundMoneyState) =>
      this.prisma.client.refund.count({ where: where(state) });
    const [rows, toPay, kept, paid] = await Promise.all([
      this.prisma.client.refund.findMany({
        where: {
          ...where(input.state),
          ...(input.only ? { id: input.only } : {}),
        },
        include: REFUND_MONEY_INCLUDE,
        orderBy: [
          input.state === 'paid' ? { paidAt: 'desc' } : { createdAt: 'asc' },
          { id: 'asc' },
        ],
        skip: input.skip,
        take: input.take,
      }),
      count('to_pay'),
      count('kept'),
      count('paid'),
    ]);
    const counts = { to_pay: toPay, kept, paid };
    return {
      rows,
      total: input.only ? rows.length : counts[input.state],
      counts,
    };
  }

  /**
   * The insurer's own credit, copied from its paper: premium, tax and fees. It is the refund's amount
   * from now on, so an approval given to another figure is asked for again.
   */
  recordCredit(input: {
    refundId: string;
    credit: {
      premium: Prisma.Decimal;
      tax: Prisma.Decimal;
      fees: Prisma.Decimal;
    };
    occurredOn: Date;
    means: string;
    reference: string | null;
    meansParty: string | null;
    /** What came into the bank, where it was not dinars. */
    other?: OtherCurrency | null;
    needsApproval: (amount: Prisma.Decimal) => boolean;
    recordedByUserId: string;
  }): Promise<
    | {
        outcome: 'recorded';
        movement: MoneyMovement;
        approvalAskedAgain: boolean;
      }
    | { outcome: 'already_credited' }
  > {
    return this.prisma.client.$transaction(async (tx) => {
      const refund = await lockRefund(tx, input.refundId);
      if (refundStanding(refund).isCredited) {
        return { outcome: 'already_credited' as const };
      }
      const { policy } = refund.endorsement;
      const { premium, tax, fees } = input.credit;
      const total = sumMoney([premium, tax, fees]);
      const { voucher } = await refundPaper(tx, refund, {
        book: 'RECEIPT',
        purpose: 'REFUND_FROM_INSURER',
        occurredOn: input.occurredOn,
        means: input.means,
        reference: input.reference,
        meansParty: input.meansParty,
        amount: total,
        other: input.other,
        recordedByUserId: input.recordedByUserId,
      });
      const movement = await writeMovement(tx, {
        kind: 'REFUND_FROM_INSURER',
        amount: total,
        voucher,
        customerId: policy.customerId,
        insurerId: policy.insurerId,
        policyId: policy.id,
        refundId: refund.id,
        recordedByUserId: input.recordedByUserId,
      });
      await writeExchangeDifference(tx, voucher, input.recordedByUserId);
      // The office calculated the premium alone, so the premium is what is compared.
      if (compareMoney(premium, refund.amount) !== 0) {
        await writeDifference(tx, {
          kind:
            compareMoney(premium, refund.amount) > 0
              ? 'INSURER_OVERPAID'
              : 'INSURER_UNDERPAID',
          theirAmount: premium,
          ourAmount: refund.amount,
          insurerId: policy.insurerId,
          voucherId: voucher.id,
          raisedByUserId: input.recordedByUserId,
        });
      }
      const sameAmount = compareMoney(total, refund.amount) === 0;
      // Paid already, and the insurer gave back more: the rest is still the customer's, so the refund is
      // open again for it. What was paid stays on its own paper with its own day.
      const opensAgain =
        refund.paidAt !== null && compareMoney(total, refund.amount) > 0;
      const approvalAskedAgain =
        !sameAmount &&
        (refund.paidAt === null || opensAgain) &&
        refund.approvedByUserId !== null &&
        input.needsApproval(total);
      if (sameAmount || refund.paidAt === null || opensAgain) {
        await tx.refund.update({
          where: { id: refund.id },
          data: {
            amount: total,
            creditPremium: premium,
            creditTax: tax,
            creditFees: fees,
            ...(opensAgain ? { paidAt: null } : {}),
            ...(approvalAskedAgain
              ? {
                  approvedByUserId: null,
                  approvalThresholdMatrixLevel: null,
                  combinedDutyActId: null,
                }
              : {}),
          },
        });
      }
      return { outcome: 'recorded' as const, movement, approvalAskedAgain };
    });
  }

  /** Pays the customer all that is left of his refund, on a numbered paper, in one transaction. */
  payOut(input: {
    refundId: string;
    /** What the caller checked. Read again under the lock, so nothing is paid on a stale figure. */
    left: Prisma.Decimal;
    approvedByUserId: string | null;
    paidAt: Date;
    occurredOn: Date;
    means: string;
    reference: string | null;
    /** What was handed to him, where it was not dinars. */
    other?: OtherCurrency | null;
    recordedByUserId: string;
  }): Promise<
    | { outcome: 'paid'; movement: MoneyMovement; paidAt: Date }
    | { outcome: 'changed' }
    | { outcome: 'cheque_not_written' }
  > {
    return this.prisma.client.$transaction(async (tx) => {
      const refund = await lockRefund(tx, input.refundId);
      const standing = refundStanding(refund);
      if (
        compareMoney(standing.left, input.left) !== 0 ||
        compareMoney(standing.left, '0') <= 0 ||
        refund.approvedByUserId !== input.approvedByUserId
      ) {
        return { outcome: 'changed' as const };
      }
      const { policy } = refund.endorsement;
      const cheque =
        input.means === 'cheque'
          ? await findWrittenCheque(tx, {
              chequeNumber: input.reference,
              amount: input.left,
              other: input.other,
              customerId: policy.customerId,
            })
          : null;
      if (input.means === 'cheque' && cheque === null) {
        return { outcome: 'cheque_not_written' as const };
      }
      const { voucher } = await refundPaper(tx, refund, {
        book: 'PAYMENT',
        purpose: 'REFUND_PAYOUT',
        occurredOn: input.occurredOn,
        means: input.means,
        reference: input.reference,
        amount: input.left,
        other: input.other,
        recordedByUserId: input.recordedByUserId,
      });
      if (cheque) await tieCheque(tx, cheque, voucher, input.recordedByUserId);
      const movement = await writeMovement(tx, {
        kind: 'REFUND',
        amount: input.left,
        voucher,
        customerId: policy.customerId,
        insurerId: policy.insurerId,
        policyId: policy.id,
        refundId: refund.id,
        recordedByUserId: input.recordedByUserId,
      });
      await writeExchangeDifference(tx, voucher, input.recordedByUserId);
      const paidAt = refund.paidAt ?? input.paidAt;
      if (refund.paidAt === null) {
        await tx.refund.update({ where: { id: refund.id }, data: { paidAt } });
      }
      return { outcome: 'paid' as const, movement, paidAt };
    });
  }

  /** Decision 225/4 — he asked the office to keep it: his balance, on his written consent. */
  async keep(input: {
    refundId: string;
    paperId: string;
    keptByUserId: string;
  }): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const refund = await lockRefund(tx, input.refundId);
      if (refund.paidAt !== null || refund.keptAsBalanceAt !== null) {
        return false;
      }
      const paper = await filePaper(tx, {
        paperId: input.paperId,
        uploadedByUserId: input.keptByUserId,
        category: 'MONEY_PAPER',
        classification: 'HIGHLY_CONFIDENTIAL',
        customerId: refund.endorsement.policy.customerId,
        policyId: refund.endorsement.policy.id,
      });
      await tx.refund.update({
        where: { id: refund.id },
        data: {
          keptAsBalanceAt: new Date(),
          keptConsentDocumentId: paper.id,
          keptByUserId: input.keptByUserId,
        },
      });
      return true;
    });
  }

  /**
   * His balance pays an instalment: two movements, each on its own paper — out to him, and in from him.
   * Neither passes the bank, and neither figure is ever netted.
   */
  async useBalance(input: {
    refundId: string;
    invoiceId: string;
    instalmentId: string;
    amount: Prisma.Decimal;
    at: Date;
    occurredOn: Date;
    /** A person said it is another payment of the same amount on the same day. */
    anotherPayment: boolean;
    declared: DeclaredActRow | null;
    recordedByUserId: string;
  }): Promise<
    | {
        outcome: 'used';
        out: MoneyMovement;
        receipt: Extract<PremiumReceiptOutcome, { outcome: 'recorded' }>;
      }
    | { outcome: 'more_than_the_balance'; left: Prisma.Decimal }
    | { outcome: 'not_kept' }
    | { outcome: 'not_his_instalment' }
    | { outcome: 'another_currency' }
    | { outcome: 'receipt_refused'; receipt: PremiumReceiptOutcome }
  > {
    return rollingBack(this.prisma, async (tx, giveUp) => {
      const refund = await lockRefund(tx, input.refundId);
      if (refund.keptAsBalanceAt === null || refund.paidAt !== null) {
        return { outcome: 'not_kept' as const };
      }
      const { left, out, credited } = refundStanding(refund);
      if (compareMoney(input.amount, left) > 0) {
        return { outcome: 'more_than_the_balance' as const, left };
      }
      const { policy } = refund.endorsement;
      const instalment = await tx.invoiceInstalment.findFirst({
        where: { id: input.instalmentId, invoiceId: input.invoiceId },
        select: {
          invoice: {
            select: {
              customerId: true,
              currency: true,
              policyId: true,
              policy: { select: { insurerId: true } },
              openingBalance: { select: { insurerId: true } },
            },
          },
        },
      });
      if (instalment?.invoice.customerId !== policy.customerId) {
        return { outcome: 'not_his_instalment' as const };
      }
      // His balance is in dinars, and nothing here says what a dinar was worth that day.
      if (instalment.invoice.currency !== MONEY_CURRENCY) {
        return { outcome: 'another_currency' as const };
      }
      const paper = await refundPaper(tx, refund, {
        book: 'PAYMENT',
        purpose: 'REFUND_PAYOUT',
        occurredOn: input.occurredOn,
        means: null,
        reference: null,
        nonBank: true,
        amount: input.amount,
        recordedByUserId: input.recordedByUserId,
      });
      const movement = await writeMovement(tx, {
        kind: 'REFUND',
        amount: input.amount,
        voucher: paper.voucher,
        customerId: policy.customerId,
        insurerId: policy.insurerId,
        policyId: policy.id,
        refundId: refund.id,
        recordedByUserId: input.recordedByUserId,
      });
      const receipt = await writePremiumReceipt(tx, {
        invoiceId: input.invoiceId,
        instalmentId: input.instalmentId,
        amount: input.amount,
        moved: movedInDinars(input.amount),
        method: null,
        reference: null,
        nonBank: true,
        anotherPayment: input.anotherPayment,
        declared: input.declared,
        paymentChannelId: null,
        receivedAt: input.at,
        customerId: policy.customerId,
        insurerId:
          instalment.invoice.policy?.insurerId ??
          instalment.invoice.openingBalance?.insurerId ??
          null,
        policyId: instalment.invoice.policyId,
        recordedByUserId: input.recordedByUserId,
      });
      if (receipt.outcome !== 'recorded') {
        return giveUp({ outcome: 'receipt_refused' as const, receipt });
      }
      if (compareMoney(addMoney(out, input.amount), credited) >= 0) {
        await tx.refund.update({
          where: { id: refund.id },
          data: { paidAt: input.at },
        });
      }
      return { outcome: 'used' as const, out: movement, receipt };
    });
  }
}

/** Answers what the work says, and undoes everything it wrote when it says to give up. */
async function rollingBack<T>(
  prisma: PrismaService,
  work: (tx: MoneyTx, giveUp: (answer: T) => never) => Promise<T>,
): Promise<T> {
  class GaveUp extends Error {
    constructor(readonly answer: T) {
      super('given up');
    }
  }
  try {
    return await prisma.client.$transaction((tx) =>
      work(tx, (answer) => {
        throw new GaveUp(answer);
      }),
    );
  } catch (err) {
    if (err instanceof GaveUp) return err.answer as T;
    throw err;
  }
}

async function lockRefund(tx: MoneyTx, id: string): Promise<RefundMoneyRow> {
  await tx.$queryRaw`SELECT "id" FROM "Refund" WHERE "id" = ${id} FOR UPDATE`;
  return tx.refund.findUniqueOrThrow({
    where: { id },
    include: REFUND_MONEY_INCLUDE,
  });
}

async function refundPaper(
  tx: MoneyTx,
  refund: RefundMoneyRow,
  input: {
    book: Voucher['book'];
    purpose: Voucher['purpose'];
    occurredOn: Date;
    means: string | null;
    reference: string | null;
    meansParty?: string | null;
    nonBank?: boolean;
    amount: Prisma.Decimal;
    other?: OtherCurrency | null;
    recordedByUserId: string;
  },
): Promise<{ voucher: Voucher }> {
  const { policy } = refund.endorsement;
  const series = await seriesOfPolicy(tx, policy.id);
  const voucher = await writeVoucher(tx, {
    book: input.book,
    purpose: input.purpose,
    series,
    occurredOn: input.occurredOn,
    means: input.means,
    reference: input.reference,
    meansParty: input.meansParty ?? null,
    nonBank: input.nonBank,
    totalAmount: input.amount,
    customerId: policy.customerId,
    insurerId: policy.insurerId,
    trustAccountId: await openTrustAccountId(tx, series),
    other: input.other,
    recordedByUserId: input.recordedByUserId,
  });
  return { voucher };
}
