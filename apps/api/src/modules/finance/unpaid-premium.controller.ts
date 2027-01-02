import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { clientIpForRecord } from '../../common/client-ip';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { streamed } from '../regulatory-returns/regulatory-shared';
import {
  CarryUnpaidDto,
  DecideDebtClosureDto,
  DirectPaymentDto,
  NonPaymentNoticeDto,
  RequestDebtClosureDto,
  UnpaidPremiumsQueryDto,
} from './dto/unpaid-premium.dto';
import { UnpaidPremiumService } from './unpaid-premium.service';

/** MODULE 8 part 3 — an instalment the customer did not pay the office. */
@ApiTags('unpaid-premiums')
@Controller('unpaid-premiums')
export class UnpaidPremiumController {
  constructor(private readonly unpaid: UnpaidPremiumService) {}

  @RequirePermissions(
    'receipt.record',
    'uncollected-debt.close.request',
    'uncollected-debt.close.approve',
    'carried-premium.pay.request',
    'carried-premium.pay.approve',
  )
  @Get()
  list(@Query() query: UnpaidPremiumsQueryDto) {
    return this.unpaid.list(query);
  }

  @RequirePermissions(
    'receipt.record',
    'uncollected-debt.close.request',
    'uncollected-debt.close.approve',
  )
  @Get(':instalmentId/papers/:documentId')
  async paper(
    @Param('instalmentId', ParseUUIDPipe) instalmentId: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return streamed(
      await this.unpaid.paper(instalmentId, documentId, user),
      response,
    );
  }

  /** Item 2 — the customer paid the insurer himself. */
  @RequirePermissions('receipt.record')
  @Post(':instalmentId/direct-payment')
  payDirect(
    @Param('instalmentId', ParseUUIDPipe) instalmentId: string,
    @Body() dto: DirectPaymentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unpaid.payDirect(instalmentId, dto, user);
  }

  /** Item 9 — art. 15/ح: the insurer is told at once. */
  @RequirePermissions('receipt.record')
  @Post(':instalmentId/insurer-notices')
  tellInsurer(
    @Param('instalmentId', ParseUUIDPipe) instalmentId: string,
    @Body() dto: NonPaymentNoticeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unpaid.tellInsurer(instalmentId, dto, user);
  }

  /** Item 10 — art. 19/أ/٣, by its declared window. Its own code is asked for inside. */
  @RequirePermissions('declared-act.unpaid-premium.declare')
  @Post(':instalmentId/carrying')
  carry(
    @Param('instalmentId', ParseUUIDPipe) instalmentId: string,
    @Body() dto: CarryUnpaidDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.unpaid.carry(
      instalmentId,
      dto,
      user,
      clientIpForRecord(request),
    );
  }

  /** Item 15 — a debt nobody will collect: asked for by one person, */
  @RequirePermissions('uncollected-debt.close.request')
  @Post(':instalmentId/closures')
  askToClose(
    @Param('instalmentId', ParseUUIDPipe) instalmentId: string,
    @Body() dto: RequestDebtClosureDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unpaid.askToClose(instalmentId, dto, user);
  }

  /** and answered by another. */
  @HttpCode(200)
  @RequirePermissions('uncollected-debt.close.approve')
  @Post('closures/:id/decision')
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideDebtClosureDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.unpaid.decide(id, dto, user);
  }
}
