import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { stoppedRating } from './reference-row.repository';
import {
  INSURER_IDENTITY_SELECT,
  resolveInsurerCompanyFacts,
  resolveInsurerNamePair,
} from './insurer-identity';
import {
  INSURANCE_LINE_SELECT,
  OFFICE_INSURANCE_LINE_SELECT,
} from './insurance-line.repository';
import {
  IN_FORCE_POLICY_STATUSES,
  OPEN_OBLIGATION_POLICY_STATUSES,
} from './policy.repository';

/**
 * Insurer management — the office's OWN insurer records.
 *
 * Distinct from `InsurerMasterRepository`, which reads the global catalogue: every
 * model here carries `organizationId`, so `tenantScopeExtension` filters each
 * query and an RLS policy backs it. That is why no method below takes an
 * organization id and no create passes one — the extension stamps it, and a call
 * site that supplied its own would be the one place a caller could write into
 * another office (`tenant-scope.extension.ts`: "no call site passes
 * `organizationId`").
 *
 * The practical consequence for reads: another office's insurer id is ABSENT, not
 * forbidden. The service turns that into a 404 rather than a 403, which is what
 * keeps an id from being an oracle for what other offices deal with.
 */

/**
 * What a management read needs on top of the shared identity select.
 *
 * Built by spreading `INSURER_IDENTITY_SELECT` rather than restating it: that
 * constant exists because five private copies of the name join once drifted, and
 * a sixth copy here would be the same mistake with a different name.
 */
export const INSURER_RECORD_SELECT = {
  ...INSURER_IDENTITY_SELECT,
  // Selected as well as the joined master, so the view can say WHICH registration
  // path this row took without inferring it from whether a join came back.
  insurerMasterId: true,
  // Conventional / takaful / takaful window — a COMPANY fact, so directory-visible.
  structure: true,
  /*
   * 🔴 THE DAYS THIS COMPANY IS CLOSED — owner decision 200 ruling 2, message 73 row 10. A COMPANY
   * fact, directory-visible for the same reason `structure` is: every broker meets the same closed
   * office on the same Friday.
   *
   * ⚠️ SELECTED EXPLICITLY, which is what `tsc` asked for when the view tried to read it: this
   * select is the one place that decides what an insurer row IS, and a field added to the view
   * without being added here is a field the view cannot have.
   */
  restDays: true,
  /**
   * What the company OFFERS, pointing at the managed vocabulary rather than at free
   * text. Replaced a `linesOffered String[]` that nothing ever wrote.
   *
   * Not ordered here: a row points at either a standard line or an office addition,
   * and Postgres cannot order one result set by a column from whichever of two
   * joined tables happens to be present. The view sorts them — standard lines in
   * market order first, then the office's own — which is the same order the picker
   * uses.
   */
  offeredLines: {
    select: {
      insuranceLine: { select: INSURANCE_LINE_SELECT },
      officeInsuranceLine: { select: OFFICE_INSURANCE_LINE_SELECT },
    },
  },
  // COMPANY-level — the switchboard, the general mailbox, the site, the address
  // formal paperwork goes to. Safe to show across offices; see the schema.
  //
  // STILL SELECTED AFTER DECISION 63, and that is the point rather than an oversight: they answer for
  // every insurer that has NOT registered on this platform, which is the majority. The resolver
  // decides which source wins; it cannot decide from a field it was not given.
  companyPhone: true,
  companyEmail: true,
  companyWebsite: true,
  companyCorrespondenceAddress: true,
  // MODULE 0-ب ITEM (e), DECISION 63 — the registered company, when this record is linked to one.
  // Only the facts the resolver resolves: this is a read of ANOTHER organization's row, so the
  // select IS the disclosure boundary, exactly as the insurer directory's column list is.
  insuranceCompanyId: true,
  insuranceCompany: {
    select: {
      legalName: true,
      legalNameAr: true,
      // MODULE 19 PART 1, ITEM 1 — the two registration numbers, so the insurer's file can say
      // WHICH registered company this record is linked to. What a company publishes about
      // itself; nothing about who works there.
      commercialRegistrationNo: true,
      nationalEstablishmentNo: true,
      phone: true,
      email: true,
      website: true,
      address: true,
      // MODULE 19 PART 2, ITEM 10 — the rest of what the company writes on its own card.
      quotationEmail: true,
      claimsEmail: true,
      companyRestDays: true,
    },
  },
  // MODULE 0-ب ITEM (e) — the rating's own date and agency. SELECTED, not merely writable: the
  // service's merged-state check for `Insurer_rating_carries_its_date` has to read the CURRENT date
  // to decide whether a PATCH that carries only a rating is correct, and the compiler is what said
  // so — it refused the check until this was here.
  financialStrengthRatingAsOf: true,
  ratingAgencyId: true,
  // RELATIONSHIP-level — the named people who answer THIS office. Never leaves it.
  rfqContactName: true,
  rfqContactEmail: true,
  rfqContactPhone: true,
  claimsContactName: true,
  claimsContactEmail: true,
  underwriterContact: true,
  // MODULE 5 PART 1 — in the schema since module 0-ب item (e), selected by nothing until now.
  brokerRelationsName: true,
  brokerRelationsEmail: true,
  brokerRelationsPhone: true,
  creditTermsDays: true,
  createdAt: true,
  // MODULE 5 PART 1 (migration 4) — the update trail. NULL until the first edit after it shipped.
  updatedAt: true,
} as const satisfies Prisma.InsurerSelect;

