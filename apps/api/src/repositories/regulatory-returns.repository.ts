import { Injectable } from '@nestjs/common';
import type {
  DocumentCategory,
  InsurerViolationKind,
  Prisma,
  RegulatorCorrespondenceDirection,
  RegulatorSubmissionKind,
  TrainingKind,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { SYSTEM_ACCOUNT_EMAIL } from '../common/org-context/per-organization.runner';
import { storeUploadedFile } from './document.repository';
import { INSURER_IDENTITY_SELECT } from './insurer-identity';
import { INSURANCE_LINE_NAME_INCLUDE } from './insurance-line-names';
import type { RecordPaper } from '../common/record-paper.util';

/**
 * MODULE 12 parts 2 and 3 — every read and write of the training register and of what the
 * Central Bank is given. All through the tenant-scoped client: each table is under forced
 * row-level security with one policy, so an office reads and writes its own rows only.
 */

const COURSE_SELECT = {
  id: true,
  employeeId: true,
  kind: true,
  title: true,
  provider: true,
  startsOn: true,
  endsOn: true,
  hours: true,
  content: true,
  certificateDocumentId: true,
  dueAt: true,
  completedAt: true,
  movedFromSecurityAwarenessId: true,
  recordedByUserId: true,
  recordedAt: true,
  withdrawnAt: true,
  withdrawnReason: true,
  withdrawnByUserId: true,
} satisfies Prisma.TrainingCourseSelect;

export type CourseRow = Prisma.TrainingCourseGetPayload<{
  select: typeof COURSE_SELECT;
}>;

const STATEMENT_POLICY_SELECT = {
  id: true,
  policyNumber: true,
  customerId: true,
  customer: { select: { legalName: true } },
  insurerId: true,
  insurer: { select: INSURER_IDENTITY_SELECT },
  insuranceLine: true,
  insuranceLineId: true,
  officeInsuranceLineId: true,
  insuranceLine_managed: {
    select: { nameEn: true, nameAr: true, category: true },
  },
  officeInsuranceLine: {
    select: { nameEn: true, nameAr: true, category: true },
  },
  issuedPremium: true,
  inceptionDate: true,
  expiryDate: true,
  createdAt: true,
  status: true,
} satisfies Prisma.PolicySelect;

export type StatementPolicyRow = Prisma.PolicyGetPayload<{
  select: typeof STATEMENT_POLICY_SELECT;
}>;

// The shared include must stay a subset of what the statement selects.
void INSURANCE_LINE_NAME_INCLUDE;

@Injectable()
export class RegulatoryReturnsRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ── people ────────────────────────────────────────────────────────────────────────────

  async userNames(
    ids: readonly (string | null | undefined)[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.client.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, fullName: true },
    });
    return new Map(rows.map((row) => [row.id, row.fullName]));
  }

  /** The office's people — the ones still working there, plus anyone with a course on record. */
  employees() {
    return this.prisma.client.employee.findMany({
      select: {
        id: true,
        fullName: true,
        position: true,
        licensedRole: true,
        cbjApprovalStatus: true,
        hireDate: true,
        terminationDate: true,
      },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take: 2000,
    });
  }

  async employeeExists(id: string): Promise<boolean> {
    return (await this.prisma.client.employee.count({ where: { id } })) > 0;
  }

  // ── office settings ───────────────────────────────────────────────────────────────────

  setting() {
    return this.prisma.client.officeRegulatorySetting.findFirst({
      select: {
        id: true,
        financialYearEndMonth: true,
        financialYearEndDay: true,
        insurerConcentrationSharePercent: true,
        updatedAt: true,
      },
    });
  }

  async saveSetting(
    data: {
      financialYearEndMonth?: number | null;
      financialYearEndDay?: number | null;
      insurerConcentrationSharePercent?: string | null;
    },
    actorUserId: string,
  ): Promise<void> {
    const existing = await this.prisma.client.officeRegulatorySetting.findFirst(
      { select: { id: true } },
    );
    if (existing) {
      await this.prisma.client.officeRegulatorySetting.update({
        where: { id: existing.id },
        data: { ...data, updatedByUserId: actorUserId },
      });
    } else {
      await this.prisma.client.officeRegulatorySetting.create({
        data: { ...data, updatedByUserId: actorUserId },
      });
    }
  }

  // ── training ──────────────────────────────────────────────────────────────────────────

  courses(): Promise<CourseRow[]> {
    return this.prisma.client.trainingCourse.findMany({
      select: COURSE_SELECT,
      orderBy: [{ endsOn: 'desc' }, { recordedAt: 'desc' }, { id: 'asc' }],
      take: 20_000,
    });
  }

  findCourse(id: string): Promise<CourseRow | null> {
    return this.prisma.client.trainingCourse.findUnique({
      where: { id },
      select: COURSE_SELECT,
    });
  }

  createCourse(input: {
    employeeId: string;
    kind: TrainingKind;
    title: string;
    provider: string | null;
    startsOn: Date | null;
    endsOn: Date;
    hours: string;
    content: string | null;
    certificate: RecordPaper | null;
    actorUserId: string;
  }): Promise<CourseRow> {
    return this.prisma.client.$transaction(async (tx) => {
      const document = input.certificate
        ? await storeUploadedFile(tx, {
            category: 'TRAINING_CERTIFICATE',
            fileName: input.certificate.fileName,
            contentType: input.certificate.contentType,
            bytes: input.certificate.bytes,
            uploadedByUserId: input.actorUserId,
          })
        : null;
      return tx.trainingCourse.create({
        data: {
          employeeId: input.employeeId,
          kind: input.kind,
          title: input.title,
          provider: input.provider,
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          hours: input.hours,
          content: input.content,
          certificateDocumentId: document?.id ?? null,
          // The course is over on its last day: the person's own page reads this as «completed».
          completedAt: input.endsOn,
          recordedByUserId: input.actorUserId,
        },
        select: COURSE_SELECT,
      });
    });
  }

  /** Once only: a course already withdrawn matches nothing. */
  async withdrawCourse(
    id: string,
    reason: string,
    actorUserId: string,
  ): Promise<boolean> {
    const res = await this.prisma.client.trainingCourse.updateMany({
      where: { id, withdrawnAt: null },
      data: {
        withdrawnAt: new Date(),
        withdrawnReason: reason,
        withdrawnByUserId: actorUserId,
      },
    });
    return res.count === 1;
  }

  // ── what was sent to the Central Bank ─────────────────────────────────────────────────

  submissions(year: number) {
    return this.prisma.client.regulatorSubmission.findMany({
      where: { year },
      orderBy: [{ sentOn: 'asc' }, { recordedAt: 'asc' }],
    });
  }

  findSubmission(id: string) {
    return this.prisma.client.regulatorSubmission.findUnique({ where: { id } });
  }

  createSubmission(input: {
    kind: RegulatorSubmissionKind;
    year: number;
    sentOn: Date;
    note: string | null;
    paper: RecordPaper;
    actorUserId: string;
  }) {
    return this.prisma.client.$transaction(async (tx) => {
      const document = await storeUploadedFile(tx, {
        category: 'REGULATORY_RECORD_PAPER',
        fileName: input.paper.fileName,
        contentType: input.paper.contentType,
        bytes: input.paper.bytes,
        uploadedByUserId: input.actorUserId,
      });
      return tx.regulatorSubmission.create({
        data: {
          kind: input.kind,
          year: input.year,
          sentOn: input.sentOn,
          note: input.note,
          documentId: document.id,
          recordedByUserId: input.actorUserId,
        },
      });
    });
  }

  async documentNames(ids: readonly string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map<string, string>();
    const rows = await this.prisma.client.document.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, fileName: true },
    });
    return new Map<string, string>(rows.map((row) => [row.id, row.fileName]));
  }

  // ── the yearly statement ──────────────────────────────────────────────────────────────

  /**
   * The contracts the statement counts: EXACTLY the set the portfolio analysis counts — every
   * policy that carries an issued premium, whatever its state. The equality test in
   * `module-12.e2e-spec.ts` holds the two together.
   */
  statementPolicies(): Promise<StatementPolicyRow[]> {
    return this.prisma.client.policy.findMany({
      where: { issuedPremium: { not: null } },
      select: STATEMENT_POLICY_SELECT,
      orderBy: [{ inceptionDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      take: 100_000,
    });
  }

  /** The policies the given commission entries stand on — whether or not they carry a premium. */
  commissionEntries(entryIds: readonly string[]) {
    if (entryIds.length === 0) return Promise.resolve([]);
    return this.prisma.client.commissionLedgerEntry.findMany({
      where: { id: { in: [...entryIds] } },
      select: {
        id: true,
        amount: true,
        policy: { select: STATEMENT_POLICY_SELECT },
      },
    });
  }

  concentrationReasons(year: number) {
    return this.prisma.client.insurerConcentrationReason.findMany({
      where: { year },
      orderBy: [{ writtenAt: 'asc' }],
    });
  }

  createConcentrationReason(input: {
    year: number;
    reason: string;
    insurerCountAtWriting: number;
    topSharePercentAtWriting: string | null;
    thresholdPercentAtWriting: string | null;
    actorUserId: string;
  }) {
    return this.prisma.client.insurerConcentrationReason.create({
      data: {
        year: input.year,
        reason: input.reason,
        insurerCountAtWriting: input.insurerCountAtWriting,
        topSharePercentAtWriting: input.topSharePercentAtWriting,
        thresholdPercentAtWriting: input.thresholdPercentAtWriting,
        writtenByUserId: input.actorUserId,
      },
    });
  }

  // ── licensed lines and branches ───────────────────────────────────────────────────────

  /** The licence term in force today, or the latest one — with the lines it covers. */
  currentLicence() {
    return this.prisma.client.brokerLicense.findFirst({
      orderBy: [{ expiresAt: 'desc' }, { id: 'asc' }],
      select: {
        id: true,
        licenseNumber: true,
        issuedAt: true,
        expiresAt: true,
        scopeLines: {
          select: {
            id: true,
            createdAt: true,
            insuranceLineId: true,
            officeInsuranceLineId: true,
            insuranceLine: {
              select: { nameAr: true, nameEn: true, category: true },
            },
            officeInsuranceLine: {
              select: { nameAr: true, nameEn: true, category: true },
            },
          },
        },
      },
    });
  }

  branches() {
    return this.prisma.client.branch.findMany({
      select: { id: true, name: true, nameAr: true },
      orderBy: [{ name: 'asc' }],
      take: 500,
    });
  }

  /** Every policy's line and day — for the last contract of each licensed line and branch. */
  policyLineDays() {
    return this.prisma.client.policy.findMany({
      select: {
        insuranceLineId: true,
        officeInsuranceLineId: true,
        branchId: true,
        inceptionDate: true,
        createdAt: true,
      },
      take: 200_000,
    });
  }

  // ── insurer violations ────────────────────────────────────────────────────────────────

  insurers() {
    return this.prisma.client.insurer.findMany({
      select: INSURER_IDENTITY_SELECT,
      take: 1000,
    });
  }

  findInsurer(id: string) {
    return this.prisma.client.insurer.findUnique({
      where: { id },
      select: INSURER_IDENTITY_SELECT,
    });
  }

  findPolicyForViolation(id: string) {
    return this.prisma.client.policy.findUnique({
      where: { id },
      select: { id: true, insurerId: true, expiryDate: true },
    });
  }

  violations() {
    return this.prisma.client.insurerViolationReport.findMany({
      include: { insurer: { select: INSURER_IDENTITY_SELECT } },
      orderBy: [{ knownOn: 'desc' }, { recordedAt: 'desc' }],
      take: 2000,
    });
  }

  /** MODULE 18 item 4 — the policies a renewal-notice violation is already recorded for. */
  async violationPolicyIds(): Promise<Set<string>> {
    const rows = await this.prisma.client.insurerViolationReport.findMany({
      where: {
        policyId: { not: null },
        kind: { in: ['LATE_RENEWAL_NOTICE', 'NO_RENEWAL_NOTICE'] },
      },
      select: { policyId: true },
    });
    return new Set(rows.map((row) => row.policyId as string));
  }

  findViolation(id: string) {
    return this.prisma.client.insurerViolationReport.findUnique({
      where: { id },
      include: { insurer: { select: INSURER_IDENTITY_SELECT } },
    });
  }

  createViolation(input: {
    insurerId: string;
    kind: InsurerViolationKind;
    event: string;
    policyId: string | null;
    contractEndsOn: Date | null;
    noticeReceivedOn: Date | null;
    knownOn: Date;
    reportedOn: Date | null;
    paper: RecordPaper | null;
    actorUserId: string;
  }) {
    return this.prisma.client.$transaction(async (tx) => {
      const document = input.paper
        ? await storeUploadedFile(tx, {
            category: 'REGULATORY_RECORD_PAPER',
            fileName: input.paper.fileName,
            contentType: input.paper.contentType,
            bytes: input.paper.bytes,
            uploadedByUserId: input.actorUserId,
          })
        : null;
      return tx.insurerViolationReport.create({
        data: {
          insurerId: input.insurerId,
          kind: input.kind,
          event: input.event,
          policyId: input.policyId,
          contractEndsOn: input.contractEndsOn,
          noticeReceivedOn: input.noticeReceivedOn,
          knownOn: input.knownOn,
          reportedOn: input.reportedOn,
          documentId: document?.id ?? null,
          recordedByUserId: input.actorUserId,
          reportRecordedByUserId:
            input.reportedOn === null ? null : input.actorUserId,
          reportRecordedAt: input.reportedOn === null ? null : new Date(),
        },
        select: { id: true },
      });
    });
  }

  /** Once only: a violation already reported matches nothing, and no paper is stored for it. */
  recordViolationReport(input: {
    id: string;
    reportedOn: Date;
    paper: RecordPaper | null;
    actorUserId: string;
  }): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const claimed = await tx.insurerViolationReport.updateMany({
        where: { id: input.id, reportedOn: null },
        data: {
          reportedOn: input.reportedOn,
          reportRecordedByUserId: input.actorUserId,
          reportRecordedAt: new Date(),
        },
      });
      if (claimed.count === 0) return false;
      if (input.paper) {
        const document = await storeUploadedFile(tx, {
          category: 'REGULATORY_RECORD_PAPER',
          fileName: input.paper.fileName,
          contentType: input.paper.contentType,
          bytes: input.paper.bytes,
          uploadedByUserId: input.actorUserId,
        });
        await tx.insurerViolationReport.update({
          where: { id: input.id },
          data: { documentId: document.id },
        });
      }
      return true;
    });
  }

  // ── correspondence with the Central Bank ──────────────────────────────────────────────

  correspondence() {
    return this.prisma.client.regulatorCorrespondence.findMany({
      orderBy: [{ letterDate: 'desc' }, { recordedAt: 'desc' }],
      take: 2000,
    });
  }

  findCorrespondence(id: string) {
    return this.prisma.client.regulatorCorrespondence.findUnique({
      where: { id },
    });
  }

  createCorrespondence(input: {
    direction: RegulatorCorrespondenceDirection;
    letterDate: Date;
    referenceNumber: string | null;
    subject: string;
    summary: string | null;
    paper: RecordPaper | null;
    actorUserId: string;
  }) {
    return this.prisma.client.$transaction(async (tx) => {
      const document = input.paper
        ? await storeUploadedFile(tx, {
            category: 'REGULATOR_CORRESPONDENCE',
            fileName: input.paper.fileName,
            contentType: input.paper.contentType,
            bytes: input.paper.bytes,
            uploadedByUserId: input.actorUserId,
          })
        : null;
      return tx.regulatorCorrespondence.create({
        data: {
          direction: input.direction,
          letterDate: input.letterDate,
          referenceNumber: input.referenceNumber,
          subject: input.subject,
          summary: input.summary,
          documentId: document?.id ?? null,
          recordedByUserId: input.actorUserId,
        },
        select: { id: true },
      });
    });
  }

  // ── the next-day report ───────────────────────────────────────────────────────────────

  /**
   * One day of the audit trail, WITHOUT the before and after values: the report says who did
   * what to which record, and the values stay behind the audit log's own code.
   */
  auditDay(from: Date, to: Date) {
    return this.prisma.client.auditLogEntry.findMany({
      where: {
        occurredAt: { gte: from, lt: to },
        user: { email: { not: SYSTEM_ACCOUNT_EMAIL } },
      },
      select: {
        id: true,
        userId: true,
        action: true,
        entityType: true,
        entityId: true,
        occurredAt: true,
      },
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      take: 20_000,
    });
  }

  /** The ids, among these documents, that the report must not name at all. */
  async documentsOutsideTheReport(
    ids: readonly string[],
    categories: readonly DocumentCategory[],
  ): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const rows = await this.prisma.client.document.findMany({
      where: { id: { in: [...ids] }, category: { in: [...categories] } },
      select: { id: true },
    });
    return new Set(rows.map((row) => row.id));
  }

  /**
   * A record's own name, for the kinds of record an office names by something other than an id.
   * A kind that is not here is shown by its kind alone — never by its identifier.
   */
  async recordNames(
    idsByType: ReadonlyMap<string, readonly string[]>,
  ): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    const put = (type: string, id: string, name: string | null | undefined) => {
      const text = name?.trim();
      if (text) names.set(`${type}:${id}`, text);
    };
    const ids = (type: string) => [...(idsByType.get(type) ?? [])];
    const client = this.prisma.client;
    const [customers, policies, claims, complaints, employees, users] =
      await Promise.all([
        ids('Customer').length === 0
          ? []
          : client.customer.findMany({
              where: { id: { in: ids('Customer') } },
              select: { id: true, legalName: true },
            }),
        ids('Policy').length === 0
          ? []
          : client.policy.findMany({
              where: { id: { in: ids('Policy') } },
              select: { id: true, policyNumber: true },
            }),
        ids('Claim').length === 0
          ? []
          : client.claim.findMany({
              where: { id: { in: ids('Claim') } },
              select: {
                id: true,
                claimNumber: true,
                insurerClaimReference: true,
              },
            }),
        ids('Complaint').length === 0
          ? []
          : client.complaint.findMany({
              where: { id: { in: ids('Complaint') } },
              select: { id: true, serialYear: true, serialNumber: true },
            }),
        ids('Employee').length === 0
          ? []
          : client.employee.findMany({
              where: { id: { in: ids('Employee') } },
              select: { id: true, fullName: true },
            }),
        ids('User').length === 0
          ? []
          : client.user.findMany({
              where: { id: { in: ids('User') } },
              select: { id: true, fullName: true },
            }),
      ]);
    for (const row of customers) put('Customer', row.id, row.legalName);
    for (const row of policies) put('Policy', row.id, row.policyNumber);
    for (const row of claims) {
      put('Claim', row.id, row.claimNumber ?? row.insurerClaimReference);
    }
    for (const row of complaints) {
      put(
        'Complaint',
        row.id,
        row.serialYear === null || row.serialNumber === null
          ? null
          : `${row.serialYear}/${row.serialNumber}`,
      );
    }
    for (const row of employees) put('Employee', row.id, row.fullName);
    for (const row of users) put('User', row.id, row.fullName);
    return names;
  }
}
