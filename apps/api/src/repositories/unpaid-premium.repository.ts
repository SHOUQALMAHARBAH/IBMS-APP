import { closedUncollectedTotal } from './closed-uncollected';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  DebtClosureDecision,
  DirectPremiumPayment,
  UncollectedDebtClosure,
  UnpaidPremiumCarriedWay,
} from '@ibms/db';
import {
  compareMoney,
  MONEY_CURRENCY,
  subtractMoney,
  sumMoney,
} from '../common/money.util';
import { filePaper } from '../modules/paper/file-paper';
import { PrismaService } from '../prisma/prisma.service';
import { carriedPaidTwice, carriedWaiting } from './carried-payment.repository';
import type { DeclaredActRow } from './declared-act.repository';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import { STANDING_RECEIPT, TAKEN_TO_OFFICE, type MoneyTx } from './money-paper';

const CLOSURE_INCLUDE = {
  combinedDutyAct: true,
} satisfies Prisma.UncollectedDebtClosureInclude;

const UNPAID_INCLUDE = {
  receipts: {
    where: STANDING_RECEIPT,
    select: { amount: true, receivedAt: true },
  },
  directPayments: { orderBy: [{ paidOn: 'asc' }, { recordedAt: 'asc' }] },
  carriedByOffice: {
    include: {
      payments: {
        orderBy: { requestedAt: 'desc' },
        include: {
          combinedDutyAct: true,
          voucher: {
            select: {
              id: true,
              series: true,
              year: true,
              number: true,
              book: true,
              occurredOn: true,
              reference: true,
              totalAmount: true,
              cancelledOn: true,
            },
          },
        },
      },
    },
  },
  moneyMovements: { where: TAKEN_TO_OFFICE },
  nonPaymentNotices: { orderBy: { toldOn: 'asc' } },
  debtClosures: { orderBy: { requestedAt: 'desc' }, include: CLOSURE_INCLUDE },
  cheques: {
    where: { status: { in: ['RECEIVED', 'DEPOSITED'] } },
    select: {
      id: true,
      chequeNumber: true,
      amount: true,
      dueDate: true,
      status: true,
    },
    orderBy: { dueDate: 'asc' },
  },
  invoice: {
    select: {
      id: true,
      status: true,
      customerId: true,
      policyId: true,
      invoiceType: true,
      currency: true,
      insurerShareRule: true,
      numberSeries: true,
      numberYear: true,
      numberInSeries: true,
      createdAt: true,
      customer: { select: { id: true, legalName: true } },
      _count: { select: { instalments: true } },
      policy: {
        select: {
          policyNumber: true,
          insuranceLine: true,
          insurerId: true,
          insurer: { select: INSURER_IDENTITY_SELECT },
          ...INSURANCE_LINE_NAME_INCLUDE,
        },
      },
      openingBalance: {
        select: {
          insurerId: true,
          insurer: { select: INSURER_IDENTITY_SELECT },
        },
      },
    },
  },
} satisfies Prisma.InvoiceInstalmentInclude;
export type UnpaidInstalmentRow = Prisma.InvoiceInstalmentGetPayload<{
  include: typeof UNPAID_INCLUDE;
}>;

export type DirectPaymentOutcome =
  | { outcome: 'recorded'; payment: DirectPremiumPayment }
  | { outcome: 'more_than_left'; left: Prisma.Decimal }
  | { outcome: 'cancelled' | 'repeated' | 'nothing_owed' | 'cheque_waiting' };

export type UnpaidState = 'owed' | 'carried' | 'waiting' | 'closed';

/** What the customer still owes: neither the office received it nor did he pay the insurer himself. */
export function leftOf(n: {
  amount: Prisma.Decimal;
  receipts: readonly { amount: Prisma.Decimal }[];
  directPayments: readonly { amount: Prisma.Decimal }[];
}): Prisma.Decimal {
  return subtractMoney(
    n.amount,
    sumMoney([...n.receipts, ...n.directPayments].map((r) => r.amount)),
  );
}

