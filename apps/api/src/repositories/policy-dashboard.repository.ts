import {
  INSURANCE_LINE_NAME_INCLUDE,
  insuranceLineNameAr,
} from './insurance-line-names';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import {
  CUSTOMER_ON_A_FIGURE,
  customerOnAFigure,
} from '../common/customer-on-a-figure';
import { policyStillInForce } from '../common/policy-ended';
import { officeMoments } from '../common/period.util';
import { soldInTheSystem } from '../common/brought-in-policy';
import { PrismaService } from '../prisma/prisma.service';

export interface PolicyDashboardFilters {
  ownerUserIds?: string[];
  insuranceLine?: string;
  insurerId?: string;
}

/** Bounds the cancelled-policies list — a plain, capped `findMany` (free-text
 * `reason` can't be `groupBy`'d meaningfully), the #62 Portfolio Analysis
 * "capped findMany" shape. */
export const CANCELLED_POLICIES_READ_LIMIT = 200;

/** Part E Policy Dashboard — reads Policy/Endorsement/Cancellation
 * directly (no cross-module service dependency). See
 * `policy-dashboard.config.ts`'s header comment for which filter/date
 * field applies to which metric. */
@Injectable()
export class PolicyDashboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserIdsInBranch(branchId: string): Promise<{ id: string }[]> {
    return this.prisma.client.user.findMany({
      where: { branchId },
      select: { id: true },
    });
  }

  private policyFilterWhere(
    filters: PolicyDashboardFilters,
  ): Prisma.PolicyWhereInput {
    return {
      ...(filters.ownerUserIds
        ? { placedByUserId: { in: filters.ownerUserIds } }
        : {}),
      ...(filters.insuranceLine
        ? { insuranceLine: filters.insuranceLine }
        : {}),
      ...(filters.insurerId ? { insurerId: filters.insurerId } : {}),
    };
  }

  /** Live snapshot as of `now` — never period-scoped. */
  countActive(filters: PolicyDashboardFilters): Promise<number> {
    return this.prisma.client.policy.count({
      where: {
        AND: [policyStillInForce()],
        ...this.policyFilterWhere(filters),
      },
    });
  }

  /** Live snapshot: ACTIVE policies whose expiryDate falls in
   * `[now, now + renewalWindowDays)`. */
  countExpiringWithinWindow(
    filters: PolicyDashboardFilters,
    now: Date,
    windowEnd: Date,
  ): Promise<number> {
    return this.prisma.client.policy.count({
      where: {
        status: 'ACTIVE',
        expiryDate: { gte: now, lt: windowEnd },
        ...this.policyFilterWhere(filters),
      },
    });
  }

  /** Period-scoped: `issuedPremium IS NOT NULL` (the KPI Dashboard "issued"
   * test) and `createdAt` in the period. */
  countNewlyIssued(
    filters: PolicyDashboardFilters,
    from: Date,
    to: Date,
  ): Promise<number> {
    return this.prisma.client.policy.count({
      where: {
        ...soldInTheSystem,
        issuedPremium: { not: null },
        createdAt: officeMoments(from, to),
        ...this.policyFilterWhere(filters),
      },
    });
  }

  /** Period-scoped by `Endorsement.appliedAt` — the moment the policy
   * actually moved to CANCELLED (confirmed in `EndorsementService.apply()`),
   * not `Cancellation.createdAt` (when the cancellation was requested). */
  findCancelledInPeriod(
    filters: PolicyDashboardFilters,
    from: Date,
    to: Date,
  ): Promise<
    {
      policyId: string;
      policyNumber: string | null;
      /** OWNER DECISION 50 — the customer's own name, so a policy with no number yet can be named
       *  by the DEAL rather than by an internal id. `Policy.customerId` is NOT NULL with a real
       *  relation, so this always resolves. */
      customerName: string;
      insuranceLine: string;
      insuranceLineAr: string | null;
      reason: string;
      appliedAt: Date;
    }[]
  > {
    return this.prisma.client.cancellation
      .findMany({
        where: {
          endorsement: {
            appliedAt: officeMoments(from, to),
            policy: this.policyFilterWhere(filters),
          },
        },
        include: {
          endorsement: {
            // `customer` for owner decision 50 — see the return type above.
            include: {
              policy: {
                include: {
                  customer: { select: CUSTOMER_ON_A_FIGURE },
                  ...INSURANCE_LINE_NAME_INCLUDE,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: CANCELLED_POLICIES_READ_LIMIT,
      })
      .then((rows) =>
        rows.map((r) => ({
          policyId: r.endorsement.policy.id,
          policyNumber: r.endorsement.policy.policyNumber,
          customerName: customerOnAFigure(r.endorsement.policy.customer),
          insuranceLine: r.endorsement.policy.insuranceLine,
          insuranceLineAr: insuranceLineNameAr(r.endorsement.policy),
          reason: r.reason,
          appliedAt: r.endorsement.appliedAt!,
        })),
      );
  }
}
