import { Injectable } from '@nestjs/common';
import type { Prisma, RenewalCase, RenewalStatus } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';

const RENEWAL_CASE_INCLUDE = {
  policy: {
    select: {
      id: true,
      customerId: true,
      policyNumber: true,
      insuranceLine: true,
      // Art. 21/b/5 — the MANAGED line references, beside the name. The licence gate judges a
      // partial suspension on the id, never on the string: a name is not unique across the
      // standard catalogue and an office's own additions, and the two columns are what
      // `RegulatoryActionScopeLine` points at. Selected here rather than read again inside the
      // gate, because the case already loads its policy.
      insuranceLineId: true,
      officeInsuranceLineId: true,
      insurerId: true,
      status: true,
      inceptionDate: true,
      expiryDate: true,
      issuedPremium: true,
      requestedPremium: true,
      customer: { select: { legalName: true } },
      /*
       * 🔴 WALK FINDING ن6 — THE ARABIC LINE NAME, WHICH WAS ALREADY STORED.
       *
       * `/renewal-cases` printed `Policy.insuranceLine`, the stored ENGLISH string, and the
       * screen's own comment recorded why: «GET /renewal-cases sends no `insuranceLineAr`». All
       * 32 `InsuranceLine` rows on a seeded database carry `nameAr`, so the name existed and was
       * dropped at this join — the same shape as `namesForInsurerIds` returning half a pair.
       *
       * ⚠️ THE SHARED INCLUDE, never a third resolution path: `insuranceLineNameAr` prefers the
       * office's own row over the managed catalogue, and a blank `nameAr` counts as ABSENT.
       */
      ...INSURANCE_LINE_NAME_INCLUDE,
    },
  },
  lossRatio: true,
} as const;

export type RenewalCaseWithContext = Prisma.RenewalCaseGetPayload<{
  include: typeof RENEWAL_CASE_INCLUDE;
}>;

/** A policy inside the renewal lead-time window with no case open yet. */
export interface RenewalCandidateRow {
  id: string;
  customerId: string;
  expiryDate: Date | null;
}

/** Part 3.9 — a global sweep is capped like every other unbounded scan in
 * this codebase (`FOLLOWUP_SWEEP_LIMIT`, `ANALYTICS_POLICY_LIMIT`, ...). */
export const RENEWAL_SWEEP_LIMIT = 1000;

/**
 * Part 3.9 — Renewal Management. Owns `RenewalCase`, the parent the dormant
 * `LossRatio` row and `RetentionCaseService.runSweep` both key off.
 */
