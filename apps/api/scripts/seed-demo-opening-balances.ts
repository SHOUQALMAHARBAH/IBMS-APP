import { type INestApplication } from '@nestjs/common';
import { type App } from 'supertest/types';
import { prisma as rawPrisma } from '@ibms/db';
import {
  attempt,
  isoDateDaysAgo,
  postAs,
  type Actors,
  type Tally,
} from './seed-demo-core';

/** Old debts of an office that has just begun: one the office keeps, two it owes on to an insurer. */
const OLD_DEBTS = [
  { amount: '185.500', daysAgo: 45, reference: '2025-0417', toInsurer: true },
  { amount: '640.000', daysAgo: 130, reference: '2025-0268', toInsurer: true },
  { amount: '72.250', daysAgo: 210, reference: null, toInsurer: false },
] as const;

/**
 * MODULE 7 ITEM 16 — demo opening balances, in the seeder and in the top-up alike, through the
 * product's own route. A second run adds nothing: an office holding any is left as it is.
 */
export async function seedDemoOpeningBalances(
  app: INestApplication<App>,
  orgId: string,
  actors: Actors,
  tally: Tally,
): Promise<number> {
  const held = await rawPrisma.openingBalance.count({
    where: { organizationId: orgId },
  });
  if (held > 0) return 0;

  const customers = await rawPrisma.customer.findMany({
    where: { organizationId: orgId, status: { not: 'CLOSED' } },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
    take: OLD_DEBTS.length,
  });
  const insurer = await rawPrisma.insurer.findFirst({
    where: { organizationId: orgId, isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  let written = 0;
  for (const [i, customer] of customers.entries()) {
    const debt = OLD_DEBTS[i];
    const row = await attempt(tally, 'openingBalance', () =>
      postAs(app, actors.finance.token, '/opening-balances', {
        customerId: customer.id,
        amount: debt.amount,
        dueDate: isoDateDaysAgo(debt.daysAgo).slice(0, 10),
        ...(debt.toInsurer && insurer ? { insurerId: insurer.id } : {}),
        ...(debt.reference ? { oldReference: debt.reference } : {}),
        reason: 'رصيد قديم من دفاتر المكتب قبل بدء العمل على النظام (تجريبي)',
      }),
    );
    if (row) written += 1;
  }
  return written;
}
