import { Injectable } from '@nestjs/common';
import type { DpiaSignatureRow, Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { filePaper } from '../modules/paper/file-paper';
import { DPIA_SIGNATURE_ROWS } from '../modules/pdpl/dpia-official-form.config';
import {
  DPIA_TEXT_FIELDS,
  type DpiaAssessmentRow,
  type DpiaStage,
} from '../modules/pdpl/dpia-assessment.config';

const INCLUDE = {
  risks: { orderBy: { position: 'asc' } },
  measures: { orderBy: { position: 'asc' } },
  signatures: {
    orderBy: { signedAt: 'asc' },
    include: { combinedDutyAct: true },
  },
} as const satisfies Prisma.DpiaAssessmentInclude;

const EVERY_ROW_SIGNED: Prisma.DpiaAssessmentWhereInput[] =
  DPIA_SIGNATURE_ROWS.map((row) => ({ signatures: { some: { row } } }));

/** The stage as a question to the database: it is two dates and six rows, never a stored word. */
function inStage(stage: DpiaStage): Prisma.DpiaAssessmentWhereInput {
  if (stage === 'WRITING') return { completedAt: null };
  return {
    completedAt: { not: null },
    ...(stage === 'SIGNED'
      ? { AND: EVERY_ROW_SIGNED }
      : { NOT: { AND: EVERY_ROW_SIGNED } }),
  };
}

export interface DpiaTables {
  risks?: Omit<
    Prisma.DpiaRiskUncheckedCreateInput,
    'assessmentId' | 'position' | 'id'
  >[];
  measures?: Omit<
    Prisma.DpiaMeasureUncheckedCreateInput,
    'assessmentId' | 'position' | 'id'
  >[];
}

export interface DpiaSignatureInput {
  assessmentId: string;
  row: DpiaSignatureRow;
  signedByUserId: string;
  nameShown: string;
  jobShown: string;
  notes: string | null;
  summary: string | null;
  combinedDutyActId: string | null;
}

/**
 * OWNER DECISION 242/5 — where the paper an outside officer signed is kept in the papers store:
 * with the officer's other papers (his contract, the notice to the Unit). The general document
 * register neither lists nor serves this category; the assessment's own route opens it.
 */
export const DPIA_OFFICER_PAPER_CATEGORY = 'REGULATORY_RECORD_PAPER' as const;

/** One assessment as another one names it: enough to say which, and to link to it. */
const NAMED = { id: true, subject: true, createdAt: true } as const;
export interface NamedAssessment {
  id: string;
  subject: string;
  createdAt: Date;
}

/** MODULE 11 item 9 — owns `DpiaAssessment` and its three tables. */
@Injectable()
export class DpiaAssessmentRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(
    data: Prisma.DpiaAssessmentUncheckedCreateInput,
  ): Promise<DpiaAssessmentRow> {
    return this.prisma.client.dpiaAssessment.create({ data, include: INCLUDE });
  }

  findById(id: string): Promise<DpiaAssessmentRow | null> {
    return this.prisma.client.dpiaAssessment.findUnique({
      where: { id },
      include: INCLUDE,
    });
  }

  findPage(
    scope: { stage?: DpiaStage; search?: string },
    window: { take: number; skip: number },
  ) {
    return this.prisma.client.dpiaAssessment.findMany({
      where: this.where(scope),
      include: { signatures: { select: { row: true } } },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      ...window,
    });
  }

  count(scope: { stage?: DpiaStage; search?: string }): Promise<number> {
    return this.prisma.client.dpiaAssessment.count({
      where: this.where(scope),
    });
  }

  private where(scope: {
    stage?: DpiaStage;
    search?: string;
  }): Prisma.DpiaAssessmentWhereInput {
    return {
      ...(scope.stage ? inStage(scope.stage) : {}),
      ...(scope.search
        ? { subject: { contains: scope.search, mode: 'insensitive' } }
        : {}),
    };
  }

  /**
   * Save one section, only while the record is still the one the editor opened. The condition is in
   * the write itself, so of two saves from the same opened record exactly one lands. False: it
   * changed in between, or was closed, and nothing was written.
   */
  saveIfUnchanged(
    id: string,
    openedAt: Date,
    data: Prisma.DpiaAssessmentUncheckedUpdateManyInput,
    tables: DpiaTables,
  ): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const written = await tx.dpiaAssessment.updateMany({
        where: { id, updatedAt: openedAt, completedAt: null },
        data: { ...data, updatedAt: new Date() },
      });
      if (written.count !== 1) return false;
      if (tables.risks) {
        await tx.dpiaRisk.deleteMany({ where: { assessmentId: id } });
        await tx.dpiaRisk.createMany({
          data: tables.risks.map((risk, position) => ({
            ...risk,
            assessmentId: id,
            position,
          })),
        });
      }
      if (tables.measures) {
        await tx.dpiaMeasure.deleteMany({ where: { assessmentId: id } });
        await tx.dpiaMeasure.createMany({
          data: tables.measures.map((measure, position) => ({
            ...measure,
            assessmentId: id,
            position,
          })),
        });
      }
      return true;
    });
  }

  /** A row is signed once: the unique key on (assessment, row) answers a second one. */
  async sign(input: DpiaSignatureInput): Promise<void> {
    await this.prisma.client.dpiaSignature.create({ data: input });
  }

  /**
   * OWNER DECISION 242/5 — the officer's row, signed on paper. The paper is filed and the row is
   * written in ONE transaction: a paper that is not the uploader's own, or is already filed, is
   * refused and no row is written; a row already signed leaves the paper unfiled.
   */
  async signOnPaper(
    input: DpiaSignatureInput & { row: 'OFFICER_RECOMMENDATION' },
    paperId: string,
  ): Promise<void> {
    await this.prisma.client.$transaction(async (tx) => {
      const paper = await filePaper(tx, {
        paperId,
        uploadedByUserId: input.signedByUserId,
        category: DPIA_OFFICER_PAPER_CATEGORY,
        classification: 'CONFIDENTIAL',
      });
      await tx.dpiaSignature.create({
        data: { ...input, paperDocumentId: paper.id },
      });
    });
  }

  /** The paper of the officer's row, by its name in the store. Null: the row holds none. */
  async officerPaperOf(
    assessmentId: string,
  ): Promise<{ documentId: string; fileName: string } | null> {
    const row = await this.prisma.client.dpiaSignature.findFirst({
      where: { assessmentId, row: 'OFFICER_RECOMMENDATION' },
      select: { paperDocumentId: true },
    });
    if (!row?.paperDocumentId) return null;
    const document = await this.prisma.client.document.findFirst({
      where: { id: row.paperDocumentId, category: DPIA_OFFICER_PAPER_CATEGORY },
      select: { id: true, fileName: true },
    });
    return document && { documentId: document.id, fileName: document.fileName };
  }

  /**
   * OWNER DECISION 242/5 — the officer serving today: where he sits and which account is his.
   * Null: the office has recorded none.
   */
  servingOfficer() {
    return this.prisma.client.dataProtectionOfficer.findFirst({
      where: { endedOn: null },
      select: { id: true, placement: true, fullName: true, userId: true },
    });
  }

  /**
   * OWNER DECISION 242/6 — «تقييم جديد من هذا»: a new assessment that begins as the content of a
   * closed one. Its texts, its risks and its measures; ⛔ no signature and no closing date. The
   * source is read and the copy written in one transaction, and the source is not touched.
   */
  copyOf(
    sourceId: string,
    createdByUserId: string,
  ): Promise<DpiaAssessmentRow | null> {
    return this.prisma.client.$transaction(async (tx) => {
      const source = await tx.dpiaAssessment.findUnique({
        where: { id: sourceId },
        include: INCLUDE,
      });
      if (source === null) return null;
      const copy = await tx.dpiaAssessment.create({
        data: {
          subject: source.subject,
          controllerName: source.controllerName,
          ...Object.fromEntries(DPIA_TEXT_FIELDS.map((f) => [f, source[f]])),
          copiedFromId: source.id,
          createdByUserId,
        },
        select: { id: true },
      });
      await tx.dpiaRisk.createMany({
        data: source.risks.map((r) => ({
          assessmentId: copy.id,
          position: r.position,
          description: r.description,
          likelihood: r.likelihood,
          severity: r.severity,
          result: r.result,
        })),
      });
      await tx.dpiaMeasure.createMany({
        data: source.measures.map((m) => ({
          assessmentId: copy.id,
          position: m.position,
          riskNature: m.riskNature,
          measures: m.measures,
          effect: m.effect,
          residualRisk: m.residualRisk,
          approved: m.approved,
        })),
      });
      return tx.dpiaAssessment.findUniqueOrThrow({
        where: { id: copy.id },
        include: INCLUDE,
      });
    });
  }

  /** The assessment this one was copied from, and those copied from it. */
  async copyLinks(row: { id: string; copiedFromId: string | null }): Promise<{
    copiedFrom: NamedAssessment | null;
    copies: NamedAssessment[];
  }> {
    const [copiedFrom, copies] = await Promise.all([
      row.copiedFromId === null
        ? null
        : this.prisma.client.dpiaAssessment.findUnique({
            where: { id: row.copiedFromId },
            select: NAMED,
          }),
      this.prisma.client.dpiaAssessment.findMany({
        where: { copiedFromId: row.id },
        select: NAMED,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: 100,
      }),
    ]);
    return { copiedFrom, copies };
  }

  /** The short screening a full assessment is opened from: does this office hold it, and its day. */
  screeningDay(id: string): Promise<{ id: string; createdAt: Date } | null> {
    return this.prisma.client.dpiaScreening.findUnique({
      where: { id },
      select: { id: true, createdAt: true },
    });
  }

  /** What the new form starts with: this office and the officer it has recorded. */
  async officeAndOfficer(organizationId: string) {
    const [office, officer] = await Promise.all([
      this.prisma.client.organization.findUnique({
        where: { id: organizationId },
        select: {
          legalName: true,
          legalNameAr: true,
          dataProtectionOfficerName: true,
        },
      }),
      this.prisma.client.dataProtectionOfficer.findFirst({
        where: { endedOn: null },
        select: { fullName: true, phone: true, email: true },
      }),
    ]);
    return { office, officer };
  }

  /** The signer's job as the office wrote it on his employee file, or null. */
  async jobTitleOf(userId: string): Promise<string | null> {
    const user = await this.prisma.client.user.findUnique({
      where: { id: userId },
      select: {
        employee: { select: { jobTitle: { select: { nameAr: true } } } },
      },
    });
    return user?.employee?.jobTitle?.nameAr ?? null;
  }
}
