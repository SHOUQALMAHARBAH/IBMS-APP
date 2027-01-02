import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { APPROVAL_CODES } from './approval-chain.config';
import { ApprovalChainService } from './approval-chain.service';
import {
  ApproveStageDto,
  ListApprovalsQueryDto,
  SaveApprovalChainDto,
} from './dto/approval-chain.dto';

/**
 * ط١٢١ (owner decision 253/3). Whoever asks for, or answers, one kind of request reads where the requests of THAT kind
 * stand; the service keeps the other kinds from him. Setting a chain is the act that says who approves in the office,
 * so it is the administrator's code that already says so, and no code is added.
 */
@ApiTags('approvals')
@Controller('approvals')
export class ApprovalChainController {
  constructor(private readonly chains: ApprovalChainService) {}

  @RequirePermissions(...APPROVAL_CODES)
  @Get()
  list(
    @Query() query: ListApprovalsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chains.list(user, query.mine === true);
  }

  @RequirePermissions('duty-segregation.mode.declare', 'internal-controls.view')
  @Get('chains')
  settings() {
    return this.chains.settings();
  }

  @RequirePermissions('duty-segregation.mode.declare')
  @Put('chains/:constraint')
  save(
    @Param('constraint') constraint: string,
    @Body() dto: SaveApprovalChainDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chains.save(constraint, dto, user);
  }

  @RequirePermissions(...APPROVAL_CODES)
  @Get(':constraint/:entityId')
  one(
    @Param('constraint') constraint: string,
    @Param('entityId', ParseUUIDPipe) entityId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chains.ofRequest(constraint, entityId, user);
  }

  /** ⛔ Asks for the permission that approves this kind: a stage is an approval, and a chain gives nobody one. */
  @RequirePermissions(...APPROVAL_CODES)
  @Post(':constraint/:entityId/stage')
  @HttpCode(200)
  approve(
    @Param('constraint') constraint: string,
    @Param('entityId', ParseUUIDPipe) entityId: string,
    @Body() dto: ApproveStageDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chains.approveStage(
      constraint,
      entityId,
      dto.standInReason,
      user,
    );
  }
}