@Injectable()
export class RenewalCaseRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<RenewalCaseWithContext | null> {
    return this.prisma.client.renewalCase.findUnique({
      where: { id },
      include: RENEWAL_CASE_INCLUDE,
    });
  }

  findByPolicyId(policyId: string): Promise<RenewalCaseWithContext | null> {
    return this.prisma.client.renewalCase.findUnique({
      where: { policyId },
      include: RENEWAL_CASE_INCLUDE,
    });
  }

  findMany(filter: {
    customerId?: string;
    policyId?: string;
    status?: RenewalCase['status'];
  }): Promise<RenewalCaseWithContext[]> {
    return this.prisma.client.renewalCase.findMany({
      where: {
        policyId: filter.policyId,
        status: filter.status,
        ...(filter.customerId
          ? { policy: { is: { customerId: filter.customerId } } }
          : {}),
      },
      include: RENEWAL_CASE_INCLUDE,
      orderBy: { triggeredAt: 'desc' },
    });
  }

  /**
   * Every ACTIVE policy whose `expiryDate` falls inside the lead-time window
   * and that has no `RenewalCase` yet.
   *
   * The `renewalCase: null` filter is a NARROWING convenience, not the race
   * gate — `RenewalCase.policyId @unique` is, and `open()` maps its `P2002`
   * to a counted skip. A concurrent sweep therefore cannot double-open.
   *
   * NOTE — an ACTIVE policy whose `expiryDate` is already in the PAST matches
   * too, deliberately: nothing in this codebase moves a policy to `EXPIRED`
   * when its date passes (`Policy.expiryDate` is an independent bound, see
   * `claim.service.ts#resolveCoverageAtLossDate`), so "ACTIVE and past
   * expiry" is a renewal that was missed, not a row to skip. It does mean a
   * first run against a book with old data opens a batch of overdue cases;
   * `RENEWAL_SWEEP_LIMIT` bounds each run and the `@unique` keeps re-runs
   * idempotent. Revisit if a real policy-expiry sweep ever lands.
   */
  async findRenewalCandidates(windowEnd: Date): Promise<RenewalCandidateRow[]> {
    const departed = await this.departedCustomerLines();
    return this.prisma.client.policy.findMany({
      where: {
        status: 'ACTIVE',
        expiryDate: { not: null, lte: windowEnd },
        renewalCase: { is: null },
        // MODULE 13 item 5 — a customer who left on a line is not reminded to renew it. The
        // policy itself stays ACTIVE and served until it ends; only the reminder stops. In the
        // WHERE rather than filtered afterwards, so a departed policy never holds one of the
        // sweep's bounded places.
        ...(departed.length > 0 ? { NOT: { OR: departed } } : {}),
      },
      select: { id: true, customerId: true, expiryDate: true },
      orderBy: { expiryDate: 'asc' },
      take: RENEWAL_SWEEP_LIMIT,
    });
  }

  /**
   * MODULE 13 item 5 — every (customer, line) a recorded departure names, as policy filters.
   * A policy is matched by the line reference it carries; one that carries neither (an old row
   * with only the line's text) is matched by nothing and goes on being reminded.
   */
  async departedCustomerLines(): Promise<Prisma.PolicyWhereInput[]> {
    const rows = await this.prisma.client.brokerRelationLine.findMany({
      where: { departureId: { not: null } },
      select: {
        insuranceLineId: true,
        officeInsuranceLineId: true,
        departure: { select: { customerId: true } },
      },
    });
    return rows.flatMap((row): Prisma.PolicyWhereInput[] => {
      const customerId = row.departure?.customerId;
      if (!customerId) return [];
      if (row.insuranceLineId)
        return [{ customerId, insuranceLineId: row.insuranceLineId }];
      if (row.officeInsuranceLineId)
        return [
          { customerId, officeInsuranceLineId: row.officeInsuranceLineId },
        ];
      return [];
    });
  }

  /** Open renewal cases of one customer's policies on the named lines (module 13 item 5). */
  findOpenCasesOnLines(
    customerId: string,
    lines: {
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    }[],
    openStatuses: RenewalStatus[],
  ): Promise<{ id: string }[]> {
    const onLine = lines.flatMap((line): Prisma.PolicyWhereInput[] =>
      line.insuranceLineId
        ? [{ insuranceLineId: line.insuranceLineId }]
        : line.officeInsuranceLineId
          ? [{ officeInsuranceLineId: line.officeInsuranceLineId }]
          : [],
    );
    if (onLine.length === 0) return Promise.resolve([]);
    return this.prisma.client.renewalCase.findMany({
      where: {
        status: { in: openStatuses },
        policy: { customerId, OR: onLine },
      },
      select: { id: true },
    });
  }

  create(input: {
    policyId: string;
    leadTimeDays: number;
  }): Promise<RenewalCase> {
    return this.prisma.client.renewalCase.create({ data: input });
  }

  /** Set the two re-marketing trigger flags. Plain field writes — neither is
   * a status, so neither goes through the workflow engine. */
  updateFlags(
    id: string,
    data: {
      riskChangedSinceLastRenewal?: boolean;
      insurerTermsWorsened?: boolean;
    },
  ): Promise<RenewalCase> {
    return this.prisma.client.renewalCase.update({ where: { id }, data });
  }
}
