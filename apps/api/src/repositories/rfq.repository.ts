import { type WorkScope, ownedBy } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import type {
  CommunicationDirection,
  CommunicationLog,
  InteractionChannel,
  OfficeInsurerFormField,
  Prisma,
  RFQ,
  RFQInsurer,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { stoppedByCode } from './reference-row.repository';
import { INSURER_IDENTITY_SELECT, insurerIdentity } from './insurer-identity';
import {
  INSURANCE_LINE_NAME_INCLUDE,
  type InsuranceLineNameSources,
} from './insurance-line-names';

export interface CreateRfqInput {
  /**
   * 🔴 OWNER DECISION 124 — the branch this record was issued from, stamped at creation.
   *
   * ⚠️ REQUIRED-BUT-NULLABLE rather than optional, and that is the load-bearing choice in this
   * type. `branchId?: string | null` would let a caller FORGET it, and a forgotten stamp is
   * indistinguishable on the row from an actor who genuinely has no branch — so the one record
   * nobody stamped would read as the ordinary case. Stated explicitly, every create path has to say
   * what it knows.
   *
   * ⛔ And the value is `BranchStampService.forActor`'s, never a literal: a default is «فرعٌ
   * افتراضيٌّ من عندِ النظام», which she forbids by name.
   */
  branchId: string | null;
  opportunityId: string;
  insuranceLine: string;
  /**
   * The managed line FK, INHERITED from the programme line this RFQ was taken to market from —
   * never resolved independently.
   *
   * That inheritance is the whole point of the four models carrying this column: "a programme
   * line becomes an RFQ" has to mean the SAME line, and copying the parent's id makes them the
   * same by construction rather than by two lookups agreeing. Resolving it here from the
   * `insuranceLine` string would reintroduce exactly the free-text match being removed.
   *
   * Nullable for the two cases that genuinely have no parent identity: an Opportunity with no
   * programme (modelled but not reachable today), and a programme line that itself carries no
   * managed line (an unmapped coverage string).
   */
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
  /** REQUIRED since module 5: the schema default of nine is gone (owner decision 211 answer 5),
   * so every writer names the figure — `RfqService.followUpThresholdFor` resolves it. */
  followUpThresholdDays: number;
  issuedByUserId: string;
  /** 🔴 OWNER DECISION 128 — the term the office was past the expiry of when this request was
   *  sent, or null (the ordinary case). Stamped at creation; no update path exists for it. */
  issuedUnderStudyLicenseId: string | null;
}

/** An insurer submission row with the insurer's identity attached — the
 * shape every RFQ read returns. */
export type RfqInsurerWithInsurer = Prisma.RFQInsurerGetPayload<{
  include: {
    insurer: { select: typeof INSURER_IDENTITY_SELECT };
  };
}>;

/** An RFQ with its insurer shortlist (each row carrying the insurer's
 * identity), newest submission first. */
export type RfqWithSubmissions = Prisma.RFQGetPayload<{
  include: {
    insurerSubmissions: true;
    /*
     * 🔴 OWNER DECISION 124 / 173 ROW 23 — the branch's NAME, so «فرع المكتب عند الإصدار: {الاسم}»
     * has a name to print. ⛔ Identity only: a whole `Branch` row would put `organizationId` and
     * `deactivatedAt` on the wire for a label, which is the raw-join-as-payload shape
     * `rfqForWire`'s own comment records paying for once.
     */
    branch: { select: { name: true; nameAr: true } };
  };
}> & { insurerSubmissions: RfqInsurerWithInsurer[] } & InsuranceLineNameSources;

/**
 * A LIST ROW: an RFQ, its shortlist, and the customer its Opportunity belongs to.
 *
 * 🔴 OWNER DECISION 150 RULING 1 — the book-wide list has to name the customer, because a reader
 * who arrived from the sidebar has no customer in hand; that is the whole reason the screen was
 * empty. The customer is reached through `Opportunity`, which is the join
 * `findRfqsByCustomerId` has always filtered on.
 *
 * ⛔ A SEPARATE TYPE FROM `RfqWithSubmissions`, deliberately. That one is consumed INTERNALLY by
 * the comparison and quotation services; widening it would change what those callers see in
 * order to serve a screen. ⚠️ And it is written out concretely rather than as a generic `Omit`
 * over a payload — the recorded exit-134 `tsc` heap death from distributing a conditional across
 * Prisma's payload types.
 */
export type RfqListRow = RfqWithSubmissions & {
  opportunity: { customer: { id: string; legalName: string } };
};

const RFQ_LIST_CUSTOMER_INCLUDE = {
  opportunity: {
    select: { customer: { select: { id: true, legalName: true } } },
  },
} as const;

/**
 * 🔴 OWNER DECISION 150 RULING 1 — THE BOOK-WIDE LIST'S FILTER. The same shape as
 * `ListPoliciesFilter`: `<family>.all-owners.read` reaches the whole book, everybody else is
 * pinned to Customers they own, ⛔ expressed IN the query so the page size can never decide what
 * the caller cannot see.
 */
export interface ListRfqsFilter {
  /** `null` = this caller reaches the whole book. Otherwise, only RFQs whose Opportunity's
   *  Customer is owned by this user id. */
  ownerUserId: WorkScope | null;
  /** Matched against the customer's legal name and the insurance line as stored — the two things
   *  a person looking for a quote request has to hand. */
  search?: string;
}

function buildRfqListWhere(filter: ListRfqsFilter): Prisma.RFQWhereInput {
  const where: Prisma.RFQWhereInput = {};
  if (filter.ownerUserId !== null) {
    where.opportunity = { customer: ownedBy(filter.ownerUserId) };
  }
  if (filter.search) {
    const contains = { contains: filter.search, mode: 'insensitive' } as const;
    where.OR = [
      { insuranceLine: contains },
      { opportunity: { customer: { legalName: contains } } },
    ];
  }
  return where;
}

/** One submission plus the parent RFQ and its Opportunity — visibility for a
 * per-insurer status change is resolved against `rfq.opportunity.customerId`. */
export type RfqInsurerWithParents = Prisma.RFQInsurerGetPayload<{
  include: {
    insurer: { select: typeof INSURER_IDENTITY_SELECT };
    rfq: {
      include: { opportunity: true } & typeof INSURANCE_LINE_NAME_INCLUDE;
    };
  };
}>;

/** An open submission plus just its parent RFQ — the follow-up sweep needs
 * `rfq.followUpThresholdDays` and `rfq.id` only. */
export type RfqInsurerForFollowUp = Prisma.RFQInsurerGetPayload<{
  include: { rfq: true };
}>;

export interface SelectableInsurer {
  id: string;
  name: string;
  nameAr: string | null;
  financialStrengthRating: string | null;
}

/** Input for one broker<->insurer correspondence row on an RFQ (backlog
 * Part C #12). `sentAt` is when the exchange happened (defaults to now());
 * `customerId` is backfilled by the service from the RFQ's Opportunity. */
export interface CreateRfqCommunicationInput {
  rfqId: string;
  rfqInsurerId?: string;
  customerId?: string;
  direction: CommunicationDirection;
  channel: InteractionChannel;
  subject?: string;
  body: string;
  loggedByUserId: string;
  sentAt?: Date;
}

/** A correspondence row with the pinned insurer's identity attached (via
 * `rfqInsurer`), for the RFQ detail screen. `rfqInsurer` is null for a row
 * addressed to / from the whole panel. */
export type RfqCommunicationRow = Prisma.CommunicationLogGetPayload<{
  include: {
    rfqInsurer: {
      include: { insurer: { select: typeof INSURER_IDENTITY_SELECT } };
    };
  };
}>;

/** The form a company's line of a request is filled on, whichever of the two it began with. */
export interface PinnedForm {
  id: string;
  version: number;
  sourceDocumentId: string | null;
  fields: Pick<
    OfficeInsurerFormField,
    | 'fieldKey'
    | 'labelAr'
    | 'labelEn'
    | 'dataType'
    | 'isRequired'
    | 'options'
    | 'displayOrder'
  >[];
}

/** What a company's line of a request begins with, read once when the company is put on it. */
export interface RfqLineTerms {
  followUpThresholdDays: number;
  formTemplateId: string | null;
  generalFormTemplateId: string | null;
}

/**
 * Process 11 — RFQ / Market Submission (backlog Part C #11, Domain B). Owns
 * `RFQ` + its `RFQInsurer` shortlist rows (an `RFQInsurer` only ever exists
 * inside one RFQ and is read/written through here), plus the read-only
 * `Insurer` master-data lookup the shortlist picker needs (no Insurer
 * module exists — narrative Process 31, not built).
 *
 * `RFQInsurer.status` is NEVER written here — it moves only through
 * WorkflowTransitionService (A.6). This repository writes the non-status
 * columns (`respondedAt`, `followUpAlertSentAt`) that a transition / the
 * sweep set alongside.
 */
@Injectable()
export class RfqRepository {
  constructor(private readonly prisma: PrismaService) {}

  stoppedDeclineReason(code: string | undefined) {
    return stoppedByCode(this.prisma.client, 'DeclineReason', [code]);
  }

  createRfq(input: CreateRfqInput): Promise<RFQ> {
    return this.prisma.client.rFQ.create({ data: input });
  }

  findRfqById(id: string): Promise<RfqWithSubmissions | null> {
    return this.prisma.client.rFQ.findUnique({
      where: { id },
      include: {
        ...INSURANCE_LINE_NAME_INCLUDE,
        /*
         * 🔴 OWNER DECISION 124 / 173 ROW 23 — the branch's name, in the same read as the record.
         *
         * ⚠️ WIDENING `RfqWithSubmissions` WITHOUT THIS WAS A TYPE ERROR, by design: that payload
         * type is declared from an include, so the type cannot claim a relation the query does not
         * fetch. ⛔ The reverse order — widen the query, forget the type — is the one that compiles
         * and silently drops the field, which `provider-office-state.repository.ts`'s header
         * records costing a CI round when four columns reached a constant and not a SELECT.
         */
        branch: { select: { name: true, nameAr: true } },
        insurerSubmissions: {
          include: { insurer: { select: INSURER_IDENTITY_SELECT } },
          orderBy: { sentAt: 'asc' },
        },
      },
    });
  }

  findRfqsByOpportunityId(opportunityId: string): Promise<RfqListRow[]> {
    return this.prisma.client.rFQ.findMany({
      where: { opportunityId },
      include: {
        ...INSURANCE_LINE_NAME_INCLUDE,
        ...RFQ_LIST_CUSTOMER_INCLUDE,
        // 🔴 Owner decision 124 / 173 row 23 — the branch's name travels with every read that
        // returns an `RfqWithSubmissions`, because the payload TYPE is declared from the include.
        branch: { select: { name: true, nameAr: true } },
        insurerSubmissions: {
          include: { insurer: { select: INSURER_IDENTITY_SELECT } },
          orderBy: { sentAt: 'asc' },
        },
      },
      orderBy: { issuedAt: 'desc' },
    });
  }

  findRfqsByCustomerId(customerId: string): Promise<RfqListRow[]> {
    return this.prisma.client.rFQ.findMany({
      where: { opportunity: { customerId } },
      include: {
        ...INSURANCE_LINE_NAME_INCLUDE,
        ...RFQ_LIST_CUSTOMER_INCLUDE,
        // 🔴 Owner decision 124 / 173 row 23 — the branch's name travels with every read that
        // returns an `RfqWithSubmissions`, because the payload TYPE is declared from the include.
        branch: { select: { name: true, nameAr: true } },
        insurerSubmissions: {
          include: { insurer: { select: INSURER_IDENTITY_SELECT } },
          orderBy: { sentAt: 'asc' },
        },
      },
      orderBy: { issuedAt: 'desc' },
    });
  }

  /** The book-wide list. Every filter is part of the query, so the window bounds the MATCHING
   *  rows rather than the rows scanned. */
  findManyForActor(
    filter: ListRfqsFilter,
    window: { take: number; skip: number },
  ): Promise<RfqListRow[]> {
    return this.prisma.client.rFQ.findMany({
      where: buildRfqListWhere(filter),
      include: {
        ...INSURANCE_LINE_NAME_INCLUDE,
        ...RFQ_LIST_CUSTOMER_INCLUDE,
        // 🔴 Owner decision 124 / 173 row 23 — the branch's name travels with every read that
        // returns an `RfqWithSubmissions`, because the payload TYPE is declared from the include.
        branch: { select: { name: true, nameAr: true } },
        insurerSubmissions: {
          include: { insurer: { select: INSURER_IDENTITY_SELECT } },
          orderBy: { sentAt: 'asc' },
        },
      },
      orderBy: { issuedAt: 'desc' },
      take: window.take,
      skip: window.skip,
    });
  }

  countForActor(filter: ListRfqsFilter): Promise<number> {
    return this.prisma.client.rFQ.count({ where: buildRfqListWhere(filter) });
  }

  /** The pre-check behind the `@@unique([opportunityId, insuranceLine])`
   * ("one RFQ per line per Opportunity") — the index is the real
   * enforcement (ibms-brain/meta/lex/race-safe-invariants.md); this read
   * only keeps the 409 message descriptive. */
  findRfqByOpportunityAndLine(
    opportunityId: string,
    insuranceLine: string,
  ): Promise<RFQ | null> {
    return this.prisma.client.rFQ.findUnique({
      where: { opportunityId_insuranceLine: { opportunityId, insuranceLine } },
    });
  }

  /** Inserts one SENT shortlist row. Throws Prisma `P2002` on
   * `@@unique([rfqId, insurerId])` when the insurer is already shortlisted —
   * the caller treats that as "already on the list, skip". Per-row (not
   * `createMany`) so the caller can attribute an audit entry to exactly the
   * insurers it actually added. */
  createInsurerSubmission(
    rfqId: string,
    insurerId: string,
    terms: RfqLineTerms,
  ): Promise<RFQInsurer> {
    return this.prisma.client.rFQInsurer.create({
      data: {
        rfqId,
        insurerId,
        followUpThresholdDays: terms.followUpThresholdDays,
        formTemplateId: terms.formTemplateId,
        generalFormTemplateId: terms.generalFormTemplateId,
      },
    });
  }

  /**
   * 🔴 MODULE 6 ITEM 4 (owner decisions 211 and 217) — what each company's agreement in force
   * says about a request for quotes: its OWN response time, and whether the office suspended it.
   * ⛔ Two facts and no others: nothing about remittance or commission is read here.
   */
  /** Which of these companies receive a request inside the system (module 19). */
  async insurersOnPortal(insurerIds: readonly string[]): Promise<Set<string>> {
    const rows = await this.prisma.client.insurer.findMany({
      where: { id: { in: [...insurerIds] }, insuranceCompanyId: { not: null } },
      select: { id: true },
    });
    return new Set(rows.map((row) => row.id));
  }

  /** The addresses a company's record holds, and this office's own name. */
  async mailParties(insurerId: string, organizationId: string) {
    const [insurer, office] = await Promise.all([
      this.prisma.client.insurer.findUnique({
        where: { id: insurerId },
        select: {
          companyEmail: true,
          rfqContactName: true,
          rfqContactEmail: true,
          claimsContactName: true,
          claimsContactEmail: true,
          brokerRelationsEmail: true,
        },
      }),
      this.prisma.client.organization.findUniqueOrThrow({
        where: { id: organizationId },
        select: { legalName: true, legalNameAr: true },
      }),
    ]);
    return { insurer, officeName: office.legalNameAr || office.legalName };
  }

  async agreementTermsFor(insurerIds: readonly string[]): Promise<
    Map<
      string,
      {
        quoteResponseDays: number | null;
        suspended: boolean;
        suspensionNote: string | null;
      }
    >
  > {
    const rows = await this.prisma.client.insurerAgreement.findMany({
      where: { insurerId: { in: [...insurerIds] }, effectiveTo: null },
      select: {
        insurerId: true,
        quoteResponseDays: true,
        suspended: true,
        suspensionNote: true,
      },
    });
    return new Map(rows.map((row) => [row.insurerId, row]));
  }

  /**
   * 🔴 OWNER DECISION 204 RULING 2 — the office's form for each company and THIS line, newest
   * version. Read once, when the company is put on the request, and pinned on the line.
   */
  async currentFormTemplateIds(
    insurerIds: readonly string[],
    line: {
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    },
  ): Promise<Map<string, string>> {
    if (line.insuranceLineId === null && line.officeInsuranceLineId === null) {
      return new Map();
    }
    const rows = await this.prisma.client.officeInsurerFormTemplate.findMany({
      where: {
        insurerId: { in: [...insurerIds] },
        ...(line.insuranceLineId !== null
          ? { insuranceLineId: line.insuranceLineId }
          : { officeInsuranceLineId: line.officeInsuranceLineId }),
      },
      orderBy: { version: 'desc' },
      select: { id: true, insurerId: true },
    });
    const out = new Map<string, string>();
    for (const row of rows)
      if (!out.has(row.insurerId)) out.set(row.insurerId, row.id);
    return out;
  }

  /**
   * 🔴 OWNER DECISION 218 RULING 3 — the consent a send relies on: THIS customer and THIS
   * insurer, granted and not withdrawn. ⛔ A sharing consent that names no company, or another
   * company, is not returned: agreement for one company never covers another.
   */
  async activeDisclosureConsents(
    customerId: string,
    insurerIds: readonly string[],
  ): Promise<
    Map<
      string,
      {
        id: string;
        channel: string | null;
        consentTextVersion: string;
        grantedAt: Date | null;
      }
    >
  > {
    const rows = await this.prisma.client.consentRecord.findMany({
      where: {
        customerId,
        purpose: 'SHARING_WITH_INSURER',
        insurerId: { in: [...insurerIds] },
        granted: true,
        withdrawnAt: null,
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        insurerId: true,
        channel: true,
        consentTextVersion: true,
        grantedAt: true,
      },
    });
    const out = new Map<
      string,
      {
        id: string;
        channel: string | null;
        consentTextVersion: string;
        grantedAt: Date | null;
      }
    >();
    for (const row of rows) {
      if (row.insurerId !== null && !out.has(row.insurerId)) {
        out.set(row.insurerId, row);
      }
    }
    return out;
  }

  /**
   * The general form the provider keeps for each company and THIS line, newest version in use: what
   * a request begins with where the office has no form of its own (owner decision 204 ruling 2).
   */
  async currentGeneralFormIds(
    insurerIds: readonly string[],
    insuranceLineId: string | null,
  ): Promise<Map<string, string>> {
    if (insuranceLineId === null) return new Map();
    const insurers = await this.prisma.client.insurer.findMany({
      where: { id: { in: [...insurerIds] }, insurerMasterId: { not: null } },
      select: { id: true, insurerMasterId: true },
    });
    const forms = await this.prisma.client.insurerFormTemplate.findMany({
      where: {
        insurerMasterId: {
          in: insurers.flatMap((i) => i.insurerMasterId ?? []),
        },
        insuranceLineId,
        retiredAt: null,
      },
      orderBy: { version: 'desc' },
      select: { id: true, insurerMasterId: true },
    });
    const out = new Map<string, string>();
    for (const insurer of insurers) {
      const form = forms.find(
        (row) => row.insurerMasterId === insurer.insurerMasterId,
      );
      if (form !== undefined) out.set(insurer.id, form.id);
    }
    return out;
  }

  /** The form version a company line is pinned on, with its fields in order. */
  async findPinnedFormTemplate(line: {
    formTemplateId: string | null;
    generalFormTemplateId: string | null;
  }): Promise<PinnedForm | null> {
    if (line.formTemplateId !== null) {
      return this.prisma.client.officeInsurerFormTemplate.findUnique({
        where: { id: line.formTemplateId },
        select: {
          id: true,
          version: true,
          sourceDocumentId: true,
          fields: { orderBy: { displayOrder: 'asc' } },
        },
      });
    }
    if (line.generalFormTemplateId === null) return null;
    const general = await this.prisma.client.insurerFormTemplate.findUnique({
      where: { id: line.generalFormTemplateId },
      select: {
        id: true,
        version: true,
        fields: { orderBy: { displayOrder: 'asc' } },
      },
    });
    // A general form is kept as its boxes: it has no Word file to fill.
    return general === null ? null : { ...general, sourceDocumentId: null };
  }

  /**
   * The answers of one company line. STATUS-CONDITIONAL: only while the line is still
   * READY_TO_SEND, so a save racing a send loses explicitly (count 0) rather than changing what
   * a company has already been handed.
   */
  async saveFormAnswers(
    submissionId: string,
    answers: Record<string, string>,
    userId: string,
  ): Promise<number> {
    const result = await this.prisma.client.rFQInsurer.updateMany({
      where: { id: submissionId, status: 'READY_TO_SEND' },
      data: {
        formAnswers: answers,
        formFilledByUserId: userId,
        formFilledAt: new Date(),
      },
    });
    return result.count;
  }

  /** MODULE 6 ITEM 3 — the register an inspection reads: every send, newest first. */
  listDataTransfers(filter: { insurerId?: string; customerId?: string }) {
    return this.prisma.client.dataTransferRecord.findMany({
      where: {
        ...(filter.insurerId ? { insurerId: filter.insurerId } : {}),
        ...(filter.customerId ? { customerId: filter.customerId } : {}),
      },
      orderBy: { sentAt: 'desc' },
      take: 500,
      include: {
        insurer: { select: INSURER_IDENTITY_SELECT },
        customer: { select: { id: true, legalName: true } },
        consentRecord: {
          select: {
            id: true,
            channel: true,
            consentTextVersion: true,
            grantedAt: true,
          },
        },
        rfqInsurer: {
          select: { rfq: { select: { id: true, requestNumber: true } } },
        },
      },
    });
  }

  findInsurerSubmissionById(id: string): Promise<RfqInsurerWithParents | null> {
    return this.prisma.client.rFQInsurer.findUnique({
      where: { id },
      include: {
        insurer: { select: INSURER_IDENTITY_SELECT },
        // The line's two catalogue rows: the company's form is Arabic paper, and the stored
        // `insuranceLine` string is the English name.
        rfq: { include: { opportunity: true, ...INSURANCE_LINE_NAME_INCLUDE } },
      },
    });
  }

  /** The insurer ids already on an RFQ's shortlist, out of a candidate set —
   * lets `addInsurers` keep its audit row honest without trusting the
   * subsequent per-row insert to tell it what was new. */
  async findExistingShortlistInsurerIds(
    rfqId: string,
    insurerIds: readonly string[],
  ): Promise<string[]> {
    const rows = await this.prisma.client.rFQInsurer.findMany({
      where: { rfqId, insurerId: { in: [...insurerIds] } },
      select: { insurerId: true },
    });
    return rows.map((r) => r.insurerId);
  }

  /** Race-safe stamp of the follow-up alert timestamp: conditional on the
   * timestamp still being null, so a concurrent sweep / a re-run cannot
   * double-alert (ibms-brain/meta/lex/race-safe-invariants.md — the sweep's
   * "skip rows already alerted" is re-asserted at the write, not trusted
   * from the earlier read). Returns the affected-row count. */
  async stampFollowUpAlert(id: string, at: Date): Promise<number> {
    const { count } = await this.prisma.client.rFQInsurer.updateMany({
      where: { id, followUpAlertSentAt: null },
      data: { followUpAlertSentAt: at },
    });
    return count;
  }

  /** Every submission still awaiting a response (SENT / VIEWED) — the
   * candidate set the nightly sweep (backlog Part C #12) filters by the
   * business-day threshold (rfq.config.ts `isFollowUpDue`). QUOTED / DECLINED
   * / NO_RESPONSE are excluded (done). NOT filtered on `followUpAlertSentAt`
   * any more: the sweep now also auto-advances a past-threshold row to
   * NO_RESPONSE, and a row alerted under #11's alert-only behaviour must
   * still become eligible for that move; `stampFollowUpAlert` stays
   * conditional on the timestamp so it is not re-alerted, and once
   * NO_RESPONSE the status filter drops it. Unpaginated, like the
   * cross-sell / up-sell sweeps — fine at Domain B's current
   * (pre-Policy-module) volume; revisit with a cursor when real RFQ traffic
   * exists. */
  findOpenSubmissionsForFollowUp(): Promise<RfqInsurerForFollowUp[]> {
    return this.prisma.client.rFQInsurer.findMany({
      where: {
        status: { in: ['SENT', 'VIEWED'] },
      },
      include: { rfq: true },
    });
  }

  /** The `(rfqId, insurerId)` pairs, among the given RFQs, that already have
   * a current `Quotation` (backlog Part C #13). The follow-up sweep drops
   * these from its candidate set — an insurer that quoted is not "silent"
   * even if its best-effort `RFQInsurer -> QUOTED` move failed on capture
   * (ibms-brain/meta/context/policy-lifecycle.md § RFQ follow-up:
   * `RFQInsurer.status` is not the authoritative "has this insurer quoted?"
   * signal — the `Quotation` table is). Reads `Quotation` the same way this
   * repository already reads `Insurer` / `CommunicationLog` — cross-entity,
   * there is no Quotation repository dependency to inject. */
  findCurrentQuotationKeys(
    rfqIds: readonly string[],
  ): Promise<{ rfqId: string; insurerId: string }[]> {
    if (rfqIds.length === 0) return Promise.resolve([]);
    return this.prisma.client.quotation.findMany({
      where: { rfqId: { in: [...rfqIds] }, isCurrentVersion: true },
      select: { rfqId: true, insurerId: true },
    });
  }

  /** The insurer master data the shortlist picker offers (backlog Part C
   * #11 — "select an insurer shortlist"). Read-only — there is no Insurer
   * module yet (narrative Process 31). */
  async findSelectableInsurers(): Promise<SelectableInsurer[]> {
    const rows = await this.prisma.client.insurer.findMany({
      // ACTIVE only. `Insurer.isActive` existed since the model was created and
      // was read by NOTHING — this query returned every insurer the office had
      // ever dealt with, so a company it had deliberately stopped dealing with was
      // still offered on the new-RFQ screen. Insurer management adds a deactivate
      // button, and a button that changes nothing is worse than no button.
      // And a company the platform has suspended is not chosen for new work (decision 168/3).
      where: {
        isActive: true,
        OR: [
          { insuranceCompanyId: null },
          { insuranceCompany: { status: 'ACTIVE' } },
        ],
      },
      select: INSURER_IDENTITY_SELECT,
    });
    const insurers = rows.map(insurerIdentity);
    // Sorted in JS, not via Prisma `orderBy` (plain Postgres default
    // collation) — the insurer's legal name is genuinely bilingual (Part F
    // item #4), and a fixed 'ar' locale is the only way to get Arabic-aware
    // ordering without a DB-level ICU collation migration. Now that the name
    // lives on the GLOBAL `InsurerMaster`, ordering by it in SQL would mean
    // ordering by a joined column, which is a second reason to keep it here.
    // A small, unpaginated lookup list, so an in-memory sort is negligible.
    return insurers.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }

  /**
   * Which of `insurerIds` the office can actually shortlist, split by WHY not.
   *
   * This was `countInsurersByIds`, and the createRfq / addInsurers guard reported
   * "one or more shortlisted insurers do not exist" for anything it could not
   * count. That message is wrong for a DEACTIVATED insurer, and the difference
   * matters to whoever hits it: an unknown id is a client bug, a deactivated
   * insurer is a decision the office made and can undo. Splitting them here rather
   * than in the caller avoids a second query to tell them apart.
   */
  async classifyInsurersByIds(insurerIds: readonly string[]): Promise<{
    activeIds: string[];
    inactiveIds: string[];
    unknownIds: string[];
    /** Registered companies the platform has suspended: nothing new goes to them (168/3). */
    suspendedIds: string[];
  }> {
    const rows = await this.prisma.client.insurer.findMany({
      where: { id: { in: [...insurerIds] } },
      select: {
        id: true,
        isActive: true,
        insuranceCompany: { select: { status: true } },
      },
    });
    const byId = new Map(rows.map((r) => [r.id, r.isActive]));
    const suspendedIds = rows
      .filter(
        (r) =>
          r.insuranceCompany !== null && r.insuranceCompany.status !== 'ACTIVE',
      )
      .map((r) => r.id);
    const activeIds: string[] = [];
    const inactiveIds: string[] = [];
    const unknownIds: string[] = [];
    for (const id of insurerIds) {
      const isActive = byId.get(id);
      if (isActive === undefined) unknownIds.push(id);
      else if (isActive) activeIds.push(id);
      else inactiveIds.push(id);
    }
    return { activeIds, inactiveIds, unknownIds, suspendedIds };
  }

  // --------------------------------------------------------------------
  // Process 12 — broker<->insurer correspondence on an RFQ (backlog Part C
  // #12). Rows live on the shared `CommunicationLog` table (also Process 44 —
  // outbound customer comms); a placement row is the subset with `rfqId` set.
  // `CommunicationLog` has no workflow status, so nothing here is a
  // WorkflowTransitionService concern.
  // --------------------------------------------------------------------

  createCommunication(
    input: CreateRfqCommunicationInput,
  ): Promise<CommunicationLog> {
    return this.prisma.client.communicationLog.create({
      data: {
        rfqId: input.rfqId,
        rfqInsurerId: input.rfqInsurerId,
        customerId: input.customerId,
        direction: input.direction,
        channel: input.channel,
        subject: input.subject,
        body: input.body,
        loggedByUserId: input.loggedByUserId,
        sentAt: input.sentAt,
      },
    });
  }

  /** One RFQ's correspondence, newest first. `sentAt` (when it happened) is
   * the primary sort; `createdAt` (when it was recorded) breaks ties for two
   * rows backdated to the same instant. */
  findCommunicationsByRfqId(rfqId: string): Promise<RfqCommunicationRow[]> {
    return this.prisma.client.communicationLog.findMany({
      where: { rfqId },
      include: {
        rfqInsurer: {
          include: { insurer: { select: INSURER_IDENTITY_SELECT } },
        },
      },
      orderBy: [{ sentAt: 'desc' }, { createdAt: 'desc' }],
    });
  }
}
