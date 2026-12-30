import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  DebtClosureDecision,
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
import type { DeclaredActRow } from './declared-act.repository';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import type { MoneyTx } from './money-paper';

const CLOSURE_INCLUDE = {
  combinedDutyAct: true,
} satisfies Prisma.UncollectedDebtClosureInclude;

const UNPAID_INCLUDE = {
  receipts: { select: { amount: true } },
  directPayment: true,
  carriedByOffice: true,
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

export type UnpaidState = 'owed' | 'waiting' | 'closed';

export function leftOf(n: {
  amount: Prisma.Decimal;
  receipts: readonly { amount: Prisma.Decimal }[];
}): Prisma.Decimal {
  return subtractMoney(n.amount, sumMoney(n.receipts.map((r) => r.amount)));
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
    today: Date;
    skip: number;
    take: number;
  }) {
    const live = { status: { not: 'CANCELLED' as const } };
    const states: Record<UnpaidState, Prisma.InvoiceInstalmentWhereInput> = {
      // Its day has come and gone, and the customer still owes on it.
      owed: {
        collectedAt: null,
        closedUncollectedAt: null,
        directPayment: null,
        dueDate: { lt: input.today },
      },
      waiting: { debtClosures: { some: { decision: null } } },
      closed: { closedUncollectedAt: { not: null } },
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
    const count = (state: UnpaidState) =>
      this.prisma.client.invoiceInstalment.count({ where: where(state) });
    const [rows, owed, waiting, closed, closedTotal] = await Promise.all([
      this.prisma.client.invoiceInstalment.findMany({
        where: where(input.state),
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
      count('owed'),
      count('waiting'),
      count('closed'),
      this.closedUncollectedTotal(),
    ]);
    const counts = { owed, waiting, closed };
    return { rows, total: counts[input.state], counts, closedTotal };
  }

  /** What one customer still owes, nearest day first. */
  owedBy(customerId: string): Promise<UnpaidInstalmentRow[]> {
    return this.prisma.client.invoiceInstalment.findMany({
      where: {
        collectedAt: null,
        directPayment: null,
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

  /** «دين أُقفل بلا تحصيل» — what is still unpaid of every debt closed that way. ⛔ Its own figure
   * everywhere, never inside what was collected or what is owed. */
  async closedUncollectedTotal(before?: Date): Promise<Prisma.Decimal> {
    const [row] = await this.prisma.client.$queryRaw<
      { total: Prisma.Decimal }[]
    >`
      SELECT COALESCE(SUM(n."amount" - COALESCE(r.paid, 0)), 0) AS total
        FROM "InvoiceInstalment" n
        JOIN "Invoice" i ON i."id" = n."invoiceId" AND i."status" <> 'CANCELLED'
        LEFT JOIN LATERAL (
          SELECT SUM(x."amount") AS paid FROM "Receipt" x WHERE x."instalmentId" = n."id"
        ) r ON true
       WHERE n."closedUncollectedAt" IS NOT NULL
         AND n."closedUncollectedAt" < ${before ?? new Date('9999-12-31')}
    `;
    return row.total;
  }

  /** The customer paid the insurer himself: a fact with its day. No money moves in the office's books. */
  recordDirectPayment(input: {
    instalmentId: string;
    invoiceId: string;
    paidOn: Date;
    reference: string | null;
    paperId: string | null;
    recordedByUserId: string;
  }): Promise<'recorded' | 'has_money' | 'cancelled'> {
    return this.prisma.client.$transaction(async (tx) => {
      const n = await lockInstalment(tx, input);
      if (n.invoice.status === 'CANCELLED') return 'cancelled';
      if (
        n.directPayment ||
        n.collectedAt ||
        n.receipts.length > 0 ||
        n.cheques.length > 0
      ) {
        return 'has_money';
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
      await tx.directPremiumPayment.create({
        data: {
          instalmentId: n.id,
          paidOn: input.paidOn,
          reference: input.reference,
          proofDocumentId: proof?.id ?? null,
          recordedByUserId: input.recordedByUserId,
        },
      });
      // Paid, with nothing to match and nothing to send: the insurer has it.
      await tx.invoiceInstalment.update({
        where: { id: n.id },
        data: {
          collectedAt: input.paidOn,
          reconciledAt: input.paidOn,
          remittedAt: input.paidOn,
        },
      });
      return 'recorded';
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
      if (n.directPayment || compareMoney(left, '0') <= 0) {
        return 'nothing_owed';
      }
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
        n.directPayment ||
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
        (n.directPayment ||
          n.cheques.length > 0 ||
          compareMoney(leftOf(n), asked.amount) !== 0)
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

  /** Collected, not wholly sent, whoever still has to match it: what the clock of art. 15/ي runs on. */
  async waitingForRemittance(): Promise<
    { id: string; collectedAt: Date; insurerId: string | null }[]
  > {
    const rows = await this.prisma.client.invoiceInstalment.findMany({
      where: {
        collectedAt: { not: null },
        remittedAt: null,
        invoice: { status: { not: 'CANCELLED' } },
      },
      select: {
        id: true,
        collectedAt: true,
        invoice: {
          select: {
            policy: { select: { insurerId: true } },
            openingBalance: { select: { insurerId: true } },
          },
        },
      },
    });
    return rows.map((n) => ({
      id: n.id,
      collectedAt: n.collectedAt as Date,
      insurerId:
        n.invoice.policy?.insurerId ??
        n.invoice.openingBalance?.insurerId ??
        null,
    }));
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
