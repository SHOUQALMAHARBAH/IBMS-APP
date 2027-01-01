import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { clientIpForRecord } from '../../common/client-ip';
import { generated } from '../regulatory-returns/regulatory-shared';
import { CommissionSettlementService } from './commission-settlement.service';
import { CommissionStatementService } from './commission-statement.service';
import { CustomerFeeService } from './customer-fee.service';
import {
  CloseSettlementDto,
  CommissionBookQueryDto,
  CommissionSettlementsQueryDto,
  CommissionStatementFileQueryDto,
  CommissionStatementQueryDto,
  CreateSettlementDto,
  InsurerTaxNumberDto,
  PageQueryDto,
  RecordCommissionReceiptDto,
  RecordTaxDocumentDto,
  SettlementDraftQueryDto,
} from './dto/commission-settlement.dto';
import {
  CustomerFeesQueryDto,
  RecordCustomerFeeDto,
} from './dto/customer-fee.dto';
import { CombinedDutyDeclarationDto } from '../../common/dto/combined-duty-declaration.dto';
import { ApiTags } from '@nestjs/swagger';
import { CommissionAgreementService } from './commission-agreement.service';
import { CommissionLedgerService } from './commission-ledger.service';
import { CreateCommissionAgreementDto } from './dto/create-commission-agreement.dto';
import { ListCommissionAgreementsQueryDto } from './dto/list-commission-agreements-query.dto';
import { CalculateCommissionDto } from './dto/calculate-commission.dto';
import { ListCommissionEntriesQueryDto } from './dto/list-commission-entries-query.dto';
import { RaiseCommissionOverrideDto } from './dto/raise-commission-override.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';

/** Who reads the commission's ledger: whoever computes it, settles it, or reads the finance reports. */
export const COMMISSION_READS = [
  'commission.calculate',
  'commission.reconcile',
  'financial-report.view',
] as const;

/**
 * Process 35 (backlog Part C #35, Domain D) — Commission Calculation.
 *
 * The governed rate table (`/commission/agreements`, `commission-rate.manage` /
 * MANAGER alone since decision 167/7; Compliance reaches the two GETs through
 * `commission-rate.read`, and Finance through `commission.calculate` /
 * `commission.reconcile` since decision 192/7 — neither with any write) and
 * the commission ledger (`/commission/entries`).
 * `POST /commission/entries` (`commission.calculate` / Finance) applies the
 * governed rate for a policy's insurer + line; `POST /commission/entries/:id/
 * override` (`commission-override.raise` / Finance) proposes a manual amount
 * with a mandatory reason, and `.../override/approve` (`commission-override
 * .approve` / Manager) is the separately-logged, distinct-actor approval.
 *
 * No `AuthModule` import — the global `PermissionsGuard` + `@CurrentUser`
 * cover it (same as `CrmModule` / `FinanceModule`). Frontend: the "Commission
 * rates" screen at apps/web/app/(app)/commission/ and the "Commission" block
 * on the opportunity detail screen.
 */
@ApiTags('commission')
@ReachesBlockedRecords('a figure counts every record it always counted')
@Controller('commission')
export class CommissionController {
  constructor(
    private readonly agreements: CommissionAgreementService,
    private readonly ledger: CommissionLedgerService,
    private readonly settlements: CommissionSettlementService,
    private readonly statements: CommissionStatementService,
    private readonly fees: CustomerFeeService,
  ) {}

  // --- governed rate table -------------------------------------------

  @RequirePermissions('commission-rate.manage')
  @Post('agreements')
  createAgreement(
    @Body() dto: CreateCommissionAgreementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    // Item (h) needs the caller's ROLES, not just their id — the scope lives on the role.
    return this.agreements.create(dto, user);
  }

