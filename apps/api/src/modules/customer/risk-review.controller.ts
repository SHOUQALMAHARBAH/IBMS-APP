import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RiskReviewService } from './risk-review.service';
import { ByKycRecordQuery, RecordRiskReviewDto } from './module15.dto';

/** MODULE 15 item 10 — the risk rating's history and its periodic review (art. 13/أ/2). */
@ApiTags('risk-rating-reviews')
@Controller('risk-rating-reviews')
export class RiskReviewController {
  constructor(private readonly reviews: RiskReviewService) {}

  @RequirePermissions('kyc.capture', 'kyc.approve', 'risk-rating.review')
  @Get()
  forFile(@Query() query: ByKycRecordQuery) {
    return this.reviews.forFile(query.kycRecordId);
  }

  @RequirePermissions('risk-rating.review')
  @Post()
  record(
    @Body() dto: RecordRiskReviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviews.record(dto, user);
  }
}
