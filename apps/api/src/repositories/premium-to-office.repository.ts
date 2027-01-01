import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { MoneyMovement, Voucher } from '@ibms/db';
import { compareMoney, MONEY_CURRENCY, sumMoney } from '../common/money.util';
import {
  insurerShareIsSent,
  insurerShareOf,
  goesAsItCame,
  owedToOffice,
  paidByOfficeOf,
  throughTheOffice,
  withTheInsurerAlready,
} from '../modules/finance/insurer-share';
import { PrismaService } from '../prisma/prisma.service';
import { INVOICE_LIST_INCLUDE } from './invoice.repository';
import {
  jordanDayOf,
  openTrustAccountId,
  seriesOfPolicy,
  STANDING_RECEIPT,
  TAKEN_TO_OFFICE,
  writeMovement,
  writeVoucher,
} from './money-paper';

const INSTALMENT_INCLUDE = {
  receipts: {
    where: STANDING_RECEIPT,
    select: { amount: true, receivedAt: true },
    orderBy: { receivedAt: 'asc' },
  },
  directPayments: { select: { amount: true } },
  carriedByOffice: {
    select: {
      way: true,
      amount: true,
      occurredOn: true,
      paidToInsurer: true,
    },
  },
  moneyMovements: { where: TAKEN_TO_OFFICE },
  invoice: { include: INVOICE_LIST_INCLUDE },
} satisfies Prisma.InvoiceInstalmentInclude;
export type PremiumTakenRow = Prisma.InvoiceInstalmentGetPayload<{
  include: typeof INSTALMENT_INCLUDE;
}>;

/** What goes to the insurer of it through the office, and what of the customer's money is the office's own. */
export function sharesOf(n: PremiumTakenRow) {
  const received = sumMoney(n.receipts.map((r) => r.amount));
  const through = throughTheOffice(n, {
    received,
    direct: withTheInsurerAlready(n),
    fromOffice: paidByOfficeOf(n),
    asItCame: goesAsItCame(n),
  });
  const share = insurerShareOf(n.invoice.insurerShareRule, through).total;
  return {
    owed: owedToOffice(n, { received, share }),
    sent: insurerShareIsSent(n.invoice.insurerShareRule, through),
  };
}

export type PremiumToOfficeOutcome =
  | {
      outcome: 'recorded';
      voucher: Voucher;
      movement: MoneyMovement;
      invoiceId: string;
    }
  | { outcome: 'unknown' | 'nothing' | 'not_matched' | 'before_it_came_in' };

/**
 * MODULE 14, LEFT FROM MODULE 9 (owner decision 250) — the insurer took this premium off the office's
 * commission, or the office paid it out of its own money (252/8), and the customer paid it afterwards. What he paid is the office's own: it leaves the trust account
 * by one act, on its own numbered paper, and never goes to the insurer again.
 */
@Injectable()
export class PremiumToOfficeRepository {
  constructor(private readonly prisma: PrismaService) {}

  async waiting(): Promise<PremiumTakenRow[]> {
    const rows = await this.prisma.client.invoiceInstalment.findMany({
      where: {
        remittedAt: null,
        // The insurer took it off the commission, or the office paid it out of its own money.
        carriedByOffice: {
          is: {
            OR: [
              { way: 'SET_AGAINST_COMMISSION' },
              { paidToInsurer: { gt: 0 } },
            ],
          },
        },
        receipts: { some: STANDING_RECEIPT },
        invoice: { status: { not: 'CANCELLED' } },
      },
      include: INSTALMENT_INCLUDE,
      orderBy: [{ collectedAt: 'asc' }, { id: 'asc' }],
    });
    return rows.filter((n) => compareMoney(sharesOf(n).owed, '0') > 0);
  }

  take(input: {
    instalmentId: string;
    occurredOn: Date;
    means: string;
    reference: string;
    recordedByUserId: string;
  }): Promise<PremiumToOfficeOutcome> {
    return this.prisma.client.$transaction(async (tx) => {
      const named = await tx.invoiceInstalment.findUnique({
        where: { id: input.instalmentId },
        select: { invoiceId: true },
      });
      if (!named) return { outcome: 'unknown' as const };
      await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${named.invoiceId} FOR UPDATE`;
      const n = await tx.invoiceInstalment.findUniqueOrThrow({
        where: { id: input.instalmentId },
        include: INSTALMENT_INCLUDE,
      });
      const { owed, sent } = sharesOf(n);
      if (
        compareMoney(owed, '0') <= 0 ||
        n.invoice.status === 'CANCELLED' ||
        n.invoice.currency !== MONEY_CURRENCY
      ) {
        return { outcome: 'nothing' as const };
      }
      const short = goesAsItCame(n);
      if (!short && (!n.collectedAt || !n.reconciledAt)) {
        return { outcome: 'not_matched' as const };
      }
      const cameIn = Math.max(
        ...n.receipts.map((r) => jordanDayOf(r.receivedAt).getTime()),
      );
      if (input.occurredOn.getTime() < cameIn) {
        return { outcome: 'before_it_came_in' as const };
      }
      const { invoice } = n;
      const insurerId =
        invoice.policy?.insurer.id ?? invoice.openingBalance?.insurer?.id;
      const series = await seriesOfPolicy(tx, invoice.policyId);
      const voucher = await writeVoucher(tx, {
        book: 'PAYMENT',
        purpose: 'PREMIUM_TAKEN_TO_OFFICE',
        series,
        occurredOn: input.occurredOn,
        means: input.means,
        reference: input.reference,
        totalAmount: owed,
        customerId: invoice.customerId,
        insurerId,
        trustAccountId: await openTrustAccountId(tx, series),
        recordedByUserId: input.recordedByUserId,
      });
      const movement = await writeMovement(tx, {
        kind: 'PREMIUM_TAKEN_TO_OFFICE',
        amount: owed,
        voucher,
        customerId: invoice.customerId,
        insurerId,
        policyId: invoice.policyId,
        instalmentId: n.id,
        recordedByUserId: input.recordedByUserId,
      });
      if (sent && !short) {
        await tx.invoiceInstalment.update({
          where: { id: n.id },
          data: { remittedAt: input.occurredOn },
        });
      }
      return {
        outcome: 'recorded' as const,
        voucher,
        movement,
        invoiceId: n.invoiceId,
      };
    });
  }
}
