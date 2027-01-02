import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { GateCompanyNoticeState } from '@prisma/client';
import {
  canReadAllPolicyOwners,
  isHeldBy,
  type VisibilityActor,
} from '../common/rbac-visibility.util';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantTransactionClient } from '../prisma/tenant-scope.extension';
import { COMPANY_NOTICE_SELECT } from './gate-policy.repository';
import type { GateParties } from './insurer-gate.repository';

type Db = TenantTransactionClient;

/** Whose policy it is in the office, for the list, the bell and who may act on it. */
export interface NoticePolicy {
  id: string;
  gatePolicyId: string | null;
  policyNumber: string | null;
  opportunityId: string | null;
  placedByUserId: string | null;
  customer: {
    id: string;
    legalName: string;
    customerNumber: number;
    ownerUserId: string;
  };
}

/** The office's own code for what the notice asks: a cancellation is not an endorsement. */
export const NOTICE_ANSWER_CODE = {
  cancellation: 'cancellation.create',
  change: 'endorsement.create',
} as const;

/** Whoever holds the policy, and whoever reads everybody's. */
export const mayReadNoticePolicy = (
  policy: NoticePolicy,
  actor: VisibilityActor,
): boolean =>
  isHeldBy(policy.customer, actor) ||
  policy.placedByUserId === actor.id ||
  canReadAllPolicyOwners(actor);

const DRAFT_SELECT = {
  id: true,
  gatePolicyId: true,
  gateChangeId: true,
  form: true,
  paperDocumentId: true,
  preparedByUserId: true,
  preparedByName: true,
  preparedAt: true,
  state: true,
  decidedAt: true,
  decidedByName: true,
  returnReason: true,
  returnSeenAt: true,
} as const satisfies Prisma.CompanyChangeDraftSelect;

export type ChangeDraftRow = Prisma.CompanyChangeDraftGetPayload<{
  select: typeof DRAFT_SELECT;
}>;

/**
 * MODULE 17 — what a company begins by itself (owner decision 247/1), and what waits at the company for
 * its second person (247/5). ⛔ The office's own endorsement is never in a `select` a company is given.
 */
