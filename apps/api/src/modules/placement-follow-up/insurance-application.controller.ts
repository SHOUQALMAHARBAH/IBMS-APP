import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PlacementFollowUpService } from './placement-follow-up.service';
import {
  ByOpportunityOptionalQuery,
  ByOpportunityRequiredQuery,
  RecordApplicationDto,
  RecordApplicationResponseDto,
  CorrectReceiptDateDto,
  WithdrawApplicationResponseDto,
} from './dto/placement-follow-up.dto';

/**
 * MODULE 6 ITEMS 12 AND 13 — the formal insurance application to the chosen company, the date
 * the company received it, and the company's answer.
 */
@ApiTags('insurance-applications')
@Controller('insurance-applications')
export class InsuranceApplicationController {
  constructor(private readonly followUp: PlacementFollowUpService) {}

  @RequirePermissions(
    'insurance-application.read',
    'insurance-application.manage',
  )
  @Get()
  list(
    @Query() query: ByOpportunityOptionalQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.followUp.listApplications(query, user);
  }

  @RequirePermissions(
    'insurance-application.read',
    'insurance-application.manage',
  )
  @Get('choice')
  choice(
    @Query() query: ByOpportunityRequiredQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.followUp.choiceFor(query.opportunityId, user);
  }

  @RequirePermissions('insurance-application.manage')
  @Post()
  record(
    @Body() dto: RecordApplicationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.followUp.recordApplication(dto, user);
  }

  @RequirePermissions('insurance-application.manage')
  @Post(':id/responses')
  respond(
    @Param('id') id: string,
    @Body() dto: RecordApplicationResponseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.followUp.recordResponse(id, dto, user);
  }

  /**
   * 🔴 MODULE 19 PART 0 ITEM 5 — a mistyped receipt date is CORRECTED: a new row with a written
   * reason; the earlier date and who changed it stay; the last day is recomputed.
   */
  @RequirePermissions('insurance-application.manage')
  @Post(':id/receipt-date-corrections')
  correctReceiptDate(
    @Param('id') id: string,
    @Body() dto: CorrectReceiptDateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.followUp.correctReceiptDate(id, dto, user);
  }

  /** The same for a mistyped company answer: withdrawn with its reason, never deleted. */
  @RequirePermissions('insurance-application.manage')
  @Post(':id/responses/:responseId/withdrawals')
  withdrawResponse(
    @Param('id') id: string,
    @Param('responseId') responseId: string,
    @Body() dto: WithdrawApplicationResponseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.followUp.withdrawResponse(id, responseId, dto, user);
  }
}
