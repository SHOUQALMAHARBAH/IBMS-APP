import { Injectable } from '@nestjs/common';
import type { LossRatio, Prisma } from '@ibms/db';
import {
  CLAIMS_COUNTED_BY_FIGURES_WHERE,
  CLAIM_FIGURE_SELECT,
  figureAmountOf,
} from '../modules/claim/claim-follow.config';
import {
  CUSTOMER_ON_A_FIGURE,
  customerOnAFigure,
} from '../common/customer-on-a-figure';
import { PrismaService } from '../prisma/prisma.service';
import {
  INSURER_IDENTITY_SELECT,
  insurerName,
  resolveInsurerNamePair,
} from './insurer-identity';
import {
  INSURANCE_LINE_NAME_INCLUDE,
  insuranceLineGroupName,
  insuranceLineNameAr,
} from './insurance-line-names';

export interface PolicyLossRatioInputs {
  id: string;
  /** `issuedPremium ?? requestedPremium` — the premium the ratio is measured against. */
  premium: Prisma.Decimal;
  /** the policy's `RenewalCase` id (1:1 with the `Policy`), or null when it has
   * none yet — the renewal module is not built. Selected with no status filter;
   * that predicate is the renewal module's to own. */
  renewalCaseId: string | null;
  /** net settlement of each SETTLED / CLOSED claim on the policy (null when unsettled). */
  claimNetSettlements: (Prisma.Decimal | null)[];
}

/** One policy's contribution to the Process 30 aggregate loss-ratio breakdown. */
export interface AnalyticsPolicyRow {
  id: string;
  customerId: string;
  customerLegalName: string;
  insuranceLine: string;
  /** The line's Arabic name, or null when none is known for this row — contents §أ row ١١.
   *  Resolved from the line FK through `insuranceLineNameAr`, never from the string above. */
  insuranceLineAr: string | null;
  insurerId: string;
  insurerName: string;
  /** The insurer's Arabic name, or null. From `resolveInsurerNamePair`, so it comes from the
   *  SAME chosen source as `insurerName` beside it — never coalesced field by field. */
  insurerNameAr: string | null;
  /** the human-readable policy reference (falls back to the id). */
  policyRef: string;
  /** `issuedPremium ?? requestedPremium`. */
  premium: Prisma.Decimal;
  /** net settlement of each SETTLED / CLOSED claim on the policy (null when unsettled). */
  claimNetSettlements: (Prisma.Decimal | null)[];
}

/** Statuses at which a policy's premium has been written — i.e. everything past
 * `PLACEMENT_CONFIRMED` (which has no bound premium yet). A cancelled / expired
 * policy still contributes its full written premium here — earned-premium is a
 * renewal-module refinement. */
export const ANALYTICS_WRITTEN_POLICY_STATUSES = [
  'ISSUED',
  'CHECKING_IN_PROGRESS',
  'DISCREPANCY',
  'VERIFIED',
  'DELIVERED',
  'ACTIVE',
  'CANCELLED',
  'EXPIRED',
] as const;

/**
 * Cap on the number of policies one aggregate-breakdown query materialises +
 * groups in memory. A broker's whole written book fits comfortably; if a query
 * ever hits this, the report is silently truncated, so the service
 * `logger.warn`s (same shape as the #27 follow-up sweep's
 * `FOLLOWUP_SWEEP_LIMIT`) — the signal to move the aggregation into the DB.
 */
export const ANALYTICS_POLICY_LIMIT = 5000;

/**
 * Process 29 — the two `LossRatio` recompute queries, wrapping `PrismaService`
 * (services depend on repositories in this codebase, never on Prisma directly).
 */
@Injectable()
export class LossRatioRepository {
  constructor(private readonly prisma: PrismaService) {}

  async loadPolicyForRecompute(
    policyId: string,
  ): Promise<PolicyLossRatioInputs | null> {
    const policy = await this.prisma.client.policy.findUnique({
      where: { id: policyId },
      select: {
        id: true,
        issuedPremium: true,
        requestedPremium: true,
        renewalCase: { select: { id: true } },
        claims: {
          where: CLAIMS_COUNTED_BY_FIGURES_WHERE,
          select: CLAIM_FIGURE_SELECT,
        },
      },
    });
    if (!policy) return null;
    return {
      id: policy.id,
      premium: policy.issuedPremium ?? policy.requestedPremium,
      renewalCaseId: policy.renewalCase?.id ?? null,
      claimNetSettlements: policy.claims.map((c) => figureAmountOf(c)),
    };
  }

