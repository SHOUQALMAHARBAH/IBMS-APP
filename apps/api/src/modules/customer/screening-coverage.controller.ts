import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ScreeningCoverageService } from './screening-coverage.service';
import { ScreeningOperationGateService } from './screening-operation-gate.service';
import {
  CoverageListQuery,
  PagedQuery,
  RecordNotDoneReasonDto,
} from './module15.dto';

/**
 * MODULE 15 part 0 item 3 — every customer is screened, or carries a written reason why not;
 * and item 7's recorded warnings. Paged on the server, pages counted from zero.
 */
@ApiTags('screening-coverage')
@Controller('screening-coverage')
export class ScreeningCoverageController {
  constructor(
    private readonly coverage: ScreeningCoverageService,
    private readonly gate: ScreeningOperationGateService,
  ) {}

  @RequirePermissions('sanctions.screen')
  @Get()
  list(@Query() query: CoverageListQuery) {
    return this.coverage.list(query);
  }

  @RequirePermissions('sanctions.screen')
  @Get('operation-warnings')
  warnings(@Query() query: PagedQuery) {
    return this.coverage.warnings(query);
  }

  /**
   * MODULE 12 leftovers (decision 235/3) — what is wrong with this customer's screening, asked
   * by the confirm step of the three operations that leave a warning. Any ONE of their three
   * existing codes opens it (`PermissionsGuard` ORs what it is given); ⛔ no new code and no
   * grant. It answers conditions only — see `ScreeningOperationGateService.beforeOperation`.
   */
  @RequirePermissions('policy.issue', 'endorsement.apply', 'refund.disburse')
  @Get(':customerId/before-operation')
  beforeOperation(@Param('customerId') customerId: string) {
    return this.gate.beforeOperation(customerId);
  }

  @RequirePermissions('sanctions.screen')
  @Post(':customerId/reason')
  recordReason(
    @Param('customerId') customerId: string,
    @Body() dto: RecordNotDoneReasonDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coverage.recordReason(customerId, dto.reason, user);
  }

  @RequirePermissions('screening.run')
  @Post(':customerId/screen')
  screenNow(
    @Param('customerId') customerId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.coverage.screenNow(customerId, user);
  }
}
