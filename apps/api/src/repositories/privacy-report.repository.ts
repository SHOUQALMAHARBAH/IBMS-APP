import { Injectable } from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { todayInJordan } from '../modules/regulatory-returns/regulatory-shared';
import { PrismaService } from '../prisma/prisma.service';

/** From its first instant to the first instant after it. */
export interface Span {
  from: Date;
  before: Date;
}
const inSpan = (span: Span) => ({ gte: span.from, lt: span.before });
/** The same period for a column that holds a day and no hour. */
const inDaysOf = (span: Span) => ({
  gte: todayInJordan(span.from),
  lt: todayInJordan(span.before),
});

const AGREEMENT_IN_FORCE = (at: Date): Prisma.VendorWhereInput => ({
  dataProcessingAgreements: {
    some: {
      signedAt: { not: null },
      OR: [{ expiresAt: null }, { expiresAt: { gt: at } }],
    },
  },
});

/** PRIV-STD-01, 6.7 — the reports as they were issued, and every count the indicators ask of the records. */
@Injectable()
export class PrivacyReportRepository {
  constructor(private readonly prisma: PrismaService) {}

  private get db() {
    return this.prisma.client;
  }

  // ---------------------------------------------------------------- the reports

  list() {
    return this.db.privacyStatusReport.findMany({
      select: {
        id: true,
        periodStart: true,
        periodEnd: true,
        issuedAt: true,
        issuedByUserId: true,
      },
      orderBy: { periodEnd: 'desc' },
    });
  }

  find(id: string) {
    return this.db.privacyStatusReport.findUnique({ where: { id } });
  }

  async namesOf(userIds: readonly string[]): Promise<Map<string, string>> {
    const users = await this.db.user.findMany({
      where: { id: { in: [...userIds] } },
      select: { id: true, fullName: true },
    });
    return new Map(users.map((u) => [u.id, u.fullName]));
  }

  lastEnd(): Promise<{ periodEnd: Date } | null> {
    return this.db.privacyStatusReport.findFirst({
      orderBy: { periodEnd: 'desc' },
      select: { periodEnd: true },
    });
  }

  /** The day the office began here: its first report is counted from it. */
  async officeSince(organizationId: string): Promise<Date | null> {
    const office = await this.db.organization.findUnique({
      where: { id: organizationId },
      select: { createdAt: true },
    });
    return office?.createdAt ?? null;
  }

  create(
    data: Omit<Prisma.PrivacyStatusReportUncheckedCreateInput, 'id'>,
  ): Promise<{ id: string }> {
    return this.db.privacyStatusReport.create({ data, select: { id: true } });
  }

  // ------------------------------------------------------- what the records answer

  async formsCompleted(span: Span) {
    const where: Prisma.FilledFormWhereInput = {
      applicationKind: { not: null },
      state: { in: ['COMPLETE', 'SIGNED'] },
      completedAt: inSpan(span),
    };
    const [total, count] = await Promise.all([
      this.db.filledForm.count({ where }),
      this.db.filledForm.count({
        where: {
          ...where,
          customer: { privacyNoticeDeliveries: { some: { state: 'TOLD' } } },
        },
      }),
    ]);
    return { count, total };
  }

  async sampledForms(span: Span) {
    const where: Prisma.PrivacySampleItemWhereInput = {
      sample: { kind: 'APPLICATION_FORMS' },
      checkedAt: inSpan(span),
    };
    const [total, count] = await Promise.all([
      this.db.privacySampleItem.count({
        where: { ...where, result: { not: null } },
      }),
      this.db.privacySampleItem.count({
        where: { ...where, result: 'FAULT_FOUND' },
      }),
    ]);
    return { count, total };
  }

  /** Whoever a review of access found with more than he needs, and whether a role or a temporary permission of his was ended since. */
  async accessFaults(span: Span) {
    const items = await this.db.accessRecertificationItem.findMany({
      where: {
        decision: { in: ['revoked', 'changed'] },
        reviewedAt: inSpan(span),
      },
      select: { subjectUserId: true, createdAt: true },
    });
    const ended = await Promise.all(
      items.map(async ({ subjectUserId: userId, createdAt }) => {
        const since = { gte: createdAt };
        const [roles, temporary] = await Promise.all([
          this.db.userRoleAssignment.count({
            where: { userId, revokedAt: since },
          }),
          this.db.temporaryPermission.count({
            where: { userId, endedAt: since },
          }),
        ]);
        return roles + temporary;
      }),
    );
    return {
      total: items.length,
      count: ended.filter((rows) => rows > 0).length,
    };
  }

  leavers(span: Span) {
    return this.db.accessDeprovisioningChecklist.findMany({
      where: { triggeredAt: inSpan(span) },
      select: { triggeredAt: true, systemAccessRevokedAt: true },
    });
  }

