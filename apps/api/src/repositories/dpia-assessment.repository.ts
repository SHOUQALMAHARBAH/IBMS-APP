import { Injectable } from '@nestjs/common';
import type { DpiaSignatureRow, Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';
import { DPIA_SIGNATURE_ROWS } from '../modules/pdpl/dpia-official-form.config';
import type {
  DpiaAssessmentRow,
  DpiaStage,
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
