import { soldInTheSystem } from '../common/brought-in-policy';
import { Injectable } from '@nestjs/common';
import { customerSegmentOf, type Prisma } from '@ibms/db';
import {
  CLAIMS_COUNTED_BY_FIGURES_WHERE,
  CLAIM_FIGURE_SELECT,
  figureAmountOf,
} from '../modules/claim/claim-follow.config';
import { PrismaService } from '../prisma/prisma.service';
import { ANALYTICS_WRITTEN_POLICY_STATUSES } from './loss-ratio.repository';
import {
  INSURANCE_LINE_NAME_INCLUDE,
  insuranceLineGroupName,
  insuranceLineNameAr,
} from './insurance-line-names';

/** One written policy's contribution to a profitability breakdown. Shared
 * between #40 (`FinancialReportService`'s premium/claims/commission
 * `netPosition`) and #63 (`ProfitabilityAnalysisService`'s commission-income-
 * vs-cost-to-serve view) — both need the identical raw shape, grouped
 * differently. Promoted out of `financial-report.repository.ts` into its own
 * file once #63 needed the same query, the `common/period.util.ts` /
 * `common/money.util.ts` promotion pattern (#61/#62) applied to a repository
 * query instead of a pure utility function. */
export interface ProfitabilityPolicyRow {
  policyId: string;
  insuranceLine: string;
  /** The line's Arabic name, or null when none is known for this row — contents §أ row ١١.
   *  Resolved from the line FK through `insuranceLineNameAr`, never from the string above. */
  insuranceLineAr: string | null;
  /** `CustomerType` — `'CORPORATE'` | `'INDIVIDUAL'`. */
  customerType: string;
  /** `issuedPremium ?? requestedPremium` — written premium (a cancelled /
   * expired policy still contributes its full written premium; earned-premium
   * proration is a renewal-module refinement, the #30 assumption). */
  premium: Prisma.Decimal | string;
  /** net settlement of each SETTLED / CLOSED claim on the policy (null when
   * unsettled). HIGHLY_CONFIDENTIAL source — the caller records a READ. */
  claimNetSettlements: (Prisma.Decimal | string | null)[];
  /** the policy's `CommissionLedgerEntry` effective `amount`, or null. */
  commissionAmount: Prisma.Decimal | string | null;
  /** accumulated clawback on that entry, or null. */
  commissionReversedAmount: Prisma.Decimal | string | null;
}

/**
 * Every "written" policy (status past `PLACEMENT_CONFIRMED`) with its
 * customer segment, its SETTLED / CLOSED claim net settlements, and its
 * `CommissionLedgerEntry` figures. Book-wide, no per-owner filter by
 * default — both existing consumers (#40, #63) gate on a cross-book
 * reporting permission and never pass `scope`. Capped at the
 * caller-supplied `limit`; the caller `logger.warn`s on truncation (the #30 /
 * #33 precedent).
 *
 * `scope` is a Part E Financial Dashboard (backlog #64) addition, added as an
 * optional trailing parameter so neither existing caller's call site needed
 * to change.
 */
@Injectable()
export class ProfitabilityPolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  async loadWrittenPolicies(
    limit: number,
    scope: {
      insuranceLine?: string;
      insurerId?: string;
      ownerUserIds?: string[];
    } = {},
  ): Promise<ProfitabilityPolicyRow[]> {
    const policies = await this.prisma.client.policy.findMany({
      where: {
        status: { in: [...ANALYTICS_WRITTEN_POLICY_STATUSES] },
        // Neither its premium nor its claims: the two stand in one ratio.
        ...soldInTheSystem,
        ...(scope.insuranceLine ? { insuranceLine: scope.insuranceLine } : {}),
        ...(scope.insurerId ? { insurerId: scope.insurerId } : {}),
        ...(scope.ownerUserIds
          ? { placedByUserId: { in: scope.ownerUserIds } }
          : {}),
      },
      select: {
        id: true,
        insuranceLine: true,
        issuedPremium: true,
        requestedPremium: true,
        customer: { select: { customerType: true, entityKind: true } },
        // ⚠️ Spread INSIDE the `select` — Prisma refuses `select` and `include` on one argument
        // (message 52 §10). Two relations, the same two the shared constant names.
        ...INSURANCE_LINE_NAME_INCLUDE,
        claims: {
          where: CLAIMS_COUNTED_BY_FIGURES_WHERE,
          select: CLAIM_FIGURE_SELECT,
        },
        commissionLedgerEntries: {
          select: { amount: true, reversedAmount: true },
        },
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
    return policies.map((p) => {
      // `@@unique([policyId])` on CommissionLedgerEntry — 0 or 1 per policy.
      const entry = p.commissionLedgerEntries[0] ?? null;
      return {
        policyId: p.id,
        insuranceLine: insuranceLineGroupName(p),
        insuranceLineAr: insuranceLineNameAr(p),
        customerType: customerSegmentOf(p.customer),
        premium: p.issuedPremium ?? p.requestedPremium,
        claimNetSettlements: p.claims.map((c) => figureAmountOf(c)),
        commissionAmount: entry?.amount ?? null,
        commissionReversedAmount: entry?.reversedAmount ?? null,
      };
    });
  }
}