/**
 * MODULE 8 items 2, 9, 10 and 15 — an instalment nothing came to the office for: the customer paid the
 * insurer himself, the insurer was told, the office carried it, or two people closed it uncollected.
 */
@Injectable()
export class UnpaidPremiumRepository {
  constructor(private readonly prisma: PrismaService) {}

  find(instalmentId: string): Promise<UnpaidInstalmentRow | null> {
    return this.prisma.client.invoiceInstalment.findUnique({
      where: { id: instalmentId },
      include: UNPAID_INCLUDE,
    });
  }

  async list(input: {
    state: UnpaidState;
    search?: string;
    only?: string;
    today: Date;
    skip: number;
    take: number;
  }) {
    const live = { status: { not: 'CANCELLED' as const } };
    const waitingForSomebody = (
      await Promise.all([
        carriedWaiting(this.prisma.client, false),
        carriedWaiting(this.prisma.client, true),
        carriedPaidTwice(this.prisma.client),
      ])
    ).flat();
    const states: Record<UnpaidState, Prisma.InvoiceInstalmentWhereInput> = {
      // Its day has come and gone, and the customer still owes on it.
      owed: {
        collectedAt: null,
        closedUncollectedAt: null,
        dueDate: { lt: input.today },
      },
      // The office took it on itself and the insurer was not paid yet, paying it waits for somebody, or the
      // insurer was paid twice and is to give back.
      carried: {
        OR: [
          {
            collectedAt: null,
            carriedByOffice: { is: { way: 'OFFICE_DEBT', paidToInsurer: 0 } },
          },
          { id: { in: waitingForSomebody } },
        ],
      },
      waiting: { debtClosures: { some: { decision: null } } },
      closed: { closedUncollectedAt: { not: null }, collectedAt: null },
    };
    const contains = { contains: input.search, mode: 'insensitive' as const };
    const invoice: Prisma.InvoiceWhereInput = {
      ...live,
      ...(input.search
        ? {
            OR: [
              { customer: { legalName: contains } },
              { policy: { policyNumber: contains } },
            ],
          }
        : {}),
    };
    const where = (state: UnpaidState): Prisma.InvoiceInstalmentWhereInput => ({
      ...states[state],
      invoice,
    });
    // The three figures above the list are the whole office's, like the sum that stands with them.
    const count = (state: UnpaidState) =>
      this.prisma.client.invoiceInstalment.count({
        where: { ...states[state], invoice: live },
      });
    const [rows, found, owed, carried, waiting, closed, closedTotal] =
      await Promise.all([
        this.prisma.client.invoiceInstalment.findMany({
          where: {
            ...where(input.state),
            ...(input.only ? { id: input.only } : {}),
          },
          include: UNPAID_INCLUDE,
          orderBy: [
            input.state === 'closed'
              ? { closedUncollectedAt: 'desc' }
              : { dueDate: 'asc' },
            { id: 'asc' },
          ],
          skip: input.skip,
          take: input.take,
        }),
        this.prisma.client.invoiceInstalment.count({
          where: where(input.state),
        }),
        count('owed'),
        count('carried'),
        count('waiting'),
        count('closed'),
        closedUncollectedTotal(this.prisma.client),
      ]);
    const counts = { owed, carried, waiting, closed };
    return {
      rows,
      total: input.only ? rows.length : found,
      counts,
      closedTotal,
    };
  }

  /** What one customer still owes, nearest day first. */
  owedBy(customerId: string): Promise<UnpaidInstalmentRow[]> {
    return this.prisma.client.invoiceInstalment.findMany({
      where: {
        collectedAt: null,
        invoice: {
          customerId,
          status: { in: ['INVOICED', 'COLLECTED'] },
          currency: MONEY_CURRENCY,
        },
      },
      include: UNPAID_INCLUDE,
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
    });
  }

