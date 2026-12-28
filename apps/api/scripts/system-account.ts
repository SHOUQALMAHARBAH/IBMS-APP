import { prisma as rawPrisma } from '@ibms/db';
import { SYSTEM_ACCOUNT } from '../src/common/org-context/per-organization.runner';

/**
 * The demo office's own system account. Offices the seed creates arrive after the migration that gave
 * one to every office, so without this no scheduled job runs for them and a customer's answer on his
 * page has nobody to be recorded by. Called on every run, so an office that lacks it gets it.
 */
export async function ensureSystemAccount(
  organizationId: string,
): Promise<void> {
  await rawPrisma.user.upsert({
    where: {
      organizationId_email: { organizationId, email: SYSTEM_ACCOUNT.email },
    },
    update: {},
    create: { organizationId, ...SYSTEM_ACCOUNT },
  });
}
