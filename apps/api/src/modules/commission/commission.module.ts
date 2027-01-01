import { Module } from '@nestjs/common';
import { CommissionController } from './commission.controller';
import { CommissionAgreementService } from './commission-agreement.service';
import { CommissionLedgerService } from './commission-ledger.service';
import { CommissionAccrualService } from './commission-accrual.service';
import { CommissionAccrualScheduler } from './commission-accrual.scheduler';
import { CommissionAccrualRepository } from '../../repositories/commission-accrual.repository';
import { CommissionRepository } from '../../repositories/commission.repository';
import { CommissionDueService } from './commission-due.service';
import { CommissionSettlementService } from './commission-settlement.service';
import { CommissionAlertService } from './commission-alert.service';
import { CommissionStatementService } from './commission-statement.service';
import { CustomerFeeService } from './customer-fee.service';
import { CommissionSettlementRepository } from '../../repositories/commission-settlement.repository';
import { CustomerFeeRepository } from '../../repositories/customer-fee.repository';
import { InsurerAgreementRepository } from '../../repositories/insurer-agreement.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { MoneySettingsRepository } from '../../repositories/money-settings.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { StaffRepository } from '../../repositories/staff.repository';
import { CalendarModule } from '../calendar/calendar.module';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';
import { MoneyDeclarationService } from '../finance/money-declaration.service';
import { MoneySettingsService } from '../finance/money-settings.service';
import { PermissionsModule } from '../rbac/permissions.module';
import { AuditModule } from '../audit/audit.module';
import { InsurerModule } from '../insurer/insurer.module';
import { PolicyModule } from '../policy/policy.module';
import { PartnerShareRepository } from '../../repositories/partner-share.repository';
import {
  CommissionSplitController,
  PartnerShareController,
} from './partner-share.controller';
import { CommissionSplitService } from './commission-split.service';
import { PartnerShareService } from './partner-share.service';

/**
 * Process 35 (backlog Part C #35, Domain D — Finance) — Commission
 * Calculation.
 *
 *   - `CommissionAgreementService` — the governed rate table
 *     (`CommissionAgreement`, by insurer + line, time-windowed);
 *     `commission-rate.manage` (MANAGER alone since decision 167/7 — Finance
 *     may apply but not alter the table, and Compliance READS the rates
 *     through `commission-rate.read` without altering them).
 *   - `CommissionLedgerService` — the `CommissionLedgerEntry` ledger:
 *     `calculate` at the governed rate (`commission.calculate` / Finance, no
 *     maker/checker, write-once per policy), and the manual-override
 *     maker/checker pair (`commission-override.raise` / Finance →
 *     `commission-override.approve` / Manager, `assertDifferentActors` + the
 *     `CommissionLedgerEntry_maker_checker_distinct` CHECK).
 *
 *   - AuditModule  -> AuditService (CREATE / UPDATE / APPROVE rows)
 *   - PolicyModule -> PolicyRepository (the policy's insurer / line / issued
 *     premium / inception date for the governed lookup)
 *
 * The global `PermissionsGuard` + `@CurrentUser` come from RbacModule / the
 * global auth guard (no AuthModule import, same as FinanceModule).
 */
@Module({
  // InsurerModule for `InsuranceLineRepository`: the governed-rate table resolves the line a
  // typed `insuranceLine` names and REFUSES an unresolvable one, so a rate cannot be recorded
  // against a line no Policy can carry. Its repository, never its service.
  // PermissionsModule for the declared window of a customer's fee; DocumentGenerationModule for the statement.
  imports: [
    AuditModule,
    PolicyModule,
    InsurerModule,
    CalendarModule,
    PermissionsModule,
    DocumentGenerationModule,
  ],
  controllers: [
    CommissionController,
    PartnerShareController,
    CommissionSplitController,
  ],
  providers: [
    CommissionAgreementService,
    CommissionLedgerService,
    CommissionRepository,
    CommissionAccrualService,
    CommissionAccrualScheduler,
    CommissionAccrualRepository,
    // Module 9 — the settlements and the statement of each insurer, and a fee from the customer.
    CommissionDueService,
    CommissionSettlementService,
    CommissionStatementService,
    CommissionAlertService,
    CommissionSettlementRepository,
    CustomerFeeService,
    CustomerFeeRepository,
    // Module 13 part 2 — another broker's share of a commission.
    PartnerShareService,
    PartnerShareRepository,
    CommissionSplitService,
    // FinanceModule imports this one, so what the two share is provided in both.
    MoneySettingsService,
    MoneySettingsRepository,
    MoneyDeclarationService,
    InsurerAgreementRepository,
    LegalValueRepository,
    OrganizationRepository,
    StaffRepository,
  ],
  // What was paid, given back or billed is told to the ledger by whoever wrote it.
  exports: [
    CommissionRepository,
    CommissionAccrualService,
    CommissionSettlementService,
    CommissionAlertService,
    PartnerShareService,
    PartnerShareRepository,
  ],
})
export class CommissionModule {}
