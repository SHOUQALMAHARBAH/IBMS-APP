import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OpportunityService } from './opportunity.service';
import { RecordFileService } from '../customer/record-file.service';
import { CreateOpportunityDto } from './dto/create-opportunity.dto';
import { ListOpportunitiesQueryDto } from './dto/list-opportunities-query.dto';
import { SetTargetPremiumThresholdDto } from './dto/set-target-premium-threshold.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/** Process 11 — RFQ / Market Submission (backlog Part C #11, Domain B). The
 * minimal Opportunity parent an RFQ hangs off — created from a FINALIZED
 * Insurance Program, then list/read only (see opportunity.service.ts for why
 * the lifecycle stops here). Frontend: apps/web/app/(app)/opportunities/,
 * reached from a finalized insurance program. */
@ApiTags('opportunities')
@Controller('opportunities')
export class OpportunityController {
  constructor(
    private readonly opportunities: OpportunityService,
    /* Owner decisions 182/183 — shared with the customer file, never a second copy. */
    private readonly recordFiles: RecordFileService,
  ) {}

  @RequirePermissions('opportunity.create')
  @Post()
  create(
    @Body() dto: CreateOpportunityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.opportunities.create(dto, user);
  }

  @RequirePermissions('opportunity.read')
  @Get()
  list(
    @Query() query: ListOpportunitiesQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.opportunities.list(query, user);
  }

  /**
   * `GET /opportunities/:id/file` — owner decisions 182 and 183.
   *
   * The counted tabs, the journey bar, the ONE next step, and the responsible employee's NAME —
   * which for an opportunity is its CUSTOMER's owner (decision 183 ruling 1: «كل ما للعميل …
   * يتبع مسؤوله»), because ⛔ no owner column is added to `Opportunity`.
   *
   * ⚠️ DECLARED BEFORE `@Get(':id')`, or `file` is parsed as an opportunity id — the ordering rule
   * `customer.controller.ts` records for its own two prefix routes.
   *
   * ⛔ ON THE SCREEN'S OWN CODE AND NO NEW ONE, with each tab gated again inside
   * `record-file.service.ts`.
   */
  @RequirePermissions('opportunity.read')
  @Get(':id/file')
  file(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.recordFiles.forOpportunity(user, id);
  }

  @RequirePermissions('opportunity.read')
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.opportunities.get(id, user);
  }

  /** Process 16 — set (or clear, with `null`) the configurable premium
   * threshold that triggers senior-officer approval of the recommendation. */
  @RequirePermissions('opportunity.set-target-threshold')
  @Patch(':id/target-premium-threshold')
  setTargetPremiumThreshold(
    @Param('id') id: string,
    @Body() dto: SetTargetPremiumThresholdDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.opportunities.setTargetPremiumThreshold(id, dto, user);
  }
}
