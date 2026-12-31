import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { GateDocumentService } from '../insurer-gate/gate-document.service';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import {
  AnswerChangeDto,
  AnswerTransferDto,
  CompanyCardDto,
  GateReasonDto,
  IssuePolicyDto,
  RecordReceiptDto,
  RenewalNoticeDto,
  SavePolicyDraftDto,
  SendAgainDto,
  TransfersQueryDto,
} from './dto/gate-policy.dto';
import { GateBookService } from './gate-book.service';
import { GateChangeService } from './gate-change.service';
import { GateIssueService } from './gate-issue.service';
import { GateTransferService } from './gate-transfer.service';
import { fileAnswer } from './gate-file-answer';

/**
 * MODULE 19, PART 2 — the COMPANY's routes for issuing. ⛔ None takes an organization's id, as in part 1: the
 * company is the caller's own, always.
 */
@ApiTags('insurer-gate')
@Controller('company-gate')
export class GatePolicyCompanyController {
  constructor(
    private readonly issuing: GateIssueService,
    private readonly changes: GateChangeService,
    private readonly book: GateBookService,
    private readonly documents: GateDocumentService,
    private readonly transfers: GateTransferService,
  ) {}

  @RequirePermissions('gate.policy.issue', 'gate.request.read')
  @Get('requests/:id/issuance')
  issuance(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.issuing.view(id, user);
  }

  @RequirePermissions('gate.policy.issue')
  @Post('requests/:id/issuance/start')
  start(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.issuing.start(id, user);
  }

  @RequirePermissions('gate.policy.issue')
  @Put('requests/:id/issuance/draft')
  saveDraft(
    @Param('id') id: string,
    @Body() dto: SavePolicyDraftDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.issuing.saveDraft(id, dto, user);
  }

  @RequirePermissions('gate.policy.issue')
  @Post('requests/:id/issuance/issue')
  issue(
    @Param('id') id: string,
    @Body() dto: IssuePolicyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.issuing.issue(id, dto.savedAt, user);
  }

  @RequirePermissions('gate.policy.issue')
  @Post('policies/:id/send-again')
  sendAgain(
    @Param('id') id: string,
    @Body() dto: SendAgainDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.issuing.sendAgain(id, dto.paperId, user);
  }

  /** ⛔ A medical paper is refused here unless the reader holds its own code — in the service. */
  @RequirePermissions(
    'gate.request.read',
    'gate.request.handle',
    'gate.policy.issue',
  )
  @Get('documents/:id/file')
  async file(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return fileAnswer(await this.documents.open(id, 'COMPANY', user), response);
  }

  /** Item 7 — what an office asks to change on a policy this company issued. */
  @RequirePermissions('gate.policy.issue')
  @Post('changes/:id/answer')
  answerChange(
    @Param('id') id: string,
    @Body() dto: AnswerChangeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.changes.answer(id, dto, user);
  }

  /** Items 8 and 12 — the policies this company issued, by the day they end. */
  @RequirePermissions(
    'gate.policy.issue',
    'gate.renewal-notice.send',
    'gate.receivable.record',
  )
  @Get('policies')
  policies(@CurrentUser() user: AuthenticatedUser) {
    return this.book.book(user);
  }

  @RequirePermissions('gate.renewal-notice.send')
  @Post('policies/:id/renewal-notices')
  sendNotice(
    @Param('id') id: string,
    @Body() dto: RenewalNoticeDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.book.sendNotice(id, dto, user);
  }

  @RequirePermissions('gate.receivable.record')
  @Post('policies/:id/receipts')
  recordReceipt(
    @Param('id') id: string,
    @Body() dto: RecordReceiptDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.book.recordReceipt(id, dto, user);
  }

  @RequirePermissions('gate.receivable.record')
  @Post('receipts/:id/withdrawal')
  withdrawReceipt(
    @Param('id') id: string,
    @Body() dto: GateReasonDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.book.withdrawReceipt(id, dto.reason, user);
  }

  /** MODULE 17 — the transfers an office made to this company. */
  @RequirePermissions('gate.receivable.record')
  @Get('transfers')
  listTransfers(
    @Query() query: TransfersQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.transfers.ofCompany(query, user);
  }

  @RequirePermissions('gate.receivable.record')
  @Post('transfers/:id/answer')
  answerTransfer(
    @Param('id') id: string,
    @Body() dto: AnswerTransferDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.transfers.answer(id, dto, user);
  }

  @RequirePermissions('gate.figures.read')
  @Get('policy-figures')
  figures(@CurrentUser() user: AuthenticatedUser) {
    return this.book.figures(user);
  }

  @RequirePermissions('gate.company-profile.manage')
  @Get('card')
  card(@CurrentUser() user: AuthenticatedUser) {
    return this.book.card(user);
  }

  @RequirePermissions('gate.company-profile.manage')
  @Put('card')
  updateCard(
    @Body() dto: CompanyCardDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.book.updateCard(dto, user);
  }
}
