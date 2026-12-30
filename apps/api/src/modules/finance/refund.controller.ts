import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { clientIpForRecord } from '../../common/client-ip';
import { ApiTags } from '@nestjs/swagger';
import { RefundService } from './refund.service';
import { streamed } from '../regulatory-returns/regulatory-shared';
import {
  DisburseRefundDto,
  InsurerCreditDto,
  KeepRefundDto,
  RefundsQueryDto,
  UseBalanceDto,
} from './dto/refund-money.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * Process 37 — Refund disbursement (`IMPROVEMENTS.md` §3.2). The maker
 * (raise) and checker (approve) steps live on the Process 22 endorsement
 * flow; this is the payment-execution step.
 *
 * Standalone refund raise (`POST /refunds`, the seeded-but-unwired
 * `refund.raise`) remains documented future work — it needs
 * `Refund.endorsementId` to become nullable, since today every refund is
 * anchored to the endorsement whose premium adjustment created it.
 */
@ApiTags('refunds')
@Controller('refunds')
export class RefundController {
  constructor(private readonly refunds: RefundService) {}

  /**
   * Execute the refund payment: stamp `paidAt` and write the money that
   * moved in one transaction. Refuses an unapproved
   * at/above-threshold refund (maker/checker) and one whose endorsement was
   * never APPLIED. See `RefundService.disburse`. */
  @RequirePermissions('refund.disburse')
  @Post(':id/disburse')
  disburse(
    @Param('id') id: string,
    @Body() dto: DisburseRefundDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.refunds.disburse(id, dto, user);
  }

  @RequirePermissions('refund.disburse')
  @Get()
  list(@Query() query: RefundsQueryDto) {
    return this.refunds.list(query);
  }

  /** What the insurer gave back, as its own credit writes it. */
  @RequirePermissions('refund.disburse')
  @Post(':id/insurer-credit')
  recordCredit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InsurerCreditDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.refunds.recordCredit(id, dto, user);
  }

  /** The customer asked the office to keep it, in writing. */
  @RequirePermissions('refund.disburse')
  @Post(':id/keeping')
  keep(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: KeepRefundDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.refunds.keep(id, dto, user);
  }

  /** His balance pays an instalment: two movements. */
  @RequirePermissions('refund.disburse')
  @Post(':id/balance-uses')
  useBalance(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UseBalanceDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.refunds.useBalance(id, dto, user, clientIpForRecord(request));
  }

  /** His own unpaid instalments, which the balance may pay. */
  @RequirePermissions('refund.disburse')
  @Get(':id/instalments')
  instalments(@Param('id', ParseUUIDPipe) id: string) {
    return this.refunds.instalmentsHeOwes(id);
  }

  @RequirePermissions('refund.disburse')
  @Get(':id/consent-paper')
  async consentPaper(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return streamed(await this.refunds.consentPaper(id, user), response);
  }
}
