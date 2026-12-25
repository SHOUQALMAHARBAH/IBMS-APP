import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ClaimFollowService } from './claim-follow.service';
import {
  CreateClaimRequiredPaperDto,
  HandOverClaimsDto,
  SetClaimStaleLimitDto,
} from './dto/claim-follow.dto';

/**
 * MODULE 10 — what the OFFICE decides about its claims work, on its own prefix so no path here
 * can be read as a claim id: the list of required papers per line (item 11), the «راكد» limit
 * (item 8, decision 188) and passing an employee's open claims on (item 7).
 */
@ApiTags('claims')
@Controller('claim-settings')
export class ClaimSettingsController {
  constructor(private readonly follow: ClaimFollowService) {}

  @RequirePermissions(
    'claim.read',
    'claim.document',
    'claim.required-papers.manage',
  )
  @Get('required-papers')
  requiredPapers() {
    return this.follow.requiredPapers();
  }

  @RequirePermissions('claim.required-papers.manage')
  @Post('required-papers')
  addRequiredPaper(
    @Body() dto: CreateClaimRequiredPaperDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.addRequiredPaper(dto, user);
  }

  @RequirePermissions('claim.required-papers.manage')
  @Delete('required-papers/:id')
  retireRequiredPaper(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.retireRequiredPaper(id, user);
  }

  @RequirePermissions('claim.read', 'claim.followup.manage')
  @Get('stale-limit')
  staleLimit(@CurrentUser() user: AuthenticatedUser) {
    return this.follow.staleLimit(user);
  }

  @RequirePermissions('claim.followup.manage')
  @Put('stale-limit')
  setStaleLimit(
    @Body() dto: SetClaimStaleLimitDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.setStaleLimit(dto.days, user);
  }

  /** Who a claim may pass to, with the open claims each already carries. */
  @RequirePermissions('claim.reassign')
  @Get('assignable-users')
  assignableUsers() {
    return this.follow.assignableUsers();
  }

  /** Who holds open claims today — an employee who left is on this list and not the one above. */
  @RequirePermissions('claim.reassign')
  @Get('open-claim-holders')
  openClaimHolders() {
    return this.follow.openClaimHolders();
  }

  /** An employee who leaves passes ALL his open claims on, in one act. */
  @RequirePermissions('claim.reassign')
  @Post('hand-over')
  handOver(
    @Body() dto: HandOverClaimsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.handOver(dto, user);
  }
}