export type InsurerRecord = Prisma.InsurerGetPayload<{
  select: typeof INSURER_RECORD_SELECT;
}>;

export interface InsurerListFilter {
  /** Undefined means BOTH — a management list has to show what the office
   *  deactivated, or it cannot offer to reactivate it. */
  isActive?: boolean;
  search?: string;
}

/**
 * COMPANY-level fields a caller may set.
 *
 * Separate from `InsurerRelationshipFields` below for a reason that is not stylistic:
 * the directory shows this group across offices and must never show the other, so
 * "which interface does this field belong to" is the same question as "may a
 * competing brokerage see it". Two types means a field cannot drift across that line
 * by being appended to the wrong list.
 */
export interface InsurerCompanyFields {
  /** Conventional / takaful / takaful window — a company fact, so it belongs in this
   *  group and not beside the credit terms. */
  structure?: 'CONVENTIONAL' | 'TAKAFUL' | 'TAKAFUL_WINDOW';
  companyPhone?: string;
  companyEmail?: string;
  companyWebsite?: string;
  companyCorrespondenceAddress?: string;
  /**
   * 🔴 THE DAYS THIS COMPANY IS CLOSED — owner decision 200 ruling 2, message 73 row 10.
   *
   * *«ولكلِّ شركةِ تأمينٍ أيامُها، ومهلةُ ردِّها تُعَدُّ على أيامِها هي لا أيامِ المكتب.»* A reply
   * deadline is counted on the days the COMPANY was open, not the broker's.
   *
   * ⛔ A COMPANY FIELD AND NOT A RELATIONSHIP ONE, which this interface's own neighbour explains:
   * the company half crosses into the shared directory and the relationship half must not. Every
   * broker meets the same closed office on the same Friday, so a private per-office answer would
   * let two brokers compute two different deadlines for one insurer on one request.
   *
   * ⚠️ `Date#getUTCDay()` numbering, 0 = Sunday — the same numbering the office's own week uses,
   * so nothing translates between the two before they reach the arithmetic.
   */
  restDays?: number[];
}

/** The relationship fields a caller may set. Deliberately not `Prisma.InsurerUpdateInput`:
 *  that would accept `organizationId`, `insurerMasterId` and `isActive`, which are
 *  respectively the tenant boundary, the identity and a workflow of its own. */
export interface InsurerRelationshipFields {
  rfqContactName?: string | null;
  rfqContactEmail?: string | null;
  rfqContactPhone?: string | null;
  claimsContactName?: string | null;
  claimsContactEmail?: string | null;
  underwriterContact?: string | null;
  brokerRelationsName?: string | null;
  brokerRelationsEmail?: string | null;
  brokerRelationsPhone?: string | null;
  creditTermsDays?: number | null;
  financialStrengthRating?: string | null;
  /** MODULE 0-ب ITEM (e) — the pair `Insurer_rating_carries_its_date` refuses apart. The service
   *  checks the MERGED state before either reaches here; this signature is what lets it. */
  financialStrengthRatingAsOf?: Date | null;
  ratingAgencyId?: string | null;
}

