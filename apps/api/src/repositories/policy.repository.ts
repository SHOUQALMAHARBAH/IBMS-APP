import { type WorkScope, ownedBy } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import type {
  DataClassification,
  Document,
  DocumentCategory,
  Policy,
  PolicySchedule,
  PolicyStatus,
  Prisma,
} from '@ibms/db';
import { endedPolicy, policyStillInForce } from '../common/policy-ended';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { filePaper } from '../modules/paper/file-paper';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import {
  writePolicyContract,
  type PolicyContractInput,
} from './policy-contract.repository';
import {
  INSURANCE_LINE_NAME_INCLUDE,
  type InsuranceLineNameSources,
} from './insurance-line-names';

/**
 * The two ways a policy can still matter to an insurer — SEPARATE named sets, because
 * they are operationally different questions and collapsing them hides the half that
 * should give somebody pause.
 *
 * **In force**: cover is running. It will expire on its own and needs nothing further
 * from the insurer.
 *
 * **In issuance**: the insurer still owes an ACTION — issue the policy, resolve a
 * discrepancy, deliver it. This is the set an administrator deciding whether to stop
 * dealing with a company needs most, because it is the list of things still outstanding
 * FROM them. A policy sitting at `DISCREPANCY` is the clearest case: an open matter with
 * that specific insurer that needs them to act.
 *
 * Together with the two terminal statuses below they partition `PolicyStatus` exactly,
 * which `policy-status-sets.spec.ts` asserts — so a new status cannot be added without
 * somebody deciding which of the three it belongs to.
 *
 * Both were promoted here from `cross-sell-opportunity.repository.ts`, where
 * `IN_FORCE_POLICY_STATUSES` was defined for the gap scan and then acquired a second
 * consumer. A policy-status vocabulary belongs with policies, and putting the two sets
 * side by side is what lets the comment contrast them.
 */
export const IN_FORCE_POLICY_STATUSES: readonly PolicyStatus[] = ['ACTIVE'];

/**
 * Deliberately NOT folded into `IN_FORCE_POLICY_STATUSES`, and this is the point of
 * having two names.
 *
 * The cross-sell gap scan wants the narrow reading — its own comment argues for it: "a
 * `DELIVERED` policy is days from `ACTIVE` and the nightly sweep catches it then". The
 * insurer-deactivation impact count wants this one, because an audit row reading
 * `policiesInForce: 0` while six policies sit mid-issuance is a confident wrong answer,
 * which is worse than no count at all.
 *
 * Quietly widening the shared constant to serve the second caller would have changed the
 * first caller's meaning without anyone deciding to. One meaning per name; two names.
 */
export const OPEN_OBLIGATION_POLICY_STATUSES: readonly PolicyStatus[] = [
  'PLACEMENT_CONFIRMED',
  'ISSUED',
  'CHECKING_IN_PROGRESS',
  'DISCREPANCY',
  'VERIFIED',
  'DELIVERED',
];

/** Over: the cover ended, by its own terms or by cancellation. Neither in force nor
 *  awaiting anything, and therefore in neither set above. */
export const CLOSED_POLICY_STATUSES: readonly PolicyStatus[] = [
  'CANCELLED',
  'EXPIRED',
];

