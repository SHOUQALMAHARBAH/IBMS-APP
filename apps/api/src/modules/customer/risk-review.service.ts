import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { RiskRatingReview } from '@ibms/db';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { refusal } from '../../common/domain-refusal-codes';
import { addMonthsUtc } from './screening-list-age.config';
import type { RecordRiskReviewDto } from './module15.dto';

/**
 * AML Instructions 2/2016 art. 13/أ/2 — the review falls due «كل سنتين على الأكثر». The figure
 * is a legal-values row (`AML_RISK_REVIEW_MAX_MONTHS`); this constant is what the DATABASE'S own
 * CHECK holds (`RiskRatingReview_next_within_two_years`) and is kept beside it so the refusal can
 * say the date before the constraint does.
 */
export const RISK_REVIEW_MAX_MONTHS = 24;

/**
 * MODULE 15 item 10 — THE RATING BECOMES A HISTORY.
 *
 * `RiskRating` is one row per file and was overwritten in place: who rated, when it was last
 * looked at and when it is due again were not recorded anywhere. Every setting of the rating is
 * now a `RiskRatingReview` line the database refuses to rewrite — the automatic one a screening
 * makes, and a person's review with its reason and the next date.
 *
 * ⚠️ `POST /kyc-records/:id/schedule-review` (`scheduleReview`) was measured: it exists and
 * NOTHING calls it. It is NOT needed as a separate act: a review records its own next date and
 * moves the file's `nextReviewDueAt` with it, which is the one thing that route did. The route
 * is left as it is and is named in the module's paper as a route with no button.
 */
@Injectable()
export class RiskReviewService {
  private readonly logger = new Logger(RiskReviewService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async forFile(kycRecordId: string) {
    const kyc = await this.prisma.client.kYCRecord.findUnique({
      where: { id: kycRecordId },
      select: {
        id: true,
        customerId: true,
        nextReviewDueAt: true,
        riskRating: true,
      },
    });
    if (kyc === null) throw new NotFoundException('KYC file not found');
    const rows = await this.prisma.client.riskRatingReview.findMany({
      where: { kycRecordId },
      orderBy: [{ reviewedAt: 'desc' }, { id: 'asc' }],
    });
    const names = await this.userNames(
      rows
        .map((r) => r.reviewedByUserId)
        .filter((id): id is string => id !== null),
    );
    const lastByPerson = rows.find((r) => r.reviewedByUserId !== null) ?? null;
    const due = lastByPerson?.nextReviewDueOn ?? null;
    const today = new Date().toISOString().slice(0, 10);
    return {
      kycRecordId,
      customerId: kyc.customerId,
      level: kyc.riskRating?.level ?? null,
      /** The last time a PERSON reviewed it; null when nobody has. */
      lastReview: lastByPerson ? this.view(lastByPerson, names) : null,
      nextReviewDueOn: due ? due.toISOString().slice(0, 10) : null,
      overdue: due !== null && due.toISOString().slice(0, 10) < today,
      history: rows.map((row) => this.view(row, names)),
    };
  }

  async record(dto: RecordRiskReviewDto, actor: AuthenticatedUser) {
    const kyc = await this.prisma.client.kYCRecord.findUnique({
      where: { id: dto.kycRecordId },
      select: { id: true, riskRating: true },
    });
    if (kyc === null) throw new NotFoundException('KYC file not found');
    if (kyc.riskRating === null) {
      throw new UnprocessableEntityException(
        refusal(
          'RISK_REVIEW_FILE_HAS_NO_RATING',
          'This file has no risk rating yet. The first rating is set when the customer is screened.',
        ),
      );
    }
    const now = new Date();
    const today = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const next = new Date(`${dto.nextReviewDueOn}T00:00:00.000Z`);
    if (Number.isNaN(next.getTime()) || next.getTime() <= today.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'RISK_REVIEW_NEXT_DATE_IN_PAST',
          'The next review must be on a day after today.',
        ),
      );
    }
    if (
      next.getTime() > addMonthsUtc(today, RISK_REVIEW_MAX_MONTHS).getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'RISK_REVIEW_NEXT_DATE_BEYOND_TWO_YEARS',
          'The next review cannot be more than two years from today.',
        ),
      );
    }

    const before = kyc.riskRating.level;
    const review = await this.prisma.client.$transaction(async (tx) => {
      if (before !== dto.level) {
        await tx.riskRating.update({
          where: { id: kyc.riskRating!.id },
          data: { level: dto.level, reason: dto.reason.trim(), ratedAt: now },
        });
      }
      await tx.kYCRecord.update({
        where: { id: kyc.id },
        data: { nextReviewDueAt: next },
      });
      return tx.riskRatingReview.create({
        data: {
          kycRecordId: kyc.id,
          riskRatingId: kyc.riskRating!.id,
          level: dto.level,
          trigger: dto.trigger,
          reason: dto.reason.trim(),
          reviewedByUserId: actor.id,
          reviewedAt: now,
          nextReviewDueOn: next,
        },
      });
    });
    await this.safeAudit({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'RiskRatingReview',
      entityId: review.id,
      beforeValue: { level: before },
      afterValue: {
        kycRecordId: kyc.id,
        level: dto.level,
        trigger: dto.trigger,
        nextReviewDueOn: dto.nextReviewDueOn,
      },
    });
    return this.forFile(kyc.id);
  }

  private view(row: RiskRatingReview, names: Map<string, string>) {
    return {
      id: row.id,
      level: row.level,
      trigger: row.trigger,
      reason: row.reason,
      reviewedBy: row.reviewedByUserId
        ? (names.get(row.reviewedByUserId) ?? null)
        : null,
      reviewedAt: row.reviewedAt.toISOString(),
      nextReviewDueOn: row.nextReviewDueOn?.toISOString().slice(0, 10) ?? null,
    };
  }

  private async userNames(
    ids: readonly string[],
  ): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.prisma.client.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, fullName: true },
    });
    return new Map(rows.map((row) => [row.id, row.fullName]));
  }

  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Risk review: audit row for ${input.entityType} ${input.entityId} failed: ${(err as Error).message}`,
      );
    }
  }
}
