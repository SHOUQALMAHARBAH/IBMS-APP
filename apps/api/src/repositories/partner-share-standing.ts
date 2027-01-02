import type { Prisma } from '@ibms/db';
import { sumMoney } from '../common/money.util';
import type { Split } from '../modules/commission/partner-share.config';
import type { PrismaService } from '../prisma/prisma.service';

/** What a shared policy's commission owes the partner: its splits, and what stands in his ledger by its line. */
export interface SharedCommission {
  splits: Split[];
  /** By the ledger line it came of; null is what was paid before there was a ledger. */
  owed: Map<string | null, Prisma.Decimal>;
}

/**
 * OWNER DECISION 252/15 — read by every report of commission, so that the partner's share stands beside the whole
 * commission in each of them by the same facts. ⛔ It writes nothing and computes no commission.
 */
export async function sharedCommissions(
  client: Pick<
    PrismaService['client'],
    'commissionSplit' | 'partnerShareMovement'
  >,
): Promise<Map<string, SharedCommission>> {
  const [splits, movements] = await Promise.all([
    client.commissionSplit.findMany({
      where: { replacedAt: null },
      select: {
        id: true,
        policyId: true,
        governsFrom: true,
        agreement: { select: { partnerId: true, otherSharePercent: true } },
      },
    }),
    client.partnerShareMovement.groupBy({
      by: ['policyId', 'commissionMovementId'],
      _sum: { partnerAmount: true },
    }),
  ]);
  const out = new Map<string, SharedCommission>();
  const of = (policyId: string) => {
    const known: SharedCommission = out.get(policyId) ?? {
      splits: [],
      owed: new Map(),
    };
    out.set(policyId, known);
    return known;
  };
  for (const s of splits) {
    of(s.policyId).splits.push({
      id: s.id,
      governsFrom: s.governsFrom,
      partnerId: s.agreement.partnerId,
      partnerPercent: s.agreement.otherSharePercent!,
    });
  }
  for (const m of movements) {
    of(m.policyId).owed.set(
      m.commissionMovementId,
      m._sum.partnerAmount ?? sumMoney([]),
    );
  }
  return out;
}
