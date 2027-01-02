import { buildPolicyListWhere } from './policy.repository';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  ClaimNoticeChannel,
  PolicyEndNotice,
  PolicyEndNoticeKind,
  RenewalCase,
  RenewalInsurerNotice,
  RenewalLostReason,
  RenewalOutcome,
  RenewalRequestAnswer,
  RenewalStatementKind,
  RenewalStatus,
  RenewalWindowLine,
} from '@ibms/db';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import { filePaper } from '../modules/paper/file-paper';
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
      customer: {
        select: {
          legalName: true,
          customerNumber: true,
          customerType: true,
          ownerUserId: true,
          blockedOn: true,
          identityErasedAt: true,
        },
      },
      /*
       * 🔴 WALK FINDING ن6 — THE ARABIC LINE NAME, WHICH WAS ALREADY STORED.
       *
       * `/renewal-cases` printed `Policy.insuranceLine`, the stored ENGLISH string, and the
       * screen's own comment recorded why: the route sent no `insuranceLineAr`. All
       * 32 `InsuranceLine` rows on a seeded database carry `nameAr`, so the name existed and was
       * dropped at this join — the same shape as `namesForInsurerIds` returning half a pair.
       *
       * ⚠️ THE SHARED INCLUDE, never a third resolution path: `insuranceLineNameAr` prefers the
       * office's own row over the managed catalogue, and a blank `nameAr` counts as ABSENT.
       */
      ...INSURANCE_LINE_NAME_INCLUDE,
      // Module 18 — what the renewal is measured against. The platform line's CODE too: art.
      // 29/ج is not derived for compulsory insurance, and that is known by code, never by name.
      insuranceLine_managed: {
        select: { nameEn: true, nameAr: true, code: true },
      },
      insurer: { select: INSURER_IDENTITY_SELECT },
      contractContent: { select: { concludedOn: true } },
      schedules: { orderBy: { effectiveFrom: 'desc' } },
      endNotices: { orderBy: { recordedAt: 'desc' } },
    },
  },
  lossRatio: true,
  insurerNotices: { orderBy: { recordedAt: 'desc' } },
  // Newest first; one with no known day is older than this table, so it is the last.
  statements: { orderBy: { at: { sort: 'desc', nulls: 'last' } } },
  opportunity: {
    select: {
      id: true,
      status: true,
      policy: {
        select: {
          id: true,
          policyNumber: true,
          insurerId: true,
          status: true,
          discardedAt: true,
        },
      },
      rfqs: {
        select: {
          id: true,
          _count: { select: { insurerSubmissions: true } },
        },
      },
    },
  },
  renewedPolicy: {
    select: {
      id: true,
      policyNumber: true,
      insurer: { select: INSURER_IDENTITY_SELECT },
    },
  },
} as const;

export type RenewalCaseWithContext = Prisma.RenewalCaseGetPayload<{
  include: typeof RENEWAL_CASE_INCLUDE;
}>;

/** A policy inside the renewal lead-time window with no case open yet. */
export interface RenewalCandidateRow {
  id: string;
  customerId: string;
  expiryDate: Date | null;
  insuranceLineId: string | null;
  customer: { ownerUserId: string };
}

/** The office's window: one figure for every line, and its own figure for the lines it named. */
export interface RenewalWindow {
  /** The last end date the office-wide window reaches from today. */
  officeWideEnd: Date;
  /** Per line: the last end date ITS window reaches from today. */
  perLine: readonly { insuranceLineId: string; windowEnd: Date }[];
}

export interface RenewalWorkFilter {
  open?: boolean;
  status?: RenewalStatus;
  outcome?: RenewalOutcome;
  /** Ended, and how was never recorded (before module 18). */
  endedWithNoOutcome?: boolean;
  customerId?: string;
  policyId?: string;
  insurerId?: string;
  insuranceLineId?: string;
  officeInsuranceLineId?: string;
  responsibleUserId?: string;
  /** Ended inside this span (the rate's own period). */
  endedFrom?: Date;
  endedTo?: Date;
}