  /**
   * The customer paid the insurer himself, all that is left of the instalment or a part of it (owner
   * decision 244/4): a fact with its day. No money moves in the office's books, and the rest stays owed.
   */
  recordDirectPayment(input: {
    instalmentId: string;
    invoiceId: string;
    /** All that is left, where it is not said. */
    amount: Prisma.Decimal | null;
    paidOn: Date;
    reference: string | null;
    paperId: string | null;
    recordedByUserId: string;
  }): Promise<DirectPaymentOutcome> {
    return this.prisma.client.$transaction(async (tx) => {
      const n = await lockInstalment(tx, input);
      if (n.invoice.status === 'CANCELLED') return { outcome: 'cancelled' };
      const { amount: said } = input;
      if (
        said !== null &&
        n.directPayments.some(
          (d) =>
            d.paidOn.getTime() === input.paidOn.getTime() &&
            d.reference === input.reference &&
            compareMoney(d.amount, said) === 0,
        )
      ) {
        return { outcome: 'repeated' };
      }
      const left = leftOf(n);
      if (n.collectedAt || compareMoney(left, '0') <= 0) {
        return { outcome: 'nothing_owed' };
      }
      // A cheque in hand is meant for its amount until the bank answers.
      const free = subtractMoney(
        left,
        sumMoney(n.cheques.map((c) => c.amount)),
      );
      if (compareMoney(free, '0') <= 0) return { outcome: 'cheque_waiting' };
      const amount = said ?? free;
      if (compareMoney(amount, free) > 0) {
        return { outcome: 'more_than_left', left: free };
      }
      const proof = input.paperId
        ? await filePaper(tx, {
            paperId: input.paperId,
            uploadedByUserId: input.recordedByUserId,
            category: 'MONEY_PAPER',
            classification: 'HIGHLY_CONFIDENTIAL',
            customerId: n.invoice.customerId,
            policyId: n.invoice.policyId,
          })
        : null;
      const payment = await tx.directPremiumPayment.create({
        data: {
          instalmentId: n.id,
          amount,
          paidOn: input.paidOn,
          reference: input.reference,
          proofDocumentId: proof?.id ?? null,
          recordedByUserId: input.recordedByUserId,
        },
      });
      if (compareMoney(amount, left) === 0) {
        // Paid, all of it, the day the last of it was. Where nothing came to the office there is
        // nothing to match and nothing to send: the insurer has it.
        const paidInFullOn = new Date(
          Math.max(
            input.paidOn.getTime(),
            ...n.directPayments.map((d) => d.paidOn.getTime()),
            ...n.receipts.map((r) => r.receivedAt.getTime()),
          ),
        );
        await tx.invoiceInstalment.update({
          where: { id: n.id },
          data: {
            collectedAt: paidInFullOn,
            ...(n.receipts.length === 0
              ? { reconciledAt: paidInFullOn, remittedAt: paidInFullOn }
              : {}),
          },
        });
      }
      return { outcome: 'recorded', payment };
    });
  }

