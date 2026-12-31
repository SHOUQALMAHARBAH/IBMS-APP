import type { Prisma } from '@ibms/db';
import { sumMoney } from '../common/money.util';
import {
  insurerShareIsSent,
  insurerShareLeft,
  isClosedShort,
  paidDirectOf,
  throughTheOffice,
} from '../modules/finance/insurer-share';
import type { PrismaService } from '../prisma/prisma.service';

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
        { closedUncollectedAt: { not: null }, receipts: { some: {} } },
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
    const since = n.collectedAt ?? n.closedUncollectedAt;
    if (!insurerId || !since) return [];
    const owed = throughTheOffice(n, {
      received: sumMoney(n.receipts.map((r) => r.amount)),
      direct: paidDirectOf(n),
      closedShort: isClosedShort(n),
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

const WAITING_SELECT = {
  id: true,
  collectedAt: true,
  closedUncollectedAt: true,
  receipts: { select: { amount: true } },
  directPayments: { select: { amount: true } },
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

/**
 * MODULE 9 — the insurer took this premium off the office's commission before the customer paid it, so a
 * transfer would pay him twice. ⛔ It says so and changes no figure: what goes to an insurer never reads the
 * commission.
 */
export const alreadyTakenByInsurer = (n: {
  carriedByOffice: { way: string } | null;
}): boolean => n.carriedByOffice?.way === 'SET_AGAINST_COMMISSION';
