import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type DeclaredActSite,
  type DocumentCategory,
  type DpoCondition,
  type InsuranceLineCategory,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { SYSTEM_ACCOUNT_EMAIL } from '../common/org-context/per-organization.runner';
import type { RecordPaper } from '../common/record-paper.util';
import { storeUploadedFile } from './document.repository';

/**
 * MODULE 16 — the rows of an employee's file, the office's vacant posts and its data-protection
 * officer. Every read and write goes through the tenant-scoped client; nothing here decides.
 */

/** A paper of the staff module is one of these two categories, chosen by the route it came by. */
export type StaffPaperCategory = Extract<
  DocumentCategory,
  'EMPLOYEE_FILE_PAPER' | 'REGULATORY_RECORD_PAPER'
>;

const LINE = {
  select: { id: true, nameAr: true, nameEn: true, category: true, code: true },
} as const;
const OFFICE_LINE = {
  select: { id: true, nameAr: true, nameEn: true, category: true },
} as const;

const APPROVAL_BRANCHES = {
  include: { insuranceLine: LINE, officeInsuranceLine: OFFICE_LINE },
  orderBy: { createdAt: 'asc' },
} as const;

export interface LineRow {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
  insuranceLine: {
    nameAr: string;
    nameEn: string;
    category: InsuranceLineCategory;
    code: string;
  } | null;
  officeInsuranceLine: {
    nameAr: string;
    nameEn: string;
    category: InsuranceLineCategory;
  } | null;
}

const EMPLOYEE_FILE = {
  jobTitle: { select: { id: true, nameAr: true, retiredAt: true } },
  cbjApprovalBranches: APPROVAL_BRANCHES,
  qualifications: { orderBy: [{ awardedOn: 'desc' }, { recordedAt: 'desc' }] },
  experiences: { orderBy: [{ startsOn: 'desc' }, { recordedAt: 'desc' }] },
  examRecords: { orderBy: [{ happenedOn: 'desc' }, { recordedAt: 'desc' }] },
  yearlyDeclarations: { orderBy: [{ year: 'desc' }, { recordedAt: 'desc' }] },
} satisfies Prisma.EmployeeInclude;

export type EmployeeFileRow = Prisma.EmployeeGetPayload<{
  include: typeof EMPLOYEE_FILE;
}>;

export interface EntryPaper {
  id: string;
  uploadedByUserId: string;
  createdAt: Date;
}

/** Where a first paper goes: the entry's one place, or one of an experience's three. */
export type EntryPaperPlace =
  | 'QUALIFICATION'
  | 'EXAM'
  | 'certifiedLetterDocumentId'
  | 'jobDescriptionDocumentId'
  | 'socialSecurityDocumentId';

const VACANCY = {
  lines: { include: { insuranceLine: LINE, officeInsuranceLine: OFFICE_LINE } },
  formerEmployee: { select: { id: true, fullName: true } },
  filledBy: { select: { id: true, fullName: true } },
  substitute: {
    select: {
      id: true,
      fullName: true,
      regulatedCapacity: true,
      cbjApprovalStatus: true,
      terminationDate: true,
      cbjApprovalBranches: APPROVAL_BRANCHES,
    },
  },
} satisfies Prisma.OfficeVacancyInclude;

export type VacancyRow = Prisma.OfficeVacancyGetPayload<{
  include: typeof VACANCY;
}>;

const OFFICER = {
  conditions: { orderBy: { recordedAt: 'desc' } },
} satisfies Prisma.DataProtectionOfficerInclude;

export type OfficerRow = Prisma.DataProtectionOfficerGetPayload<{
  include: typeof OFFICER;
}>;

@Injectable()
export class StaffRepository {
  constructor(private readonly prisma: PrismaService) {}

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

  // ── job titles ────────────────────────────────────────────────────────────────────────

  jobTitles() {
    return this.prisma.client.jobTitle.findMany({
      include: { _count: { select: { employees: true } } },
      orderBy: [{ nameAr: 'asc' }, { id: 'asc' }],
    });
  }

  findJobTitle(id: string) {
    return this.prisma.client.jobTitle.findUnique({ where: { id } });
  }

