import type { Prisma } from '@ibms/db';
import { todayInJordan } from '../modules/regulatory-returns/regulatory-shared';

/**
 * A policy whose last day has passed has ended. Nothing moves its stored status on that day, because the
 * renewal desk and a late claim both read the row as it was; so whoever asks «in force or ended» asks here,
 * and a list, a filter and a figure say the same.
 */
export const endedPolicy = (now?: Date): Prisma.PolicyWhereInput => ({
  OR: [
    { status: 'EXPIRED' },
    { status: 'ACTIVE', expiryDate: { lt: todayInJordan(now) } },
  ],
});

export const policyStillInForce = (now?: Date): Prisma.PolicyWhereInput => ({
  status: 'ACTIVE',
  OR: [{ expiryDate: null }, { expiryDate: { gte: todayInJordan(now) } }],
});
