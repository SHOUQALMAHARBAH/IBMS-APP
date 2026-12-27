import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OrgContextService } from '../../common/org-context/org-context.service';
import { WatchlistDatasetVersionRepository } from '../../repositories/watchlist-dataset-version.repository';
import { AuditService } from '../audit/audit.service';
import { refusal } from '../../common/domain-refusal-codes';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  LIST_AGE_DEFAULT_DAYS_AUTOMATIC,
  LIST_AGE_DEFAULT_MONTHS_NATIONAL,
  listAgeFindings,
  type ListAgeFinding,
  type ListAgeLimits,
} from './screening-list-age.config';

/**
 * MODULE 15 item 5 (owner decision 224/3). The office's two numbers, and what they say about the
 * lists this office is screened against right now.
 */
@Injectable()
export class ScreeningListAgeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orgContext: OrgContextService,
    private readonly versions: WatchlistDatasetVersionRepository,
    private readonly audit: AuditService,
  ) {}

  async limits(): Promise<ListAgeLimits> {
    const organizationId = this.orgContext.currentOrNull();
    const row = organizationId
      ? await this.prisma.client.organization.findUnique({
          where: { id: organizationId },
          select: {
            watchlistMaxAgeDaysAutomatic: true,
            watchlistMaxAgeMonthsNational: true,
          },
        })
      : null;
    return {
      daysAutomatic:
        row?.watchlistMaxAgeDaysAutomatic ?? LIST_AGE_DEFAULT_DAYS_AUTOMATIC,
      monthsNational:
        row?.watchlistMaxAgeMonthsNational ?? LIST_AGE_DEFAULT_MONTHS_NATIONAL,
    };
  }

  /** What a screening run NOW would be told about each list's age. */
  async findings(now: Date = new Date()): Promise<ListAgeFinding[]> {
    const [limits, published] = await Promise.all([
      this.limits(),
      this.versions.findAllPublishedForThisOffice(),
    ]);
    return listAgeFindings(
      published.map((v) => ({
        source: v.source,
        version: v.version,
        publishedAt: v.publishedAt,
        issuedOn: v.issuedOn,
      })),
      limits,
      now,
    );
  }

  async view() {
    const [limits, findings] = await Promise.all([
      this.limits(),
      this.findings(),
    ]);
    return { limits, lists: findings };
  }

  async update(
    input: { daysAutomatic: number; monthsNational: number },
    actor: AuthenticatedUser,
  ) {
    const organizationId = this.orgContext.currentOrNull();
    if (!organizationId) {
      throw new UnprocessableEntityException(
        refusal(
          'SCREENING_LIST_AGE_NEEDS_AN_OFFICE',
          'The list-age limits belong to an office; this session has none.',
        ),
      );
    }
    const before = await this.limits();
    await this.prisma.client.organization.update({
      where: { id: organizationId },
      data: {
        watchlistMaxAgeDaysAutomatic: input.daysAutomatic,
        watchlistMaxAgeMonthsNational: input.monthsNational,
      },
    });
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'ScreeningListAgeLimits',
      entityId: organizationId,
      beforeValue: { ...before },
      afterValue: { ...input },
    });
    return this.view();
  }
}