/**
 * What was still outstanding with an insurer at the moment its status changed.
 *
 * Every figure is a LIVE count taken at that moment, not a stored total: the record
 * has to say what was true when the decision was made, and a number recomputed later
 * answers a different question.
 *
 * Each definition below reuses the one this codebase already has, rather than coining
 * a second meaning for the same word — which is why two of them are narrower than they
 * might look.
 */
export interface InsurerStatusImpact {
  /** Cover that is RUNNING — `IN_FORCE_POLICY_STATUSES`, i.e. `ACTIVE`. It expires on
   *  its own and needs nothing further from the insurer. */
  policiesInForce: number;
  /**
   * Policies where the INSURER STILL OWES AN ACTION — issue it, resolve a discrepancy,
   * deliver it (`OPEN_OBLIGATION_POLICY_STATUSES`).
   *
   * Reported separately rather than added to the figure above, because the two are
   * different questions and this is the one that should give an administrator pause: it
   * is the list of things still outstanding FROM that company. One number covering both
   * would hide exactly the half that matters for the decision.
   */
  policiesInIssuance: number;
  /** Renewal cases still moving — anything not RENEWED, LAPSED or CANCELLED. Reached
   *  through the policy, which is the only link `RenewalCase` has to an insurer. */
  openRenewalCases: number;
  /** Submissions this insurer has not answered: SENT or VIEWED. QUOTED, DECLINED and
   *  NO_RESPONSE are all resolved outcomes, whatever the answer was. */
  pendingRfqSubmissions: number;
  /** Invoices not yet REMITTED — the hop that discharges the broker's obligation to
   *  the insurer (`finance.config.ts`, Process 34). */
  unsettledInvoices: number;
}

@Injectable()
export class InsurerRepository {
  constructor(private readonly prisma: PrismaService) {}

  stoppedRating(
    agencyId: string | null | undefined,
    symbol: string | null | undefined,
  ) {
    return stoppedRating(this.prisma.client, agencyId, symbol);
  }

  /**
   * The office's insurers, newest registration first.
   *
   * Ordered by `createdAt desc` like every other paged list here, NOT
   * alphabetically, and that is a limitation rather than a preference: an
   * insurer's name lives either on the joined `InsurerMaster` or on this row, so
   * a single SQL ordering over "the name" does not exist without a raw query, and
   * Arabic-aware ordering needs either an in-memory sort of the whole set (which
   * is what the two unpaginated pickers do) or a DB-level ICU collation. Neither
   * belongs in this commit. `search` is what makes finding a company by name work
   * meanwhile, and it is applied as a QUERY filter so the page bounds matching
   * rows rather than rows scanned.
   */
  findManyForOffice(
    filter: InsurerListFilter,
    window: { take: number; skip: number },
  ): Promise<InsurerRecord[]> {
    return this.prisma.client.insurer.findMany({
      where: this.whereFor(filter),
      select: INSURER_RECORD_SELECT,
      orderBy: { createdAt: 'desc' },
      take: window.take,
      skip: window.skip,
    });
  }

  countForOffice(filter: InsurerListFilter): Promise<number> {
    return this.prisma.client.insurer.count({ where: this.whereFor(filter) });
  }

  findById(id: string): Promise<InsurerRecord | null> {
    return this.prisma.client.insurer.findUnique({
      where: { id },
      select: INSURER_RECORD_SELECT,
    });
  }