  createJobTitle(data: {
    nameAr: string;
    nameEn: string | null;
    createdByUserId: string;
  }) {
    return this.prisma.client.jobTitle.create({ data });
  }

  /** The words change on every person who carries the title: the title is one fact. */
  rewordJobTitle(id: string, data: { nameAr: string; nameEn: string | null }) {
    return this.prisma.client.$transaction(async (tx) => {
      const title = await tx.jobTitle.update({ where: { id }, data });
      await tx.employee.updateMany({
        where: { jobTitleId: id },
        data: { position: data.nameAr },
      });
      return title;
    });
  }

  async setJobTitleRetired(id: string, retired: boolean): Promise<boolean> {
    const res = await this.prisma.client.jobTitle.updateMany({
      where: { id, retiredAt: retired ? null : { not: null } },
      data: { retiredAt: retired ? new Date() : null },
    });
    return res.count === 1;
  }

  // ── papers, stored one request at a time and named by the record afterwards ───────────

  storePaper(
    category: StaffPaperCategory,
    paper: RecordPaper,
    uploadedByUserId: string,
  ): Promise<{ id: string; fileName: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      const stored = await storeUploadedFile(tx, {
        category,
        fileName: paper.fileName,
        contentType: paper.contentType,
        bytes: paper.bytes,
        uploadedByUserId,
      });
      return { id: stored.id, fileName: stored.fileName };
    });
  }

  /** Which of these ids this person uploaded under this category and no record names yet. */
  async freePapers(
    category: StaffPaperCategory,
    ids: string[],
    uploadedByUserId: string,
  ): Promise<Set<string>> {
    if (ids.length === 0) return new Set();
    const documents = await this.prisma.client.document.findMany({
      // A paper added after another one is in use, though no record names it.
      where: {
        id: { in: ids },
        category,
        uploadedByUserId,
        previousVersionId: null,
      },
      select: { id: true },
    });
    const taken = await this.papersInUse(ids);
    return new Set(documents.map((d) => d.id).filter((id) => !taken.has(id)));
  }

  /**
   * Module 11 — each of these papers, and every paper added after it, oldest first.
   *
   * The entry names its first paper; the ones that came later follow it on the document's own chain,
   * so nothing is replaced and an entry that is written once keeps being written once.
   */
  async paperTrails(firstIds: string[]): Promise<Map<string, EntryPaper[]>> {
    const trails = new Map<string, EntryPaper[]>();
    let at = new Map(firstIds.map((id) => [id, id]));
    let next: Prisma.DocumentWhereInput = { id: { in: firstIds } };
    while (at.size > 0) {
      const rows = await this.prisma.client.document.findMany({
        where: next,
        select: {
          id: true,
          previousVersionId: true,
          uploadedByUserId: true,
          createdAt: true,
        },
      });
      const reached = new Map<string, string>();
      for (const row of rows) {
        const first =
          at.get(row.id) ?? at.get(row.previousVersionId ?? '') ?? row.id;
        trails.set(first, [...(trails.get(first) ?? []), row]);
        reached.set(row.id, first);
      }
      at = reached;
      next = { previousVersionId: { in: [...reached.keys()] } };
    }
    return trails;
  }

  /** The entry's own empty place takes its first paper. FALSE: it is no longer empty, or withdrawn. */
  async fillEmptyPaper(
    place: EntryPaperPlace,
    id: string,
    employeeId: string,
    documentId: string,
  ): Promise<boolean> {
    const c = this.prisma.client;
    const open = { id, employeeId, withdrawnAt: null };
    const res =
      place === 'QUALIFICATION'
        ? await c.employeeQualification.updateMany({
            where: { ...open, documentId: null },
            data: { documentId },
          })
        : place === 'EXAM'
          ? await c.employeeExamRecord.updateMany({
              where: { ...open, documentId: null },
              data: { documentId },
            })
          : await c.employeeExperience.updateMany({
              where: { ...open, [place]: null },
              data: { [place]: documentId },
            });
    return res.count === 1;
  }

  /** Puts a paper after the last one. FALSE: another paper took that place a moment ago. */
  async addPaperAfter(lastId: string, documentId: string): Promise<boolean> {
    try {
      const res = await this.prisma.client.document.updateMany({
        where: { id: documentId, previousVersionId: null },
        data: { previousVersionId: lastId },
      });
      return res.count === 1;
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        return false;
      }
      throw err;
    }
  }

  private async papersInUse(ids: string[]): Promise<Set<string>> {
    const at = { in: ids };
    const c = this.prisma.client;
    const [q, e, x, y, v, o, d, b] = await Promise.all([
      c.employeeQualification.findMany({
        where: { documentId: at },
        select: { documentId: true },
      }),
      c.employeeExperience.findMany({
        where: {
          OR: [
            { certifiedLetterDocumentId: at },
            { jobDescriptionDocumentId: at },
            { socialSecurityDocumentId: at },
          ],
        },
        select: {
          certifiedLetterDocumentId: true,
          jobDescriptionDocumentId: true,
          socialSecurityDocumentId: true,
        },
      }),
      c.employeeExamRecord.findMany({
        where: { documentId: at },
        select: { documentId: true },
      }),
      c.employeeYearlyDeclaration.findMany({
        where: { documentId: at },
        select: { documentId: true },
      }),
      c.officeVacancy.findMany({
        where: {
          OR: [
            { substituteDocumentId: at },
            { cbjNoticeDocumentId: at },
            { extensionDocumentId: at },
            { filledDocumentId: at },
          ],
        },
        select: {
          substituteDocumentId: true,
          cbjNoticeDocumentId: true,
          extensionDocumentId: true,
          filledDocumentId: true,
        },
      }),
      c.dataProtectionOfficer.findMany({
        where: {
          OR: [{ contractDocumentId: at }, { unitNoticeDocumentId: at }],
        },
        select: { contractDocumentId: true, unitNoticeDocumentId: true },
      }),
      c.dataProtectionOfficerCondition.findMany({
        where: { documentId: at },
        select: { documentId: true },
      }),
      c.employeeCbjApprovalBranch.findMany({
        where: { documentId: at },
        select: { documentId: true },
      }),
    ]);
    const used = new Set<string>();
    for (const row of [...q, ...e, ...x, ...y, ...v, ...o, ...d, ...b]) {
      for (const id of Object.values<string | null>(row)) {
        if (id !== null) used.add(id);
      }
    }
    return used;
  }

  // ── the employee's file ───────────────────────────────────────────────────────────────

  employeeFile(id: string): Promise<EmployeeFileRow | null> {
    return this.prisma.client.employee.findUnique({
      where: { id },
      include: EMPLOYEE_FILE,
    });
  }

  employeeExists(id: string) {
    return this.prisma.client.employee.findUnique({
      where: { id },
      select: { id: true, fullName: true, terminationDate: true },
    });
  }

  updateStanding(id: string, data: Prisma.EmployeeUncheckedUpdateInput) {
    return this.prisma.client.employee.update({
      where: { id },
      data,
      select: { id: true },
    });
  }

  createQualification(data: Prisma.EmployeeQualificationUncheckedCreateInput) {
    return this.prisma.client.employeeQualification.create({ data });
  }

  createExperience(data: Prisma.EmployeeExperienceUncheckedCreateInput) {
    return this.prisma.client.employeeExperience.create({ data });
  }

  createExam(data: Prisma.EmployeeExamRecordUncheckedCreateInput) {
    return this.prisma.client.employeeExamRecord.create({ data });
  }

  createYearlyDeclaration(
    data: Prisma.EmployeeYearlyDeclarationUncheckedCreateInput,
  ) {
    return this.prisma.client.employeeYearlyDeclaration.create({ data });
  }

  /** Once only, and only a row of THIS person's file. */
  async withdraw(
    kind: 'QUALIFICATION' | 'EXPERIENCE' | 'EXAM',
    id: string,
    employeeId: string,
    reason: string,
    actorUserId: string,
  ): Promise<boolean> {
    const args = {
      where: { id, employeeId, withdrawnAt: null },
      data: {
        withdrawnAt: new Date(),
        withdrawnReason: reason,
        withdrawnByUserId: actorUserId,
      },
    };
    const c = this.prisma.client;
    const res =
      kind === 'QUALIFICATION'
        ? await c.employeeQualification.updateMany(args)
        : kind === 'EXPERIENCE'
          ? await c.employeeExperience.updateMany(args)
          : await c.employeeExamRecord.updateMany(args);
    return res.count === 1;
  }

  // ── the office's staff ────────────────────────────────────────────────────────────────

  /** Everyone still on the register, with what the staffing rules read. */
  people() {
    return this.prisma.client.employee.findMany({
      where: { terminationDate: null },
      select: {
        id: true,
        fullName: true,
        position: true,
        regulatedCapacity: true,
        cbjApprovalStatus: true,
        terminationDate: true,
        cbjApprovalBranches: APPROVAL_BRANCHES,
      },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take: 2000,
    });
  }

  recentLeavers(since: Date) {
    return this.prisma.client.employee.findMany({
      where: { terminationDate: { gte: since } },
      select: { id: true, fullName: true },
      orderBy: [{ terminationDate: 'desc' }, { id: 'asc' }],
      take: 200,
    });
  }

  /** What day home and the register read about end dates: still working, not withdrawn. */
  expiringApprovals(until: Date) {
    return this.prisma.client.employeeCbjApprovalBranch.findMany({
      where: {
        expiresOn: { not: null, lte: until },
        employee: { terminationDate: null, cbjApprovalStatus: 'CURRENT' },
      },
      select: {
        id: true,
        expiresOn: true,
        employee: { select: { id: true, fullName: true } },
        insuranceLine: LINE,
        officeInsuranceLine: OFFICE_LINE,
      },
      orderBy: [{ expiresOn: 'asc' }, { id: 'asc' }],
      take: 500,
    });
  }

  expiringCertificates(until: Date) {
    return this.prisma.client.employeeQualification.findMany({
      where: {
        withdrawnAt: null,
        expiresOn: { not: null, lte: until },
        employee: { terminationDate: null },
      },
      select: {
        id: true,
        subject: true,
        expiresOn: true,
        employee: { select: { id: true, fullName: true } },
      },
      orderBy: [{ expiresOn: 'asc' }, { id: 'asc' }],
      take: 500,
    });
  }

  countBranches(): Promise<number> {
    return this.prisma.client.branch.count({ where: { deactivatedAt: null } });
  }

  // ── vacancies ─────────────────────────────────────────────────────────────────────────

  vacancies(): Promise<VacancyRow[]> {
    return this.prisma.client.officeVacancy.findMany({
      where: { withdrawnAt: null },
      include: VACANCY,
      orderBy: [
        { filledOn: { sort: 'desc', nulls: 'first' } },
        { vacantSince: 'asc' },
      ],
      take: 500,
    });
  }

  /** Open posts of the two capacities art. 22/د names, vacant on or before `today`. */
  openRegulatedVacancies(today: Date): Promise<VacancyRow[]> {
    return this.prisma.client.officeVacancy.findMany({
      where: {
        withdrawnAt: null,
        filledOn: null,
        vacantSince: { lte: today },
        post: { in: ['BUSINESS_MANAGER', 'PRACTITIONER'] },
      },
      include: VACANCY,
      orderBy: { vacantSince: 'asc' },
      take: 100,
    });
  }

  findVacancy(id: string): Promise<VacancyRow | null> {
    return this.prisma.client.officeVacancy.findUnique({
      where: { id },
      include: VACANCY,
    });
  }

  createVacancy(
    data: Omit<Prisma.OfficeVacancyUncheckedCreateInput, 'lines'>,
    lines: {
      insuranceLineId: string | null;
      officeInsuranceLineId: string | null;
    }[],
  ): Promise<{ id: string }> {
    return this.prisma.client.$transaction(async (tx) => {
      const vacancy = await tx.officeVacancy.create({
        data,
        select: { id: true },
      });
      for (const line of lines) {
        await tx.officeVacancyLine.create({
          data: { vacancyId: vacancy.id, ...line },
        });
      }
      return vacancy;
    });
  }

  /** Written only while the post is still open (or while the named step is still empty). */
  async updateOpenVacancy(
    id: string,
    data: Prisma.OfficeVacancyUncheckedUpdateManyInput,
    stillEmpty: Prisma.OfficeVacancyWhereInput = {},
  ): Promise<boolean> {
    const res = await this.prisma.client.officeVacancy.updateMany({
      where: { ...stillEmpty, id, filledOn: null, withdrawnAt: null },
      data,
    });
    return res.count === 1;
  }

  // ── the declared act made while a post is vacant ──────────────────────────────────────

  /** The newest declaration of this person, for this act on this record, since `since`. */
  recentDeclaration(input: {
    site: DeclaredActSite;
    articleRef: string;
    transactionRef: string;
    entity: string;
    entityId: string;
    actorUserId: string;
    since: Date;
  }) {
    const { since, ...where } = input;
    return this.prisma.client.declaredAct.findFirst({
      where: { ...where, actedAt: { gte: since } },
      select: { id: true },
      orderBy: { actedAt: 'desc' },
    });
  }

  countDeclarationsSince(site: DeclaredActSite, since: Date): Promise<number> {
    return this.prisma.client.declaredAct.count({
      where: { site, actedAt: { gte: since } },
    });
  }

  /** Is this record one of this office's? The tenant scope makes «this office» structural. */
  async recordExists(entity: string, id: string): Promise<boolean> {
    const c = this.prisma.client;
    const args = { where: { id }, select: { id: true } } as const;
    const row =
      entity === 'Opportunity'
        ? await c.opportunity.findUnique(args)
        : entity === 'RFQ'
          ? await c.rFQ.findUnique(args)
          : entity === 'Policy'
            ? await c.policy.findUnique(args)
            : entity === 'RenewalCase'
              ? await c.renewalCase.findUnique(args)
              : entity === 'Recommendation'
                ? await c.recommendation.findUnique(args)
                : entity === 'Endorsement'
                  ? await c.endorsement.findUnique(args)
                  : null;
    return row !== null;
  }

  // ── the data-protection officer ───────────────────────────────────────────────────────

  officers(): Promise<OfficerRow[]> {
    return this.prisma.client.dataProtectionOfficer.findMany({
      include: OFFICER,
      orderBy: [
        { endedOn: { sort: 'desc', nulls: 'first' } },
        { startedOn: 'desc' },
      ],
      take: 200,
    });
  }

  findOfficer(id: string): Promise<OfficerRow | null> {
    return this.prisma.client.dataProtectionOfficer.findUnique({
      where: { id },
      include: OFFICER,
    });
  }

  createOfficer(data: Prisma.DataProtectionOfficerUncheckedCreateInput) {
    return this.prisma.client.dataProtectionOfficer.create({
      data,
      select: { id: true },
    });
  }

  async updateServingOfficer(
    id: string,
    data: Prisma.DataProtectionOfficerUncheckedUpdateManyInput,
    openedAt?: Date,
  ): Promise<boolean> {
    const res = await this.prisma.client.dataProtectionOfficer.updateMany({
      where: {
        id,
        endedOn: null,
        ...(openedAt === undefined ? {} : { updatedAt: openedAt }),
      },
      data,
    });
    return res.count === 1;
  }

  createOfficerCondition(data: {
    officerId: string;
    condition: DpoCondition;
    met: boolean;
    evidence: string;
    documentId: string | null;
    recordedByUserId: string;
  }) {
    return this.prisma.client.dataProtectionOfficerCondition.create({ data });
  }

  /** Owner decision 242/5 — is this one of the office's people who can sign in? */
  isActiveAccount(id: string): Promise<boolean> {
    return this.prisma.client.user
      .count({
        where: { id, isActive: true, email: { not: SYSTEM_ACCOUNT_EMAIL } },
      })
      .then((n) => n === 1);
  }

  /** The office's people who can sign in, by name — never the system account. */
  activeAccounts(): Promise<{ id: string; fullName: string }[]> {
    return this.prisma.client.user.findMany({
      where: { isActive: true, email: { not: SYSTEM_ACCOUNT_EMAIL } },
      select: { id: true, fullName: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take: 500,
    });
  }
}
