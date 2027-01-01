import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';
import { generated } from '../regulatory-returns/regulatory-shared';
import { ChartService } from './chart.service';
import {
  AccountLedgerFileQueryDto,
  AccountLedgerQueryDto,
  AskEntryDto,
  AskOpeningDto,
  AskReversalDto,
  CloseMonthDto,
  CloseYearDto,
  DeclareYearDto,
  DecideRequestDto,
  EntriesQueryDto,
  InsurerStatementFileQueryDto,
  InsurerStatementQueryDto,
  ReopenDto,
  ReportFileQueryDto,
  ReportQueryDto,
  RequestsQueryDto,
  RequiredCapitalDto,
  SaveAccountDto,
  SaveRuleDto,
  WaitingQueryDto,
} from './dto/ledger.dto';
import { InsurerStatementService } from './insurer-statement.service';
import { JournalService } from './journal.service';
import { LedgerPeriodService } from './ledger-period.service';
import { LedgerReportService } from './ledger-report.service';
import { PostingRuleService } from './posting-rule.service';

/**
 * MODULE 14 — the double-entry ledger over the movements of modules 7, 8 and 9 (CBJ instructions 9/2026,
 * art. 17/أ/7 and 17/د). ⛔ It adds a layer: no movement is changed from here, and no account is planted.
 */
@ApiTags('ledger')
@ReachesBlockedRecords(
  'an entry keeps its figures and shows a number, never the name',
)
@Controller('ledger')
export class LedgerController {
  constructor(
    private readonly chart: ChartService,
    private readonly rules: PostingRuleService,
    private readonly journal: JournalService,
    private readonly periods: LedgerPeriodService,
    private readonly reports: LedgerReportService,
    private readonly statements: InsurerStatementService,
  ) {}

  // ── the chart of accounts ───────────────────────────────────────────────────────────────────────

  @RequirePermissions(
    'ledger.read',
    'ledger.accounts.manage',
    'ledger.entry.prepare',
    'ledger.period.close',
  )
  @Get('accounts')
  accounts() {
    return this.chart.list();
  }

  @RequirePermissions('ledger.accounts.manage')
  @Post('accounts')
  createAccount(
    @Body() dto: SaveAccountDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chart.create(dto, user);
  }

  @RequirePermissions('ledger.accounts.manage')
  @Get('accounts/template')
  template(@Res({ passthrough: true }) response: Response) {
    return generated(this.chart.template(), response);
  }

