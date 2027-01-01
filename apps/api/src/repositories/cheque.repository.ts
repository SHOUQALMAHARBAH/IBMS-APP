import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { Cheque, ChequeDirection, ChequeStatus } from '@ibms/db';
import {
  compareMoney,
  MONEY_CURRENCY,
  subtractMoney,
  sumMoney,
} from '../common/money.util';
import { PrismaService } from '../prisma/prisma.service';
import {
  CHEQUES_STILL_WAITING,
  type ChequeListState,
} from '../modules/finance/cheque.config';
import { paidDirectOf } from '../modules/finance/insurer-share';
import { filePaper } from '../modules/paper/file-paper';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import {
  writePremiumReceipt,
  type PremiumReceiptInput,
  type PremiumReceiptOutcome,
} from './invoice.repository';
import type { DeclaredActRow } from './declared-act.repository';
import { onlyCurrency } from './money-paper';
import type { OtherCurrency } from './other-currency';
import { undoPayment, type UndonePaper } from './returned-payment';

/** ⛔ A returned cheque the office wrote waits for nothing: what it paid waits, on its own screen. */
const IN_STATE: Record<ChequeListState, Prisma.ChequeWhereInput> = {
  due: { status: { in: [...CHEQUES_STILL_WAITING] } },
  waiting: { status: { in: [...CHEQUES_STILL_WAITING] } },
  returned: { status: 'RETURNED', direction: 'INCOMING' },
  done: {
    OR: [
      { status: { in: ['COLLECTED', 'CASHED', 'VOIDED'] } },
      { status: 'RETURNED', direction: 'OUTGOING' },
    ],
  },
};

type Amounts = readonly { amount: Prisma.Decimal }[];

/** What came for an instalment, what he paid the insurer himself, and the cheques waiting for it. */
function coveredOf(n: {
  receipts: Amounts;
  directPayments: Amounts;
  cheques: Amounts;
}): Prisma.Decimal {
  return sumMoney(
    [...n.receipts, ...n.directPayments, ...n.cheques].map((r) => r.amount),
  );
}

const CHEQUE_INCLUDE = {
  customer: { select: { id: true, legalName: true } },
  partner: { select: { id: true, name: true } },
  insurer: { select: INSURER_IDENTITY_SELECT },
  recordedBy: { select: { fullName: true } },
  voucher: { select: { book: true, year: true, number: true } },
  instalment: {
    select: {
      id: true,
      sequence: true,
      invoice: {
        select: {
          id: true,
          numberSeries: true,
          numberYear: true,
          numberInSeries: true,
          policyId: true,
          customerId: true,
          currency: true,
          status: true,
          policy: { select: { policyNumber: true, insurerId: true } },
          openingBalance: { select: { insurerId: true } },
          _count: { select: { instalments: true } },
        },
      },
    },
  },
  events: { orderBy: [{ recordedAt: 'asc' }] },
} satisfies Prisma.ChequeInclude;
export type ChequeRow = Prisma.ChequeGetPayload<{
  include: typeof CHEQUE_INCLUDE;
}>;

/** MODULE 8 items 5 and 6 — the cheques an office received and wrote, and every step of each. */
@Injectable()
export class ChequeRepository {
  constructor(private readonly prisma: PrismaService) {}

  partner(id: string) {
    return this.prisma.client.partnerBroker.findUnique({
      where: { id },
      select: { id: true },
    });
  }

  find(id: string): Promise<ChequeRow | null> {
    return this.prisma.client.cheque.findUnique({
      where: { id },
      include: CHEQUE_INCLUDE,
    });
  }

