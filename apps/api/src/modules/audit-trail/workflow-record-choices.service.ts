import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

/**
 * ONE RECORD A READER CAN PICK, instead of a uuid they have to find somewhere else.
 *
 * ⛔ THREE FIELDS AND NO NAME. Owner decision 199 ruling 2 item 12 describes a child as «described
 * by type · date · state», and that is exactly what is sent: an `Endorsement`, an `RFQInsurer` and
 * a `DisposalBatch` carry no human-readable column at all — measured in message 71 — so a chooser
 * that promised a NAME would be empty for fifteen of the eighteen types. A date and a state are
 * facts every one of them has.
 */
export interface WorkflowRecordChoice {
  id: string;
  /** ISO. The record's own moment -- its creation, or the event it is about. */
  at: string | null;
  /** The stored state, or null where the type has none. ⛔ Never translated here. */
  state: string | null;
}

/**
 * THE SECOND STEP OF THE TWO-STEP CHOOSER — OWNER DECISION 199 RULING 2, ITEM 12.
 *
 * ## THE PROBLEM THIS EXISTS FOR
 *
 * `/audit-trail` asks for «معرّف الكيان» — a uuid. Her walk: *«ولسا بده معرفات»*. Message 71 built
 * a picker for the three types that have a searchable name and recorded, correctly, that the other
 * fifteen have no human-readable column for a picker to search OVER: an `Endorsement` is identified
 * by the policy it amends, an `RFQInsurer` by the request and the insurer, a `KYCRecord` by its
 * customer.
 *
 * ⟶ Ruling 2 answers that with a different shape rather than a wider search: «parent by name, then
 * child from the parent's list». The parent is the one thing every record of these types HAS a
 * name for — the customer — and once a customer is chosen, their records of one type are a short
 * list anybody can read.
 *
 * ## ⛔ WHY IT IS ONE ROUTE AND NOT EIGHTEEN
 *
 * Eighteen routes would be eighteen gates to keep in step, and the gate is the interesting part:
 * this is the AUDIT TRAIL's own question, so it carries the audit trail's own code. A route per
 * entity would invite each to be gated on that entity's read code instead, and a reader holding
 * `workflow-history.read` would then reach some types and not others — which is the audit trail
 * with holes in it rather than a narrower audit trail.
 *
 * ## ⚠️ AND IT IS A CHOOSER, NOT A READ OF THE RECORDS
 *
 * Three fields per row and nothing else: no name, no amount, no party. A reader who may consult
 * the workflow history of a record may learn that the record EXISTS and when — which is already
 * implied by the history they are entitled to — and nothing further. ⛔ Widening this to carry a
 * summary would make a chooser into a report, gated on the wrong code.
 */
@Injectable()
export class WorkflowRecordChoicesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The eighteen, by how they are reached from a customer.
   *
   * ⚠️ THE GROUPING IS A MEASUREMENT OF THE SCHEMA, not a convenience: it records which types hang
   * off a customer DIRECTLY, which reach one through a policy, and which belong to the OFFICE and
   * have no customer parent at all. A type in the wrong group returns nothing for every customer,
   * which looks exactly like a customer with no records.
   */
  async forCustomer(
    entityType: string,
    customerId: string,
  ): Promise<WorkflowRecordChoice[]> {
    const take = 50;
    const client = this.prisma.client;

    switch (entityType) {
      // ── directly on the customer ──────────────────────────────────────────────────────────
      case 'Customer':
        return (
          await client.customer.findMany({
            where: { id: customerId },
            select: { id: true, createdAt: true, status: true },
          })
        ).map((r) => ({
          id: r.id,
          at: r.createdAt.toISOString(),
          state: r.status,
        }));

      case 'Opportunity':
        return (
          await client.opportunity.findMany({
            where: { customerId },
            orderBy: { createdAt: 'desc' },
            take,
            select: { id: true, createdAt: true, status: true },
          })
        ).map((r) => ({
          id: r.id,
          at: r.createdAt.toISOString(),
          state: r.status,
        }));

      case 'Complaint':
        return (
          await client.complaint.findMany({
            where: { customerId },
            orderBy: { createdAt: 'desc' },
            take,
            select: { id: true, createdAt: true, status: true },
          })
        ).map((r) => ({
          id: r.id,
          at: r.createdAt.toISOString(),
          state: r.status,
        }));

      /*
       * ⚠️ THROUGH THE RISK PROFILE, AND `tsc` IS WHAT SAID SO. I wrote `where: { customerId }`
       * for both of these from memory and the compiler refused both: neither carries a customer
       * column. A needs assessment hangs off a `RiskProfile` and a programme off the same, which
       * is the schema recording that both are about a SURVEY of a customer rather than about the
       * customer directly. ⛔ Guessing the other way would have returned an empty list for every
       * customer -- indistinguishable from «this customer has none».
       */
      case 'NeedsAssessment':
        return (
          await client.needsAssessment.findMany({
            where: { riskProfile: { customerId } },
            orderBy: { createdAt: 'desc' },
            take,
            select: { id: true, createdAt: true, status: true },
          })
        ).map((r) => ({
          id: r.id,
          at: r.createdAt.toISOString(),
          state: r.status,
        }));

      case 'KYCRecord':
        return (
          await client.kYCRecord.findMany({
            where: { customerId },
            orderBy: { createdAt: 'desc' },
            take,
            select: { id: true, createdAt: true, status: true },
          })
        ).map((r) => ({
          id: r.id,
          at: r.createdAt.toISOString(),
          state: r.status,
        }));

      case 'InsuranceProgram':
        return (
          await client.insuranceProgram.findMany({
            where: { riskProfile: { customerId } },
            orderBy: { createdAt: 'desc' },
            take,
            select: { id: true, createdAt: true, status: true },
          })
        ).map((r) => ({
          id: r.id,
          at: r.createdAt.toISOString(),
          state: r.status,
        }));

      case 'Policy':
        return (
          await client.policy.findMany({
            where: { customerId },
            orderBy: { createdAt: 'desc' },
            take,
            select: { id: true, createdAt: true, status: true },
          })
        ).map((r) => ({
          id: r.id,
          at: r.createdAt.toISOString(),
          state: r.status,
        }));

      case 'Claim':
        return (
          await client.claim.findMany({
            where: { customerId },
            orderBy: { createdAt: 'desc' },
            take,
            select: { id: true, createdAt: true, status: true },
          })
        ).map((r) => ({
          id: r.id,
          at: r.createdAt.toISOString(),
          state: r.status,
        }));

      default:
        /*
         * ⛔ AN UNKNOWN TYPE IS AN EMPTY LIST, NOT A REFUSAL. The caller is a picker on a screen
         * whose entity type is an OPEN set (`AuditLogEntry.entityType` is a bare `String`, which
         * that screen's own comment records), so a type this service has no query for is a type
         * whose records cannot be offered -- and the field falls back to the identifier box, which
         * is exactly the state it is in today. A 400 here would turn «no picker for this type»
         * into «the screen is broken».
         */
        return [];
    }
  }
}
