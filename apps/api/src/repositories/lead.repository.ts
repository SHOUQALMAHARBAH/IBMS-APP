import { ownedBy, type WorkScope } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import type {
  ConsentChannel,
  Lead,
  LeadDisqualificationReason,
  LeadStageTransition,
  LeadStatus,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateLeadInput {
  fullName: string;
  source: string;
  ownerUserId: string;
  contactPhone?: string;
  contactEmail?: string;
  marketingConsentGranted: boolean;
  /** The office's own published text the customer was shown (owner decision 189); null when the office
   * has published none, and then no consent row is written. */
  consentText: { id: string; versionNumber: number } | null;
  consentChannel: ConsentChannel | null;
}

export interface LeadFilter {
  source?: string;
  ownerUserId?: WorkScope;
  status?: LeadStatus;
  /** Owner decision 166 — the strip's «كل المفتوحين» stage. */
  statusIn?: readonly LeadStatus[];
  /** Search by name or phone, the two the approved mockup's box offers. */
  search?: string;
}

/**
 * OWNER DECISION 242/1 — a lead who never became a customer and was erased by `erase_under_rule`.
 * Every list, search and read of a lead for work carries this.
 */
export const NOT_ERASED = { identityErasedAt: null } as const;

@Injectable()
export class LeadRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** The lead picker: three columns, no contact detail. */
  searchForPicker(
    term: string,
    take: number,
    ownerUserId: WorkScope | undefined,
  ): Promise<{ id: string; fullName: string; status: LeadStatus }[]> {
    return this.prisma.client.lead.findMany({
      where: {
        fullName: { contains: term, mode: 'insensitive' },
        ...ownedBy(ownerUserId),
        ...NOT_ERASED,
      },
      select: { id: true, fullName: true, status: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  /** Lead + its lead-capture marketing `ConsentRecord` + the first row of its stage history, in
   * ONE interactive transaction — the `EmployeeRepository.terminate()` /
   * `retention-case.repository.ts#escalateAndCreateRetentionCase`
   * "create-together" shape, a deliberate local exception to this
   * codebase's no-`$transaction` convention. `Lead.marketingConsentGranted`
   * stays the fast, denormalized read the Lead list/detail views already
   * use; the `ConsentRecord` row (owned via `leadId`, not
   * `customerId`/`insuredPersonId` — a Lead pre-dates a Customer) is what
   * makes this decision visible in the DPO's unified consent register and
   * withdrawable through the normal 2-business-day SLA flow, neither of
   * which a plain boolean column can do.
   *
   * ⚠️ AND THE HISTORY ROW IS CREATED HERE RATHER THAN BY THE SERVICE, inside the same
   * transaction, for the reason the paragraph above gives about the consent record: a lead whose
   * history does not start at its creation has no stage start, so the pipeline would fall back to
   * `updatedAt` for a row created a second ago. ⛔ `fromStatus` is NULL — there was no previous
   * stage, and the panel's first entry is «أضافه» rather than «نقله». */
  async create(input: CreateLeadInput): Promise<Lead> {
    return this.prisma.client.$transaction(async (tx) => {
      const lead = await tx.lead.create({
        data: {
          fullName: input.fullName,
          source: input.source,
          ownerUserId: input.ownerUserId,
          contactPhone: input.contactPhone,
          contactEmail: input.contactEmail,
          marketingConsentGranted: input.marketingConsentGranted,
        },
      });
      if (input.consentText !== null) {
        await tx.consentRecord.create({
          data: {
            leadId: lead.id,
            purpose: 'MARKETING',
            isMarketing: true,
            granted: input.marketingConsentGranted,
            consentTextVersionId: input.consentText.id,
            consentTextVersion: `v${input.consentText.versionNumber}`,
            channel: input.consentChannel,
            capturedByUserId: input.ownerUserId,
            grantedAt: input.marketingConsentGranted ? new Date() : null,
          },
        });
      }
      await tx.leadStageTransition.create({
        data: {
          leadId: lead.id,
          fromStatus: null,
          toStatus: lead.status,
          movedByUserId: input.ownerUserId,
        },
      });
      return lead;
    });
  }

  /**
   * OWNER DECISION 242/1 — an erased lead is not found: his row stays for the records that name him,
   * and nothing opens or moves it again (the database refuses every write on it).
   */
  findById(id: string): Promise<Lead | null> {
    return this.prisma.client.lead.findFirst({
      where: { id, ...NOT_ERASED },
    });
  }

  /**
   * The `where` both the page query, the count and the per-stage counts run on, so they can never
   * disagree about what is being counted.
   *
   * ⚠️ `statusIn` AND `status` ARE BOTH HONOURED, and that is not redundancy: the strip's
   * «كل المفتوحين» is a SET and a named stage is a single value. Prisma ANDs them, so passing
   * both narrows to the intersection — which is what a caller asking for «an open lead that is
   * also CONTACTED» means.
   */
  private listWhere(filter: LeadFilter) {
    const search = filter.search?.trim();
    return {
      // OWNER DECISION 242/1 — an erased lead is in no list, no search and no count of a stage.
      ...NOT_ERASED,
      source: filter.source,
      ...ownedBy(filter.ownerUserId),
      status: filter.statusIn
        ? { in: filter.statusIn as LeadStatus[], equals: filter.status }
        : filter.status,
      /*
       * NAME OR PHONE — the two the approved mockup's search box offers.
       *
       * ⚠️ `mode: 'insensitive'` on the NAME and not on the phone: a phone number has no case,
       * and asking Postgres for a case-insensitive match on it buys nothing and loses the index.
       *
       * ⛔ AND THE PHONE IS MATCHED ON WHAT THE READER TYPED, not on a normalised form. Message
       * 63's Jordanian-phone lesson is about COMPARING two stored numbers for identity, where the
       * trunk prefix has to be removed first. This is a search box: a reader typing «0790» wants
       * the rows whose stored number contains that, and `contains` is exactly that question.
       */
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' as const } },
              { contactPhone: { contains: search } },
            ],
          }
        : null),
    };
  }

  /** The window is REQUIRED, not optional — the `CustomerRepository.findMany` rule: an optional
   *  window lets the next caller read the whole lead book by leaving an argument off. */
  findMany(
    filter: LeadFilter,
    window: { take: number; skip: number },
  ): Promise<Lead[]> {
    return this.prisma.client.lead.findMany({
      where: this.listWhere(filter),
      /*
       * OLDEST-IN-STAGE FIRST — decision 166's own ordering, and the mockup's legend says so
       * under the table («مرتّب بالأقدم بالمرحلة أول»).
       *
       * ⚠️ AND IT IS `updatedAt` ASCENDING RATHER THAN THE HISTORY'S `at`, which is a STATED
       * COMPROMISE and the only one in this read. Ordering by the latest `LeadStageTransition.at`
       * needs either a correlated subquery per row or a denormalised column, and 81 of 81 leads
       * on the owner's own database have NO history at all — so for every existing row the two
       * orderings are identical, and for a new row `updatedAt` moves on the same transition that
       * writes the history. They diverge only when a lead is edited WITHOUT moving stage, which
       * makes such a row look fresher than it is: the mark under-reports staleness rather than
       * over-reporting it, which is the safe direction for a nudge.
       *
       * ⛔ AND THE SECOND KEY IS THE ID. Without it two leads updated in the same millisecond —
       * which the seed produces in bulk — have no defined order, and page 2 can repeat a row page
       * 1 already showed. That is the recorded under-specified-selection defect.
       */
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: window.take,
      skip: window.skip,
    });
  }

  countMany(filter: LeadFilter): Promise<number> {
    return this.prisma.client.lead.count({ where: this.listWhere(filter) });
  }

  /**
   * How many leads sit in each stage, under the SAME filters as the list.
   *
   * ⚠️ THE STAGE FILTER ITSELF IS DROPPED, deliberately: the strip has to show what every OTHER
   * stage holds, or selecting «مؤهل» would leave five stages reading zero and the reader with no
   * way back. ⛔ The search and the source and owner filters are KEPT, because a reader who has
   * filtered to one officer is asking «how is THEIR pipeline spread», and a strip counting the
   * whole office beside a table showing one officer is two different questions under one heading.
   *
   * ONE `groupBy` rather than one count per stage: six round trips for a number the database can
   * return in one.
   */
  async countByStage(filter: LeadFilter): Promise<Record<LeadStatus, number>> {
    /*
     * ⚠️ THE STAGE FILTERS ARE CLEARED EXPLICITLY, not destructured away — and the spread is the
     * load-bearing half: a field added to this filter later is CARRIED, which is the safe
     * direction for a count that must match the list under the same conditions. A
     * `const { status: _a, statusIn: _b, ...rest }` omit reads the same and `no-unused-vars`
     * refuses it (CI step 7 did), so this is the form that says the intent out loud.
     *
     * ⛔ `undefined` IS ABSENT to both where-builders, which guard on truthiness — checked rather
     * than assumed, because `undefined` reaching a Prisma `where` as a VALUE would match nothing.
     */
    const unstaged = { ...filter, status: undefined, statusIn: undefined };
    const rows = await this.prisma.client.lead.groupBy({
      by: ['status'],
      where: this.listWhere(unstaged),
      _count: { _all: true },
    });
    const counts = {} as Record<LeadStatus, number>;
    for (const row of rows) counts[row.status] = row._count._all;
    return counts;
  }

  /**
   * The latest stage change per lead, for the whole page in ONE query.
   *
   * ⛔ NEVER ONE QUERY PER ROW. That is the `deriveInvoiceView` defect this repository has been
   * caught by three times: a 25-row page becoming 25 round trips, which is invisible on a seeded
   * database and is the thing a real office notices first.
   *
   * ⚠️ `distinct` AFTER an `orderBy` on the pair is how Prisma expresses «the newest per lead»;
   * the index is `(leadId, at)` for exactly this read.
   */
  latestTransitionByLead(
    leadIds: readonly string[],
  ): Promise<LeadStageTransition[]> {
    if (leadIds.length === 0) return Promise.resolve([]);
    return this.prisma.client.leadStageTransition.findMany({
      where: { leadId: { in: leadIds as string[] } },
      orderBy: [{ leadId: 'asc' }, { at: 'desc' }],
      distinct: ['leadId'],
    });
  }

  /** One lead's whole history, oldest first — «سجلّ التنقّلات» in the side panel. */
  historyFor(leadId: string): Promise<LeadStageTransition[]> {
    return this.prisma.client.leadStageTransition.findMany({
      where: { leadId },
      orderBy: { at: 'asc' },
    });
  }

  /**
   * Records a stage change in the lead's own history.
   *
   * ⚠️ CALLED AFTER `WorkflowTransitionService.transition()` RATHER THAN INSIDE IT, through that
   * service's own `afterCommit` hook, and the reason is what the hook exists for: the status
   * change and its audit row are committed together in one `$transaction`, and this is a third
   * write that must not be able to roll that pair back. A history row missing for a transition
   * that happened is a gap in a log; a status change rolled back because a log write failed is a
   * lost act.
   */
  recordTransition(input: {
    leadId: string;
    fromStatus: LeadStatus;
    toStatus: LeadStatus;
    movedByUserId: string;
  }): Promise<LeadStageTransition> {
    return this.prisma.client.leadStageTransition.create({ data: input });
  }

  /**
   * The disqualification reason, written in the same statement that re-asserts the status.
   *
   * ⚠️ `updateMany` WITH THE STATUS IN THE `where`, never a bare `update`: the reason belongs to
   * a DISQUALIFIED lead, and between the transition and this write nothing may have moved it on.
   * The race-safe-invariants rule — re-assert every validated field in the `where` — and the
   * count is what tells the caller whether it landed.
   */
  async setDisqualificationReason(
    leadId: string,
    reason: LeadDisqualificationReason,
  ): Promise<number> {
    const result = await this.prisma.client.lead.updateMany({
      where: { id: leadId, status: 'DISQUALIFIED', ...NOT_ERASED },
      data: { disqualificationReason: reason },
    });
    return result.count;
  }
}