@Injectable()
export class CompanyNoticeRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.client;
  }

  // ── the notice ───────────────────────────────────────────────────────────────────────────

  create(
    tx: Db,
    parties: GateParties,
    data: Omit<
      Prisma.GateCompanyNoticeUncheckedCreateInput,
      'officeOrganizationId' | 'companyOrganizationId' | 'gateRequestId'
    >,
  ) {
    return tx.gateCompanyNotice.create({
      data: {
        officeOrganizationId: parties.officeOrganizationId,
        companyOrganizationId: parties.companyOrganizationId,
        gateRequestId: parties.id,
        ...data,
      },
      select: { id: true },
    });
  }

  notice(id: string) {
    return this.db.gateCompanyNotice.findUnique({
      where: { id },
      select: {
        ...COMPANY_NOTICE_SELECT,
        sentByUserId: true,
        gateRequestId: true,
        officeOrganizationId: true,
        companyOrganizationId: true,
      },
    });
  }

  async forOffice(
    officeOrganizationId: string,
    state?: GateCompanyNoticeState,
  ) {
    return this.db.gateCompanyNotice.findMany({
      where: { officeOrganizationId, ...(state ? { state } : {}) },
      orderBy: [{ sentAt: 'desc' }, { id: 'asc' }],
      select: {
        ...COMPANY_NOTICE_SELECT,
        gateRequestId: true,
        gateRequest: {
          select: {
            insuranceLineCode: true,
            rfqInsurer: {
              select: {
                insurer: { select: { legalName: true, legalNameAr: true } },
              },
            },
          },
        },
      },
    });
  }

  /** The bell: what waits for an answer, for whoever holds the policy and may give one. */
  async countWaitingFor(
    officeOrganizationId: string,
    actor: VisibilityActor,
  ): Promise<number> {
    const { cancellation, change } = NOTICE_ANSWER_CODE;
    if (
      !actor.permissions.has(cancellation) &&
      !actor.permissions.has(change)
    ) {
      return 0;
    }
    const rows = await this.forOffice(officeOrganizationId, 'SENT');
    if (rows.length === 0) return 0;
    const policies = await this.officePolicies(
      rows.map((r) => r.gateRequestId),
    );
    return rows.filter((notice) => {
      const policy = policies.get(notice.gateRequestId);
      return (
        policy !== undefined &&
        actor.permissions.has(notice.isCancellation ? cancellation : change) &&
        mayReadNoticePolicy(policy, actor)
      );
    }).length;
  }

  answer(
    tx: Db,
    id: string,
    data: Prisma.GateCompanyNoticeUncheckedUpdateManyInput,
  ): Promise<{ count: number }> {
    return tx.gateCompanyNotice.updateMany({
      where: { id, state: 'SENT' },
      data,
    });
  }

  /** The office's policy of each request: the one its last accepted version stands on. */
  async officePolicies(
    gateRequestIds: readonly string[],
  ): Promise<Map<string, NoticePolicy>> {
    const versions = await this.db.gatePolicy.findMany({
      where: { gateRequestId: { in: [...gateRequestIds] } },
      select: { id: true, gateRequestId: true },
    });
    const requestOf = new Map(versions.map((v) => [v.id, v.gateRequestId]));
    const rows = await this.db.policy.findMany({
      where: { gatePolicyId: { in: versions.map((v) => v.id) } },
      select: {
        id: true,
        gatePolicyId: true,
        policyNumber: true,
        opportunityId: true,
        placedByUserId: true,
        customer: {
          select: {
            id: true,
            legalName: true,
            customerNumber: true,
            ownerUserId: true,
          },
        },
      },
    });
    return new Map(
      rows.map((row) => [requestOf.get(row.gatePolicyId ?? '') ?? '', row]),
    );
  }

  /** The office's own endorsement of a notice, where recording it was cut after that step. */
  endorsementOf(gateCompanyNoticeId: string) {
    return this.db.endorsement.findUnique({
      where: { gateCompanyNoticeId },
      select: { id: true },
    });
  }

  liveCancellationOf(policyId: string): Promise<number> {
    return this.db.endorsement.count({
      where: { policyId, changeType: 'cancellation', discardedAt: null },
    });
  }

  // ── the company's second person ──────────────────────────────────────────────────────────

  changeMode(organizationId: string) {
    return this.db.organization.findUnique({
      where: { id: organizationId },
      select: {
        changeApprovalMode: true,
        changeApprovalModeDeclaredAt: true,
        changeApprovalModeDeclaredByUserId: true,
      },
    });
  }

  setChangeMode(
    organizationId: string,
    mode: 'SEGREGATED' | 'COMBINED',
    declaredByUserId: string,
  ) {
    return this.db.organization.update({
      where: { id: organizationId },
      data: {
        changeApprovalMode: mode,
        changeApprovalModeDeclaredAt: new Date(),
        changeApprovalModeDeclaredByUserId: declaredByUserId,
      },
      select: { changeApprovalMode: true },
    });
  }

  createDraft(data: {
    gatePolicyId: string;
    gateChangeId: string | null;
    form: Prisma.InputJsonValue;
    paperDocumentId: string | null;
    preparedByUserId: string;
    preparedByName: string;
  }) {
    return this.db.companyChangeDraft.create({ data, select: { id: true } });
  }

  draft(id: string): Promise<ChangeDraftRow | null> {
    return this.db.companyChangeDraft.findUnique({
      where: { id },
      select: DRAFT_SELECT,
    });
  }

  waitingAnswerOf(gateChangeId: string): Promise<number> {
    return this.db.companyChangeDraft.count({
      where: { gateChangeId, state: 'WAITING' },
    });
  }

  /** What waits for a second person, and what came back to this one and he has not read yet. */
  drafts(userId: string): Promise<ChangeDraftRow[]> {
    return this.db.companyChangeDraft.findMany({
      where: {
        OR: [
          { state: 'WAITING' },
          {
            state: 'RETURNED',
            preparedByUserId: userId,
            decidedByUserId: { not: userId },
            returnSeenAt: null,
          },
        ],
      },
      orderBy: { preparedAt: 'asc' },
      select: DRAFT_SELECT,
    });
  }

  async draftsToAnswer(userId: string): Promise<number> {
    const rows = await this.drafts(userId);
    return rows.filter(
      (row) => row.state === 'RETURNED' || row.preparedByUserId !== userId,
    ).length;
  }

  /** In the act's own transaction: what was sent and the draft it came from are one step. */
  closeDraft(
    tx: Db,
    id: string,
    data: Prisma.CompanyChangeDraftUncheckedUpdateManyInput,
  ): Promise<{ count: number }> {
    return tx.companyChangeDraft.updateMany({
      where: { id, state: 'WAITING' },
      data: { ...data, decidedAt: new Date(), paperDocumentId: null },
    });
  }

  markReturnSeen(id: string, userId: string): Promise<{ count: number }> {
    return this.db.companyChangeDraft.updateMany({
      where: {
        id,
        state: 'RETURNED',
        preparedByUserId: userId,
        returnSeenAt: null,
      },
      data: { returnSeenAt: new Date() },
    });
  }

  transaction<T>(work: (tx: Db) => Promise<T>): Promise<T> {
    return this.prisma.client.$transaction((tx) => work(tx));
  }
}