  /** Art. 15/ح — the insurer was told, on a day, by a paper. */
  recordNotice(input: {
    instalmentId: string;
    insurerId: string;
    toldOn: Date;
    paperId: string;
    customerId: string;
    policyId: string | null;
    recordedByUserId: string;
  }): Promise<{ id: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      const paper = await filePaper(tx, {
        paperId: input.paperId,
        uploadedByUserId: input.recordedByUserId,
        category: 'MONEY_PAPER',
        classification: 'CONFIDENTIAL',
        customerId: input.customerId,
        policyId: input.policyId,
      });
      return tx.insurerNonPaymentNotice.create({
        data: {
          instalmentId: input.instalmentId,
          insurerId: input.insurerId,
          toldOn: input.toldOn,
          noticeDocumentId: paper.id,
          recordedByUserId: input.recordedByUserId,
        },
        select: { id: true },
      });
    });
  }

  /** Art. 19/أ/٣, declared. ⛔ The customer still owes it, and no money moves by this. */
  carry(input: {
    instalmentId: string;
    invoiceId: string;
    way: UnpaidPremiumCarriedWay;
    occurredOn: Date;
    declared: DeclaredActRow;
    transactionRef: string;
    recordedByUserId: string;
  }): Promise<'recorded' | 'nothing_owed' | 'already'> {
    return this.prisma.client.$transaction(async (tx) => {
      const n = await lockInstalment(tx, input);
      if (n.carriedByOffice) return 'already';
      const left = leftOf(n);
      if (compareMoney(left, '0') <= 0) return 'nothing_owed';
      const act = await tx.declaredAct.create({
        data: {
          ...input.declared,
          entity: 'InvoiceInstalment',
          entityId: n.id,
          transactionRef: input.transactionRef,
        },
      });
      await tx.unpaidPremiumCarriedByOffice.create({
        data: {
          instalmentId: n.id,
          way: input.way,
          amount: left,
          occurredOn: input.occurredOn,
          declaredActId: act.id,
          recordedByUserId: input.recordedByUserId,
        },
      });
      return 'recorded';
    });
  }

  /** Asks for a debt to be closed. The amount is what is left now; another waiting request is refused by
   * the database (`UncollectedDebtClosure_one_waiting_per_instalment`). */
  requestClosure(input: {
    instalmentId: string;
    invoiceId: string;
    reason: string;
    requestedByUserId: string;
  }): Promise<UncollectedDebtClosure | 'nothing_owed' | 'cheque_waiting'> {
    return this.prisma.client.$transaction(async (tx) => {
      const n = await lockInstalment(tx, input);
      const left = leftOf(n);
      if (
        n.closedUncollectedAt ||
        n.invoice.status === 'CANCELLED' ||
        compareMoney(left, '0') <= 0
      ) {
        return 'nothing_owed';
      }
      if (n.cheques.length > 0) return 'cheque_waiting';
      return tx.uncollectedDebtClosure.create({
        data: {
          instalmentId: n.id,
          amount: left,
          reason: input.reason,
          requestedByUserId: input.requestedByUserId,
        },
      });
    });
  }

  findClosure(id: string) {
    return this.prisma.client.uncollectedDebtClosure.findUnique({
      where: { id },
      include: { ...CLOSURE_INCLUDE, instalment: { include: UNPAID_INCLUDE } },
    });
  }

  /** An approved closing and the instalment's own mark are written together, or neither is. */
  decideClosure(input: {
    id: string;
    instalmentId: string;
    invoiceId: string;
    decision: DebtClosureDecision;
    decisionReason: string | null;
    decidedByUserId: string;
    combinedDutyActId: string | null;
  }): Promise<'decided' | 'already_decided' | 'debt_changed'> {
    return this.prisma.client.$transaction(async (tx) => {
      const n = await lockInstalment(tx, input);
      const at = new Date();
      const asked = await tx.uncollectedDebtClosure.findUniqueOrThrow({
        where: { id: input.id },
      });
      if (asked.decision !== null) return 'already_decided';
      if (
        input.decision === 'APPROVED' &&
        (n.cheques.length > 0 || compareMoney(leftOf(n), asked.amount) !== 0)
      ) {
        return 'debt_changed';
      }
      const { count } = await tx.uncollectedDebtClosure.updateMany({
        where: { id: input.id, decision: null },
        data: {
          decision: input.decision,
          decisionReason: input.decisionReason,
          decidedByUserId: input.decidedByUserId,
          decidedAt: at,
          combinedDutyActId: input.combinedDutyActId,
        },
      });
      if (count === 0) return 'already_decided';
      if (input.decision === 'APPROVED') {
        await tx.invoiceInstalment.update({
          where: { id: n.id },
          data: { closedUncollectedAt: at },
        });
      }
      return 'decided';
    });
  }
}

async function lockInstalment(
  tx: MoneyTx,
  input: { instalmentId: string; invoiceId: string },
): Promise<UnpaidInstalmentRow> {
  // The lock every act on this invoice's money takes (`writePremiumReceipt`).
  await tx.$queryRaw`SELECT id FROM "Invoice" WHERE id = ${input.invoiceId} FOR UPDATE`;
  return tx.invoiceInstalment.findUniqueOrThrow({
    where: { id: input.instalmentId },
    include: UNPAID_INCLUDE,
  });
}
