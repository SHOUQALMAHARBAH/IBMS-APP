import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { MandateWarningService } from '../mandate/mandate-warning.service';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { streamed } from '../regulatory-returns/regulatory-shared';
import { ClaimMoneyService } from './claim-money.service';
import {
  ClaimMoneyHandOverDto,
  ClaimMoneyQueryDto,
  ClaimMoneyReceivedDto,
  ClaimPaidDirectDto,
  DecideClaimMoneyAboveDto,
} from './dto/claim-money.dto';

/** MODULE 8 item 12 — which way the money of a claim went. */
@ApiTags('claim-money')
@Controller('claim-money')
export class ClaimMoneyController {
  constructor(
    private readonly money: ClaimMoneyService,
    private readonly mandates: MandateWarningService,
  ) {}

  @RequirePermissions('claim-money.record', 'claim-money.excess.approve')
  @Get()
  list(@Query() query: ClaimMoneyQueryDto) {
    return this.money.list(query);
  }

  @RequirePermissions('claim-money.record')
  @Post(':claimId/direct')
  payDirect(
    @Param('claimId', ParseUUIDPipe) claimId: string,
    @Body() dto: ClaimPaidDirectDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.money.payDirect(claimId, dto, user);
  }

  @RequirePermissions('claim-money.record')
  @Post(':claimId/receipt')
  async receive(
    @Param('claimId', ParseUUIDPipe) claimId: string,
    @Body() dto: ClaimMoneyReceivedDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const saved = await this.money.receive(claimId, dto, user);
    // The same warning the company's decision asks for: one for a claim, whoever meets it first.
    await this.mandates.recordAct(
      'CLAIM_APPROVED',
      claimId,
      dto.mandateReason,
      user,
    );
    return saved;
  }

  @RequirePermissions('claim-money.excess.approve')
  @Post('above-decision/:requestId/answer')
  decideAbove(
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: DecideClaimMoneyAboveDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.money.decideAbove(requestId, dto, user);
  }

  @RequirePermissions('claim-money.record')
  @Post(':claimId/hand-over')
  handOver(
    @Param('claimId', ParseUUIDPipe) claimId: string,
    @Body() dto: ClaimMoneyHandOverDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.money.handOver(claimId, dto, user);
  }

  @RequirePermissions('claim-money.record')
  @Get(':claimId/proof')
  async proof(
    @Param('claimId', ParseUUIDPipe) claimId: string,
    @Query('part', new ParseUUIDPipe({ optional: true }))
    partId: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return streamed(await this.money.proof(claimId, partId, user), response);
  }
}
