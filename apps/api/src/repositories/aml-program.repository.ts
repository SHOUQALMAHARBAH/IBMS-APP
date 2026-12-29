import { Injectable } from '@nestjs/common';
import type { AmlOfficerRole, Prisma, SuspicionDecision } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { SYSTEM_ACCOUNT_EMAIL } from '../common/org-context/per-organization.runner';
import { storeUploadedFile } from './document.repository';
import { addMonths } from '../modules/regulatory-returns/regulatory-returns.config';

/** Thrown inside a transaction to undo a stored file whose record was not written. */
class StaleWriteRollback extends Error {
  constructor() {
    super('stale write — rolled back');
  }
}

function staleAs<T>(fallback: T) {
  return (err: unknown): T => {
    if (err instanceof StaleWriteRollback) return fallback;
    throw err;
  };
}

export interface StoredPaperInput {
  fileName: string;
  contentType: string;
  bytes: Buffer;
}

const OFFICER_SELECT = {
  id: true,
  role: true,
  userId: true,
  startedOn: true,
  cbjNonObjectionOn: true,
  nonObjectionDocumentId: true,
  unitNotifiedOn: true,
  cbjNotifiedOn: true,
  endedOn: true,
  endNonObjectionOn: true,
  endUnitNotifiedOn: true,
  endCbjNotifiedOn: true,
  recordedByUserId: true,
  recordedAt: true,
  updatedAt: true,
} satisfies Prisma.AmlOfficerDesignationSelect;

export type OfficerRow = Prisma.AmlOfficerDesignationGetPayload<{
  select: typeof OFFICER_SELECT;
}>;

const ASSESSMENT_SELECT = {
  id: true,
  periodFrom: true,
  periodTo: true,
  documentId: true,
  approvedByName: true,
  approvedOn: true,
  submittedOn: true,
  recordedByUserId: true,
  recordedAt: true,
  updatedAt: true,
} satisfies Prisma.AmlRiskAssessmentSelect;

export type AssessmentRow = Prisma.AmlRiskAssessmentGetPayload<{
  select: typeof ASSESSMENT_SELECT;
}>;

const SUSPICION_SELECT = {
  id: true,
  customerId: true,
  customer: { select: { id: true, legalName: true, blockedOn: true } },
  subjectName: true,
  description: true,
  reportedByUserId: true,
  reportedAt: true,
  decision: true,
  decisionReason: true,
  decidedByUserId: true,
  decidedAt: true,
  unitNotifiedAt: true,
  unitNotifiedBy: true,
  unitFormDocumentId: true,
  updatedAt: true,
} satisfies Prisma.SuspicionReportSelect;

export type SuspicionRow = Prisma.SuspicionReportGetPayload<{
  select: typeof SUSPICION_SELECT;
}>;

/** «خمس سنوات على الأقل», the same figure `customer_erasure_standing()` counts a report's own days by. */
export const REPORT_KEPT_MONTHS = 60;

export type SuspicionListState = 'awaiting' | 'decided' | 'keeping';

function suspicionWhere(
  state: SuspicionListState | undefined,
): Prisma.SuspicionReportWhereInput {
  if (state === 'awaiting') return { decision: null };
  if (state === 'decided') return { decision: { not: null } };
  if (state === 'keeping') {
    // MODULE 11: the relationship ended five years ago, and this report is still inside its own five.
    const fiveYearsAgo = addMonths(new Date(), -REPORT_KEPT_MONTHS);
    return {
      customer: { blockedOn: { lte: fiveYearsAgo } },
      OR: [
        { decision: null },
        { decision: 'NOTIFY_UNIT', unitNotifiedAt: null },
        { unitNotifiedAt: { gt: fiveYearsAgo } },
        { unitNotifiedAt: null, decidedAt: { gt: fiveYearsAgo } },
      ],
    };
  }
  return {};
}

