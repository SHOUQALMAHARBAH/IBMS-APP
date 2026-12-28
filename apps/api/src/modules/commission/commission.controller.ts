import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CombinedDutyDeclarationDto } from '../../common/dto/combined-duty-declaration.dto';
import { ApiTags } from '@nestjs/swagger';
import { CommissionAgreementService } from './commission-agreement.service';
import { CommissionLedgerService } from './commission-ledger.service';
import { CreateCommissionAgreementDto } from './dto/create-commission-agreement.dto';
import { ListCommissionAgreementsQueryDto } from './dto/list-commission-agreements-query.dto';
import { CalculateCommissionDto } from './dto/calculate-commission.dto';
import { ListCommissionEntriesQueryDto } from './dto/list-commission-entries-query.dto';
import { RaiseCommissionOverrideDto } from './dto/raise-commission-override.dto';
import { SettleCommissionDto } from './dto/settle-commission.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';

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

  /** Process 36 — reconcile the entry against an insurer statement and mark it
   * `paid` (`commission.reconcile` / Finance). The `-> reversed` move is not an
   * endpoint: it is driven by a Process 22 cancellation / negative endorsement
   * minting a `CommissionReversal` for the policy. */
  @RequirePermissions('commission.reconcile')
  @Post('entries/:id/settle')
  settle(
    @Param('id') id: string,
    @Body() dto: SettleCommissionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.ledger.settle(id, dto, user.id);
  }
}
