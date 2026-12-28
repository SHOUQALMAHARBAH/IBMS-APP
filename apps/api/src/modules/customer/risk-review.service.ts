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
import {
  RATING_REASON_CLEAR,
  RATING_REASON_HIT,
  RATING_REASON_NOT_SCREENABLE,
} from './screening-rating-reasons';

/**
 * AML Instructions 2/2016 art. 13/أ/2 — the review falls due «كل سنتين على الأكثر». The figure
 * is a legal-values row (`AML_RISK_REVIEW_MAX_MONTHS`); this constant is what the DATABASE'S own
 * CHECK holds (`RiskRatingReview_next_within_two_years`) and is kept beside it so the refusal can
 * say the date before the constraint does.
 */
export const RISK_REVIEW_MAX_MONTHS = 24;

/**
 * MODULE 12 leftovers (decision 235, items 2 and 3) — the automatic rating's reason is DATA.
 *
 * `ScreeningService` stores one of three English sentences, and before module 15 it stored two
 * others. None is shown: the row travels with a KIND and the screen words it in Arabic. ⛔ The
 * stored rows are not rewritten. A sentence that is none of these was typed by a person and is
 * shown as typed.
 */
export type AutomaticReasonKind =
  'AUTOMATIC_HIT' | 'AUTOMATIC_CLEAR' | 'AUTOMATIC_NOT_SCREENABLE';

/** The two sentences stored before module 15. The second was written even when no list answered. */
export const OLD_RATING_REASON_HIT =
  'Automatic: at least one sanctions/PEP/AML screening result was a HIT';
export const OLD_RATING_REASON_CLEAR =
  'Automatic: all sanctions/PEP/AML screening results were CLEAR';

const STORED_REASON_KIND: Readonly<Record<string, AutomaticReasonKind>> = {
  [RATING_REASON_HIT]: 'AUTOMATIC_HIT',
  [RATING_REASON_CLEAR]: 'AUTOMATIC_CLEAR',
  [RATING_REASON_NOT_SCREENABLE]: 'AUTOMATIC_NOT_SCREENABLE',
  [OLD_RATING_REASON_HIT]: 'AUTOMATIC_HIT',
  [OLD_RATING_REASON_CLEAR]: 'AUTOMATIC_CLEAR',
};

/**
 * What one history row says, given WHEN a list was really consulted for this file.
 *
 * 🔴 A LEVEL NOBODY ASSESSED IS NOT «عادية». A row a screening wrote at STANDARD is an assessed
 * level only if a sanctions list had answered by then; otherwise the stored level is kept and
 * the row is marked `levelDetermined: false`. `realCheckTimes` are the `screenedAt` of this
 * file's sanctions results that consulted a list (CLEAR or HIT, not `recordedWithoutACheck`).
 */
export function describeRatingRow(
  row: {
    level: string;
    reason: string | null;
    reviewedByUserId: string | null;
    reviewedAt: Date;
  },
  realCheckTimes: readonly Date[],
): { reasonKind: AutomaticReasonKind | null; levelDetermined: boolean } {
  if (row.reviewedByUserId !== null) {
    return { reasonKind: null, levelDetermined: true };
  }
  const stored = row.reason === null ? null : STORED_REASON_KIND[row.reason];
  if (row.level === 'HIGH') {
    return { reasonKind: stored ?? null, levelDetermined: true };
  }
  // One second of grace: the results are written just before the rating in the same run.
  const checkedByThen = realCheckTimes.some(
    (at) => at.getTime() <= row.reviewedAt.getTime() + 1000,
  );
  if (stored === 'AUTOMATIC_NOT_SCREENABLE' || !checkedByThen) {
    return { reasonKind: 'AUTOMATIC_NOT_SCREENABLE', levelDetermined: false };
  }
  return { reasonKind: stored ?? null, levelDetermined: true };
}

/**
 * MODULE 15 item 10 — THE RATING BECOMES A HISTORY.
 *
 * `RiskRating` is one row per file and was overwritten in place: who rated, when it was last
 * looked at and when it is due again were not recorded anywhere. Every setting of the rating is
 * now a `RiskRatingReview` line the database refuses to rewrite — the automatic one a screening
 * makes, and a person's review with its reason and the next date.
 *
 * ⚠️ A review records its own next date and moves the file's `nextReviewDueAt` with it. The
 * route that used to set that date alone was called by nothing and was removed (owner decision
 * 235, question 23).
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
    const realCheckTimes = await this.realCheckTimes(kycRecordId);
    const lastByPerson = rows.find((r) => r.reviewedByUserId !== null) ?? null;
    const due = lastByPerson?.nextReviewDueOn ?? null;
    const today = new Date().toISOString().slice(0, 10);
    return {
      kycRecordId,
      customerId: kyc.customerId,
      level: kyc.riskRating?.level ?? null,
      /**
       * False when the stored level was written by a screening that consulted no list and
       * nothing since has assessed it: no real check, no person's review. The stored level is
       * kept as it is (the approval hold reads the screening, not this); the screen says «غير
       * محدَّدة» and that no check ran.
       */
      levelDetermined:
        kyc.riskRating === null
          ? false
          : kyc.riskRating.level === 'HIGH' ||
            lastByPerson !== null ||
            realCheckTimes.length > 0,
      /** The last time a PERSON reviewed it; null when nobody has. */
      lastReview: lastByPerson
        ? this.view(lastByPerson, names, realCheckTimes)
        : null,
      nextReviewDueOn: due ? due.toISOString().slice(0, 10) : null,
      overdue: due !== null && due.toISOString().slice(0, 10) < today,
      history: rows.map((row) => this.view(row, names, realCheckTimes)),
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

  /** When a sanctions list was really consulted for this file — see `describeRatingRow`. */
  private async realCheckTimes(kycRecordId: string): Promise<Date[]> {
    const rows = await this.prisma.client.screeningResult.findMany({
      where: {
        kycRecordId,
        screeningType: 'SANCTIONS',
        recordedWithoutACheck: false,
        result: { in: ['CLEAR', 'HIT'] },
      },
      select: { screenedAt: true },
    });
    return rows.map((row) => row.screenedAt);
  }

  private view(
    row: RiskRatingReview,
    names: Map<string, string>,
    realCheckTimes: readonly Date[],
  ) {
    const said = describeRatingRow(row, realCheckTimes);
    return {
      id: row.id,
      level: row.level,
      levelDetermined: said.levelDetermined,
      trigger: row.trigger,
      /** Set when the reason is one of the automatic sentences: the screen words the KIND. */
      reasonKind: said.reasonKind,
      // A person's own words only. An automatic sentence is English data and is not sent.
      reason: said.reasonKind === null ? row.reason : null,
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