const POLICY_INCLUDE = {
  /*
   * 🔴 OWNER DECISION 124 / 173 ROW 23 — the branch's NAME, so the label can read «فرع المكتب عند
   * الإصدار: {الاسم}».
   *
   * ⛔ IDENTITY ONLY — the two names and nothing else. A whole `Branch` row would put
   * `organizationId` and `deactivatedAt` on the wire for a label, which is the raw-join-as-payload
   * shape `rfqForWire`'s own comment records paying for.
   *
   * ⚠️ AND IN THIS READ RATHER THAN A LATER ONE, for the reason §2.4's scope-line names are: a name
   * fetched separately is a second read that can disagree with the id it is meant to describe.
   */
  branch: { select: { name: true, nameAr: true } },
  insurer: { select: INSURER_IDENTITY_SELECT },
  // Identity only — the book-wide list has to say WHICH client each policy
  // belongs to, and `customerId` alone does not. Deliberately two columns and
  // not the Customer row: a policy read must not become a route to a
  // customer's wider file.
  customer: { select: { id: true, legalName: true } },
  schedules: { orderBy: { effectiveFrom: 'desc' } },
  documents: { orderBy: { createdAt: 'desc' } },
  // Process 20 — the one maker/checker quality-control row (or null).
  //
  // With its combined-duty act, so a reader of the policy can see that ONE person both placed and
  // checked it. Part 4 step 5: on the record, not only in the report at `/internal-controls`. The
  // endorsement's refund block is the pattern (`refund: { include: { combinedDutyAct: true } }`).
  checking: { include: { combinedDutyAct: true } },
  // Process 21 — the one delivery record (or null).
  deliveryRecord: true,
  // §P4 — the insurance line's own Arabic name, so the screen does not have to look it up
  // through a route two policy-reading roles cannot reach. See `insurance-line-names.ts`.
  ...INSURANCE_LINE_NAME_INCLUDE,
} as const;

/** A policy with its insurer identity, its coverage-schedule versions and its
 * electronic-file documents — the shape every policy read returns. */
export type PolicyWithContext = Prisma.PolicyGetPayload<{
  include: typeof POLICY_INCLUDE;
}>;

/**
 * The book-wide policy list is paginated, not capped. It was capped until
 * `common/pagination.ts` existed — the comment here used to say so, and said
 * the reason was that no list endpoint in this codebase took a page param.
 * Five now do, this is one of them, and the old cap silently dropped the
 * oldest tail of a book that outgrew it.
 *
 * Paging is only safe because every filter is applied in the query (see
 * `findManyForActor`), so the window narrows a set the caller is already
 * entitled to see. Ordered newest-first, same as before.
 */

export interface ListPoliciesFilter {
  /** `null` = this caller reaches the whole book. Otherwise, only policies
   * whose Customer is owned by this user id. */
  ownerUserId: WorkScope | null;
  customerId?: string;
  status?: PolicyStatus;
  gap?: 'NO_EXPIRY' | 'NO_PLACER';
  /** Matched against policy number, insurance line and the customer's legal
   * name — the three things someone actually has to hand when looking for a
   * policy. */
  search?: string;
}

export function buildPolicyListWhere(
  filter: ListPoliciesFilter,
): Prisma.PolicyWhereInput {
  const where: Prisma.PolicyWhereInput = {};

  if (filter.ownerUserId !== null) {
    where.customer = ownedBy(filter.ownerUserId);
  }
  if (filter.customerId) {
    where.customerId = filter.customerId;
  }
  // A policy whose last day passed is listed as ended and not as in force.
  if (filter.status === 'ACTIVE') {
    where.AND = [policyStillInForce()];
  } else if (filter.status === 'EXPIRED') {
    where.AND = [endedPolicy()];
  } else if (filter.status) {
    where.status = filter.status;
  }
  if (filter.gap === 'NO_PLACER') {
    where.placedByUserId = null;
  }
  if (filter.gap === 'NO_EXPIRY') {
    // One not issued yet still gets its end date: the issuing asks for it.
    where.expiryDate = null;
    where.NOT = { status: 'PLACEMENT_CONFIRMED' };
  }
  if (filter.search) {
    const contains = { contains: filter.search, mode: 'insensitive' } as const;
    where.OR = [
      { policyNumber: contains },
      { insuranceLine: contains },
      { customer: { legalName: contains } },
    ];
  }

  return where;
}

export interface CreatePolicyInput {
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
  customerId: string;
  insurerId: string;
  insuranceLine: string;
  /**
   * The managed line FK, INHERITED from the RFQ this policy was placed off — the second link in
   * the chain the four models exist to make structural (programme line -> RFQ -> Policy). Copied,
   * never re-resolved from the string: two lookups that must agree forever is the defect, and a
   * commission agreement is applied to a Policy BY LINE, so a Policy whose line disagrees with
   * its RFQ's would be priced against the wrong rate.
   */
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
  inceptionDate: Date;
  expiryDate: Date | null;
  requestedPremium: Prisma.Decimal;
  currency: string;
  placedByUserId: string;
  /** 🔴 OWNER DECISION 128 — the term the office was past the expiry of when this was placed,
   *  or null (the ordinary case). Stamped at creation; there is no update path for it. */
  issuedUnderStudyLicenseId: string | null;
}