  async list(input: {
    direction?: ChequeDirection;
    state?: ChequeListState;
    /** With `due`: the last day that counts as near. */
    dueBy: Date;
    search?: string;
    skip: number;
    take: number;
  }): Promise<{ rows: ChequeRow[]; total: number }> {
    const contains = { contains: input.search, mode: 'insensitive' as const };
    const where: Prisma.ChequeWhereInput = {
      direction: input.direction,
      ...(input.state
        ? {
            AND: [IN_STATE[input.state]],
          }
        : {}),
      ...(input.state === 'due' ? { dueDate: { lte: input.dueBy } } : {}),
      ...(input.search
        ? {
            OR: [
              { chequeNumber: contains },
              { bankName: contains },
              { holderName: contains },
              { customer: { legalName: contains } },
              { partner: { is: { name: contains } } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client.cheque.findMany({
        where,
        include: CHEQUE_INCLUDE,
        // The nearest day first while it waits; the newest first once it is over.
        orderBy: [
          { dueDate: input.state === 'done' ? 'desc' : 'asc' },
          { id: 'asc' },
        ],
        skip: input.skip,
        take: input.take,
      }),
      this.prisma.client.cheque.count({ where }),
    ]);
    return { rows, total };
  }

  /** The cheques still waiting, by how near their day is, and the ones the bank returned. */
  dueCounts(
    today: Date,
    soon: Date,
  ): Promise<
    {
      direction: ChequeDirection;
      overdue: number;
      today: number;
      soon: number;
      later: number;
      returned: number;
      waitingAmount: Prisma.Decimal;
    }[]
  > {
    const waiting = Prisma.sql`c."status" IN ('RECEIVED', 'DEPOSITED', 'WRITTEN', 'HANDED_OVER')`;
    return this.prisma.client.$queryRaw`
      SELECT c."direction",
             COUNT(*) FILTER (WHERE ${waiting} AND c."dueDate" < ${today}::date)::int AS overdue,
             COUNT(*) FILTER (WHERE ${waiting} AND c."dueDate" = ${today}::date)::int AS today,
             COUNT(*) FILTER (WHERE ${waiting} AND c."dueDate" > ${today}::date AND c."dueDate" <= ${soon}::date)::int AS soon,
             COUNT(*) FILTER (WHERE ${waiting} AND c."dueDate" > ${soon}::date)::int AS later,
             COUNT(*) FILTER (WHERE c."status" = 'RETURNED' AND c."direction" = 'INCOMING')::int AS returned,
             COALESCE(SUM(c."amount") FILTER (WHERE ${waiting}), 0) AS "waitingAmount"
        FROM "Cheque" c GROUP BY c."direction"
    `;
  }

  /** What is still to be paid on an instalment that no waiting cheque already covers. */
  async instalmentForCheque(instalmentId: string) {
    const n = await this.prisma.client.invoiceInstalment.findUnique({
      where: { id: instalmentId },
      include: {
        receipts: { select: { amount: true } },
        directPayments: { select: { amount: true } },
        cheques: {
          where: { status: { in: ['RECEIVED', 'DEPOSITED'] } },
          select: { amount: true },
        },
        invoice: {
          select: {
            id: true,
            status: true,
            currency: true,
            customerId: true,
            policyId: true,
          },
        },
      },
    });
    if (!n) return null;
    return {
      ...n,
      left: subtractMoney(n.amount, coveredOf(n)),
    };
  }

  /** The instalments of a customer with something left that no waiting cheque covers. */
  async instalmentsOfCustomer(customerId: string) {
    const rows = await this.prisma.client.invoiceInstalment.findMany({
      where: {
        collectedAt: null,
        invoice: {
          customerId,
          status: { not: 'CANCELLED' },
          currency: MONEY_CURRENCY,
        },
      },
      include: {
        receipts: { select: { amount: true } },
        directPayments: { select: { amount: true } },
        cheques: {
          where: { status: { in: ['RECEIVED', 'DEPOSITED'] } },
          select: { amount: true },
        },
        invoice: {
          select: {
            id: true,
            numberSeries: true,
            numberYear: true,
            numberInSeries: true,
            policy: { select: { policyNumber: true } },
            openingBalance: { select: { insurerId: true } },
            _count: { select: { instalments: true } },
          },
        },
      },
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      take: 200,
    });
    return rows
      .map((n) => ({
        ...n,
        left: subtractMoney(n.amount, coveredOf(n)),
      }))
      .filter((n) => compareMoney(n.left, '0') > 0);
  }

  create(input: {
    direction: ChequeDirection;
    status: ChequeStatus;
    chequeNumber: string;
    bankName: string;
    amount: Prisma.Decimal;
    /** The currency it is written in, where that is not the dinar; `amount` is what it came to. */
    other: OtherCurrency | null;
    dueDate: Date;
    occurredOn: Date;
    holderName: string;
    customerId: string | null;
    insurerId: string | null;
    partnerId: string | null;
    instalmentId: string | null;
    paperId: string | null;
    recordedByUserId: string;
    declared: DeclaredActRow | null;
  }): Promise<Cheque | 'covered' | 'changed'> {
    const { occurredOn, paperId, declared, other, ...row } = input;
    return this.prisma.client.$transaction(async (tx) => {
      if (row.instalmentId) {
        // Two cheques for one instalment at once: the second is measured against the first.
        await tx.$queryRaw`SELECT i.id FROM "Invoice" i JOIN "InvoiceInstalment" n ON n."invoiceId" = i.id WHERE n.id = ${row.instalmentId} FOR UPDATE OF i`;
        const n = await tx.invoiceInstalment.findUniqueOrThrow({
          where: { id: row.instalmentId },
          select: {
            amount: true,
            directPayments: { select: { amount: true } },
            invoice: { select: { status: true } },
            receipts: { select: { amount: true } },
            cheques: {
              where: { status: { in: ['RECEIVED', 'DEPOSITED'] } },
              select: { amount: true },
            },
          },
        });
        // Asked again under the lock: it may have been cancelled, or paid to the insurer, meanwhile.
        if (
          n.invoice.status === 'CANCELLED' ||
          compareMoney(paidDirectOf(n), n.amount) >= 0
        ) {
          return 'changed' as const;
        }
        if (compareMoney(sumMoney([coveredOf(n), row.amount]), n.amount) > 0) {
          return 'covered' as const;
        }
      }
      const picture = paperId
        ? await filePaper(tx, {
            paperId,
            uploadedByUserId: row.recordedByUserId,
            category: 'MONEY_PAPER',
            classification: 'HIGHLY_CONFIDENTIAL',
            customerId: row.customerId,
          })
        : null;
      const cheque = await tx.cheque.create({
        data: {
          ...row,
          ...(other ? onlyCurrency(other) : {}),
          pictureDocumentId: picture?.id ?? null,
        },
      });
      await tx.chequeEvent.create({
        data: {
          chequeId: cheque.id,
          toStatus: row.status,
          occurredOn,
          byUserId: row.recordedByUserId,
        },
      });
      if (declared) {
        await tx.declaredAct.create({
          data: {
            ...declared,
            entity: 'Cheque',
            entityId: cheque.id,
            transactionRef: `شيك رقم ${cheque.chequeNumber}`,
          },
        });
      }
      return cheque;
    });
  }

  /**
   * One step of a cheque. A collected one writes its receipt in the SAME transaction: the money is there
   * or the cheque is not collected. `null` when somebody moved it first.
   */
  step(input: {
    id: string;
    from: ChequeStatus;
    to: ChequeStatus;
    occurredOn: Date;
    returnReason: string | null;
    byUserId: string;
    receipt: PremiumReceiptInput | null;
  }): Promise<
    | {
        outcome: 'moved';
        receipt: PremiumReceiptOutcome | null;
        /** What the office had paid by it, owed again. */
        undone: UndonePaper | null;
      }
    | { outcome: 'moved_by_another' }
    | { outcome: 'receipt_refused'; receipt: PremiumReceiptOutcome }
  > {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Cheque" WHERE "id" = ${input.id} FOR UPDATE`;
      const now = await tx.cheque.findUniqueOrThrow({
        where: { id: input.id },
        select: { status: true, direction: true, voucherId: true },
      });
      // A payment recorded by it meanwhile makes voiding it another question.
      if (
        now.status !== input.from ||
        (input.to === 'VOIDED' && now.voucherId !== null)
      ) {
        return { outcome: 'moved_by_another' as const };
      }
      const receipt = input.receipt
        ? await writePremiumReceipt(tx, input.receipt)
        : null;
      if (receipt && receipt.outcome !== 'recorded') {
        // Nothing was written: every refusal of `writePremiumReceipt` comes before its first write.
        return { outcome: 'receipt_refused' as const, receipt };
      }
      const undone =
        input.to === 'RETURNED' && now.direction === 'OUTGOING' && now.voucherId
          ? await undoPayment(tx, {
              voucherId: now.voucherId,
              on: input.occurredOn,
              byUserId: input.byUserId,
            })
          : null;
      await tx.cheque.update({
        where: { id: input.id },
        data: {
          status: input.to,
          returnReason:
            input.to === 'RETURNED' || input.to === 'VOIDED'
              ? input.returnReason
              : null,
          ...(receipt ? { voucherId: receipt.voucher.id } : {}),
        },
      });
      await tx.chequeEvent.create({
        data: {
          chequeId: input.id,
          toStatus: input.to,
          occurredOn: input.occurredOn,
          byUserId: input.byUserId,
        },
      });
      return { outcome: 'moved' as const, receipt, undone };
    });
  }
}