  @HttpCode(200)
  @RequirePermissions('ledger.accounts.manage')
  @Post('accounts/import')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    }),
  )
  importAccounts(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chart.import(file, user);
  }

  @RequirePermissions('ledger.accounts.manage')
  @Put('accounts/:id')
  updateAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveAccountDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chart.update(id, dto, user);
  }

  @HttpCode(200)
  @RequirePermissions('ledger.accounts.manage')
  @Post('accounts/:id/retire')
  retireAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chart.retire(id, user);
  }

  @HttpCode(200)
  @RequirePermissions('ledger.accounts.manage')
  @Post('accounts/:id/restore')
  restoreAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chart.restore(id, user);
  }

  @HttpCode(204)
  @RequirePermissions('ledger.accounts.manage')
  @Delete('accounts/:id')
  removeAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.chart.remove(id, user);
  }

  /** The ledger of one account, or of all the accounts it gathers. */
  @RequirePermissions('ledger.read')
  @Get('accounts/:id/lines')
  accountLines(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: AccountLedgerQueryDto,
  ) {
    return this.reports.account(id, query);
  }

  @RequirePermissions('ledger.read')
  @Get('accounts/:id/file')
  async accountFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: AccountLedgerFileQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(
      await this.reports.accountFile(id, query, query.format, user),
      response,
    );
  }

  // ── posting rules, and what waits for them ──────────────────────────────────────────────────────

  @RequirePermissions('ledger.read', 'ledger.accounts.manage')
  @Get('rules')
  postingRules() {
    return this.rules.list();
  }

  @RequirePermissions('ledger.accounts.manage')
  @Put('rules/:eventKind/:part')
  saveRule(
    @Param('eventKind') eventKind: string,
    @Param('part') part: string,
    @Body() dto: SaveRuleDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.rules.save(eventKind, part, dto, user);
  }

  @RequirePermissions('ledger.read')
  @Get('waiting')
  waiting(@Query() query: WaitingQueryDto) {
    return this.rules.waiting(query);
  }

  // ── the entries ─────────────────────────────────────────────────────────────────────────────────

  @RequirePermissions('ledger.read')
  @Get('entries')
  entries(@Query() query: EntriesQueryDto) {
    return this.journal.entries(query);
  }

  @RequirePermissions('ledger.read')
  @Get('entries/:id')
  entry(@Param('id', ParseUUIDPipe) id: string) {
    return this.journal.entry(id);
  }

  @RequirePermissions('ledger.entry.prepare')
  @Post('entries/:id/reversal')
  askReversal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AskReversalDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.journal.askReversal(id, dto, user);
  }

  @RequirePermissions(
    'ledger.entry.prepare',
    'ledger.entry.approve',
    'ledger.period.reopen',
  )
  @Get('requests')
  requests(@Query() query: RequestsQueryDto) {
    return this.journal.requests(query);
  }

  @RequirePermissions('ledger.entry.prepare')
  @Post('requests')
  askEntry(@Body() dto: AskEntryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.journal.ask(dto, user);
  }

  /** The balances the office begins with: its own accounts in a file, with two empty columns. */
  @RequirePermissions('ledger.entry.prepare')
  @Get('opening/template')
  async openingTemplate(@Res({ passthrough: true }) response: Response) {
    return generated(await this.journal.openingTemplate(), response);
  }

  @HttpCode(200)
  @RequirePermissions('ledger.entry.prepare')
  @Post('opening')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 2 * 1024 * 1024, files: 1 },
    }),
  )
  askOpening(
    @Body() dto: AskOpeningDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.journal.askOpening(dto, file, user);
  }

  /** ⚠️ Each kind asks its own code: a month is reopened by who holds that, an entry by who approves entries. */
  @HttpCode(200)
  @RequirePermissions('ledger.entry.approve', 'ledger.period.reopen')
  @Post('requests/:id/decision')
  decide(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.journal.decide(id, dto, user);
  }

  // ── financial years and periods ─────────────────────────────────────────────────────────────────

  @RequirePermissions(
    'ledger.read',
    'ledger.accounts.manage',
    'ledger.period.close',
    'ledger.period.reopen',
  )
  @Get('periods')
  periodsOverview() {
    return this.periods.overview();
  }

  @HttpCode(200)
  @RequirePermissions('ledger.period.close')
  @Post('periods/close')
  closeMonth(
    @Body() dto: CloseMonthDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.periods.closeMonth(dto, user);
  }

  /** One person asks with a reason; a second one answers it among the requests (owner decision 252/14-أ). */
  @HttpCode(200)
  @RequirePermissions('ledger.period.close', 'ledger.period.reopen')
  @Post('periods/reopen')
  reopen(@Body() dto: ReopenDto, @CurrentUser() user: AuthenticatedUser) {
    return this.periods.askReopening(dto, user);
  }

  @RequirePermissions('ledger.accounts.manage')
  @Post('years')
  declareYear(
    @Body() dto: DeclareYearDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.periods.declareYear(dto, user);
  }

  @RequirePermissions('ledger.accounts.manage')
  @Delete('years/:id')
  withdrawYear(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.periods.withdrawYear(id, user);
  }

  @HttpCode(200)
  @RequirePermissions('ledger.period.close')
  @Post('years/:id/close')
  closeYear(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseYearDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.periods.closeYear(id, dto, user);
  }

  // ── the statements, added up from the entries each time ─────────────────────────────────────────

  @RequirePermissions('ledger.read')
  @Get('reports/trial-balance')
  trialBalance(@Query() query: ReportQueryDto) {
    return this.reports.trialBalance(query);
  }

  @RequirePermissions('ledger.read')
  @Get('reports/income-statement')
  incomeStatement(@Query() query: ReportQueryDto) {
    return this.reports.incomeStatement(query);
  }

  @RequirePermissions('ledger.read')
  @Get('reports/balance-sheet')
  balanceSheet(@Query() query: ReportQueryDto) {
    return this.reports.balanceSheet(query);
  }

  @RequirePermissions('ledger.read')
  @Get('reports/file')
  async reportFile(
    @Query() query: ReportFileQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(await this.reports.file(query, user), response);
  }

  @RequirePermissions('ledger.read')
  @Get('net-equity')
  netEquity() {
    return this.reports.netEquity();
  }

  @RequirePermissions('ledger.period.close')
  @Post('required-capital')
  requiredCapital(
    @Body() dto: RequiredCapitalDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reports.recordRequiredCapital(dto.amount, user);
  }

  // ── the statement of account of an insurer ──────────────────────────────────────────────────────

  @RequirePermissions('ledger.read')
  @Get('insurers')
  insurers() {
    return this.statements.insurers();
  }

  @RequirePermissions('ledger.read')
  @Get('insurers/:id/statement')
  insurerStatement(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: InsurerStatementQueryDto,
  ) {
    return this.statements.statement(id, query);
  }

  @RequirePermissions('ledger.read')
  @Get('insurers/:id/statement/file')
  async insurerStatementFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: InsurerStatementFileQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(
      await this.statements.file(id, query, query.format, user),
      response,
    );
  }
}