export interface PolicyScheduleInput {
  effectiveFrom: Date;
  limits: Prisma.InputJsonValue;
  sumsInsured: Prisma.InputJsonValue;
  namedPerils: string[];
  extensions: string[];
}

async function filePolicyPapers(
  tx: TenantTransactionClient,
  policyId: string,
  documents: PolicyDocumentInput[],
): Promise<Document[]> {
  const filed: Document[] = [];
  for (const input of documents) {
    filed.push(await filePaper(tx, { ...input, policyId }));
  }
  return filed;
}

export interface PolicyDocumentInput {
  category: DocumentCategory;
  classification: DataClassification;
  paperId: string;
  uploadedByUserId: string;
}

export interface PolicyBeneficiary {
  fullName: string;
  address: string | null;
  /** Decision 241/4. Absent on an endorsement written before it. */
  sharePercent?: string | null;
}

/**
 * Closes the version in force on `from` and says until when the new one runs. ⚠️ Two endorsements may be
 * applied in another order than their dates: one dated before a version already written takes effect
 * between the two and leaves the later one as it is (Insurance Contracts Law, art. 8 — from its date).
 */
async function cutAt<
  T extends { id: string; effectiveFrom: Date; effectiveTo: Date | null },
>(
  oldestFirst: T[],
  from: Date,
  close: (id: string, effectiveTo: Date) => Promise<unknown>,
): Promise<{ base: T; until: Date | null }> {
  const begun = oldestFirst.filter((row) => row.effectiveFrom <= from);
  // Two endorsements of one day leave the first with no length at all: it is not in force on that day.
  const base =
    begun.findLast(
      (row) => row.effectiveTo === null || row.effectiveTo > from,
    ) ??
    begun.at(-1) ??
    oldestFirst[0];
  if (base.effectiveFrom > from) return { base, until: base.effectiveFrom };
  await close(base.id, from);
  return { base, until: base.effectiveTo };
}

/**
 * Process 18-19 — Policy Placement & Issuance (backlog Part C #18-19, Domain
 * B). Owns `Policy` plus its two policy-scoped child collections,
 * `PolicySchedule` and the `POLICY`/`INVOICE`/... `Document` rows of the
 * electronic Insurance File (Part 4.2) — one repository per aggregate root,
 * same shape as `CustomerRepository` (which co-locates UBO + customer
 * `Document`).
 *
 * `Policy` IS a `WorkflowTransitionService` entity — its `status` column
 * moves ONLY through the workflow engine
 * (ibms-brain/meta/lex/workflow-state-transitions.md). Nothing here writes
 * `status`: the placement row takes the schema `@default(PLACEMENT_CONFIRMED)`
 * on `create`, and the PLACEMENT_CONFIRMED -> ISSUED move at issuance is
 * driven from `PolicyService` through `WorkflowTransitionService.transition`
 * (with the issued scalars passed as its `data`, so the status flip and the
 * policyNumber/issuedPremium write are one atomic, engine-audited write).
 */
