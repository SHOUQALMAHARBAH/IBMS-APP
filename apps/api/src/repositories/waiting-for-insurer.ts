import type { Prisma } from '@ibms/db';
import { sumMoney } from '../common/money.util';
import {
  insurerShareIsSent,
  insurerShareLeft,
  goesAsItCame,
  paidByOfficeOf,
  throughTheOffice,
  withTheInsurerAlready,
} from '../modules/finance/insurer-share';
import type { PrismaService } from '../prisma/prisma.service';
import { STANDING_RECEIPT } from './money-paper';

/**
 * MODULE 8 — the instalments whose share waits to be sent on to the insurer: collected whole, or closed
 * by two people with part of it paid (that part is the insurer's too, from the day it was closed). One
 * reading for the bell, the day home and its list, so their figures are the same rows.
 */
export async function waitingForInsurer(
  client: Pick<PrismaService['client'], 'invoiceInstalment'>,
): Promise<WaitingForInsurer[]> {
  const rows = await client.invoiceInstalment.findMany({
    where: {
      OR: [
        { collectedAt: { not: null } },
        {
          closedUncollectedAt: { not: null },
          receipts: { some: STANDING_RECEIPT },
        },
        PAID_BY_THE_OFFICE,
      ],
      remittedAt: null,
      invoice: { status: { not: 'CANCELLED' } },
    },
    select: WAITING_SELECT,
    orderBy: [{ collectedAt: 'asc' }, { id: 'asc' }],
  });
  return rows.flatMap((n) => {
    const insurerId =
      n.invoice.policy?.insurerId ?? n.invoice.openingBalance?.insurerId;
    // An old debt that names no insurer is sent to nobody, and the screen does not list it.
    const since = owedSince(n);
    if (!insurerId || !since) return [];
    const owed = throughTheOffice(n, {
      received: sumMoney(n.receipts.map((r) => r.amount)),
      direct: withTheInsurerAlready(n),
      fromOffice: paidByOfficeOf(n),
      asItCame: goesAsItCame(n),
    });
    const rule = n.invoice.insurerShareRule;
    return insurerShareIsSent(rule, owed)
      ? []
      : [
          {
            id: n.id,
            collectedAt: since,
            insurerId,
            invoice: n.invoice,
            left: insurerShareLeft(rule, owed).total,
          },
        ];
  });
}

/** What came of a premium whose rest the office paid itself (owner decision 252/8): it goes on as it came. */
export const PAID_BY_THE_OFFICE = {
  carriedByOffice: { is: { paidToInsurer: { gt: 0 } } },
  receipts: { some: STANDING_RECEIPT },
} satisfies Prisma.InvoiceInstalmentWhereInput;

/** The day its money is the insurer's from: the whole came, two people closed the rest, or its last part came. */
export function owedSince(n: {
  collectedAt: Date | null;
  closedUncollectedAt: Date | null;
  receipts: readonly { receivedAt: Date }[];
}): Date | null {
  const last = n.receipts.length
    ? new Date(Math.max(...n.receipts.map((r) => r.receivedAt.getTime())))
    : null;
  return n.collectedAt ?? n.closedUncollectedAt ?? last;
}

const WAITING_SELECT = {
  id: true,
  collectedAt: true,
  closedUncollectedAt: true,
  receipts: {
    where: STANDING_RECEIPT,
    select: { amount: true, receivedAt: true },
  },
  directPayments: { select: { amount: true } },
  carriedByOffice: {
    select: { way: true, amount: true, paidToInsurer: true },
  },
  premiumAmount: true,
  taxAmount: true,
  feesAmount: true,
  remittedPremium: true,
  remittedTax: true,
  remittedFees: true,
  invoice: {
    select: {
      id: true,
      insurerShareRule: true,
      numberSeries: true,
      numberYear: true,
      numberInSeries: true,
      customer: { select: { legalName: true } },
      policy: { select: { insurerId: true } },
      openingBalance: { select: { insurerId: true } },
    },
  },
} satisfies Prisma.InvoiceInstalmentSelect;

export interface WaitingForInsurer {
  id: string;
  /** The day it was collected, or the day the rest of it was closed. */
  collectedAt: Date;
  insurerId: string;
  invoice: Prisma.InvoiceInstalmentGetPayload<{
    select: typeof WAITING_SELECT;
  }>['invoice'];
  left: Prisma.Decimal;
}
