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
}
