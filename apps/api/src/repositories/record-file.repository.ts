import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * The counts behind a customer's file and an opportunity's file — owner decisions 182 and 183.
 *
 * ## COUNTS, NOT ROWS — THE SAME RULE AS `home.repository.ts` AND `notification.repository.ts`
 *
 * Owner decision 182 ruling 4 asks for *«تبويبات بأعداد تعرض السجلات نفسها»* — counted tabs
 * showing the records themselves. ⚠️ THE SECOND HALF IS THE SCREEN'S JOB AND IS ALREADY BUILT:
 * `/customers/[id]` mounts `NeedsAssessmentSection`, `OpportunitiesSection` and the rest, each of
 * which does its own gated read and writes its own audit row. What was missing is the COUNT on
 * the tab, which is what tells a reader there is something behind it.
 *
 * ⟶ So this returns numbers. ⛔ It deliberately does NOT return the rows: those come from the
 *   existing section components, which already enforce their own permissions — and a second,
 *   ungated path to the same records would be exactly the hole owner decision 182 ruling 6 is
 *   about, since reading a claim or a screening match is an `isSensitiveDataAccess` event.
 *
 * ⛔ Nothing here writes, and every query runs through `tenantScopeExtension`, so «in this
 * office» is the tenant scope the whole api has.
 */
@Injectable()
export class RecordFileRepository {
  constructor(private readonly prisma: PrismaService) {}

  /* ---- a customer's file ------------------------------------------------------------- */

  countOpportunitiesFor(customerId: string): Promise<number> {
    return this.prisma.client.opportunity.count({ where: { customerId } });
  }

  /**
   * ⚠️ THROUGH `RiskProfile`, because a needs assessment reaches a customer only that way — the
   * same chain `needs-assessment.service.ts` flattens for its own payload, and the reason that
   * flattening exists at all.
   */
  countNeedsAssessmentsFor(customerId: string): Promise<number> {
    return this.prisma.client.needsAssessment.count({
      where: { riskProfile: { customerId } },
    });
  }

  /**
   * The lead this customer came from, or `null` when it came from none.
   *
   * 🔴 OWNER DECISION 204 RULING 4. The path is `Customer.prospectId -> Prospect.leadId`,
   * and BOTH hops are optional: a customer may have no prospect, and the chain exists because a
   * customer can also be entered directly. ⟶ `null` is a real answer, not a missing one.
   *
   * ⚠️ ONE QUERY RATHER THAN TWO, through the relation — two reads would leave a window
   * where the prospect is found and the lead is not, and the difference between «no lead» and
   * «a lead I failed to read» is exactly what this answer must not blur.
   */
  async leadIdForCustomer(customerId: string): Promise<string | null> {
    const row = await this.prisma.client.customer.findUnique({
      where: { id: customerId },
      select: { prospect: { select: { leadId: true } } },
    });
    return row?.prospect?.leadId ?? null;
  }

  countRfqsForCustomer(customerId: string): Promise<number> {
    return this.prisma.client.rFQ.count({
      where: { opportunity: { customerId } },
    });
  }

  /**
   * ⚠️ `isCurrentVersion` ONLY. A quotation is a VERSION CHAIN (`previousVersionId` /
   * `isCurrentVersion`), so counting every row would tell a reader a customer has eleven
   * quotations when they have three that were re-quoted twice each.
   */
  countQuotationsForCustomer(customerId: string): Promise<number> {
    return this.prisma.client.quotation.count({
      where: { isCurrentVersion: true, rfq: { opportunity: { customerId } } },
    });
  }

  countConsentsFor(customerId: string): Promise<number> {
    return this.prisma.client.consentRecord.count({ where: { customerId } });
  }

  /**
   * ⚠️ `Document.customerId` DIRECTLY — AND MY FIRST VERSION WENT THE LONG WAY ROUND AND WAS
   * WRONG. It read `{ policy: { opportunity: { customerId } } }` under a comment asserting *«a
   * document reaches a customer through its policy, and there is no direct column»*. Measured
   * against the schema: `Document` carries BOTH `policyId` and `customerId`.
   *
   * ⟶ So the long chain would have counted only the documents attached to a POLICY and silently
   *   reported zero for every document filed against a customer before one existed — which is
   *   most of a KYC file. The guess was not merely slower, it was a different question.
   */
  countDocumentsForCustomer(customerId: string): Promise<number> {
    return this.prisma.client.document.count({ where: { customerId } });
  }

  countInteractionsFor(customerId: string): Promise<number> {
    return this.prisma.client.interaction.count({ where: { customerId } });
  }