/**
 * MODULE 15 part 3 — the rows of the anti-money-laundering programme.
 *
 * 🔴 ART. 16/ج: the CONTENT of `SuspicionReport` and `SuspicionReportEvent` is read by THIS
 * repository and by nothing else — no other repository includes or joins them, which is what
 * keeps a suspicion out of the customer's file, search, exports and the ordinary audit view. The
 * one reader outside it is the bell's COUNT of undecided reports, shown only to a holder of
 * `suspicion.manage` (`notification.repository.ts`).
 */
@Injectable()
export class AmlProgramRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Shared lookups ──────────────────────────────────────────────────────────────────────

  async userNames(ids: readonly string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.client.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, fullName: true },
    });
    return new Map(rows.map((row) => [row.id, row.fullName]));
  }

  /** Who may be named officer or deputy: an ACTIVE user of this office, never the system account. */
  activeUsers(): Promise<{ id: string; fullName: string }[]> {
    return this.prisma.client.user.findMany({
      where: { isActive: true, email: { not: SYSTEM_ACCOUNT_EMAIL } },
      select: { id: true, fullName: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take: 500,
    });
  }

  async isActiveUser(id: string): Promise<boolean> {
    return (
      (await this.prisma.client.user.count({
        where: { id, isActive: true, email: { not: SYSTEM_ACCOUNT_EMAIL } },
      })) === 1
    );
  }

  findCustomer(id: string) {
    return this.prisma.client.customer.findUnique({
      where: { id },
      select: { id: true, legalName: true, ownerUserId: true },
    });
  }

  documentNames(
    ids: readonly string[],
  ): Promise<{ id: string; fileName: string }[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.client.document.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, fileName: true },
    });
  }

  // ─── Item 12 — the notification officer and his deputy ───────────────────────────────────

  officers(): Promise<OfficerRow[]> {
    return this.prisma.client.amlOfficerDesignation.findMany({
      select: OFFICER_SELECT,
      orderBy: [{ startedOn: 'desc' }, { recordedAt: 'desc' }, { id: 'asc' }],
      take: 200,
    });
  }

  findOfficer(id: string): Promise<OfficerRow | null> {
    return this.prisma.client.amlOfficerDesignation.findUnique({
      where: { id },
      select: OFFICER_SELECT,
    });
  }

  inPost(role: AmlOfficerRole): Promise<OfficerRow | null> {
    return this.prisma.client.amlOfficerDesignation.findFirst({
      where: { role, endedOn: null },
      select: OFFICER_SELECT,
    });
  }

  /**
   * Names a person for a role. Whoever is in post for that role is ended on the new start date
   * IN THE SAME TRANSACTION, and the write that ends him is conditional on his still being in
   * post — so two designations racing for one role cannot both land: the partial unique index
   * `AmlOfficerDesignation_one_in_post` refuses the second.
   */
  designate(input: {
    role: AmlOfficerRole;
    userId: string;
    startedOn: Date;
    cbjNonObjectionOn: Date | null;
    unitNotifiedOn: Date | null;
    cbjNotifiedOn: Date | null;
    file: StoredPaperInput | null;
    recordedByUserId: string;
  }): Promise<{ created: OfficerRow; endedId: string | null }> {
    return this.prisma.client.$transaction(async (tx) => {
      const current = await tx.amlOfficerDesignation.findFirst({
        where: { role: input.role, endedOn: null },
        select: { id: true },
      });
      if (current !== null) {
        await tx.amlOfficerDesignation.updateMany({
          where: { id: current.id, endedOn: null },
          data: { endedOn: input.startedOn },
        });
      }
      const stored = input.file
        ? await storeUploadedFile(tx, {
            category: 'AML_OFFICER_NON_OBJECTION',
            ...input.file,
            uploadedByUserId: input.recordedByUserId,
          })
        : null;
      const created = await tx.amlOfficerDesignation.create({
        data: {
          role: input.role,
          userId: input.userId,
          startedOn: input.startedOn,
          cbjNonObjectionOn: input.cbjNonObjectionOn,
          nonObjectionDocumentId: stored?.id ?? null,
          unitNotifiedOn: input.unitNotifiedOn,
          cbjNotifiedOn: input.cbjNotifiedOn,
          recordedByUserId: input.recordedByUserId,
        },
        select: OFFICER_SELECT,
      });
      return { created, endedId: current?.id ?? null };
    });
  }

  /**
   * Records the later facts of a designation — written only if the row is still as the editor
   * opened it. `null` means somebody else changed it first and nothing was written.
   */
  updateOfficerIfUnchanged(
    id: string,
    openedAt: Date,
    data: Prisma.AmlOfficerDesignationUncheckedUpdateManyInput,
    file: (StoredPaperInput & { uploadedByUserId: string }) | null,
  ): Promise<OfficerRow | null> {
    return this.prisma.client
      .$transaction(async (tx) => {
        const stored = file
          ? await storeUploadedFile(tx, {
              category: 'AML_OFFICER_NON_OBJECTION',
              fileName: file.fileName,
              contentType: file.contentType,
              bytes: file.bytes,
              uploadedByUserId: file.uploadedByUserId,
            })
          : null;
        const written = await tx.amlOfficerDesignation.updateMany({
          where: { id, updatedAt: openedAt },
          data: stored ? { ...data, nonObjectionDocumentId: stored.id } : data,
        });
        // A refused write takes its stored file back with it: a paper nothing names is not kept.
        if (written.count !== 1) throw new StaleWriteRollback();
        return tx.amlOfficerDesignation.findUnique({
          where: { id },
          select: OFFICER_SELECT,
        });
      })
      .catch(staleAs<OfficerRow | null>(null));
  }

  // ─── Item 15 — the yearly risk assessment ────────────────────────────────────────────────

  assessments(): Promise<AssessmentRow[]> {
    return this.prisma.client.amlRiskAssessment.findMany({
      select: ASSESSMENT_SELECT,
      orderBy: [{ periodTo: 'desc' }, { recordedAt: 'desc' }, { id: 'asc' }],
      take: 200,
    });
  }

  findAssessment(id: string): Promise<AssessmentRow | null> {
    return this.prisma.client.amlRiskAssessment.findUnique({
      where: { id },
      select: ASSESSMENT_SELECT,
    });
  }

  /** The end of the latest period assessed, or `null` when none was ever recorded. */
  async lastAssessedPeriodEnd(): Promise<Date | null> {
    const row = await this.prisma.client.amlRiskAssessment.findFirst({
      select: { periodTo: true },
      orderBy: [{ periodTo: 'desc' }],
    });
    return row?.periodTo ?? null;
  }

  createAssessment(input: {
    periodFrom: Date;
    periodTo: Date;
    approvedByName: string;
    approvedOn: Date;
    submittedOn: Date | null;
    file: StoredPaperInput;
    recordedByUserId: string;
  }): Promise<AssessmentRow> {
    return this.prisma.client.$transaction(async (tx) => {
      const stored = await storeUploadedFile(tx, {
        category: 'AML_RISK_ASSESSMENT',
        ...input.file,
        uploadedByUserId: input.recordedByUserId,
      });
      return tx.amlRiskAssessment.create({
        data: {
          periodFrom: input.periodFrom,
          periodTo: input.periodTo,
          documentId: stored.id,
          approvedByName: input.approvedByName,
          approvedOn: input.approvedOn,
          submittedOn: input.submittedOn,
          recordedByUserId: input.recordedByUserId,
        },
        select: ASSESSMENT_SELECT,
      });
    });
  }

  /** The submission date, written once: `false` when one is already on the record. */
  async recordSubmission(id: string, submittedOn: Date): Promise<boolean> {
    const written = await this.prisma.client.amlRiskAssessment.updateMany({
      where: { id, submittedOn: null },
      data: { submittedOn },
    });
    return written.count === 1;
  }

  // ─── Item 13 — suspicion reports ─────────────────────────────────────────────────────────

  /** The report and the first line of its own trail, together. Returns nothing to the caller. */
  async createSuspicionReport(input: {
    customerId: string | null;
    subjectName: string | null;
    description: string;
    reportedByUserId: string;
  }): Promise<void> {
    await this.prisma.client.$transaction(async (tx) => {
      const report = await tx.suspicionReport.create({
        data: input,
        select: { id: true },
      });
      await tx.suspicionReportEvent.create({
        data: {
          reportId: report.id,
          kind: 'REPORTED',
          byUserId: input.reportedByUserId,
        },
      });
    });
  }

  countSuspicionReports(state?: SuspicionListState): Promise<number> {
    return this.prisma.client.suspicionReport.count({
      where: suspicionWhere(state),
    });
  }

  pageSuspicionReports(
    state: SuspicionListState | undefined,
    window: { take: number; skip: number },
  ): Promise<SuspicionRow[]> {
    return this.prisma.client.suspicionReport.findMany({
      where: suspicionWhere(state),
      select: SUSPICION_SELECT,
      orderBy: [{ reportedAt: 'desc' }, { id: 'asc' }],
      take: window.take,
      skip: window.skip,
    });
  }

  findSuspicionReport(id: string): Promise<SuspicionRow | null> {
    return this.prisma.client.suspicionReport.findUnique({
      where: { id },
      select: SUSPICION_SELECT,
    });
  }

  suspicionEvents(reportId: string) {
    return this.prisma.client.suspicionReportEvent.findMany({
      where: { reportId },
      select: { id: true, kind: true, byUserId: true, at: true },
      orderBy: [{ at: 'asc' }, { id: 'asc' }],
      take: 500,
    });
  }

  async recordSuspicionEvent(
    reportId: string,
    kind: string,
    byUserId: string,
  ): Promise<void> {
    await this.prisma.client.suspicionReportEvent.create({
      data: { reportId, kind, byUserId },
    });
  }

  /**
   * The officer's decision, written ONCE: the write is conditional on the report still being
   * undecided, so two deciders cannot both land. `false` means it was already decided.
   */
  decideSuspicionReport(input: {
    id: string;
    decision: SuspicionDecision;
    reason: string | null;
    decidedByUserId: string;
    decidedAt: Date;
  }): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const written = await tx.suspicionReport.updateMany({
        where: { id: input.id, decision: null },
        data: {
          decision: input.decision,
          decisionReason: input.reason,
          decidedByUserId: input.decidedByUserId,
          decidedAt: input.decidedAt,
        },
      });
      if (written.count !== 1) return false;
      await tx.suspicionReportEvent.create({
        data: {
          reportId: input.id,
          kind: 'DECIDED',
          byUserId: input.decidedByUserId,
        },
      });
      return true;
    });
  }

  /**
   * When and how the Unit was notified, with the filled copy of the Unit's own form — written
   * ONCE, only on a report decided to be notified. `false` means the write did not apply.
   */
  recordUnitNotice(input: {
    id: string;
    notifiedAt: Date;
    notifiedBy: string;
    file: StoredPaperInput | null;
    byUserId: string;
  }): Promise<boolean> {
    return this.prisma.client
      .$transaction(async (tx) => {
        const stored = input.file
          ? await storeUploadedFile(tx, {
              category: 'SUSPICION_UNIT_FORM',
              classification: 'HIGHLY_CONFIDENTIAL',
              ...input.file,
              uploadedByUserId: input.byUserId,
            })
          : null;
        const written = await tx.suspicionReport.updateMany({
          where: {
            id: input.id,
            decision: 'NOTIFY_UNIT',
            unitNotifiedAt: null,
          },
          data: {
            unitNotifiedAt: input.notifiedAt,
            unitNotifiedBy: input.notifiedBy,
            unitFormDocumentId: stored?.id ?? null,
          },
        });
        if (written.count !== 1) throw new StaleWriteRollback();
        await tx.suspicionReportEvent.create({
          data: {
            reportId: input.id,
            kind: 'UNIT_NOTIFIED',
            byUserId: input.byUserId,
          },
        });
        return true;
      })
      .catch(staleAs(false));
  }
}
