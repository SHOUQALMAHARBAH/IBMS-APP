import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PolicyEndMessageService } from './policy-end-message.service';
import { RenewalService } from './renewal.service';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { TransitionRenewalCaseDto } from './dto/transition-renewal-case.dto';
import { SetRenewalFlagsDto } from './dto/set-renewal-flags.dto';
import {
  PolicyEndMessageQueryDto,
  RecordInsurerRenewalNoticeDto,
  RecordPolicyEndNoticeDto,
  RecordRenewalOutcomeDto,
  RecordRenewalRequestDto,
  RenewalRateQueryDto,
  RenewalWorkQueryDto,
  SendPolicyEndMessageDto,
  SetRenewalWindowLineDto,
  WithdrawRenewalStatementDto,
} from './dto/renewal-module-18.dto';

/**
 * Part 3.9 — Renewal Management, and module 18.
 *
 * ⚠️ «Renewal» here is the renewal of a CUSTOMER'S POLICY. The renewal under study of the
 * office's own licence (owner decision 128) is another thing, in the licence module, and shares
 * neither a route nor a word with this one.
 *
 * `renewal.read` / `renewal.manage` are the two codes this module always had. Module 18 adds
 * three, for the three acts that are somebody else's than the person working the case:
 * `renewal.window.manage` (the office's own window), `renewal.notice.record` (what arrived from
 * the insurer and what the customer was told) and `renewal.rate.read` (the rate).
 *
 * ⚠️ The work list and one case are read by EITHER `renewal.read` or `renewal.notice.record`: a
 * person who records what arrived has to be able to open the case it arrived for, and a code
 * whose only form sits behind somebody else's code is a route without a screen.
 */
@ApiTags('renewal')
@Controller('renewal-cases')
export class RenewalController {
  constructor(private readonly renewal: RenewalService) {}

  /** On-demand run of the same sweep the nightly cron performs. */
  @RequirePermissions('renewal.manage')
  @Post('detect')
  detect(@CurrentUser() user: AuthenticatedUser) {
    return this.renewal.runSweep(user.id);
  }

  /** Item 10 — the work list, nearest end first. Declared before `:id`. */
  @RequirePermissions('renewal.read', 'renewal.notice.record')
  @Get('work')
  work(@Query() query: RenewalWorkQueryDto) {
    return this.renewal.work(query);
  }

  /**
   * Item 10 — the renewal rate per line, insurer or employee.
   *
   * 🔴 A YEAR'S RATE DOES NOT MOVE WHEN A FILE IS BLOCKED. A customer whose renewal was lost is
   * exactly the one whose relationship ends and whose file is blocked a night later; hidden from
   * this count, last year's «six of ten» would read «six of six». So the figure counts every case
   * it always counted, carries no name of his, and says how many of them the list will not show.
   */
  @ReachesBlockedRecords('a figure counts every record it always counted')
  @RequirePermissions('renewal.rate.read')
  @Get('rate')
  rate(@Query() query: RenewalRateQueryDto) {
    return this.renewal.rate(query.by, query.year);
  }

  @RequirePermissions('renewal.read', 'renewal.notice.record')
  @Get(':id')
  get(@Param('id') id: string) {
    return this.renewal.open(id);
  }

  @RequirePermissions('renewal.manage')
  @Post(':id/transition')
  transition(
    @Param('id') id: string,
    @Body() dto: TransitionRenewalCaseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.renewal.transition(id, dto.toStatus, user.id);
  }

  @RequirePermissions('renewal.manage')
  @Patch(':id/flags')
  setFlags(
    @Param('id') id: string,
    @Body() dto: SetRenewalFlagsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.renewal.setFlags(id, dto, user.id);
  }

  /** OWNER DECISION 243/3 — a statement made by mistake, withdrawn with a written reason. */
  @RequirePermissions('renewal.manage')
  @Post(':id/statements/withdrawals')
  withdrawStatement(
    @Param('id') id: string,
    @Body() dto: WithdrawRenewalStatementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.renewal.withdrawStatement(id, dto, user.id);
  }

  /** Item 4 — the insurer's renewal notice, with the day it arrived. */
  @RequirePermissions('renewal.notice.record')
  @Post(':id/insurer-notices')
  recordInsurerNotice(
    @Param('id') id: string,
    @Body() dto: RecordInsurerRenewalNoticeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.renewal.recordInsurerNotice(id, dto, user.id);
  }

  /** Item 6 — the renewal request art. 29/ج counts from. */
  @RequirePermissions('renewal.manage')
  @Patch(':id/renewal-request')
  recordRenewalRequest(
    @Param('id') id: string,
    @Body() dto: RecordRenewalRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.renewal.recordRenewalRequest(id, dto, user.id);
  }

  /** Item 8 — how the renewal ended. */
  @RequirePermissions('renewal.manage')
  @Post(':id/outcome')
  recordOutcome(
    @Param('id') id: string,
    @Body() dto: RecordRenewalOutcomeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.renewal.recordOutcome(id, dto, user.id);
  }
}

/** Item 5 — the customer knows his end date (art. 16/م): recorded per policy. */
@ApiTags('renewal')
@Controller('policies')
export class PolicyEndNoticeController {
  constructor(
    private readonly renewal: RenewalService,
    private readonly messages: PolicyEndMessageService,
  ) {}

  @RequirePermissions('renewal.read', 'renewal.notice.record')
  @Get(':policyId/end-notices')
  endNotices(@Param('policyId') policyId: string) {
    return this.renewal.endNotices(policyId);
  }

  @RequirePermissions('renewal.notice.record')
  @Post(':policyId/end-notices')
  recordEndNotice(
    @Param('policyId') policyId: string,
    @Body() dto: RecordPolicyEndNoticeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.renewal.recordEndNotice(policyId, dto, user.id);
  }

  /** OWNER DECISION 243/2 — the ready text, for the employee to read before he sends it. */
  @RequirePermissions('renewal.notice.record')
  @Get(':policyId/end-notices/message')
  endMessage(
    @Param('policyId') policyId: string,
    @Query() query: PolicyEndMessageQueryDto,
  ) {
    return this.messages.message(policyId, query.kind);
  }

  /** Sent from the office's mailbox, and recorded only once it left. */
  @RequirePermissions('renewal.notice.record')
  @Post(':policyId/end-notices/send')
  sendEndMessage(
    @Param('policyId') policyId: string,
    @Body() dto: SendPolicyEndMessageDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.messages.send(policyId, dto, user.id);
  }
}

/** Item 2 — the office's own window. */
@ApiTags('renewal')
@Controller('renewal-settings')
export class RenewalSettingsController {
  constructor(private readonly renewal: RenewalService) {}

  @RequirePermissions('renewal.read', 'renewal.window.manage')
  @Get()
  settings() {
    return this.renewal.settings();
  }

  @RequirePermissions('renewal.window.manage')
  @Put('lines/:insuranceLineId')
  setWindowLine(
    @Param('insuranceLineId') insuranceLineId: string,
    @Body() dto: SetRenewalWindowLineDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.renewal.setWindowLine(
      insuranceLineId,
      dto.daysBeforeEnd,
      user.id,
    );
  }

  @RequirePermissions('renewal.window.manage')
  @Delete('lines/:insuranceLineId')
  clearWindowLine(
    @Param('insuranceLineId') insuranceLineId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.renewal.clearWindowLine(insuranceLineId, user.id);
  }
}
