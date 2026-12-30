import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { insurerShareIsSent } from '../modules/finance/insurer-share';
import { CHEQUES_STILL_WAITING } from '../modules/finance/cheque.config';

/**
 * MODULE 8 — what the bell and the day home count about the money that is not the office's. Each count
 * is exactly the rows its own screen lists behind the link.
 */
@Injectable()
export class MoneyAlertRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Collected and not wholly sent, whoever still has to match it: the clock of art. 15/ي/١ runs on it. */
  async waitingForRemittance(): Promise<
    { id: string; collectedAt: Date; insurerId: string }[]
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
        premiumAmount: true,
        taxAmount: true,
        feesAmount: true,
        remittedPremium: true,
        remittedTax: true,
        remittedFees: true,
        invoice: {
          select: {
            insurerShareRule: true,
            policy: { select: { insurerId: true } },
            openingBalance: { select: { insurerId: true } },
          },
        },
      },
    });
    return rows.flatMap((n) => {
      const insurerId =
        n.invoice.policy?.insurerId ?? n.invoice.openingBalance?.insurerId;
      // An old debt that names no insurer is sent to nobody, and the screen does not list it.
      if (!insurerId || !n.collectedAt) return [];
      return insurerShareIsSent(n.invoice.insurerShareRule, n)
        ? []
        : [{ id: n.id, collectedAt: n.collectedAt, insurerId }];
    });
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
    return this.prisma.client.cheque.count({ where: { status: 'RETURNED' } });
  }

  claimMoneyHeld(): Promise<number> {
    return this.prisma.client.claim.count({
      where: {
        discardedAt: null,
        claimMoney: { receivedOn: { not: null }, handedOverOn: null },
      },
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

  debtClosuresWaiting(): Promise<number> {
    return this.prisma.client.invoiceInstalment.count({
      where: {
        debtClosures: { some: { decision: null } },
        invoice: { status: { not: 'CANCELLED' } },
      },
    });
  }
}