  /**
   * The INSURER PICKER's read — six dashboard and report screens typed a uuid into a filter.
   *
   * NARROW BY CONSTRUCTION: four fields, not `INSURER_RECORD_SELECT`. That select carries the
   * RELATIONSHIP half of the row — the named people who answer this office, their direct emails and
   * phone numbers — and this route is now reachable by ten roles rather than by the two that hold
   * `insurer.relationship.manage`. A picker needs enough to tell two companies apart; handing it the
   * relationship contacts would widen a disclosure boundary to serve a dropdown.
   *
   * Reuses `whereFor`'s own search shape so a picker and the list answer the same question: either
   * local name, or either name of the global master the row points at. A row carries ONE of those
   * identities (the `Insurer_has_identity` CHECK), so both halves are needed or a catalogue-registered
   * insurer is unfindable by name.
   *
   * ACTIVE ONLY, which is the opposite of the list screen and deliberate: `/insurers` shows deactivated
   * companies by default because they keep their policies and are the row an administrator most needs
   * to find, while offering one in a filter would invite a report on a company the office has stopped
   * placing with. Same split as the branch picker.
   */
  /**
   * THE ONE PLACE A REPORT LEARNS AN INSURER'S NAME, and decision 48's shape applied to a second
   * entity: IDS IN, A MAP OUT, resolved by the resolver that already owns the question.
   *
   * It does NOT re-derive which name wins. `resolveInsurerCompanyFacts` is the only place that
   * decides a registered company outranks the global catalogue, and a report that read
   * `legalName ?? insurerMaster.legalName` itself would be a SECOND precedence for one fact — the
   * thing decision 63 exists to remove. The screens that showed a uuid here were not short of a
   * query; they were bypassing a resolver that was already written.
   *
   * BATCHED for the same reason `displayNamesForUserIds` is: these are table reads over N rows, and
   * one query per row is how a report that works on a demonstration office stops working on a real
   * one. A MISSING key means no such insurer row; the resolver's own `name` is non-nullable because
   * `Insurer_has_identity` refuses a row with neither a master link nor a local name, so a key that
   * IS present can never carry an empty name.
   *
   * `organizationId` is absent on purpose, exactly as the rest of this file: the tenant extension
   * scopes `Insurer`, so a report cannot resolve another office's insurer through this.
   */
  async namesForInsurerIds(
    ids: readonly (string | null | undefined)[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.client.insurer.findMany({
      where: { id: { in: unique } },
      select: {
        id: true,
        legalName: true,
        legalNameAr: true,
        companyPhone: true,
        companyEmail: true,
        companyWebsite: true,
        companyCorrespondenceAddress: true,
        insurerMaster: { select: { legalName: true, legalNameAr: true } },
        insuranceCompany: {
          select: {
            legalName: true,
            legalNameAr: true,
            phone: true,
            email: true,
            website: true,
            address: true,
          },
        },
      },
    });
    return new Map(rows.map((r) => [r.id, resolveInsurerCompanyFacts(r).name]));
  }

  /**
   * THE SAME LOOKUP, RETURNING BOTH NAMES — walk findings M9 · M15 · F6, pattern ن٦.
   *
   * ## 🔴 THE ARABIC NAME WAS ALWAYS SELECTED AND ALWAYS DISCARDED
   *
   * `namesForInsurerIds` above selects `legalNameAr` on all three sources and then returns
   * `resolveInsurerCompanyFacts(r).name` — the Latin half alone. So every consumer had exactly
   * one name to print and it was the wrong one for an Arabic reader: «Al-Manara Insurance
   * (demo)» on the commission table, the payment channels, the portfolio's insurer breakdown and
   * the insurer scorecard.
   *
   * ⟶ `resolveInsurerCompanyFacts` already answers BOTH from one chosen source, which is the
   *   property that matters: the master's Latin name can never appear beside the office's own
   *   Arabic one, because the source is picked once and both names are read from it.
   *
   * ⛔ THE OLD METHOD STAYS. Three call sites legitimately want one string — a document, an audit
   * row, a figure's caption — and widening those to a pair would make each of them choose a
   * language in a place that has no reader.
   */
  async namePairsForInsurerIds(
    ids: readonly (string | null)[],
  ): Promise<Map<string, { name: string; nameAr: string | null }>> {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return new Map();
    /*
     * ⚠️ `async` + `await` + A LOCAL, which is the shape `namesForInsurerIds` above already
     * uses — and `eslint` is what sent it here: a `.then()` chain lost the row type and
     * `no-unsafe-return` refused the method for returning `Promise<Map<any, any>>`.
     */
    const rows = await this.prisma.client.insurer.findMany({
      where: { id: { in: unique } },
      select: {
        id: true,
        legalName: true,
        legalNameAr: true,
        insurerMaster: { select: { legalName: true, legalNameAr: true } },
        insuranceCompany: {
          select: { legalName: true, legalNameAr: true },
        },
      },
    });
    /* ⚠️ `resolveInsurerNamePair`, the dedicated pair resolver, whose own
       `InsurerNamePairSources` is exactly the shape selected above. */
    return new Map(rows.map((r) => [r.id, resolveInsurerNamePair(r)]));
  }

  searchForPicker(
    term: string,
    take: number,
  ): Promise<
    {
      id: string;
      legalName: string | null;
      legalNameAr: string | null;
      insurerMaster: { legalName: string; legalNameAr: string | null } | null;
      /* Item 3 — step 1 of the name precedence. The picker ignored it entirely, which the new
       * inventory guard found on its first run: a placement officer choosing an insurer saw the
       * catalogue or local name while `/insurers` and every document showed the registered
       * company's. */
      insuranceCompany: { legalName: string; legalNameAr: string } | null;
    }[]
  > {
    return this.prisma.client.insurer.findMany({
      where: this.whereFor({ isActive: true, search: term }),
      select: {
        id: true,
        legalName: true,
        legalNameAr: true,
        insurerMaster: { select: { legalName: true, legalNameAr: true } },
        insuranceCompany: { select: { legalName: true, legalNameAr: true } },
      },
      // A TOTAL order. `legalName` is NULLABLE here — a catalogue-registered row carries none — so it
      // is not even a partial order on its own, and the id is what makes the truncation repeatable.
      orderBy: [{ legalName: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  /**
   * Registers an insurer by EITHER path.
   *
   * `organizationId` is absent on purpose — see this file's header. `insurerMasterId`
   * and the local names are mutually exclusive, which the service decides and the
   * `Insurer_has_identity` CHECK enforces; this method is the narrow write.
   */
  create(input: {
    insurerMasterId: string | null;
    legalName: string | null;
    legalNameAr: string | null;
    company: InsurerCompanyFields;
    relationship: InsurerRelationshipFields;
  }): Promise<InsurerRecord> {
    return this.prisma.client.insurer.create({
      data: {
        insurerMasterId: input.insurerMasterId,
        legalName: input.legalName,
        legalNameAr: input.legalNameAr,
        ...input.company,
        ...input.relationship,
      },
      select: INSURER_RECORD_SELECT,
    });
  }

  /**
   * Flips whether the office still deals with this insurer.
   *
   * A narrow write of one column, not part of `update()`: deactivating is an act with
   * consequences somebody should see, and the edit DTO refuses `isActive` precisely so
   * it cannot ride along with a phone-number correction.
   */
  setActive(id: string, isActive: boolean): Promise<InsurerRecord> {
    return this.prisma.client.insurer.update({
      where: { id },
      data: { isActive },
      select: INSURER_RECORD_SELECT,
    });
  }

  /**
   * What is still outstanding with this insurer, right now.
   *
   * Four counts, run together. Nothing here BLOCKS anything — deactivation is
   * allow-and-record, because an office that has stopped dealing with a company still
   * owes what it already owes, and refusing the deactivation would not change that.
   * The counts exist so the record says what was outstanding at the moment of the
   * decision.
   *
   * The policy figure is TWO figures, from two named sets in `policy.repository.ts`:
   * cover that is running, and cover the insurer still owes an action on. An earlier
   * version reported only the first, reusing `IN_FORCE_POLICY_STATUSES` — which meant
   * an audit row could read `policiesInForce: 0` while six policies sat at
   * PLACEMENT_CONFIRMED, ISSUED, CHECKING_IN_PROGRESS, DISCREPANCY, VERIFIED or
   * DELIVERED. A confident wrong answer is worse than no count, and the fix was a
   * second NAME rather than a wider one: the cross-sell gap scan still wants the narrow
   * reading it was written for.
   *
   * Renewals and invoices reach the insurer through `Policy`, which is the only link
   * either model has to one. Both are tenant-scoped, so both counts are already
   * confined to this office.
   */
  async countStatusImpact(insurerId: string): Promise<InsurerStatusImpact> {
    const [
      policiesInForce,
      policiesInIssuance,
      openRenewalCases,
      pendingRfqSubmissions,
      unsettledInvoices,
    ] = await Promise.all([
      this.prisma.client.policy.count({
        where: { insurerId, status: { in: [...IN_FORCE_POLICY_STATUSES] } },
      }),
      this.prisma.client.policy.count({
        where: {
          insurerId,
          // A policy withdrawn as raised in error is not an obligation anybody owes. It stays
          // PLACEMENT_CONFIRMED forever (a discarded record cannot advance), which is exactly the status this
          // set opens on — so without this clause the figure in the deactivation audit row counts mistakes.
          discardedAt: null,
          status: { in: [...OPEN_OBLIGATION_POLICY_STATUSES] },
        },
      }),
      this.prisma.client.renewalCase.count({
        where: {
          policy: { insurerId },
          status: { notIn: ['RENEWED', 'LAPSED', 'CANCELLED'] },
        },
      }),
      this.prisma.client.rFQInsurer.count({
        where: { insurerId, status: { in: ['SENT', 'VIEWED'] } },
      }),
      this.prisma.client.invoice.count({
        where: {
          OR: [{ policy: { insurerId } }, { openingBalance: { insurerId } }],
          status: { notIn: ['REMITTED', 'CANCELLED'] },
        },
      }),
    ]);
    return {
      policiesInForce,
      policiesInIssuance,
      openRenewalCases,
      pendingRfqSubmissions,
      unsettledInvoices,
    };
  }

  /**
   * Replaces the whole set of lines an insurer offers.
   *
   * Replace, not merge, and in ONE transaction: the screen submits the set it wants,
   * so a partial apply would leave a company advertising a line the office just
   * unticked. The same reasoning `InsurerProduct`'s unique carries — "this insurer
   * offers this line, once" is a database invariant, and the delete-then-insert runs
   * inside a transaction so a concurrent read never sees an insurer with no lines at
   * all.
   *
   * Both id lists are already resolved against their tables by the service, so a row
   * here cannot point at a line that does not exist; the CHECK constraint is what
   * guarantees it points at exactly one.
   */
  async replaceOfferedLines(
    insurerId: string,
    lines: { standardIds: readonly string[]; officeIds: readonly string[] },
  ): Promise<void> {
    await this.prisma.client.$transaction(async (tx) => {
      await tx.insurerOfferedLine.deleteMany({ where: { insurerId } });
      const rows = [
        ...lines.standardIds.map((id) => ({
          insurerId,
          insuranceLineId: id,
        })),
        ...lines.officeIds.map((id) => ({
          insurerId,
          officeInsuranceLineId: id,
        })),
      ];
      if (rows.length > 0) {
        await tx.insurerOfferedLine.createMany({ data: rows });
      }
    });
  }

  /**
   * Updates one of the office's own insurers.
   *
   * The `where` re-asserts nothing beyond the id because the tenant extension
   * already scopes it: an id from another office matches no row and Prisma raises
   * P2025, which the service has already turned into a 404 by loading the row
   * first.
   */
  update(
    id: string,
    patch: InsurerCompanyFields &
      InsurerRelationshipFields & {
        legalName?: string;
        legalNameAr?: string;
      },
    actorUserId: string,
  ): Promise<InsurerRecord> {
    return this.prisma.client.insurer.update({
      where: { id },
      // MODULE 5 PART 1 (migration 4) — THE ONE WRITER OF THE UPDATE TRAIL. Stamped here and not
      // by `@updatedAt`, which would also fire on deactivate/reactivate: those are status acts
      // with their own audit rows, not edits of the record's fields.
      data: { ...patch, updatedAt: new Date(), updatedByUserId: actorUserId },
      select: INSURER_RECORD_SELECT,
    });
  }

  /**
   * The trail for an edit that changed ONLY the offered lines — which live in their own table,
   * so `update` above never ran. Without this, «changed which lines the company offers» would be
   * an edit the record's own trail did not know about.
   */
  stampUpdated(id: string, actorUserId: string): Promise<InsurerRecord> {
    return this.prisma.client.insurer.update({
      where: { id },
      data: { updatedAt: new Date(), updatedByUserId: actorUserId },
      select: INSURER_RECORD_SELECT,
    });
  }

  /**
   * Both name sources, because a company registered locally by this office and one
   * it linked from the catalogue are the same company to whoever is searching.
   * `mode: 'insensitive'` is applied to the Latin columns only — it is a no-op on
   * Arabic, which has no case.
   */
  private whereFor(filter: InsurerListFilter): Prisma.InsurerWhereInput {
    const search = filter.search?.trim();
    return {
      ...(filter.isActive === undefined ? {} : { isActive: filter.isActive }),
      ...(search
        ? {
            OR: [
              { legalName: { contains: search, mode: 'insensitive' } },
              { legalNameAr: { contains: search } },
              {
                insurerMaster: {
                  legalName: { contains: search, mode: 'insensitive' },
                },
              },
              { insurerMaster: { legalNameAr: { contains: search } } },
            ],
          }
        : {}),
    };
  }
}
