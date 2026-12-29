import { Injectable } from '@nestjs/common';
import type { DpiaScreening, Prisma } from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateDpiaScreeningInput {
  subjectDescription: string;
  qSensitiveData: boolean;
  qLargeScaleProcessing: boolean;
  qCrossBorderTransfer: boolean;
  qNewTechnologyMonitoring: boolean;
  qNewDigitalChannel: boolean;
  outcome: 'AUTO_APPROVED' | 'DPO_REVIEW_REQUIRED';
  dpoReviewDueAt: Date | null;
}

export interface DpiaScreeningScope {
  outcome?: string;
}

/** M10 — owns `DpiaScreening`. `recordReview`/`recordSpotCheck`/
 * `escalateToFullDpia` are all status-conditional `updateMany` calls — see
 * `dpia-screening.config.ts`'s header comment for why `outcome` isn't
 * routed through `WorkflowTransitionService`. */
@Injectable()
export class DpiaScreeningRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateDpiaScreeningInput): Promise<DpiaScreening> {
    return this.prisma.client.dpiaScreening.create({ data: input });
  }

  findById(id: string): Promise<DpiaScreening | null> {
    return this.prisma.client.dpiaScreening.findUnique({ where: { id } });
  }

  findMany(scope: DpiaScreeningScope, take: number): Promise<DpiaScreening[]> {
    return this.prisma.client.dpiaScreening.findMany({
      where: {
        ...(scope.outcome ? { outcome: scope.outcome as never } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
  }

  /**
   * Owner decision 242/6 — the full assessments opened from these screenings, by screening,
   * oldest first. Bounded by the caller's own page of screenings.
   */
  async assessmentsOpenedFrom(
    screeningIds: readonly string[],
  ): Promise<Map<string, { id: string; createdAt: Date }[]>> {
    const found = new Map<string, { id: string; createdAt: Date }[]>();
    if (screeningIds.length === 0) return found;
    const rows = await this.prisma.client.dpiaAssessment.findMany({
      where: { screeningId: { in: [...screeningIds] } },
      select: { id: true, createdAt: true, screeningId: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 500,
    });
    for (const row of rows) {
      if (row.screeningId === null) continue;
      const list = found.get(row.screeningId) ?? [];
      list.push({ id: row.id, createdAt: row.createdAt });
      found.set(row.screeningId, list);
    }
    return found;
  }

  /** Only from DPO_REVIEW_REQUIRED, only once, only if not escalated. */
  recordReview(id: string, dpoReviewedAt: Date): Promise<Prisma.BatchPayload> {
    return this.prisma.client.dpiaScreening.updateMany({
      where: {
        id,
        outcome: 'DPO_REVIEW_REQUIRED',
        dpoReviewedAt: null,
        escalatedToFullDpiaAt: null,
      },
      data: { dpoReviewedAt },
    });
  }

  /** Only on an AUTO_APPROVED result, only once. */
  recordSpotCheck(
    id: string,
    dpoSpotCheckedAt: Date,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.dpiaScreening.updateMany({
      where: { id, outcome: 'AUTO_APPROVED', dpoSpotCheckedAt: null },
      data: { dpoSpotCheckedAt },
    });
  }

  /** Only from DPO_REVIEW_REQUIRED, only once, only if not already
   * reviewed — mutually exclusive with recordReview(). */
  escalateToFullDpia(
    id: string,
    escalatedToFullDpiaAt: Date,
  ): Promise<Prisma.BatchPayload> {
    return this.prisma.client.dpiaScreening.updateMany({
      where: {
        id,
        outcome: 'DPO_REVIEW_REQUIRED',
        dpoReviewedAt: null,
        escalatedToFullDpiaAt: null,
      },
      data: {
        outcome: 'ESCALATED_FULL_DPIA',
        escalatedToFullDpiaAt,
      },
    });
  }
}