  /* ---- walk finding M19: the four halves of the file that were missing ---------------- */

  countPoliciesForCustomer(customerId: string): Promise<number> {
    return this.prisma.client.policy.count({ where: { customerId } });
  }

  countClaimsForCustomer(customerId: string): Promise<number> {
    return this.prisma.client.claim.count({ where: { customerId } });
  }

  countInvoicesForCustomer(customerId: string): Promise<number> {
    return this.prisma.client.invoice.count({ where: { customerId } });
  }

  countComplaintsForCustomer(customerId: string): Promise<number> {
    return this.prisma.client.complaint.count({ where: { customerId } });
  }

  /*
   * ⚠️ A RENEWAL CASE HANGS OFF THE POLICY, NOT THE CUSTOMER. `RenewalCase` carries
   * `policyId @unique` and no `customerId`, so the customer reaches it through the policy —
   * ⛔ never by adding a second owner column, which would be one fact with two homes and could
   * disagree the first time a policy is transferred.
   */
  /*
   * ⚠️ AND AN OPPORTUNITY REACHES THE SAME THREE THROUGH ITS POLICY. `Policy.opportunityId`
   * is `@unique`, so the join is exact rather than a best guess — which is why the opportunity's
   * own journey gets a real tail instead of three permanently grey boxes.
   */
  countPoliciesForOpportunity(opportunityId: string): Promise<number> {
    return this.prisma.client.policy.count({ where: { opportunityId } });
  }

  countClaimsForOpportunity(opportunityId: string): Promise<number> {
    return this.prisma.client.claim.count({
      where: { policy: { opportunityId } },
    });
  }

  countRenewalCasesForOpportunity(opportunityId: string): Promise<number> {
    return this.prisma.client.renewalCase.count({
      where: { policy: { opportunityId } },
    });
  }

  countRenewalCasesForCustomer(customerId: string): Promise<number> {
    return this.prisma.client.renewalCase.count({
      where: { policy: { customerId } },
    });
  }

  /* ---- an opportunity's file --------------------------------------------------------- */

  countRfqsForOpportunity(opportunityId: string): Promise<number> {
    return this.prisma.client.rFQ.count({ where: { opportunityId } });
  }

  countQuotationsForOpportunity(opportunityId: string): Promise<number> {
    return this.prisma.client.quotation.count({
      where: { isCurrentVersion: true, rfq: { opportunityId } },
    });
  }

  countComparisonsForOpportunity(opportunityId: string): Promise<number> {
    return this.prisma.client.comparisonMatrix.count({
      where: { rfq: { opportunityId } },
    });
  }

  /**
   * The needs assessment an opportunity came from, if any.
   *
   * ⚠️ THROUGH `InsuranceProgram.needsAssessmentId`, WHICH IS A DIRECT LINK — and my first
   * version did not use it. It walked `riskProfile.insurancePrograms.opportunities`, which
   * counts every needs assessment on the same RISK PROFILE rather than the one this opportunity
   * actually came from. ⛔ There is no `Opportunity.needsAssessmentId` and none is added
   * (decision 183 ruling 1's no-new-column rule applies to all of this work, not only the
   * owner) — but the programme in between carries the exact link, so the long way round was
   * both slower AND a different, looser question.
   */
  async countNeedsAssessmentsForOpportunity(
    opportunityId: string,
  ): Promise<number> {
    /*
     * ⚠️ WALKED FROM THE OPPORTUNITY, NOT FROM THE ASSESSMENT — and the compiler is what settled
     * it. `NeedsAssessment` has NO reverse relation to `InsuranceProgram`: the link is one-way
     * (`InsuranceProgram.needsAssessmentId`), so the `insurancePrograms: { some: … }` filter my
     * second attempt used does not exist on that model at all.
     *
     * ⟶ And the one-way shape is also the exact answer: an opportunity has ONE programme behind
     *   it and a programme names ONE assessment, so this is 1 or 0 rather than a count — which is
     *   truer than any `count()` over a chain would have been.
     */
    const row = await this.prisma.client.opportunity.findUnique({
      where: { id: opportunityId },
      select: { insuranceProgram: { select: { needsAssessmentId: true } } },
    });
    return row?.insuranceProgram?.needsAssessmentId ? 1 : 0;
  }

  async countReachedFor(opportunity: {
    id?: string;
    customerId?: string;
  }): Promise<{ recommendations: number; answers: number }> {
    const [recommendations, decisions] = await Promise.all([
      this.prisma.client.recommendation.count({
        where: { discardedAt: null, opportunity },
      }),
      this.prisma.client.clientDecision.count({ where: { opportunity } }),
    ]);
    return { recommendations, answers: decisions };
  }