const ENDED_STATUSES: RenewalStatus[] = ['RENEWED', 'LAPSED', 'CANCELLED'];

/** «Ended inside the span»: by the day its outcome was written, else by the policy's own end. */
const endedInside = (from: Date, to: Date): Prisma.RenewalCaseWhereInput => ({
  status: { in: ENDED_STATUSES },
  OR: [
    { outcomeAt: { gte: from, lt: to } },
    { outcomeAt: null, policy: { is: { expiryDate: { gte: from, lt: to } } } },
  ],
});

const workWhere = (
  filter: RenewalWorkFilter,
  openStatuses: readonly RenewalStatus[],
): Prisma.RenewalCaseWhereInput => ({
  policyId: filter.policyId,
  status:
    filter.status ??
    (filter.open === undefined
      ? undefined
      : filter.open
        ? { in: [...openStatuses] }
        : { notIn: [...openStatuses] }),
  outcome: filter.endedWithNoOutcome ? null : filter.outcome,
  responsibleUserId: filter.responsibleUserId,
  policy: {
    is: {
      customerId: filter.customerId,
      insurerId: filter.insurerId,
      insuranceLineId: filter.insuranceLineId,
      officeInsuranceLineId: filter.officeInsuranceLineId,
    },
  },
  ...(filter.endedFrom && filter.endedTo
    ? { AND: [endedInside(filter.endedFrom, filter.endedTo)] }
    : filter.endedWithNoOutcome
      ? { AND: [{ status: { in: ENDED_STATUSES } }] }
      : {}),
});

/** Part 3.9 — a global sweep is capped like every other unbounded scan in
 * this codebase (`FOLLOWUP_SWEEP_LIMIT`, `ANALYTICS_POLICY_LIMIT`, ...). */
export const RENEWAL_SWEEP_LIMIT = 1000;

const HELD_POLICY_INCLUDE = {
  customer: { select: { legalName: true, customerNumber: true } },
  insurer: { select: INSURER_IDENTITY_SELECT },
  insuranceLine: { select: { nameEn: true, nameAr: true } },
  officeInsuranceLine: { select: { nameEn: true, nameAr: true } },
  renewalOpportunity: { select: { id: true, status: true } },
} as const;

export type HeldPolicyRow = Prisma.PolicyHeldThroughAnotherBrokerGetPayload<{
  include: typeof HELD_POLICY_INCLUDE;
}>;

export interface ChainLinkRow {
  policyId: string;
  insurerId: string;
  inceptionDay: Date | null;
  endDay: Date | null;
  viaRenewalOf: string | null;
  viaGroupMedicalExemption: boolean;
}

/**
 * Part 3.9 — Renewal Management. Owns `RenewalCase`, the parent the dormant
 * `LossRatio` row and `RetentionCaseService.runSweep` both key off.
 */