  /**
   * Process 30 — load every "written" policy (optionally scoped to one
   * customer / line / policy / insurer / branch owner set) with its customer
   * name and its SETTLED / CLOSED claim net settlements, for the aggregate
   * loss-ratio breakdown. Book-wide: `claims-analytics.view` is a cross-book
   * reporting permission (`[CLAIMS, MANAGER, EXEC, AUDITOR]`), so there is no
   * per-owner filter by default — `ownerUserIds` and `insurerId` are only
   * populated by the Part E Claims Dashboard (backlog #64), which DOES scope
   * by branch/insurer; `ClaimsAnalyticsService` (#30) never passes them.
   */
  async loadPoliciesForAnalytics(scope: {
    customerId?: string;
    insuranceLine?: string;
    policyId?: string;
    insurerId?: string;
    ownerUserIds?: string[];
  }): Promise<AnalyticsPolicyRow[]> {
    const policies = await this.prisma.client.policy.findMany({
      where: {
        status: { in: [...ANALYTICS_WRITTEN_POLICY_STATUSES] },
        ...(scope.customerId ? { customerId: scope.customerId } : {}),
        // A group is named by the catalogue: asking for it finds every policy of the line.
        ...(scope.insuranceLine
          ? {
              OR: [
                { insuranceLine: scope.insuranceLine },
                { insuranceLine_managed: { nameEn: scope.insuranceLine } },
                { officeInsuranceLine: { nameEn: scope.insuranceLine } },
              ],
            }
          : {}),
        ...(scope.policyId ? { id: scope.policyId } : {}),
        ...(scope.insurerId ? { insurerId: scope.insurerId } : {}),
        ...(scope.ownerUserIds
          ? { placedByUserId: { in: scope.ownerUserIds } }
          : {}),
      },
      select: {
        id: true,
        customerId: true,
        insuranceLine: true,
        insurerId: true,
        policyNumber: true,
        issuedPremium: true,
        requestedPremium: true,
        customer: { select: CUSTOMER_ON_A_FIGURE },
        insurer: { select: INSURER_IDENTITY_SELECT },
        // ⚠️ SPREAD INSIDE THE `select`, NOT ADDED AS AN `include`. Prisma refuses both keys on
        // one argument, so a shared relation constant written as an include is named here by its
        // own keys -- the shape message 52 §10 recorded for `RECOMMENDATION_INCLUDE`.
        ...INSURANCE_LINE_NAME_INCLUDE,
        claims: {
          where: CLAIMS_COUNTED_BY_FIGURES_WHERE,
          select: CLAIM_FIGURE_SELECT,
        },
      },
      orderBy: { createdAt: 'asc' },
      take: ANALYTICS_POLICY_LIMIT,
    });
    return policies.map((p) => ({
      id: p.id,
      customerId: p.customerId,
      customerLegalName: customerOnAFigure(p.customer),
      insuranceLine: insuranceLineGroupName(p),
      insuranceLineAr: insuranceLineNameAr(p),
      insurerId: p.insurerId,
      insurerName: insurerName(p.insurer),
      insurerNameAr: resolveInsurerNamePair(p.insurer).nameAr,
      policyRef: p.policyNumber ?? p.id,
      premium: p.issuedPremium ?? p.requestedPremium,
      claimNetSettlements: p.claims.map((c) => figureAmountOf(c)),
    }));
  }

  upsertLossRatio(
    renewalCaseId: string,
    figures: {
      periodClaims: Prisma.Decimal;
      periodPremium: Prisma.Decimal;
      ratio: Prisma.Decimal;
    },
  ): Promise<LossRatio> {
    return this.prisma.client.lossRatio.upsert({
      where: { renewalCaseId },
      create: {
        renewalCaseId,
        periodClaims: figures.periodClaims,
        periodPremium: figures.periodPremium,
        ratio: figures.ratio,
      },
      update: {
        periodClaims: figures.periodClaims,
        periodPremium: figures.periodPremium,
        ratio: figures.ratio,
        computedAt: new Date(),
      },
    });
  }
}