@Injectable()
export class PolicyRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreatePolicyInput): Promise<Policy> {
    return this.prisma.client.policy.create({ data: input });
  }

  findById(id: string): Promise<PolicyWithContext | null> {
    return this.prisma.client.policy.findUnique({
      where: { id },
      include: POLICY_INCLUDE,
    });
  }

  /**
   * ART. 21/b/5 — which insurance branch a policy belongs to, and nothing else.
   *
   * Two columns rather than `findById`'s whole context, because this is read inside the licence
   * gate: an act is refused or permitted on this answer, so it must not depend on the rest of a
   * policy being loadable. The endorsement and renewal gates both call it through a thunk, so the
   * query only runs when the office actually has a partial suspension on record.
   *
   * Returns null for a policy that does not exist, which the gate treats as an unresolved branch
   * and REFUSES on — the same direction as every other unresolved case, and the right one: an act
   * on a policy the gate cannot find is not an act it should wave through.
   */
  findInsuranceBranch(id: string): Promise<{
    insuranceLineId: string | null;
    officeInsuranceLineId: string | null;
  } | null> {
    return this.prisma.client.policy.findUnique({
      where: { id },
      select: { insuranceLineId: true, officeInsuranceLineId: true },
    });
  }

  /** Just the id + status — for a bounded status-walk loop
   * (`PolicyCheckingService.driveCheckingOutcome`) that re-reads the live
   * status before every hop and does not need the full include. */
  // REMOVED: `isInsurerActive`.
  //
  // It existed for one commit, while `isActive` was deliberately kept out of
  // `INSURER_IDENTITY_SELECT`. That changed when the comparison matrix needed the
  // flag, so placement now reads it from the quote's own insurer — one definition
  // of "is this insurer still ours", not two that could disagree.

  findStatus(id: string): Promise<{ id: string; status: PolicyStatus } | null> {
    return this.prisma.client.policy.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
  }

  /**
   * The POLICY PICKER's read. `/documents` carries TWO required `policyId` fields, so that screen
   * could not be used at all without pasting a uuid from somewhere else.
   *
   * ## It searches the POLICY NUMBER and the customer's name, and not the id
   *
   * The number is what a person has — it is on the schedule, the certificate and the invoice — and the
   * customer's name is what they have when they do not have the number. The id is in neither place,
   * which is the whole defect.
   *
   * ## `policyNumber` is NULLABLE and that is a real state, not a gap
   *
   * A policy is placed before it is issued, and the number arrives with issuance. Such a row is still
   * findable here BY CUSTOMER NAME, and the view reports the missing number rather than rendering an
   * empty cell that reads like a data fault — the same decision `/dashboards/policy` already took with
   * `policyNumber ?? policyId`.
   *
   * ## The OWNER filter sits outside the OR
   *
   * Exactly as it does on the customer picker, and for the same reason: inside the OR, a policy-number
   * match would ignore it and hand a Sales officer a colleague's policy — a search that discloses more
   * than the list it is a shortcut to. `undefined` means every owner, which is what a holder of the
   * all-owners read gets and nobody else.
   *
   * DISCARDED ROWS ARE EXCLUDED. A policy withdrawn as raised-in-error stays in its own register and
   * leaves every derived view (`docs/discard.md` § 3), and a filter control is a derived view: offering
   * one would invite a report on a policy the office has withdrawn.
   */
  searchForPicker(
    term: string,
    take: number,
    ownerUserId: WorkScope | undefined,
  ): Promise<
    ({
      id: string;
      policyNumber: string | null;
      insuranceLine: string;
      status: PolicyStatus;
      /** Decision 209, Q9 — the cover's last day. `null` for a policy that carries none. */
      expiryDate: Date | null;
      customer: { legalName: string };
    } & InsuranceLineNameSources)[]
  > {
    const contains = { contains: term, mode: 'insensitive' } as const;
    return this.prisma.client.policy.findMany({
      where: {
        discardedAt: null,
        ...(ownerUserId === undefined
          ? {}
          : { customer: ownedBy(ownerUserId) }),
        OR: [{ policyNumber: contains }, { customer: { legalName: contains } }],
      },
      select: {
        id: true,
        policyNumber: true,
        insuranceLine: true,
        status: true,
        /* Decision 209, Q9: the cover's last day, so the picker can show which policies
           have lapsed without a reader opening each one. */
        expiryDate: true,
        customer: { select: { legalName: true } },
        ...INSURANCE_LINE_NAME_INCLUDE,
      },
      // A TOTAL order, and `policyNumber` is nullable so it cannot carry one alone.
      orderBy: [{ policyNumber: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  findByOpportunityId(
    opportunityId: string,
  ): Promise<PolicyWithContext | null> {
    return this.prisma.client.policy.findUnique({
      where: { opportunityId },
      include: POLICY_INCLUDE,
    });
  }

  findManyByCustomerId(customerId: string): Promise<PolicyWithContext[]> {
    return this.prisma.client.policy.findMany({
      where: { customerId },
      include: POLICY_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * The book-wide policy list behind `GET /policies` with no
   * opportunity/customer scope — the Policy Checking Officer's work surface,
   * and the only path to a policy for a role that has no customer in hand.
   *
   * `ownerUserId` is the visibility filter and it is applied HERE, in the
   * SQL `where`, never to the rows afterwards. A caller who reaches the whole
   * book (Placement/Manager/Executive/Policy Checking — see
   * `policy.all-owners.read`) passes `null`; anyone else passes their own
   * id and sees only policies on Customers they own.
   *
   * Filtering before the window rather than after it is the standing rule
   * from the `DpoWorkspaceService` defect: a bounded read that is filtered in
   * memory lets the bound silently decide what the caller cannot see. Every
   * filter below is part of the query, so the window bounds the MATCHING
   * rows, not the rows scanned.
   */
  findManyForActor(
    filter: ListPoliciesFilter,
    window: { take: number; skip: number },
  ): Promise<PolicyWithContext[]> {
    return this.prisma.client.policy.findMany({
      where: buildPolicyListWhere(filter),
      include: POLICY_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: window.take,
      skip: window.skip,
    });
  }

  /** Counts on the SAME `where` the page query runs, so the two can never
   *  disagree about what is being counted. */
  countForActor(filter: ListPoliciesFilter): Promise<number> {
    return this.prisma.client.policy.count({
      where: buildPolicyListWhere(filter),
    });
  }

  /**
   * The issuance artefacts a #19 call records once the PLACEMENT_CONFIRMED ->
   * ISSUED transition has committed: the opening `PolicySchedule` and the
   * insurer-issued `Document` rows, in ONE interactive transaction — a
   * deliberate local exception to this codebase's no-`$transaction`
   * convention (see `workflow-transition.service.ts` /
   * `quotation.repository.ts`), so a crash between the two cannot leave an
   * ISSUED policy with a schedule but no documents (or vice versa). A `P2002`
   * on the schedule insert is the partial UNIQUE index
   * `PolicySchedule_one_open_per_policy` firing — a concurrent issuance (or a
   * concurrent crash-recovery re-entry) already opened the schedule; the
   * whole transaction rolls back and the caller maps it to 409.
   */
  createIssuanceArtifacts(
    policyId: string,
    schedule: PolicyScheduleInput,
    documents: PolicyDocumentInput[],
    contract: PolicyContractInput,
  ): Promise<{ schedule: PolicySchedule; documents: Document[] }> {
    return this.prisma.client.$transaction(async (tx) => {
      const createdSchedule = await tx.policySchedule.create({
        data: {
          policyId,
          effectiveFrom: schedule.effectiveFrom,
          limits: schedule.limits,
          sumsInsured: schedule.sumsInsured,
          namedPerils: schedule.namedPerils,
          extensions: schedule.extensions,
        },
      });
      const createdDocuments = await filePolicyPapers(tx, policyId, documents);
      await writePolicyContract(tx, policyId, contract);
      return { schedule: createdSchedule, documents: createdDocuments };
    });
  }

  /** Decision 213/2 — the cover of a policy brought in, once. `null`: somebody wrote it a moment ago. */
  writeCoverOfABroughtInPolicy(
    policyId: string,
    writtenBy: { coverCorrectedByUserId: string; coverCorrectedAt: Date },
    schedule: Omit<PolicyScheduleInput, 'effectiveFrom'>,
    documents: PolicyDocumentInput[],
  ): Promise<Document[] | null> {
    return this.prisma.client.$transaction(async (tx) => {
      const { count } = await tx.policy.updateMany({
        where: {
          id: policyId,
          source: 'BROUGHT_IN',
          status: 'ACTIVE',
          coverCorrectedAt: null,
        },
        data: writtenBy,
      });
      return count === 1
        ? this.correctIssuedCover(tx, policyId, schedule, documents)
        : null;
    });
  }

  /**
   * The cover of a policy the check refused, as the insurer put it right. Only while it stands at that
   * answer, so a check made meanwhile is not about other terms than it read.
   */
  async correctIssuedCover(
    tx: TenantTransactionClient,
    policyId: string,
    schedule: Omit<PolicyScheduleInput, 'effectiveFrom'>,
    documents: PolicyDocumentInput[],
  ): Promise<Document[]> {
    await tx.policySchedule.updateMany({
      where: { policyId, effectiveTo: null },
      data: schedule,
    });
    return filePolicyPapers(tx, policyId, documents);
  }

  /** MODULE 19 — returned to the company, and its corrected version not received yet. */
  async isBackWithTheCompany(gatePolicyId: string): Promise<boolean> {
    return (
      (await this.prisma.client.gatePolicy.count({
        where: { id: gatePolicyId, returnedAt: { not: null } },
      })) > 0
    );
  }

  /** MODULE 19 — a policy the company sent through the portal waits to be received, or was received. */
  async arrivedFromTheCompany(opportunityId: string): Promise<boolean> {
    return (
      (await this.prisma.client.gatePolicy.count({
        where: {
          deliveredAt: { not: null },
          returnedAt: null,
          gateRequest: { rfqInsurer: { rfq: { opportunityId } } },
        },
      })) > 0
    );
  }

  /**
   * MODULE 19 — the corrected version in the place of the returned one. The version it replaces stays
   * whole on the company's own row (`GatePolicy`), which nobody edits.
   */
  replaceIssuance(
    policyId: string,
    input: {
      facts: {
        policyNumber: string;
        issuedPremium: Prisma.Decimal;
        inceptionDate: Date;
        expiryDate: Date;
        issuedOn: Date;
      };
      schedule: PolicyScheduleInput;
      documents: PolicyDocumentInput[];
      contract: PolicyContractInput;
      gatePolicyId: string;
    },
  ): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const { count } = await tx.policy.updateMany({
        where: { id: policyId, status: { in: ['ISSUED', 'DISCREPANCY'] } },
        data: { ...input.facts, gatePolicyId: input.gatePolicyId },
      });
      if (count === 0) return false;
      // Before the first check there is one version of the terms and no endorsement on it.
      await tx.policySchedule.updateMany({
        where: { policyId, effectiveTo: null },
        data: input.schedule,
      });
      await tx.policyContractContent.deleteMany({ where: { policyId } });
      await tx.policyParty.deleteMany({ where: { policyId } });
      await filePolicyPapers(tx, policyId, input.documents);
      await writePolicyContract(tx, policyId, input.contract);
      return true;
    });
  }

  /**
   * Process 22 — version the coverage schedule for an APPLIED endorsement.
   * ONE interactive transaction (same local-exception rationale as
   * `createIssuanceArtifacts`), so the prior version is closed and the new
   * one opened atomically — "never overwritten", and the partial UNIQUE
   * `PolicySchedule_one_open_per_policy` never sees two open rows:
   *   1. close the schedule in force on `effectiveFrom`, reading its coverage
   *      first so a null `targetCoverage` carries it forward;
   *   2. unless this is a cancellation, open a NEW schedule from
   *      `effectiveFrom` until the next one dated later, if there is one, linked by `sourceEndorsementId` (its own `@unique`
   *      — a re-run rolls back on `P2002`, the caller maps it to 409).
   * Returns the new schedule, or `null` for a cancellation (cover ends — no
   * successor row).
   */
  versionScheduleForEndorsement(input: {
    policyId: string;
    endorsementId: string;
    effectiveFrom: Date;
    isCancellation: boolean;
    targetCoverage: {
      limits: Prisma.InputJsonValue;
      sumsInsured: Prisma.InputJsonValue;
      namedPerils: string[];
      extensions: string[];
    } | null;
    /** Item 10 — who the beneficiaries become, or null when this endorsement does not change them. */
    newBeneficiaries: PolicyBeneficiary[] | null;
  }): Promise<PolicySchedule | null> {
    return this.prisma.client.$transaction(async (tx) => {
      const from = input.effectiveFrom;
      // Two endorsements applied at one moment: the second reads what the first wrote.
      await tx.$queryRaw`SELECT id FROM "Policy" WHERE id = ${input.policyId} FOR UPDATE`;
      const versions = await tx.policySchedule.findMany({
        where: { policyId: input.policyId },
        include: { sourceEndorsement: { select: { targetCoverage: true } } },
        orderBy: [{ effectiveFrom: 'asc' }, { createdAt: 'asc' }],
      });
      const last = versions.at(-1);
      if (!last) return null;
      if (input.isCancellation) {
        // Cover ends that day: the version in force closes on it, and one dated later never begins.
        for (const row of versions) {
          if (row.effectiveTo === null || row.effectiveTo > from) {
            await tx.policySchedule.update({
              where: { id: row.id },
              data: {
                effectiveTo:
                  row.effectiveFrom > from ? row.effectiveFrom : from,
              },
            });
          }
        }
        return null;
      }
      const { base, until } = await cutAt(versions, from, (id, effectiveTo) =>
        tx.policySchedule.update({ where: { id }, data: { effectiveTo } }),
      );
      const coverage = input.targetCoverage ?? {
        limits: base.limits as Prisma.InputJsonValue,
        sumsInsured: base.sumsInsured as Prisma.InputJsonValue,
        namedPerils: base.namedPerils,
        extensions: base.extensions,
      };
      if (input.targetCoverage) {
        // A later endorsement that said nothing of the cover had copied the terms before it: it carries
        // these instead, up to the first one that states its own.
        for (const row of versions) {
          if (until === null || row.effectiveFrom < until) continue;
          if (row.sourceEndorsement?.targetCoverage) break;
          await tx.policySchedule.update({
            where: { id: row.id },
            data: coverage,
          });
        }
      }
      if (input.newBeneficiaries) {
        const rows = await tx.policyParty.findMany({
          where: { policyId: input.policyId, role: 'BENEFICIARY' },
          orderBy: { effectiveFrom: 'asc' },
        });
        const later = rows.find((row) => row.effectiveFrom > from);
        await tx.policyParty.updateMany({
          where: {
            policyId: input.policyId,
            role: 'BENEFICIARY',
            effectiveFrom: { lte: from },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: from } }],
          },
          data: { effectiveTo: from },
        });
        await tx.policyParty.createMany({
          data: input.newBeneficiaries.map((person) => ({
            policyId: input.policyId,
            role: 'BENEFICIARY' as const,
            fullName: person.fullName,
            address: person.address,
            sharePercent: person.sharePercent ?? null,
            effectiveFrom: from,
            effectiveTo: later?.effectiveFrom ?? null,
            sourceEndorsementId: input.endorsementId,
          })),
        });
      }
      return tx.policySchedule.create({
        data: {
          policyId: input.policyId,
          effectiveFrom: from,
          effectiveTo: until,
          sourceEndorsementId: input.endorsementId,
          limits: coverage.limits,
          sumsInsured: coverage.sumsInsured,
          namedPerils: coverage.namedPerils,
          extensions: coverage.extensions,
        },
      });
    });
  }

  scheduleForEndorsement(
    endorsementId: string,
  ): Promise<PolicySchedule | null> {
    return this.prisma.client.policySchedule.findUnique({
      where: { sourceEndorsementId: endorsementId },
    });
  }

  /** Attach documents to the policy's electronic file at any lifecycle stage
   * (Part 4.2). All of them or none. */
  attachDocuments(
    policyId: string,
    documents: PolicyDocumentInput[],
  ): Promise<Document[]> {
    return this.prisma.client.$transaction((tx) =>
      filePolicyPapers(tx, policyId, documents),
    );
  }

  /**
   * Mark this record discarded — raised in error, never took effect.
   *
   * `updateMany` re-asserting `discardedAt: null` in its own `where`, not `update`: two people discarding
   * the same record at once must not have the second silently overwrite the first one's reason. A count of
   * 0 means somebody else got there, and the service turns that into a 409 naming it
   * (`race-safe-invariants.md`).
   *
   * The three columns are written together because a CHECK constraint refuses them apart — a discard
   * carrying no reason is the one shape nobody can read later.
   */
  async discard(
    id: string,
    input: { discardedByUserId: string; discardedReason: string },
  ): Promise<{ discarded: boolean }> {
    const { count } = await this.prisma.client.policy.updateMany({
      where: { id, discardedAt: null },
      data: {
        discardedAt: new Date(),
        discardedByUserId: input.discardedByUserId,
        discardedReason: input.discardedReason.trim(),
      },
    });
    return { discarded: count > 0 };
  }
}