/** Item 6 — the facts of one renewal request, as the case holds them. */
export interface RenewalRequestFacts {
  renewalRequestedOn: Date | null;
  requestReachedInsurerOn: Date | null;
  insurerAnswer: RenewalRequestAnswer | null;
  insurerAnsweredOn: Date | null;
  agreedOtherwise: boolean;
}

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
  async findRenewalCandidates(
    window: RenewalWindow,
  ): Promise<RenewalCandidateRow[]> {
    const departed = await this.departedCustomerLines();
    /*
     * MODULE 18 ITEM 2 — a line the office named is judged by ITS window and by nothing else;
     * every other policy by the office-wide one. So a line given a SHORTER window than the
     * office's is not opened early by the office-wide figure.
     */
    const named = window.perLine.map((line) => line.insuranceLineId);
    const inWindow: Prisma.PolicyWhereInput[] = [
      {
        expiryDate: { lte: window.officeWideEnd },
        ...(named.length > 0
          ? {
              OR: [
                { insuranceLineId: null },
                { insuranceLineId: { notIn: named } },
              ],
            }
          : {}),
      },
      ...window.perLine.map((line) => ({
        insuranceLineId: line.insuranceLineId,
        expiryDate: { lte: line.windowEnd },
      })),
    ];
    return this.prisma.client.policy.findMany({
      where: {
        status: 'ACTIVE',
        discardedAt: null,
        expiryDate: { not: null },
        renewalCase: { is: null },
        // A blocked or erased customer never enters a renewal list, whoever runs the sweep.
        customer: { blockedOn: null, identityErasedAt: null },
        AND: [
          { OR: inWindow },
          // MODULE 13 item 5 — a customer who left on a line is not reminded to renew it. The
          // policy itself stays ACTIVE and served until it ends; only the reminder stops. In the
          // WHERE rather than filtered afterwards, so a departed policy never holds one of the
          // sweep's bounded places.
          ...(departed.length > 0 ? [{ NOT: { OR: departed } }] : []),
        ],
      },
      select: {
        id: true,
        customerId: true,
        expiryDate: true,
        insuranceLineId: true,
        customer: { select: { ownerUserId: true } },
      },
      orderBy: { expiryDate: 'asc' },
      take: RENEWAL_SWEEP_LIMIT,
    });
  }

  /**
   * MODULE 18 ITEM 10 — one page of the work list, NEAREST END FIRST. Pages are counted from zero.
   *
   * A blocked or erased customer is not here: `hideBlockedRecords` narrows every list of this
   * model at the point the query passes, and an erased file is blocked first.
   */
  async findWorkPage(
    filter: RenewalWorkFilter,
    openStatuses: readonly RenewalStatus[],
    page: number,
    pageSize: number,
  ): Promise<{ rows: RenewalCaseWithContext[]; total: number }> {
    const where = workWhere(filter, openStatuses);
    const [rows, total] = await Promise.all([
      this.prisma.client.renewalCase.findMany({
        where,
        include: RENEWAL_CASE_INCLUDE,
        orderBy: [{ policy: { expiryDate: 'asc' } }, { id: 'asc' }],
        skip: page * pageSize,
        take: pageSize,
      }),
      this.prisma.client.renewalCase.count({ where }),
    ]);
    return { rows, total };
  }

  countWork(
    filter: RenewalWorkFilter,
    openStatuses: readonly RenewalStatus[],
  ): Promise<number> {
    return this.prisma.client.renewalCase.count({
      where: workWhere(filter, openStatuses),
    });
  }

  /** Policies in force with no end date: they have no renewal clock at all. */
  countPoliciesWithoutEndDate(): Promise<number> {
    // The SAME question `/policies?gap=NO_EXPIRY` asks, so the figure and the list it opens agree.
    return this.prisma.client.policy.count({
      where: buildPolicyListWhere({ ownerUserId: null, gap: 'NO_EXPIRY' }),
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

  /**
   * MODULE 18 ITEM 1 — the case AND its renewal opportunity, in one transaction.
   *
   * This is the writer `Opportunity.isRenewal` never had: the flag is set here, by the fact that a
   * renewal case opened, and tied to the old policy through `renewalCaseId`. ⛔ Nothing else in
   * the product sets it by hand.
   *
   * The `@unique` on `policyId` is the race gate, as before: two sweeps opening the same policy
   * leave one case and one opportunity, because the second transaction fails whole.
   */
  create(input: {
    policyId: string;
    customerId: string;
    leadTimeDays: number;
    responsibleUserId: string | null;
    actorUserId: string;
  }): Promise<RenewalCase & { opportunityId: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      const created = await tx.renewalCase.create({
        data: {
          policyId: input.policyId,
          leadTimeDays: input.leadTimeDays,
          responsibleUserId: input.responsibleUserId,
        },
      });
      const opportunity = await tx.opportunity.create({
        data: {
          customerId: input.customerId,
          isRenewal: true,
          renewalCaseId: created.id,
          createdByUserId: input.actorUserId,
        },
        select: { id: true },
      });
      return { ...created, opportunityId: opportunity.id };
    });
  }

  /** Open cases that never got their renewal opportunity (opened before module 18). */
  findOpenWithoutOpportunity(openStatuses: readonly RenewalStatus[]): Promise<
    {
      id: string;
      policy: { customerId: string; customer: { ownerUserId: string } };
    }[]
  > {
    return this.prisma.client.renewalCase.findMany({
      where: { status: { in: [...openStatuses] }, opportunity: { is: null } },
      select: {
        id: true,
        policy: {
          select: {
            customerId: true,
            customer: { select: { ownerUserId: true } },
          },
        },
      },
      take: RENEWAL_SWEEP_LIMIT,
    });
  }

  attachOpportunity(input: {
    renewalCaseId: string;
    customerId: string;
    responsibleUserId: string | null;
    actorUserId: string;
  }): Promise<string> {
    return this.prisma.client.$transaction(async (tx) => {
      const opportunity = await tx.opportunity.create({
        data: {
          customerId: input.customerId,
          isRenewal: true,
          renewalCaseId: input.renewalCaseId,
          createdByUserId: input.actorUserId,
        },
        select: { id: true },
      });
      await tx.renewalCase.updateMany({
        where: { id: input.renewalCaseId, responsibleUserId: null },
        data: { responsibleUserId: input.responsibleUserId },
      });
      return opportunity.id;
    });
  }

  // ─── Item 2 — the office's own window per line ───────────────────────────────────────────

  findWindowLines(): Promise<
    (RenewalWindowLine & {
      insuranceLine: { nameAr: string; nameEn: string; code: string };
    })[]
  > {
    return this.prisma.client.renewalWindowLine.findMany({
      include: {
        insuranceLine: { select: { nameAr: true, nameEn: true, code: true } },
      },
      orderBy: { insuranceLine: { displayOrder: 'asc' } },
    });
  }

  findWindowLine(insuranceLineId: string): Promise<RenewalWindowLine | null> {
    return this.prisma.client.renewalWindowLine.findFirst({
      where: { insuranceLineId },
    });
  }

  /** The platform's lines, which is what an office's window may name. */
  findStandardLines(): Promise<
    { id: string; nameAr: string; nameEn: string; code: string }[]
  > {
    return this.prisma.client.insuranceLine.findMany({
      where: { isActive: true },
      select: { id: true, nameAr: true, nameEn: true, code: true },
      orderBy: { displayOrder: 'asc' },
    });
  }

  findStandardLine(
    id: string,
  ): Promise<{ id: string; nameAr: string; isActive: boolean } | null> {
    return this.prisma.client.insuranceLine.findUnique({
      where: { id },
      select: { id: true, nameAr: true, isActive: true },
    });
  }

  async setWindowLine(input: {
    insuranceLineId: string;
    daysBeforeEnd: number;
    setByUserId: string;
  }): Promise<RenewalWindowLine> {
    const write = (id: string) =>
      this.prisma.client.renewalWindowLine.update({
        where: { id },
        data: {
          daysBeforeEnd: input.daysBeforeEnd,
          setByUserId: input.setByUserId,
          setAt: new Date(),
        },
      });
    const existing = await this.findWindowLine(input.insuranceLineId);
    if (existing) return write(existing.id);
    try {
      return await this.prisma.client.renewalWindowLine.create({ data: input });
    } catch (err) {
      // Two first saves of one line at once: the index kept one row, and the later figure is
      // written over it — the last one to save is the one that holds, as on any other save.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        const now = await this.findWindowLine(input.insuranceLineId);
        if (now) return write(now.id);
      }
      throw err;
    }
  }

  async clearWindowLine(insuranceLineId: string): Promise<boolean> {
    const { count } = await this.prisma.client.renewalWindowLine.deleteMany({
      where: { insuranceLineId },
    });
    return count > 0;
  }

  // ─── Item 4 — the insurer's renewal notice ───────────────────────────────────────────────

  /**
   * The notice as it arrived, and its paper filed with it in the same transaction where one was
   * uploaded: the paper becomes a document of the policy, and nothing is left unfiled.
   */
  createInsurerNotice(
    data: Omit<Prisma.RenewalInsurerNoticeUncheckedCreateInput, 'documentId'>,
    paper: { paperId: string; customerId: string; policyId: string } | null,
  ): Promise<RenewalInsurerNotice> {
    return this.prisma.client.$transaction(async (tx) => {
      const document = paper
        ? await filePaper(tx, {
            paperId: paper.paperId,
            uploadedByUserId: data.recordedByUserId,
            category: 'CORRESPONDENCE',
            classification: 'CONFIDENTIAL',
            customerId: paper.customerId,
            policyId: paper.policyId,
          })
        : null;
      return tx.renewalInsurerNotice.create({
        data: { ...data, documentId: document?.id ?? null },
      });
    });
  }

  // ─── Item 5 — what the customer was told about the end of his policy ─────────────────────

  findPolicyForEndNotice(policyId: string): Promise<{
    id: string;
    customerId: string;
    expiryDate: Date | null;
    discardedAt: Date | null;
  } | null> {
    return this.prisma.client.policy.findUnique({
      where: { id: policyId },
      select: {
        id: true,
        customerId: true,
        expiryDate: true,
        discardedAt: true,
      },
    });
  }

  findEndNotices(policyId: string): Promise<PolicyEndNotice[]> {
    return this.prisma.client.policyEndNotice.findMany({
      where: { policyId },
      orderBy: { recordedAt: 'desc' },
    });
  }

  createEndNotice(data: {
    policyId: string;
    kind: PolicyEndNoticeKind;
    toldOn: Date;
    channel: ClaimNoticeChannel;
    recordedByUserId: string;
    messageText?: string;
  }): Promise<PolicyEndNotice> {
    return this.prisma.client.policyEndNotice.create({ data });
  }

  /** What the ready message names (owner decision 243/2). His address leaves here encrypted. */
  findPolicyForEndMessage(policyId: string) {
    return this.prisma.client.policy.findUniqueOrThrow({
      where: { id: policyId },
      select: {
        policyNumber: true,
        organizationId: true,
        ...INSURANCE_LINE_NAME_INCLUDE,
        insurer: { select: INSURER_IDENTITY_SELECT },
        customer: {
          select: { id: true, legalName: true, contactEmailEnc: true },
        },
      },
    });
  }

  async emailedEndNoticeOn(
    policyId: string,
    kind: PolicyEndNoticeKind,
    day: Date,
  ): Promise<boolean> {
    const count = await this.prisma.client.policyEndNotice.count({
      where: { policyId, kind, channel: 'EMAIL', toldOn: day },
    });
    return count > 0;
  }

  // ─── Item 6 — the renewal request of art. 29/ج ───────────────────────────────────────────

  /**
   * Written only over what was READ, and only while the renewal is open: two people recording at
   * once are told so, instead of one of them losing a day nobody notices. `false`: nothing written.
   */
  async updateRenewalRequest(
    id: string,
    read: RenewalRequestFacts,
    data: RenewalRequestFacts,
    openStatuses: readonly RenewalStatus[],
  ): Promise<boolean> {
    const written = await this.prisma.client.renewalCase.updateMany({
      where: { id, status: { in: [...openStatuses] }, ...read },
      data,
    });
    return written.count === 1;
  }

  // ─── Item 7 — the chain of consecutive years ─────────────────────────────────────────────

  /**
   * The policy being renewed and, behind it, each policy it was itself a renewal of — newest
   * first. A year is followed only through a RECORDED renewal (`RenewalCase.renewedPolicyId`).
   */
  async findChain(policyId: string, maxLinks: number): Promise<ChainLinkRow[]> {
    const links: ChainLinkRow[] = [];
    let next: string | null = policyId;
    while (next !== null && links.length < maxLinks) {
      const row: {
        id: string;
        insurerId: string;
        inceptionDate: Date | null;
        expiryDate: Date | null;
        cameFromRenewal: {
          policyId: string;
          opportunity: {
            rfqs: { rfqArticle15DExemption: { exemption: string } | null }[];
          } | null;
        } | null;
      } | null = await this.prisma.client.policy.findUnique({
        where: { id: next },
        select: {
          id: true,
          insurerId: true,
          inceptionDate: true,
          expiryDate: true,
          cameFromRenewal: {
            select: {
              policyId: true,
              opportunity: {
                select: {
                  rfqs: {
                    select: {
                      rfqArticle15DExemption: { select: { exemption: true } },
                    },
                  },
                },
              },
            },
          },
        },
      });
      if (row === null) break;
      links.push({
        policyId: row.id,
        insurerId: row.insurerId,
        inceptionDay: row.inceptionDate,
        endDay: row.expiryDate,
        viaRenewalOf: row.cameFromRenewal?.policyId ?? null,
        viaGroupMedicalExemption: (
          row.cameFromRenewal?.opportunity?.rfqs ?? []
        ).some(
          (rfq) =>
            rfq.rfqArticle15DExemption?.exemption ===
            'GROUP_MEDICAL_RENEWAL_UP_TO_THREE_YEARS',
        ),
      });
      next = row.cameFromRenewal?.policyId ?? null;
    }
    return links;
  }

  /** The old policy of a renewal opportunity, where the opportunity is one. */
  async findRenewedPolicyOfOpportunity(
    opportunityId: string,
  ): Promise<string | null> {
    const row = await this.prisma.client.renewalCase.findFirst({
      where: { opportunity: { is: { id: opportunityId } } },
      select: { policyId: true },
    });
    return row?.policyId ?? null;
  }

  /** The deductible and exclusions of the quotation the old policy was placed on, where one is. */
  async findPlacedQuotationTerms(policyId: string): Promise<{
    deductible: Prisma.Decimal | null;
    exclusions: string | null;
  } | null> {
    const policy = await this.prisma.client.policy.findUnique({
      where: { id: policyId },
      select: { opportunityId: true, insurerId: true },
    });
    if (!policy?.opportunityId) return null;
    const recommendation = await this.prisma.client.recommendation.findFirst({
      where: {
        opportunityId: policy.opportunityId,
        discardedAt: null,
        recommendedQuotation: { insurerId: policy.insurerId },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        recommendedQuotation: {
          select: { deductible: true, exclusions: true },
        },
      },
    });
    return recommendation?.recommendedQuotation ?? null;
  }

  // ─── Item 8 — the outcome ────────────────────────────────────────────────────────────────

  /**
   * Writes how the renewal ended, only while it has no outcome yet: the conditional write is the
   * race gate, so two people recording at once leave ONE outcome and the second is told.
   */
  async recordOutcome(
    id: string,
    data: {
      outcome: RenewalOutcome;
      outcomeReason: RenewalLostReason | null;
      outcomeNote: string | null;
      outcomeByUserId: string;
      renewedPolicyId: string | null;
      notRemarketedReason: string | null;
    },
  ): Promise<boolean> {
    const { count } = await this.prisma.client.renewalCase.updateMany({
      where: { id, outcome: null },
      data: { ...data, outcomeAt: new Date() },
    });
    return count === 1;
  }

  /**
   * Takes an outcome back when the move to its final state did not go through — and only while
   * the case is still open: one that somebody finished meanwhile keeps the outcome it ended by.
   */
  async clearOutcome(
    id: string,
    openStatuses: readonly RenewalStatus[],
  ): Promise<void> {
    await this.prisma.client.renewalCase.updateMany({
      where: { id, status: { in: [...openStatuses] } },
      data: {
        outcome: null,
        outcomeReason: null,
        outcomeNote: null,
        outcomeAt: null,
        outcomeByUserId: null,
        renewedPolicyId: null,
        notRemarketedReason: null,
      },
    });
  }

  findOpenByOpportunityId(
    opportunityId: string,
    openStatuses: readonly RenewalStatus[],
  ): Promise<{ id: string } | null> {
    return this.prisma.client.renewalCase.findFirst({
      where: {
        opportunity: { is: { id: opportunityId } },
        status: { in: [...openStatuses] },
      },
      select: { id: true },
    });
  }

  // ─── Item 7 — what asks for new quotations: stated, and withdrawn (owner decision 243/3) ─

  /**
   * Raises or lowers the flag and writes the row that says who did, together or not at all. The
   * conditional write is the race gate: of two people one writes, and `null` tells the other that
   * nothing was his to change — already so, or the renewal has ended.
   */
  async writeStatement(
    id: string,
    statement: {
      kind: RenewalStatementKind;
      act: 'STATED' | 'WITHDRAWN';
      byUserId: string;
      reason?: string;
      fromNoticeId?: string;
    },
    openStatuses: readonly RenewalStatus[],
  ): Promise<RenewalCase | null> {
    const flag =
      statement.kind === 'TERMS_WORSENED'
        ? 'insurerTermsWorsened'
        : 'riskChangedSinceLastRenewal';
    const raised = statement.act === 'STATED';
    return this.prisma.client.$transaction(async (tx) => {
      const { count } = await tx.renewalCase.updateMany({
        where: {
          id,
          [flag]: !raised,
          outcome: null,
          status: { in: [...openStatuses] },
        },
        data: { [flag]: raised },
      });
      if (count === 0) return null;
      await tx.renewalStatement.create({
        data: { renewalCaseId: id, ...statement },
      });
      return tx.renewalCase.findUniqueOrThrow({ where: { id } });
    });
  }

  // ─── Item 10 — the rate ──────────────────────────────────────────────────────────────────

  /** Every case that ended inside the span, with what the rate is grouped by. */
  findEndedForRate(from: Date, to: Date) {
    return this.prisma.client.renewalCase.findMany({
      where: endedInside(from, to),
      select: {
        id: true,
        status: true,
        outcome: true,
        responsibleUserId: true,
        policy: {
          select: {
            insurerId: true,
            insuranceLineId: true,
            officeInsuranceLineId: true,
            insuranceLine: true,
            ...INSURANCE_LINE_NAME_INCLUDE,
            insurer: { select: INSURER_IDENTITY_SELECT },
            // Whether his file is blocked today: counted, and said as not listed. No name is read.
            customer: { select: { blockedOn: true } },
          },
        },
      },
    });
  }

  // ─── Item 4 — what module 12's register of insurers' violations is offered ───────────────

  /**
   * Renewal cases whose policy ends on or after `from`: the ones whose insurer's notice may be
   * late or missing. Nearest end first. Blocked and erased customers are not among them (the
   * scope on the Prisma client), so nothing of theirs reaches a register somebody else reads.
   */
  findForNoticeFaults(from: Date) {
    return this.prisma.client.renewalCase.findMany({
      where: { policy: { expiryDate: { gte: from }, discardedAt: null } },
      select: {
        id: true,
        policyId: true,
        policy: {
          select: {
            policyNumber: true,
            expiryDate: true,
            insurerId: true,
            insurer: { select: INSURER_IDENTITY_SELECT },
          },
        },
        // All of them: the day is the first that arrived, the wish is the last one's.
        insurerNotices: {
          select: { receivedOn: true, recordedAt: true, wishesToRenew: true },
        },
      },
      orderBy: { policy: { expiryDate: 'asc' } },
      take: RENEWAL_SWEEP_LIMIT,
    });
  }

  // ─── Item 9 — policies held through another broker (module 13), read and never written ───

  findHeldPolicies(): Promise<HeldPolicyRow[]> {
    return this.prisma.client.policyHeldThroughAnotherBroker.findMany({
      include: HELD_POLICY_INCLUDE,
      orderBy: { endsOn: 'asc' },
      take: RENEWAL_SWEEP_LIMIT,
    });
  }

  async userNames(
    ids: readonly (string | null)[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((id): id is string => id !== null))];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.client.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, fullName: true },
    });
    return new Map(rows.map((row) => [row.id, row.fullName]));
  }
}
