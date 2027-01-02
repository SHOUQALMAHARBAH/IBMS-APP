import { heldWhere, type WorkScope, ownedBy } from '../common/work-cover';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type {
  Adjuster,
  Claim,
  ClaimDocument,
  ClaimFollowUpAlert,
  ClaimStatus,
  DataClassification,
  Document,
  Settlement,
  ThirdPartyClaimant,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { stoppedByCode } from './reference-row.repository';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';

/** Process 27 — the pre-verdict statuses in which a claim is awaiting an
 * insurer response (the follow-up sweep's candidate set). Kept here rather
 * than imported from `modules/claim/claim.config` to avoid a repository ->
 * module import; `claim.config.ts` has its own `CLAIM_AWAITING_INSURER_STATUSES`
 * for the view. Exported so `claim.config.spec.ts` can assert the two copies
 * stay in sync (a `@code-reviewer` MINOR — a hand-duplicated set with no
 * equality check). */
export const AWAITING_INSURER_STATUSES: readonly ClaimStatus[] = [
  // MODULE 10 — «sent to the company» alone. A company that asked for papers HAS answered: the
  // office and the customer hold the next move, and nobody is late towards them.
  'SENT_TO_COMPANY',
];

// Process 25 — the claim-documentation files, newest first, for the
// mandatory-checklist computation. Secondary sort by id so intra-batch order is
// stable (one attachDocuments $transaction gives every Document the same
// createdAt). Declared as a typed array outside CLAIM_INCLUDE — an `as const`
// on the include object would freeze this to a readonly tuple that
// Prisma.ClaimInclude rejects.
const CLAIM_DOCUMENTS_ORDER: Prisma.ClaimDocumentOrderByWithRelationInput[] = [
  { document: { createdAt: 'desc' } },
  { id: 'asc' },
];

const CLAIM_INCLUDE = {
  thirdParty: true,
  // Process 24 — the one loss adjuster assigned at registration (or null).
  adjuster: true,
  documents: {
    include: { document: true },
    orderBy: CLAIM_DOCUMENTS_ORDER,
  },
  statusHistory: { orderBy: { changedAt: 'asc' } },
  // Process 27 — the insurer non-response follow-up alerts, newest first.
  followUpAlerts: { orderBy: { triggeredAt: 'desc' } },
  // Process 28 — the one settlement record (four figures + maker/checker), or null.
  //
  // With its combined-duty act, so a reader of the claim can see that ONE person both recorded the
  // settlement and gave the mandatory second approval. Part 4 step 5. The WRITE side was already
  // wired here — `ClaimCard.tsx` renders a `CombinedDutyReasonField` for that approval — so this is
  // the read half alone.
  settlement: { include: { combinedDutyAct: true } },
  // What the insurance company paid of it; a part whose paper was cancelled never came.
  claimMoney: { where: { cancelledOn: null }, select: { amount: true } },
  // MODULE 10 — what a FOLLOWED claim carries: the company's decisions (every one, the corrected
  // ones included), each telling of the customer, the papers' events and the responsible
  // employee's changes, all oldest first.
  companyDecisions: {
    orderBy: { recordedAt: 'asc' },
    include: {
      correctedBy: { select: { id: true } },
      document: {
        select: {
          id: true,
          fileName: true,
          category: true,
          classification: true,
        },
      },
    },
  },
  customerNotices: { orderBy: { toldAt: 'asc' } },
  papersEvents: { orderBy: { recordedAt: 'asc' } },
  responsibleChanges: { orderBy: { changedAt: 'asc' } },
  reopenings: { orderBy: { reopenedAt: 'asc' } },
  policy: {
    select: {
      id: true,
      customerId: true,
      // MODULE 10 — whose company this claim is with, by the ONE name resolver, and the id the
      // company's own working week is read by.
      insurerId: true,
      insurer: { select: INSURER_IDENTITY_SELECT },
      /*
       * §W4 — WHICH CUSTOMER THIS CLAIM IS FOR. Same precedent as the policy list: identity
       * only, two columns, never the `Customer` row. The walk found `/claims` rendering cards
       * with nothing to tell them apart, and a uuid is not a name.
       */
      customer: { select: { id: true, legalName: true } },
      policyNumber: true,
      insuranceLine: true,
      expiryDate: true,
      // Every PolicySchedule version — the materialised endorsement history a
      // Claim resolves "coverage in force at the loss date" against
      // (ibms-brain/meta/context/data-model.md). Oldest first so the resolver
      // can take the earliest `effectiveFrom` as the inception bound.
      schedules: {
        orderBy: { effectiveFrom: 'asc' },
        select: { id: true, effectiveFrom: true, effectiveTo: true },
      },
    },
  },
} as const;

/** Upper bound on a claims list response — a policy / customer with more
 * claims than this is extraordinary, and each row carries HIGHLY_CONFIDENTIAL
 * narrative, so an unbounded `findMany` would be an unbounded sensitive-data
 * read. The list is newest-first, so this returns the most recent N. */
export const CLAIM_LIST_LIMIT = 200;

export interface ListClaimsFilter {
  /** `null` = this caller reaches the whole claims book (see
   *  `claim.all-owners.read`). Otherwise, only claims whose Customer is
   *  owned by this user id. */
  ownerUserId: WorkScope | null;
  status?: ClaimStatus;
  /**
   * OWNER DECISION 166's STRIP, on claims (message 66 §4) — «كل المفتوحين» is a SET of statuses
   * rather than one, so it cannot travel in `status`.
   *
   * ⛔ The set is DERIVED from `WORKFLOW_TRANSITIONS.Claim` by the caller (a status with no
   * outgoing edge is terminal), never hand-written here — message 57 §31's `OPEN_INVOICE_STATUSES`
   * defect, where literals standing in for «all but these» silently treat a new status as closed.
   */
  statusIn?: readonly ClaimStatus[];
  /** Matched against claim number, insurer claim reference, policy number and
   *  insurance line — what someone actually has to hand when chasing a claim. */
  search?: string;
  /**
   * Narrow to claims carrying an UNRESOLVED follow-up alert.
   *
   * Deliberately the only "needs attention" filter offered, because it is the
   * only one the database can answer. Documentation-completeness and
   * awaiting-second-approval are DERIVED in `ClaimService`'s view, so
   * filtering on them would mean fetching a bounded page and then dropping
   * rows from it in memory — which lets the page size silently decide what the
   * caller cannot see (the `DpoWorkspaceService` defect this repository's
   * policy sibling already records).
   */
  alertOpen?: boolean;
  /** MODULE 10 — only the claims this employee is responsible for, or has in hand. */
  responsibleUserId?: WorkScope;
  /** MODULE 10 — only claims stamped «لم يتم الرد في الوقت المحدد». */
  lateOnly?: boolean;
}

function buildClaimListWhere(filter: ListClaimsFilter): Prisma.ClaimWhereInput {
  const where: Prisma.ClaimWhereInput = {};

  if (filter.ownerUserId !== null) {
    where.customer = ownedBy(filter.ownerUserId);
  }
  if (filter.statusIn) {
    // Prisma ANDs these, so passing both narrows to the intersection — which is what «an open
    // claim that is also UNDER_ASSESSMENT» means.
    where.status = {
      in: filter.statusIn as ClaimStatus[],
      equals: filter.status,
    };
  } else if (filter.status) {
    where.status = filter.status;
  }
  if (filter.alertOpen) {
    where.followUpAlerts = { some: { resolvedAt: null } };
  }
  // MODULE 10 — the day home's two rows open the list already filtered to what they counted.
  if (filter.responsibleUserId) {
    Object.assign(
      where,
      heldWhere(filter.responsibleUserId, 'responsibleUserId'),
    );
  }
  if (filter.lateOnly) {
    where.lateSince = { not: null };
  }
  if (filter.search) {
    const contains = { contains: filter.search, mode: 'insensitive' } as const;
    where.OR = [
      { claimNumber: contains },
      { insurerClaimReference: contains },
      { policy: { policyNumber: contains } },
      { policy: { insuranceLine: contains } },
    ];
  }

  return where;
}

/** A claim with its third-party child, its status-history trail and the parent
 * policy context (identity + every coverage-schedule window) — the shape every
 * claim read returns. */
export type ClaimWithContext = Prisma.ClaimGetPayload<{
  include: typeof CLAIM_INCLUDE;
}>;

export interface CreateClaimInput {
  policyId: string;
  customerId: string;
  lossDate: Date;
  lossLocation: string | null;
  causeOfLoss: string;
  /** Message 74 row 7g — the reporting category beside the narrative, or NULL. */
  causeOfLossCode: string | null;
  estimatedLoss: Prisma.Decimal;
  isThirdPartyInvolved: boolean;
  isLargeClaim: boolean;
  /** Process 27 — the insurer non-response follow-up threshold (Jordan
   * business days), snapshotted from the policy's line family at notification
   * so a later taxonomy change does not retroactively shift live claims. */
  followUpAlertThresholdDays: number;
  /** MODULE 10 item 8 — whose figure that is: the company's agreement or the office's row. */
  responsePeriodSource: 'AGREEMENT' | 'OFFICE';
  /** MODULE 10 item 7 — the responsible employee: the one who reported it. */
  responsibleUserId: string;
  /** The officer recording the notification — stamped on the opening
   * `ClaimStatusHistory` row (`fromStatus: null → NOTIFIED`), which is the
   * authoritative provenance trail for a claim (there is no
   * `Claim.notifiedByUserId` scalar; the AuditLogEntry CREATE row carries it
   * too). */
  notifiedByUserId: string;
}

export interface CreateThirdPartyClaimantInput {
  /** Pre-generated by the service so the field-level-encryption key-use audit
   * (`EncryptionService.encrypt`) attributes to the real row id. */
  id: string;
  fullName: string | null;
  /** Already field-level encrypted by the caller (`-- ENCRYPT`). */
  contactDetailsEnc: string | null;
  subrogationRecoveryFlag: boolean;
}

export interface AssignAdjusterInput {
  name: string;
  firm: string | null;
}

export interface ClaimDocumentInput {
  docType: string;
  classification: DataClassification;
  fileName: string;
  storageRef: string;
  uploadedByUserId: string;
}

export type ClaimDocumentWithFile = ClaimDocument & { document: Document };

/**
 * Process 23-28 — Claim Notification + Registration + Documentation +
 * Assessment + Follow-up + Settlement (backlog Part C #23-28, Domain C). Owns `Claim` plus its
 * children: the `ClaimStatusHistory` trail, the one `ThirdPartyClaimant`
 * (#23), the one loss `Adjuster` (#24, its survey / investigation completion
 * stamps written in #26) and the `ClaimDocument` / `Document` file rows (#25).
 *
 * `Claim` IS a `WorkflowTransitionService` entity — its `status`
 * (`ClaimStatus`) moves ONLY through the engine
 * (ibms-brain/meta/lex/workflow-state-transitions.md). Nothing here writes
 * `status`: the notification row takes the schema `@default(NOTIFIED)` on
 * `create` (initial creation, same as a `Policy` created at
 * `PLACEMENT_CONFIRMED`); the `NOTIFIED → REGISTERED` move (#24) goes through
 * `WorkflowTransitionService.transition` in `ClaimService`, and only the
 * post-transition artefacts (the `REGISTERED` history row + the `Adjuster`)
 * are written here.
 */
/**
 * WHAT A CLAIM PICKER MAY MATCH ON — the disputed-claim chooser behind `GET /claims/search`.
 *
 * ## A PURE FUNCTION, and that is the point rather than a tidiness
 *
 * Inlined inside the `findMany` below, these clauses would be reachable only through a real Prisma
 * client, which means only through an api e2e — and an api e2e does not run on the authoring machine
 * (recorded: the db-test credentials fail here). Extracted, every branch and every composition is
 * provable locally by `claim-search-where.spec.ts`. That is message 57 §29's lesson pointed the
 * useful way round: when a change makes something locally provable that was not, prove it locally.
 *
 * ## It matches EXACTLY what the picker displays, and no more
 *
 * Decision 170 ruling 3 bounds a widened route to what the picker shows, which here is the claim
 * number and the customer's name. The claims QUEUE additionally matches `insurerClaimReference` and
 * the policy's number and line — right there, because those columns are on that screen. Here they
 * would return rows for a reason the reader cannot see, and on a route two roles reach WITHOUT any
 * claim read code that is a disclosure with no visible cause.
 *
 * ## `ownerUserId` is applied HERE, in the `where`
 *
 * Never to the rows afterwards. A filter applied after a bounded read lets the page size decide what
 * the caller cannot see — the recorded `DpoWorkspaceService` defect, which this repository's policy
 * sibling also records. `undefined` means this caller reaches the whole claims book.
 *
 * ⚠️ AND A DISCARDED CLAIM IS EXCLUDED, which the claims queue does NOT do. A chooser offers a record
 *   to act ON; a claim withdrawn as raised in error is not one a complaint should be filed against,
 *   and the queue shows them because its job is to show the office its own record.
 */
export interface ClaimSearchFilter {
  /** Matched against the claim number and the customer's legal name — the two fields displayed. */
  term: string;
  /** `undefined` = the whole claims book. Otherwise only claims whose Customer this user owns. */
  ownerUserId: WorkScope | undefined;
}

export function buildClaimSearchWhere(
  filter: ClaimSearchFilter,
): Prisma.ClaimWhereInput {
  const contains = {
    contains: filter.term,
    mode: 'insensitive',
  } as const;

  /*
   * THE OWNER FILTER AND THE SEARCH BOTH WANT TO WRITE `customer`, so the owner clause is top-level
   * and the name match lives inside `OR`. That is the hazard message 57 §30 found on the invoice
   * builder and it is the same one here: hoisting the customer-name match out of `OR` would
   * OVERWRITE the owner filter and widen the read to every customer in the office. Pinned in both
   * directions by the spec.
   */
  const where: Prisma.ClaimWhereInput = {
    discardedAt: null,
    // A claim goes by its own number OR by the company's reference (`claimNumberOrReference`),
    // so the chooser finds it by either — the name it is shown under is a name it is found by.
    OR: [
      { claimNumber: contains },
      { insurerClaimReference: contains },
      { customer: { legalName: contains } },
    ],
  };

  if (filter.ownerUserId !== undefined) {
    where.customer = ownedBy(filter.ownerUserId);
  }

  return where;
}

@Injectable()
export class ClaimRepository {
  constructor(private readonly prisma: PrismaService) {}

  stoppedLossCause(code: string | undefined) {
    return stoppedByCode(this.prisma.client, 'LossCause', [code]);
  }

  /**
   * Create the `Claim`, its opening `NOTIFIED` status-history row, and (when
   * the loss involves a third party) the `ThirdPartyClaimant` — in ONE
   * interactive transaction (a deliberate local exception to this codebase's
   * no-`$transaction` convention, like `quotation.repository.ts` /
   * `policy.repository.ts`), so a crash cannot leave a claim with no
   * status-history trail (which feeds Loss Ratio and Claims Analytics) or an
   * `isThirdPartyInvolved` claim with no claimant row.
   */
  createNotification(
    claim: CreateClaimInput,
    thirdParty: CreateThirdPartyClaimantInput | null,
  ): Promise<{ claim: Claim; thirdParty: ThirdPartyClaimant | null }> {
    return this.prisma.client.$transaction(async (tx) => {
      const created = await tx.claim.create({
        data: {
          policyId: claim.policyId,
          customerId: claim.customerId,
          lossDate: claim.lossDate,
          lossLocation: claim.lossLocation,
          causeOfLoss: claim.causeOfLoss,
          causeOfLossCode: claim.causeOfLossCode,
          estimatedLoss: claim.estimatedLoss,
          isThirdPartyInvolved: claim.isThirdPartyInvolved,
          isLargeClaim: claim.isLargeClaim,
          followUpAlertThresholdDays: claim.followUpAlertThresholdDays,
          responsePeriodSource: claim.responsePeriodSource,
          responsibleUserId: claim.responsibleUserId,
        },
      });
      await tx.claimStatusHistory.create({
        data: {
          claimId: created.id,
          fromStatus: null,
          toStatus: created.status,
          changedByUserId: claim.notifiedByUserId,
        },
      });
      const tp = thirdParty
        ? await tx.thirdPartyClaimant.create({
            data: {
              id: thirdParty.id,
              claimId: created.id,
              fullName: thirdParty.fullName,
              contactDetailsEnc: thirdParty.contactDetailsEnc,
              subrogationRecoveryFlag: thirdParty.subrogationRecoveryFlag,
            },
          })
        : null;
      return { claim: created, thirdParty: tp };
    });
  }

  /**
   * Process 24 — the registration artefacts recorded once the
   * `NOTIFIED → REGISTERED` transition has committed: the `REGISTERED`
   * `ClaimStatusHistory` row (the engine writes only a generic `TRANSITION`
   * `AuditLogEntry`, not this domain trail that feeds Loss Ratio / Claims
   * Analytics) and the one loss `Adjuster` (`claimId @unique`) — in ONE
   * interactive transaction (the same local-exception rationale as
   * `createNotification`).
   *
   * "One `REGISTERED` history row per claim" is structural — the partial-free
   * `@@unique([claimId, toStatus])` on `ClaimStatusHistory` (migration
   * `20260902180000`, correct because `WORKFLOW_TRANSITIONS.Claim` is an
   * acyclic DAG). The `count()` here is a friendly pre-check that KEEPS the
   * crash-recovery re-entry working: a resume (transition committed, this
   * write did not, but a prior attempt DID insert the history row) must skip
   * the insert rather than roll the whole transaction back on the constraint.
   * A `P2002` on either insert (a concurrent registration got there first)
   * rolls the transaction back; the caller maps it to 409.
   */
  recordRegistration(input: {
    claimId: string;
    changedByUserId: string;
    adjuster: AssignAdjusterInput;
  }): Promise<Adjuster> {
    return this.prisma.client.$transaction(async (tx) => {
      const hasRegisteredHistory =
        (await tx.claimStatusHistory.count({
          where: { claimId: input.claimId, toStatus: 'REGISTERED' },
        })) > 0;
      if (!hasRegisteredHistory) {
        await tx.claimStatusHistory.create({
          data: {
            claimId: input.claimId,
            // REGISTERED's only predecessor in WORKFLOW_TRANSITIONS.Claim.
            fromStatus: 'NOTIFIED',
            toStatus: 'REGISTERED',
            changedByUserId: input.changedByUserId,
          },
        });
      }
      return tx.adjuster.create({
        data: {
          claimId: input.claimId,
          name: input.adjuster.name,
          firm: input.adjuster.firm,
        },
      });
    });
  }

  /**
   * Process 25 — attach one or more documentation files to a claim: each is a
   * `Document` row (the electronic Insurance File object, Part 4.2 — a
   * `storageRef` pointer, never the bytes) plus a `ClaimDocument` join carrying
   * the claim-specific `docType`. ONE interactive transaction (the same
   * local-exception rationale as `createNotification`) so a crash cannot leave
   * a `Document` with no `ClaimDocument` (an orphan in the file). The
   * `Document` is NOT linked to a `Policy` — the canonical link is the
   * `ClaimDocument` join; a future "full insurance file" view unions the two.
   */
  attachDocuments(
    claimId: string,
    documents: ClaimDocumentInput[],
  ): Promise<ClaimDocumentWithFile[]> {
    return this.prisma.client.$transaction(async (tx) => {
      const created: ClaimDocumentWithFile[] = [];
      for (const doc of documents) {
        const document = await tx.document.create({
          data: {
            category: 'CLAIM',
            classification: doc.classification,
            fileName: doc.fileName,
            storageRef: doc.storageRef,
            uploadedByUserId: doc.uploadedByUserId,
          },
        });
        const link = await tx.claimDocument.create({
          data: { claimId, documentId: document.id, docType: doc.docType },
        });
        created.push({ ...link, document });
      }
      return created;
    });
  }

  /**
   * Process 26 — stamp the loss `Adjuster`'s survey / investigation completion
   * timestamps. Each field is written with a `<field> IS NULL` guard so it is
   * **write-once** and a concurrent stamp loses the race (0 rows) rather than
   * being silently overwritten (`race-safe-invariants.md` — "guard right at
   * the write"). Returns the fresh row **and** which fields this call actually
   * wrote (`wrote.*`), so the service can 409 a caller whose value lost the
   * race to a *different* concurrent value rather than feign success. A patch
   * with no fields is a no-op reload (`wrote` all false).
   */
  async recordAdjusterProgress(
    claimId: string,
    patch: { surveyCompletedAt?: Date; investigationCompletedAt?: Date },
  ): Promise<{
    adjuster: Adjuster;
    wrote: { surveyCompletedAt: boolean; investigationCompletedAt: boolean };
  }> {
    const wrote = {
      surveyCompletedAt: false,
      investigationCompletedAt: false,
    };
    if (patch.surveyCompletedAt !== undefined) {
      const { count } = await this.prisma.client.adjuster.updateMany({
        where: { claimId, surveyCompletedAt: null },
        data: { surveyCompletedAt: patch.surveyCompletedAt },
      });
      wrote.surveyCompletedAt = count > 0;
    }
    if (patch.investigationCompletedAt !== undefined) {
      const { count } = await this.prisma.client.adjuster.updateMany({
        where: { claimId, investigationCompletedAt: null },
        data: { investigationCompletedAt: patch.investigationCompletedAt },
      });
      wrote.investigationCompletedAt = count > 0;
    }
    const adjuster = await this.prisma.client.adjuster.findUniqueOrThrow({
      where: { claimId },
    });
    return { adjuster, wrote };
  }

  /**
   * Process 25 — the domain `ClaimStatusHistory` row for a status the engine
   * has just moved through (the engine writes only a generic `TRANSITION`
   * `AuditLogEntry`, not this Analytics-feeding trail). Idempotent via the
   * `count()` pre-check + the structural `@@unique([claimId, toStatus])`
   * (migration `20260902180000`) — a best-effort caller can re-invoke it after
   * a partial failure without a duplicate row or a constraint bounce.
   */
  async recordStatusHistory(input: {
    claimId: string;
    fromStatus: ClaimStatus;
    toStatus: ClaimStatus;
    changedByUserId: string;
  }): Promise<void> {
    // «Already written» is the claim's LATEST row, not any row: since decision 231 a claim is
    // closed, opened again and closed a second time, and the first closure's row is not the
    // second's. A retry of the same move still finds its own row last and writes nothing.
    const latest = await this.prisma.client.claimStatusHistory.findFirst({
      where: { claimId: input.claimId },
      orderBy: [{ changedAt: 'desc' }, { id: 'desc' }],
      select: { toStatus: true },
    });
    if (latest?.toStatus === input.toStatus) return;
    await this.prisma.client.claimStatusHistory.create({
      data: {
        claimId: input.claimId,
        fromStatus: input.fromStatus,
        toStatus: input.toStatus,
        changedByUserId: input.changedByUserId,
      },
    });
  }

  findById(id: string): Promise<ClaimWithContext | null> {
    return this.prisma.client.claim.findUnique({
      where: { id },
      include: CLAIM_INCLUDE,
    });
  }

  findManyByPolicyId(policyId: string): Promise<ClaimWithContext[]> {
    return this.prisma.client.claim.findMany({
      where: { policyId },
      include: CLAIM_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: CLAIM_LIST_LIMIT,
    });
  }

  findManyByCustomerId(customerId: string): Promise<ClaimWithContext[]> {
    return this.prisma.client.claim.findMany({
      where: { customerId },
      include: CLAIM_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: CLAIM_LIST_LIMIT,
    });
  }

  /**
   * One page of the claims queue.
   *
   * Every filter is part of the QUERY, so the window bounds the matching rows
   * rather than the rows scanned — the same rule `PolicyRepository.
   * findManyForActor` states, and for the same reason.
   */
  findManyForActor(
    filter: ListClaimsFilter,
    window: { take: number; skip: number },
  ): Promise<ClaimWithContext[]> {
    return this.lateFirstLongestWaitFirst(buildClaimListWhere(filter), window);
  }

  /**
   * MODULE 10 part 3 — «late first», AND AMONG THE LATE THE LONGEST WAIT FIRST.
   *
   * The days a reader sees beside a late claim count from the day it went to the company, so
   * that is the column the late claims are ordered by. ⚠️ `lateSince` is the instant the
   * lateness was NOTICED — two claims noticed by one sweep differ by milliseconds, and ordering
   * by it put 25 days above 153.
   *
   * Two queries over one window, because «late» is a condition and not a column: the late
   * claims come first in their own order, and the page is filled from the rest. The id makes
   * each order total, so a page boundary never repeats or drops a row.
   */
  private async lateFirstLongestWaitFirst(
    where: Prisma.ClaimWhereInput,
    window: { take: number; skip: number },
  ): Promise<ClaimWithContext[]> {
    const isLate: Prisma.ClaimWhereInput = {
      status: 'SENT_TO_COMPANY',
      lateSince: { not: null },
    };
    const lateWhere: Prisma.ClaimWhereInput = { AND: [where, isLate] };
    const restWhere: Prisma.ClaimWhereInput = { AND: [where, { NOT: isLate }] };
    const lateTotal = await this.prisma.client.claim.count({
      where: lateWhere,
    });

    const late =
      window.skip < lateTotal
        ? await this.prisma.client.claim.findMany({
            where: lateWhere,
            include: CLAIM_INCLUDE,
            orderBy: [
              { sentToCompanyOn: { sort: 'asc', nulls: 'last' } },
              { createdAt: 'asc' },
              { id: 'asc' },
            ],
            take: window.take,
            skip: window.skip,
          })
        : [];
    const room = window.take - late.length;
    if (room <= 0) return late;
    const rest = await this.prisma.client.claim.findMany({
      where: restWhere,
      include: CLAIM_INCLUDE,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: room,
      skip: Math.max(0, window.skip - lateTotal),
    });
    return [...late, ...rest];
  }

  /** Counts on the SAME `where` the page query runs, so the two can never
   *  disagree about what is being counted. */
  countForActor(filter: ListClaimsFilter): Promise<number> {
    return this.prisma.client.claim.count({
      where: buildClaimListWhere(filter),
    });
  }

  /**
   * How many claims each stage holds, under the SAME filters as the queue — owner decision 166's
   * strip, on claims (message 66 §4).
   *
   * ⚠️ THE STAGE FILTER ITSELF IS DROPPED, deliberately: the strip has to show what every OTHER
   * stage holds, or selecting one would leave the rest reading zero and the reader with no way
   * back. ⛔ The ownership filter, the search and the alert filter are KEPT, because a reader who
   * has narrowed to their own book is asking how THAT is spread.
   *
   * ONE `groupBy` rather than one count per stage: nine round trips for a number the database
   * returns in one.
   */
  async countByStatusForActor(
    filter: ListClaimsFilter,
  ): Promise<Record<ClaimStatus, number>> {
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
    const rows = await this.prisma.client.claim.groupBy({
      by: ['status'],
      where: buildClaimListWhere(unstaged),
      _count: { _all: true },
    });
    const counts = {} as Record<ClaimStatus, number>;
    for (const row of rows) counts[row.status] = row._count._all;
    return counts;
  }

  /**
   * THE DISPUTED-CLAIM PICKER's source — `GET /claims/search`.
   *
   * TWO COLUMNS AND A JOINED NAME, and the SELECT is the enforcement rather than the service's
   * projection: a `Claim` row carries `causeOfLoss`, the adjuster's findings and a third party's
   * encrypted contact details, and on a medical line the loss description IS medical detail. Decision
   * 170 ruling 3 bounds a widened route to what the picker displays, so nothing else is read from the
   * database at all — `claim-search-narrowness.inventory.spec.ts` fails if a column is added here,
   * which a request test could not catch (a new column can be selected and simply be null in the
   * fixture).
   *
   * ⛔ NOT `CLAIM_INCLUDE`, which pulls the policy, every coverage-schedule window, the status trail
   *   and the third-party child. That include exists for a claim read; this is a chooser.
   *
   * `orderBy` is TOTAL — `claimNumber` is nullable, so it cannot carry one alone, and an unstable
   * secondary order puts a row on two pages or none (message 48 §3).
   */
  searchForPicker(
    filter: ClaimSearchFilter,
    take: number,
  ): Promise<
    {
      id: string;
      claimNumber: string | null;
      insurerClaimReference: string | null;
      lossDate: Date;
      customer: { legalName: string };
    }[]
  > {
    return this.prisma.client.claim.findMany({
      where: buildClaimSearchWhere(filter),
      select: {
        id: true,
        claimNumber: true,
        insurerClaimReference: true,
        // THE LOSS DATE, and it is the one field here that is not simply "what the row is called".
        // Measured on dev: 0 of 22 live claims carry a `claimNumber`, and one customer has TWO —
        // so number-plus-name rendered two IDENTICAL options and choosing between them was a coin
        // toss whose cost is a complaint filed against the wrong loss. Decision 170 ruling 3 bounds
        // this result to what the picker DISPLAYS, and the picker displays this.
        lossDate: true,
        customer: { select: { legalName: true } },
      },
      orderBy: [{ claimNumber: 'asc' }, { id: 'asc' }],
      take,
    });
  }

  // --- Process 27: insurer non-response follow-up ------------------------

  /** Cap on the follow-up sweep's candidate set — well above any realistic
   * count of open claims; a larger backlog is an ops problem, not something
   * to silently truncate a sweep over (revisit with pagination if it is ever
   * hit). */
  static readonly FOLLOWUP_SWEEP_LIMIT = 1000;

  /** Every claim still awaiting an insurer response (pre-verdict statuses),
   * with its full status-history trail (for the `REGISTERED` clock start) and
   * — **filtered to the OPEN ones only** (`resolvedAt: null`) —  its follow-up
   * alerts, so the sweep's `followUpAlerts.length > 0` reads "already has an
   * open alert". Oldest first so the sweep chases the longest-waiting claims
   * first if it ever hits `FOLLOWUP_SWEEP_LIMIT` (the caller warns on that). */
  findClaimsAwaitingInsurerResponse(): Promise<
    Prisma.ClaimGetPayload<{
      include: {
        statusHistory: true;
        followUpAlerts: { where: { resolvedAt: null } };
        policy: { select: { insurerId: true } };
      };
    }>[]
  > {
    return this.prisma.client.claim.findMany({
      where: { status: { in: [...AWAITING_INSURER_STATUSES] } },
      include: {
        // Ordered, with the id as the tie-break: the sweep's fallback reads the LATEST row into
        // a state, and an unordered relation would let the database choose which one that is.
        statusHistory: { orderBy: [{ changedAt: 'asc' }, { id: 'asc' }] },
        followUpAlerts: { where: { resolvedAt: null } },
        /*
         * 🔴 WHICH COMPANY IS BEING CHASED — owner decision 200 ruling 2. The sweep measures a
         * company that has not acknowledged a claim, so the grace window it had runs on ITS
         * working days, and this is the only way to know which company that is.
         *
         * ⛔ ONE COLUMN. The claim's own `policyId` is already here; what the calendar needs is
         * the insurer behind it, and nothing else about the policy belongs in a sweep query.
         */
        policy: { select: { insurerId: true } },
      },
      orderBy: { createdAt: 'asc' },
      take: ClaimRepository.FOLLOWUP_SWEEP_LIMIT,
    });
  }

  /** Open follow-up alerts whose claim has since moved past the pre-verdict
   * stage — the insurer responded, so the alert is resolvable. */
  findOpenFollowUpAlertsForRespondedClaims(): Promise<
    Prisma.ClaimFollowUpAlertGetPayload<{
      include: { claim: { select: { id: true; status: true } } };
    }>[]
  > {
    return this.prisma.client.claimFollowUpAlert.findMany({
      where: {
        resolvedAt: null,
        claim: { status: { notIn: [...AWAITING_INSURER_STATUSES] } },
      },
      include: { claim: { select: { id: true, status: true } } },
      take: ClaimRepository.FOLLOWUP_SWEEP_LIMIT,
    });
  }

  /**
   * Raise a follow-up alert for a claim. The partial `UNIQUE ("claimId") WHERE
   * "resolvedAt" IS NULL` (migration `20260902190000`) is the race gate: a
   * concurrent sweep / re-run that already created the open alert makes this a
   * `P2002`, which the caller maps to "already alerted" (`created: false`).
   */
  async raiseFollowUpAlert(
    claimId: string,
    triggeredAt: Date,
  ): Promise<{ created: boolean; alert: ClaimFollowUpAlert | null }> {
    try {
      const alert = await this.prisma.client.claimFollowUpAlert.create({
        data: { claimId, triggeredAt },
      });
      return { created: true, alert };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        return { created: false, alert: null };
      }
      throw err;
    }
  }

  /** Stamp `resolvedAt` on one alert, conditional on it still being open
   * (0 rows => a concurrent resolve / sweep already did it — race-safe). */
  async resolveFollowUpAlert(
    alertId: string,
    resolvedAt: Date,
  ): Promise<number> {
    const { count } = await this.prisma.client.claimFollowUpAlert.updateMany({
      where: { id: alertId, resolvedAt: null },
      data: { resolvedAt },
    });
    return count;
  }

  // --- Process 28: claim settlement ------------------------------------

  /**
   * Create the one `Settlement` for a claim (`claimId @unique` -> `P2002` on a
   * duplicate, the caller maps it to 409). `approvedByUserId` is the officer
   * who recorded the four figures = the first approver; `netSettlement` is
   * `approvedAmount - deductible`, computed by the caller (never hand-entered).
   */
  createSettlement(input: {
    claimId: string;
    estimatedLoss: Prisma.Decimal;
    approvedAmount: Prisma.Decimal;
    deductible: Prisma.Decimal;
    netSettlement: Prisma.Decimal;
    brokerProcessedPayment: boolean;
    approvedByUserId: string;
  }): Promise<Settlement> {
    return this.prisma.client.settlement.create({
      data: {
        claimId: input.claimId,
        estimatedLoss: input.estimatedLoss,
        approvedAmount: input.approvedAmount,
        deductible: input.deductible,
        netSettlement: input.netSettlement,
        brokerProcessedPayment: input.brokerProcessedPayment,
        approvedByUserId: input.approvedByUserId,
      },
    });
  }

  /**
   * Stamp `Settlement.secondApproverUserId`, conditional on it not already
   * being set (`0 rows` => a concurrent second-approval won — the caller maps
   * that to 409). The `Settlement_maker_checker_distinct` CHECK (migration
   * `20260826091424`) is the DB backstop for the `assertDifferentActors` guard
   * the caller runs first.
   */
  async recordSettlementSecondApproval(
    settlementId: string,
    secondApproverUserId: string,
    /**
     * Part 4 — the declared combined-duty act, when the checker IS the maker in an office that has declared
     * COMBINED mode. Null on every ordinary two-person act, which is every one until an office declares it.
     * The column is what this pair's CHECK constraint reads: with it null, a self-approval is refused by the
     * database whatever the application decided.
     */
    combinedDutyActId: string | null = null,
  ): Promise<Settlement | null> {
    const { count } = await this.prisma.client.settlement.updateMany({
      where: { id: settlementId, secondApproverUserId: null },
      data: {
        secondApproverUserId,
        ...(combinedDutyActId === null ? {} : { combinedDutyActId }),
      },
    });
    if (count === 0) return null;
    return this.prisma.client.settlement.findUniqueOrThrow({
      where: { id: settlementId },
    });
  }

  // --- Process 29: claim closure -------------------------------------------

  /**
   * Stamp `Settlement.clientPaymentConfirmedAt` (the client's receipt of the
   * settlement payment), conditional on it not already being set — write-once.
   * `0 rows` => it was already confirmed (a concurrent confirm, or a re-call);
   * the caller reloads and compares, treating an identical value as an
   * idempotent no-op and a different one as a 409.
   */
  async confirmSettlementPayment(
    settlementId: string,
    clientPaymentConfirmedAt: Date,
  ): Promise<{ wrote: boolean; settlement: Settlement }> {
    const { count } = await this.prisma.client.settlement.updateMany({
      where: { id: settlementId, clientPaymentConfirmedAt: null },
      data: { clientPaymentConfirmedAt },
    });
    const settlement = await this.prisma.client.settlement.findUniqueOrThrow({
      where: { id: settlementId },
    });
    return { wrote: count === 1, settlement };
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
    const { count } = await this.prisma.client.claim.updateMany({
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