  /*
   * OWNER DECISION 167/7 — READING the rate table takes any of these codes.
   *
   * ⛔ Each code is ADDED to the any-of list rather than replacing one, so nobody who can read
   * the table today loses it. A read gated on the WRITE code alone is what made «compliance sees
   * the rates and does not change them» unexpressible in the first place.
   *
   * 🔴 OWNER DECISION 192/7 — THE FINANCE OFFICER REACHES «حساب العمولة», AND THIS IS A ROUTE
   * WIDENING AND NEVER A GRANT (decision 170 ruling 2).
   *
   * Closure B item 39's second half: «لا يصل وحده إلى «حساب العمولة»». MEASURED against the
   * fixture generated from the seeded database — `commission-rate.read` reaches
   * COMPLIANCE_OFFICER and `commission-rate.manage` reaches BRANCH_DEPARTMENT_MANAGER, while
   * `commission.calculate` and `commission.reconcile` are FINANCE_COLLECTIONS_OFFICER's. So the
   * one role whose whole job is computing commission could not open the table it computes at.
   *
   * ⛔ NO ROLE WAS GRANTED ANYTHING and no code was minted. The admitted set is asserted BY NAME
   * in `owner-192-7-commission-reach.spec.ts`, because «it widens» is checkable and «nobody
   * gained a code» is the half that a grant would silently break.
   *
   * ⛔ AND THE WRITE IS UNTOUCHED. `POST agreements` stays `commission-rate.manage` alone:
   * `roles-and-segregation-of-duties.md` says Finance «Cannot alter commission rate tables
   * without approval», and decision 167/7 is about who SEES the rates. Widening the write would
   * answer a question nobody asked with the one answer that rule forbids.
   */
  @RequirePermissions(
    'commission-rate.manage',
    'commission-rate.read',
    'commission.calculate',
    'commission.reconcile',
  )
  @Get('agreements')
  listAgreements(@Query() query: ListCommissionAgreementsQueryDto) {
    return this.agreements.list(query);
  }

  /** The insurer id + name list for the "add agreement" form. */
  // OWNER DECISION 167/7 — the picker that fills the «add agreement» form. Same pair as the
  // list above: it is a READ, and a reader who can see the table can see the names in it.
  // Decision 192/7 widens this with the list above, for the reason that paragraph gives: a picker
  // that refuses the reader of the screen it fills is decision 170's own defect.
  @RequirePermissions(
    'commission-rate.manage',
    'commission-rate.read',
    'commission.calculate',
    'commission.reconcile',
  )
  @Get('insurers')
  listInsurers() {
    return this.agreements.listInsurers();
  }

  // --- commission ledger --------------------------------------------

  @RequirePermissions('commission.calculate')
  @Post('entries')
  calculate(
    @Body() dto: CalculateCommissionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ledger.calculate(dto, user.id);
  }

  @RequirePermissions('financial-report.view')
  @Get('entries')
  listEntries(@Query() query: ListCommissionEntriesQueryDto) {
    return this.ledger.list(query);
  }

  @RequirePermissions('financial-report.view')
  @Get('entries/:id')
  getEntry(@Param('id') id: string) {
    return this.ledger.get(id);
  }

  @RequirePermissions('commission-override.raise')
  @Post('entries/:id/override')
  raiseOverride(
    @Param('id') id: string,
    @Body() dto: RaiseCommissionOverrideDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ledger.raiseOverride(id, dto, user.id);
  }

  @RequirePermissions('commission-override.approve')
  @Post('entries/:id/override/approve')
  approveOverride(
    @Param('id') id: string,
    @Body() dto: CombinedDutyDeclarationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ledger.approveOverride(id, user.id, dto.combinedDutyReason);
  }

  // --- MODULE 9: the ledger's lines, the statement and the settlements --------------------------

  /** One of the two ledgers, as it was written: general or life (art. 17/د). */
  @RequirePermissions(...COMMISSION_READS)
  @Get('movements')
  movements(@Query() query: CommissionBookQueryDto) {
    return this.statements.ledger(query);
  }

