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
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { generated } from '../regulatory-returns/regulatory-shared';
import { CommissionSplitService } from './commission-split.service';
import {
  PartnerInvoiceDto,
  PartnerSeriesQueryDto,
  PartnerStatementFileQueryDto,
  PartnerStatementQueryDto,
  PartnerTaxNumberDto,
  PayPartnerDto,
  RecordGivenBackDto,
  ShareAPolicyDto,
} from './dto/partner-share.dto';
import { PartnerShareService } from './partner-share.service';

/** MODULE 13 part 2 — what this office owes the brokers it shares a commission with. */
@ApiTags('partner-shares')
@Controller('partner-shares')
export class PartnerShareController {
  constructor(
    private readonly shares: PartnerShareService,
    private readonly splits: CommissionSplitService,
  ) {}

  @RequirePermissions('partner-share.read', 'partner-share.pay')
  @Get()
  list(
    @Query() query: PartnerSeriesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.shares.list(query.series, actor);
  }

  /** With whom a policy's commission is shared. ⛔ What came of it is answered to a reader of the shares only. */
  @RequirePermissions(
    'partner-share.read',
    'partner-share.pay',
    'co-brokerage.read',
    'co-brokerage.manage',
  )
  @Get('policies/:policyId')
  ofPolicy(
    @Param('policyId', ParseUUIDPipe) policyId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.splits.ofPolicy(policyId, actor);
  }

  @RequirePermissions('partner-share.read', 'partner-share.pay')
  @Get('partners/:partnerId')
  statement(
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Query() query: PartnerStatementQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.shares.statement(partnerId, query, actor);
  }

  @RequirePermissions('partner-share.read', 'partner-share.pay')
  @Get('partners/:partnerId/file')
  async file(
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Query() query: PartnerStatementFileQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(
      await this.shares.file(partnerId, query.series, query.format, actor),
      response,
    );
  }

  @RequirePermissions('partner-share.pay')
  @Put('partners/:partnerId/tax-number')
  setTaxNumber(
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Body() dto: PartnerTaxNumberDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.shares.setTaxNumber(partnerId, dto.taxNumber, actor);
  }

  @RequirePermissions('partner-share.pay')
  @Post('partners/:partnerId/payments')
  pay(
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Body() dto: PayPartnerDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.shares.pay(partnerId, dto, actor);
  }

  /** His commission was taken back after he was paid, and he gives his share back. */
  @RequirePermissions('partner-share.pay')
  @Post('partners/:partnerId/given-back')
  giveBack(
    @Param('partnerId', ParseUUIDPipe) partnerId: string,
    @Body() dto: RecordGivenBackDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.shares.giveBack(partnerId, dto, actor);
  }

  /** The invoice he issued the office for a payment, where it came after it. */
  @RequirePermissions('partner-share.pay')
  @Post('payments/:paymentId/invoice')
  recordInvoice(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Body() dto: PartnerInvoiceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.shares.recordInvoice(paymentId, dto, actor);
  }

  @RequirePermissions('partner-share.read', 'partner-share.pay')
  @Get('payments/:paymentId/invoice/file')
  async invoiceFile(
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(await this.shares.invoiceFile(paymentId, actor), response);
  }
}

/** Which policies a signed agreement shares the commission of (items 1 and 4). */
@ApiTags('co-brokerage-agreements')
@Controller('co-brokerage-agreements/:agreementId/policies')
export class CommissionSplitController {
  constructor(private readonly splits: CommissionSplitService) {}

  @RequirePermissions('co-brokerage.manage')
  @Get()
  toShare(
    @Param('agreementId', ParseUUIDPipe) agreementId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.splits.policiesToShare(agreementId, actor);
  }

  @RequirePermissions('co-brokerage.manage')
  @Post()
  tie(
    @Param('agreementId', ParseUUIDPipe) agreementId: string,
    @Body() dto: ShareAPolicyDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.splits.tie(agreementId, dto.policyId, actor);
  }

  /** Before the policy is issued, and never after it. */
  @RequirePermissions('co-brokerage.manage')
  @Post(':splitId/withdraw')
  @HttpCode(204)
  untie(
    @Param('agreementId', ParseUUIDPipe) agreementId: string,
    @Param('splitId', ParseUUIDPipe) splitId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.splits.untie(agreementId, splitId, actor);
  }
}
