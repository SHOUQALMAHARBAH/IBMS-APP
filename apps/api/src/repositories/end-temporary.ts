import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';

/** A closed account keeps no temporary permission: opening it again does not bring one back. */
export async function endTemporaryOf(
  tx: TenantTransactionClient,
  userId: string,
  endedByUserId: string,
): Promise<void> {
  const now = new Date();
  await tx.temporaryPermission.updateMany({
    where: { userId, endedAt: null, endsAt: { gt: now } },
    data: { endedAt: now, endedByUserId },
  });
}