  @RequirePermissions(...COMMISSION_READS)
  @Get('statement')
  statementByInsurer(@Query() query: CommissionBookQueryDto) {
    return this.statements.insurers(query.series);
  }

  @RequirePermissions(...COMMISSION_READS)
  @Get('statement/:insurerId')
  statement(
    @Param('insurerId', ParseUUIDPipe) insurerId: string,
    @Query() query: CommissionStatementQueryDto,
  ) {
    return this.statements.statement(insurerId, query);
  }

  @RequirePermissions(...COMMISSION_READS)
  @Get('statement/:insurerId/file')
  async statementFile(
    @Param('insurerId', ParseUUIDPipe) insurerId: string,
    @Query() query: CommissionStatementFileQueryDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(
      await this.statements.file(insurerId, query.series, query.format, user),
      response,
    );
  }

  @RequirePermissions(...COMMISSION_READS)
  @Get('settlements')
  listSettlements(@Query() query: CommissionSettlementsQueryDto) {
    return this.settlements.list(query);
  }

  /** What a settlement made now would hold. It writes nothing. */
  @RequirePermissions('commission.reconcile')
  @Get('settlements/draft')
  settlementDraft(@Query() query: SettlementDraftQueryDto) {
    return this.settlements.draft(query);
  }

  @RequirePermissions('commission.reconcile')
  @Post('settlements')
  createSettlement(
    @Body() dto: CreateSettlementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settlements.create(dto, user);
  }

  @RequirePermissions(...COMMISSION_READS)
  @Get('settlements/:id')
  getSettlement(@Param('id', ParseUUIDPipe) id: string) {
    return this.settlements.get(id);
  }

  @RequirePermissions('commission.reconcile')
  @Post('settlements/:id/receipts')
  receive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordCommissionReceiptDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settlements.receive(id, dto, user);
  }

  @RequirePermissions('commission.reconcile')
  @Post('settlements/:id/close')
  closeSettlement(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseSettlementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settlements.close(id, dto, user);
  }

  /** Taken back while nothing was paid of it: its lines are free for another, and it keeps its number. */
  @RequirePermissions('commission.reconcile')
  @Post('settlements/:id/withdraw')
  withdrawSettlement(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseSettlementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settlements.withdraw(id, dto, user);
  }

  /** The tax invoice the office issued itself, or the credit note that corrected it. */
  @RequirePermissions('commission.reconcile')
  @Post('settlements/:id/tax-documents')
  recordTaxDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordTaxDocumentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settlements.recordTaxDocument(id, dto, user);
  }

  @RequirePermissions(...COMMISSION_READS)
  @Get('settlements/:id/tax-documents/:documentId/paper')
  async taxDocumentPaper(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(
      await this.settlements.taxDocumentFile(id, documentId, user),
      response,
    );
  }

  /** The insurer's tax number, for the invoice the office writes by hand. */
  @RequirePermissions('commission.reconcile')
  @Put('insurers/:id/tax-number')
  setTaxNumber(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InsurerTaxNumberDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.settlements.setTaxNumber(id, dto, user);
  }

  /** Item 13 — billed policies whose rate nobody recorded. Whoever records rates sees them too. */
  @RequirePermissions(
    ...COMMISSION_READS,
    'commission-rate.manage',
    'commission-rate.read',
  )
  @Get('awaiting-rate')
  awaitingRate(@Query() query: PageQueryDto) {
    return this.settlements.awaitingRate(query);
  }

  // --- item 10: a fee from the customer ---------------------------------------------------------

  @RequirePermissions(
    'customer-fee.record',
    'commission.calculate',
    'financial-report.view',
  )
  @Get('customer-fees')
  customerFees(@Query() query: CustomerFeesQueryDto) {
    return this.fees.ofPolicy(query.policyId);
  }

  @RequirePermissions('customer-fee.record')
  @Post('customer-fees')
  recordCustomerFee(
    @Body() dto: RecordCustomerFeeDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    return this.fees.record(dto, user, clientIpForRecord(request));
  }
}