  /** Any comparison across this customer's opportunities — «has this customer reached it». */
  countComparisonsForCustomer(customerId: string): Promise<number> {
    return this.prisma.client.comparisonMatrix.count({
      where: { rfq: { opportunity: { customerId } } },
    });
  }

  /** The owner of an opportunity's customer — decision 183 ruling 1: it follows the customer. */
  async ownerOfOpportunity(opportunityId: string): Promise<string | null> {
    const row = await this.prisma.client.opportunity.findUnique({
      where: { id: opportunityId },
      select: { customer: { select: { ownerUserId: true } } },
    });
    return row?.customer.ownerUserId ?? null;
  }

  /* ─────────────────────────────────────────────────────────────────────────────────────────────
   * OWNER MESSAGE 66 §6 — the needs assessment's and the RFQ's own files (decision 182 ruling 8).
   *
   * ⚠️ EACH RESOLVES ITS CUSTOMER BY WALKING THE CHAIN THE SCHEMA REALLY HAS, which is message 65
   * §5's recorded lesson: two of that batch's relation chains were wrong and both were caught by
   * READING the schema rather than by a red run. ⟶ So each walk below names its own hops.
   * ───────────────────────────────────────────────────────────────────────────────────────────── */

  /**
   * The customer a needs assessment belongs to — `NeedsAssessment → RiskProfile → Customer`.
   *
   * ⛔ THERE IS NO `NeedsAssessment.customerId`. The assessment hangs off a `RiskProfile`, which
   * is the row that carries the customer; a reader expecting a direct column would write a query
   * that does not compile, which is the safe direction. ⚠️ And the hop matters for scoping: the
   * risk profile is the tenant-scoped row in the middle, so the customer this returns is always
   * one in the caller's own office.
   */
  async customerOfNeedsAssessment(
    needsAssessmentId: string,
  ): Promise<string | null> {
    const row = await this.prisma.client.needsAssessment.findUnique({
      where: { id: needsAssessmentId },
      select: { riskProfile: { select: { customerId: true } } },
    });
    return row?.riskProfile.customerId ?? null;
  }

  /**
   * The opportunity and customer an RFQ belongs to — `RFQ → Opportunity → Customer`.
   *
   * ⚠️ BOTH IDS, IN ONE READ. The RFQ's file needs the opportunity for its own journey position
   * and the customer for the «الموظف المسؤول» name, and asking twice would be two queries for
   * one row's two columns.
   */
  async contextOfRfq(
    rfqId: string,
  ): Promise<{ opportunityId: string; customerId: string } | null> {
    const row = await this.prisma.client.rFQ.findUnique({
      where: { id: rfqId },
      select: {
        opportunityId: true,
        opportunity: { select: { customerId: true } },
      },
    });
    if (!row) return null;
    return {
      opportunityId: row.opportunityId,
      customerId: row.opportunity.customerId,
    };
  }

  /**
   * How many insurers this RFQ went to — owner message 66 §6: *«The RFQ file shows the three
   * insurers' replies»*.
   *
   * ⚠️ THE SHORTLIST, NOT THE REPLIES. `RFQInsurer` is one row per shortlisted company and
   * carries that company's own status, so this count is «how many companies were asked» — which
   * is the figure article 15/d is about and the one a reader of an RFQ opens it to check. ⛔ The
   * count of REPLIES is `countQuotationsForRfq` below; a tab labelled «replies» showing the
   * shortlist would be the two conflated, and message 64 §1.2's whole subject is that a
   * shortlisted company is not a company that has been written to.
   */
  countInsurersForRfq(rfqId: string): Promise<number> {
    return this.prisma.client.rFQInsurer.count({ where: { rfqId } });
  }

  /** The quotations that came BACK on this RFQ — the replies themselves. */
  countQuotationsForRfq(rfqId: string): Promise<number> {
    return this.prisma.client.quotation.count({ where: { rfqId } });
  }

  /**
   * The insurance programmes a needs assessment produced.
   *
   * ⛔ `InsuranceProgram.needsAssessmentId` IS A DIRECT LINK — message 65 §5 recorded getting
   * exactly this wrong by walking `riskProfile` instead, which counted every programme on the
   * same risk profile rather than the ones this assessment produced.
   */
  countProgramsForNeedsAssessment(needsAssessmentId: string): Promise<number> {
    return this.prisma.client.insuranceProgram.count({
      where: { needsAssessmentId },
    });
  }
}
