import { Prisma } from '@ibms/db';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * «دين أُقفل بلا تحصيل» (owner decision 242/2): what was still unpaid of the debts two people closed.
 * One reading for every report, so two of them cannot disagree. ⛔ Never counted as collected, and money
 * that came afterwards is taken off it.
 */
export async function closedUncollectedTotal(
  client: Pick<PrismaService['client'], '$queryRaw'>,
  scope: {
    customerId?: string;
    insuranceLine?: string;
    insurerId?: string;
    ownerUserIds?: string[];
    /** As at the end of a day: the day after it. */
    before?: Date;
  } = {},
): Promise<Prisma.Decimal> {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`n."closedUncollectedAt" IS NOT NULL`,
    Prisma.sql`i."status" <> 'CANCELLED'`,
  ];
  if (scope.before) {
    conditions.push(Prisma.sql`n."closedUncollectedAt" < ${scope.before}`);
  }
  if (scope.customerId) {
    conditions.push(Prisma.sql`i."customerId" = ${scope.customerId}`);
  }
  if (scope.insuranceLine) {
    conditions.push(Prisma.sql`p."insuranceLine" = ${scope.insuranceLine}`);
  }
  if (scope.insurerId) {
    conditions.push(
      Prisma.sql`COALESCE(p."insurerId", ob."insurerId") = ${scope.insurerId}`,
    );
  }
  if (scope.ownerUserIds) {
    conditions.push(
      Prisma.sql`p."placedByUserId" = ANY(${scope.ownerUserIds})`,
    );
  }
  // What he paid the insurer himself, before or after, is not a debt nobody collected.
  const paidDirect = scope.before
    ? Prisma.sql`AND d."paidOn" < ${scope.before}`
    : Prisma.empty;
  const received = scope.before
    ? Prisma.sql`AND x."receivedAt" < ${scope.before}`
    : Prisma.empty;
  const [row] = await client.$queryRaw<{ total: Prisma.Decimal }[]>(Prisma.sql`
    SELECT COALESCE(SUM(GREATEST(n."amount" - COALESCE(r.paid, 0) - COALESCE(d.paid, 0), 0)), 0) AS total
      FROM "InvoiceInstalment" n
      JOIN "Invoice" i ON i."id" = n."invoiceId"
      LEFT JOIN "Policy" p ON p."id" = i."policyId"
      LEFT JOIN "OpeningBalance" ob ON ob."invoiceId" = i."id"
      LEFT JOIN LATERAL (
        SELECT SUM(x."amount") AS paid FROM "Receipt" x
         WHERE x."instalmentId" = n."id" ${received}
      ) r ON true
      LEFT JOIN LATERAL (
        SELECT SUM(d."amount") AS paid FROM "DirectPremiumPayment" d
         WHERE d."instalmentId" = n."id" ${paidDirect}
      ) d ON true
     WHERE ${Prisma.join(conditions, ' AND ')}
  `);
  return row.total;
}
