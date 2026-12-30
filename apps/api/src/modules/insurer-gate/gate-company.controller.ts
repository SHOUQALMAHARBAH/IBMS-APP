import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { GateCompanyService } from './gate-company.service';
import {
  AskInformationDto,
  DeclarePricingModeDto,
  DraftQuotationDto,
  ExtendQuotationDto,
  GateNoteDto,
  MoveGateRequestDto,
  RespondToApplicationDto,
  ReturnDraftDto,
} from './dto/gate.dto';

/**
 * MODULE 19, PART 1 — the INSURANCE COMPANY's routes. Every code here is company-scoped (owner
 * «قرارات ٩ تشرين الأول» رقم ٣٣): no brokerage office can be granted one, and the service refuses a caller whose
 * organization is not an insurance company whatever it holds.
 *
 * ⛔ NO ROUTE TAKES AN ORGANIZATION ID. The company is the caller's own, always.
 */
@ApiTags('insurer-gate')
@Controller('company-gate')
export class GateCompanyController {
  constructor(private readonly gate: GateCompanyService) {}

  @RequirePermissions(
    'gate.request.read',
    'gate.request.handle',
    'gate.quotation.prepare',
    'gate.quotation.approve',
    'gate.application.handle',
    'gate.policy.issue',
  )
  @Get('requests')
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.gate.list(user);
  }

  @RequirePermissions('gate.figures.read')
  @Get('figures')
  figures(@CurrentUser() user: AuthenticatedUser) {
    return this.gate.companyFigures(user);
  }

  @RequirePermissions(
    'gate.pricing-mode.declare',
    'gate.quotation.prepare',
    'gate.quotation.approve',
  )
  @Get('pricing-mode')
  pricingMode(@CurrentUser() user: AuthenticatedUser) {
    return this.gate.pricingMode(user);
  }

  @RequirePermissions('gate.pricing-mode.declare')
  @Post('pricing-mode')
  declarePricingMode(
    @Body() dto: DeclarePricingModeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.declarePricingMode(dto.mode, user);
  }

  @RequirePermissions(
    'gate.request.read',
    'gate.request.handle',
    'gate.quotation.prepare',
    'gate.quotation.approve',
    'gate.application.handle',
    'gate.policy.issue',
  )
  @Get('requests/:id')
  detail(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.gate.detail(id, user);
  }

  @RequirePermissions('gate.request.handle')
  @Post('requests/:id/move')
  move(
    @Param('id') id: string,
    @Body() dto: MoveGateRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.move(id, dto, user);
  }

  @RequirePermissions('gate.request.handle')
  @Post('requests/:id/information-requests')
  askInformation(
    @Param('id') id: string,
    @Body() dto: AskInformationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.askInformation(id, dto, user);
  }

  @RequirePermissions('gate.request.handle')
  @Post('requests/:id/notes')
  addNote(
    @Param('id') id: string,
    @Body() dto: GateNoteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.addNote(id, dto.body, user);
  }

  @RequirePermissions('gate.quotation.prepare')
  @Post('requests/:id/quotation-drafts')
  createDraft(
    @Param('id') id: string,
    @Body() dto: DraftQuotationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.createDraft(id, dto, user);
  }

  @RequirePermissions('gate.quotation.prepare')
  @Post('requests/:id/extend')
  extend(
    @Param('id') id: string,
    @Body() dto: ExtendQuotationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.extend(id, dto.validUntil, user);
  }

  @RequirePermissions('gate.quotation.prepare')
  @Patch('quotation-drafts/:draftId')
  updateDraft(
    @Param('draftId') draftId: string,
    @Body() dto: DraftQuotationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.updateDraft(draftId, dto, user);
  }

  @RequirePermissions('gate.quotation.prepare')
  @Post('quotation-drafts/:draftId/submit')
  submitDraft(
    @Param('draftId') draftId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.submitDraft(draftId, user);
  }

  @RequirePermissions('gate.quotation.approve')
  @Post('quotation-drafts/:draftId/approve')
  approveDraft(
    @Param('draftId') draftId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.approveDraft(draftId, user);
  }

  @RequirePermissions('gate.quotation.approve')
  @Post('quotation-drafts/:draftId/return')
  returnDraft(
    @Param('draftId') draftId: string,
    @Body() dto: ReturnDraftDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.returnDraft(draftId, dto.reason, user);
  }

  @RequirePermissions('gate.application.handle')
  @Post('applications/:id/open')
  openApplication(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.openApplication(id, user);
  }

  @RequirePermissions('gate.application.handle')
  @Post('applications/:id/respond')
  respondToApplication(
    @Param('id') id: string,
    @Body() dto: RespondToApplicationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.gate.respondToApplication(
      id,
      { kind: dto.kind, note: dto.note ?? null },
      user,
    );
  }
}
