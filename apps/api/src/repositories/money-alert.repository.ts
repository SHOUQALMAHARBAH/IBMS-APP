import { Injectable } from '@nestjs/common';
import { carriedWaiting } from './carried-payment.repository';
import { PrismaService } from '../prisma/prisma.service';
import { CHEQUES_STILL_WAITING } from '../modules/finance/cheque.config';
import {
  waitingForInsurer,
  type WaitingForInsurer,
} from './waiting-for-insurer';

/**
 * MODULE 8 — what the bell and the day home count about the money that is not the office's. Each count
 * is exactly the rows its own screen lists behind the link.
 */
@Injectable()
export class MoneyAlertRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Collected and not wholly sent, whoever still has to match it: the clock of art. 15/ي/١ runs on it.
   * What was paid of a debt two people closed is the insurer's too, from the day it was closed. */
  waitingForRemittance(): Promise<WaitingForInsurer[]> {
    return waitingForInsurer(this.prisma.client);
  }

  chequesDueBy(day: Date): Promise<number> {
    return this.prisma.client.cheque.count({
      where: {
        status: { in: [...CHEQUES_STILL_WAITING] },
        dueDate: { lte: day },
      },
    });
  }

  chequesReturned(): Promise<number> {
    return this.prisma.client.cheque.count({
      where: { status: 'RETURNED', direction: 'INCOMING' },
    });
  }

  claimMoneyHeld(): Promise<number> {
    return this.prisma.client.claim.count({
      where: {
        discardedAt: null,
        claimMoney: {
          some: {
            receivedOn: { not: null },
            handedOverOn: null,
            cancelledOn: null,
          },
        },
      },
    });
  }

  /** ط٢٣٥ — money of a claim above the insurer's decision, waiting for its second person. */
  claimMoneyAboveDecision(): Promise<number> {
    return this.prisma.client.claimMoneyAboveDecision.count({
      where: { decision: null, claim: { discardedAt: null } },
    });
  }

  refundsToPay(): Promise<number> {
    return this.prisma.client.refund.count({
      where: {
        paidAt: null,
        keptAsBalanceAt: null,
        endorsement: { discardedAt: null },
      },
    });
  }

  differencesOpen(): Promise<number> {
    return this.prisma.client.moneyDifference.count({
      where: { closedAt: null },
    });
  }

  /** Module 14 — entries of the ledger, and reversals, that wait for a second person. */
  ledgerRequestsWaiting(): Promise<number> {
    return this.prisma.client.journalRequest.count({
      where: { decision: null },
    });
  }

  /** Module 14 — papers somebody asked to cancel. */
  voucherCancellationsWaiting(): Promise<number> {
    return this.prisma.client.voucherCancellation.count({
      where: { decision: null },
    });
  }

  /** Owner decision 252/8 — a carried premium: waiting for its second person, or approved and not paid yet. */
  async carriedPayments(approved: boolean): Promise<number> {
    return (await carriedWaiting(this.prisma.client, approved)).length;
  }

  debtClosuresWaiting(): Promise<number> {
    return this.prisma.client.invoiceInstalment.count({
      where: {
        debtClosures: { some: { decision: null } },
        invoice: { status: { not: 'CANCELLED' } },
      },
    });
  }
}
