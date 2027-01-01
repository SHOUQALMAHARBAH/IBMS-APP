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
import type { Response } from 'express';
import { CombinedDutyDeclarationDto } from '../../common/dto/combined-duty-declaration.dto';
import { ApiTags } from '@nestjs/swagger';
import { DsrService } from './dsr.service';
import { DsrHandlingService } from './dsr-handling.service';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';
import { RequireStepUp } from '../auth/decorators/require-step-up.decorator';
import { generated } from '../regulatory-returns/regulatory-shared';
import { PauseSlaTimerDto } from '../sla/dto/sla-policy.dto';
import { CreateDsrDto } from './dto/create-dsr.dto';
import { AssignDsrDto } from './dto/assign-dsr.dto';
import { ApplyDsrExtensionDto } from './dto/apply-dsr-extension.dto';
import { FulfilDsrDto } from './dto/fulfil-dsr.dto';
import { PartiallyFulfilDsrDto } from './dto/partially-fulfil-dsr.dto';
import { RejectDsrDto } from './dto/reject-dsr.dto';
import { ListDsrQueryDto } from './dto/list-dsr-query.dto';
import {
  RecordDsrAnswerDto,
  RecordDsrLegalAdviceDto,
  VerifyDsrIdentityDto,
} from './dto/dsr-step.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * M04 (backlog Part D, Process #52) — Data Subject Request Management.
 * `dsr.log` (broad — any front-line role that might receive a request) gates
 * create + read; `dsr.handle` (DPO-only) gates every working action;
 * `dsr.close` (DPO-only) gates the mandatory-sign-off closure —
 * `dsr.service.ts`'s header comment.
 */
// Nobody's right over his data ends when his file is blocked: he may still ask what is kept about him.
@ReachesBlockedRecords('a former customer keeps his rights over his data')
@ApiTags('pdpl')
@Controller('dsr')
export class DsrController {
  constructor(
    private readonly dsr: DsrService,
    private readonly handling: DsrHandlingService,
  ) {}

  @RequirePermissions('dsr.log')
  @Post()
  create(@Body() dto: CreateDsrDto, @CurrentUser() user: AuthenticatedUser) {
    return this.dsr.create(dto, user.id);
  }

  @RequirePermissions('dsr.log')
  @Get()
  list(
    @Query() query: ListDsrQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dsr.list(query, user.id);
  }

  @RequirePermissions('dsr.log')
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dsr.get(id, user.id);
  }

  /**
   * Stop this request's statutory clock, with a stated reason.
   *
   * ## WHY THE CONTROL IS HERE AND NOT ONLY ON THE DEADLINES DASHBOARD
   *
   * `sla.timer.pause` is held by the Manager, Compliance and the Data Protection
   * Officer — and the DPO does NOT hold `sla-dashboard.view`, so for the one role whose
   * own statutory clocks are the likeliest thing anybody would legitimately pause, the
   * capability was unreachable (IMPROVEMENTS § 1.61). The owner's decision was to move
   * the control to the request rather than hand the DPO the whole office's deadlines
   * dashboard: the pause happens for ONE request, for ONE stated cause, so it belongs
   * where that request is, and granting the dashboard would widen what the role sees for
   * the whole office to save a line of code.
   *
   * Gated on `sla.timer.pause` — NOT on `dsr.handle`. Stopping a compliance clock is the
   * same act here as anywhere else and must need the same permission; a route that let
   * anyone who can handle a request also stop its clock would be a quiet widening of who
   * may pause a statutory deadline.
   */
  @RequirePermissions('sla.timer.pause')
  @Post(':id/sla/pause')
  pauseSla(
    @Param('id') id: string,
    @Body() dto: PauseSlaTimerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dsr.pauseSla(id, dto.reason, user);
  }

  @RequirePermissions('sla.timer.pause')
  @Post(':id/sla/resume')
  resumeSla(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dsr.resumeSla(id, user);
  }

  /** What the request's own page shows: who asked, what was decided, and what this kind of request needs. */
  @RequirePermissions('dsr.handle', 'dsr.close')
  @Get(':id/handling')
  handlingOf(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.handling.read(id, user);
  }

  /** Module 11 item 12 — the copy the office hands him: the whole of one person, so a second proof. */
  @RequirePermissions('dsr.handle')
  @RequireStepUp()
  @Get(':id/copy')
  async copy(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(await this.handling.copy(id, user), response);
  }

  @RequirePermissions('dsr.handle')
  @Post(':id/consents/:consentId/withdraw')
  withdrawConsent(
    @Param('id') id: string,
    @Param('consentId', ParseUUIDPipe) consentId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.handling.withdrawConsent(id, consentId, user);
  }

  @RequirePermissions('dsr.handle')
  @Post(':id/verify-identity')
  verifyIdentity(
    @Param('id') id: string,
    @Body() dto: VerifyDsrIdentityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dsr.verifyIdentity(id, dto, user.id);
  }

  /** Whoever received the request hands it over, so the code that records one is enough. */
  @RequirePermissions('dsr.log', 'dsr.handle')
  @Post(':id/refer')
  refer(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dsr.refer(id, user.id);
  }

  @RequirePermissions('dsr.handle')
  @Post(':id/legal-advice')
  recordLegalAdvice(
    @Param('id') id: string,
    @Body() dto: RecordDsrLegalAdviceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dsr.recordLegalAdvice(id, dto, user.id);
  }

  @RequirePermissions('dsr.handle')
  @Post(':id/answer')
  recordAnswer(
    @Param('id') id: string,
    @Body() dto: RecordDsrAnswerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dsr.recordAnswer(id, dto, user.id);
  }

  /** PRIV-SOP-05 step 8 — the answer on paper, in the office's name. */
  @RequirePermissions('dsr.handle', 'dsr.close')
  @Get(':id/reply')
  async reply(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(await this.handling.reply(id, user), response);
  }

  /** The paper that lets him ask for another person. Served here and nowhere else. */
  @RequirePermissions('dsr.handle', 'dsr.close')
  @Get(':id/authority-paper')
  async authorityPaper(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(await this.handling.authorityPaper(id, user), response);
  }

  @RequirePermissions('dsr.handle')
  @Post(':id/start')
  start(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.dsr.start(id, user.id);
  }

  @RequirePermissions('dsr.handle')
  @Post(':id/assign')
  assign(
    @Param('id') id: string,
    @Body() dto: AssignDsrDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dsr.assign(id, dto, user.id);
  }

  @RequirePermissions('dsr.handle')
  @Post(':id/apply-extension')
  applyExtension(
    @Param('id') id: string,
    @Body() dto: ApplyDsrExtensionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dsr.applyExtension(id, dto, user.id);
  }

  @RequirePermissions('dsr.handle')
  @Post(':id/fulfil')
  fulfil(
    @Param('id') id: string,
    @Body() dto: FulfilDsrDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dsr.fulfil(id, dto, user.id);
  }

  @RequirePermissions('dsr.handle')
  @Post(':id/partially-fulfil')
  partiallyFulfil(
    @Param('id') id: string,
    @Body() dto: PartiallyFulfilDsrDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dsr.partiallyFulfil(id, dto, user.id);
  }

  @RequirePermissions('dsr.handle')
  @Post(':id/reject')
  reject(
    @Param('id') id: string,
    @Body() dto: RejectDsrDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dsr.reject(id, dto, user.id);
  }

  @RequirePermissions('dsr.close')
  @Post(':id/close')
  close(
    @Param('id') id: string,
    @Body() dto: CombinedDutyDeclarationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.dsr.close(id, user.id, dto.combinedDutyReason);
  }
}