  /** The deadlines of one kind that were met, or ran out, in the period. An office may warn in several steps: one deadline still. */
  async deadlines(workflow: string, span: Span) {
    const rows = await this.db.slaTimer.findMany({
      where: {
        OR: [
          { workflowName: workflow },
          { workflowName: { startsWith: `${workflow}::` } },
        ],
        AND: {
          OR: [
            { resolvedAt: inSpan(span) },
            { resolvedAt: null, dueAt: inSpan(span) },
          ],
        },
      },
      select: {
        entityId: true,
        createdAt: true,
        dueAt: true,
        resolvedAt: true,
      },
    });
    const one = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const key = `${row.entityId}|${Math.round(row.createdAt.getTime() / 60_000)}`;
      const known = one.get(key);
      if (!known || known.dueAt < row.dueAt) one.set(key, row);
    }
    return [...one.values()];
  }

  activeVendorIds(): Promise<{ id: string }[]> {
    return this.db.vendor.findMany({
      where: { accessRevokedAt: null },
      select: { id: true },
    });
  }

  async marketingUnchecked(span: Span) {
    const where: Prisma.CommunicationLogWhereInput = {
      isMarketing: true,
      direction: 'OUTBOUND',
      sentAt: inSpan(span),
    };
    return this.db.communicationLog.count({
      where: { ...where, consentRecordId: null },
    });
  }

  /** Requests answered in the period, and those whose day came in it with no answer. */
  subjectRequests(span: Span) {
    return this.db.dataSubjectRequest.findMany({
      where: {
        OR: [
          { closedAt: inSpan(span) },
          { closedAt: null, slaDueAt: inSpan(span) },
        ],
      },
      select: { slaDueAt: true, closedAt: true, answeredOn: true },
    });
  }

  referrals(span: Span) {
    return this.db.dataSubjectRequest.findMany({
      where: { referredToDpoAt: inSpan(span) },
      select: { receivedAt: true, referredToDpoAt: true },
    });
  }

  sharesApproved(span: Span) {
    return this.db.dataSharingApproval.findMany({
      where: { approvedByUserId: { not: null }, decidedAt: inSpan(span) },
      select: { channel: true, classification: true },
    });
  }

  async departmentsReviewed(span: Span) {
    const active: Prisma.DepartmentWhereInput = { deactivatedAt: null };
    const [total, count] = await Promise.all([
      this.db.department.count({ where: active }),
      this.db.department.count({
        where: {
          ...active,
          privacyRounds: {
            some: {
              kind: {
                in: ['PAPER_RECORDS_REVIEW', 'ELECTRONIC_RECORDS_REVIEW'],
              },
              doneOn: inDaysOf(span),
            },
          },
        },
      }),
    ]);
    return { count, total };
  }

  batchesExecuted(span: Span) {
    return this.db.disposalBatch.findMany({
      where: { executedAt: inSpan(span) },
      select: {
        dpoApprovedAt: true,
        executedAt: true,
        slaDueAt: true,
        certificateOfDestruction: { select: { id: true } },
      },
    });
  }

  batchesOverdue(span: Span): Promise<number> {
    return this.db.disposalBatch.count({
      where: { executedAt: null, slaDueAt: inSpan(span) },
    });
  }

  criticalContained(span: Span) {
    return this.db.incidentReport.findMany({
      where: { severity: 'critical', containedAt: inSpan(span) },
      select: { discoveredAt: true, reportedAt: true, containedAt: true },
    });
  }

  materialIncidents(span: Span) {
    return this.db.incidentReport.findMany({
      where: { classification: 'MATERIAL', discoveredAt: inSpan(span) },
      select: {
        discoveredAt: true,
        seriousHarmLikely: true,
        notices: { select: { party: true, givenAt: true } },
      },
    });
  }

  async incidentsClosed(span: Span) {
    const where = { closedAt: inSpan(span) };
    const [total, count] = await Promise.all([
      this.db.incidentReport.count({ where }),
      this.db.incidentReport.count({
        where: { ...where, rootCauseAnalysis: { not: null } },
      }),
    ]);
    return { count, total };
  }

  async riskyVendors(at: Date) {
    const where: Prisma.VendorWhereInput = {
      accessRevokedAt: null,
      riskTier: { in: ['medium', 'high'] },
    };
    const [total, signed] = await Promise.all([
      this.db.vendor.count({ where }),
      this.db.vendor.count({ where: { ...where, ...AGREEMENT_IN_FORCE(at) } }),
    ]);
    return { total, signed };
  }

  /** The notices in force, one per touchpoint, and whether all of them were reviewed in the period. */
  async noticesReviewed(span: Span) {
    const [latest, round] = await Promise.all([
      this.db.privacyNotice.findMany({
        distinct: ['touchpoint'],
        orderBy: [{ touchpoint: 'asc' }, { versionNumber: 'desc' }],
        select: { publishedAt: true, legallyReviewedAt: true },
      }),
      this.db.privacyRound.count({
        where: { kind: 'NOTICES_REVIEW', doneOn: inDaysOf(span) },
      }),
    ]);
    const recent = (at: Date | null) =>
      at !== null && at >= span.from && at < span.before;
    return {
      total: latest.length,
      count: latest.filter(
        (n) =>
          round > 0 || recent(n.publishedAt) || recent(n.legallyReviewedAt),
      ).length,
    };
  }

  async assetsConfirmed() {
    const [total, count] = await Promise.all([
      this.db.informationAsset.count(),
      this.db.informationAsset.count({
        where: { lastReviewedOn: { not: null } },
      }),
    ]);
    return { count, total };
  }

  transfersWithoutBasis(span: Span): Promise<number> {
    return this.db.crossBorderTransferRecord.count({
      where: { transferredAt: inSpan(span), legalBasis: '' },
    });
  }
}
