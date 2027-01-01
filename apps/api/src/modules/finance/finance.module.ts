import { Module } from '@nestjs/common';
import { RetentionArchiveRepository } from '../../repositories/retention-archive.repository';
import { InvoiceController } from './invoice.controller';
import { InsurerTransferController } from './insurer-transfer.controller';
import { OpeningBalanceController } from './opening-balance.controller';
import { OpeningBalanceService } from './opening-balance.service';
import { InvoiceService } from './invoice.service';
import { CollectionService } from './collection.service';
import { InvoiceDocumentService } from './invoice-document.service';
import { VoucherDocumentController } from './voucher-document.controller';
import { VoucherDocumentService } from './voucher-document.service';
import { CarriedPaymentController } from './carried-payment.controller';
import { CarriedPaymentService } from './carried-payment.service';
import { CarriedPaymentRepository } from '../../repositories/carried-payment.repository';
import { VoucherCancellationController } from './voucher-cancellation.controller';
import { VoucherCancellationService } from './voucher-cancellation.service';
import { ClientAccountingController } from './client-accounting.controller';
import { ClientAccountingService } from './client-accounting.service';
import { InsurerAccountingController } from './insurer-accounting.controller';
import { InsurerAccountingService } from './insurer-accounting.service';
import { InsurerDifferenceRepository } from '../../repositories/insurer-difference.repository';
import { InsurerDifferenceService } from './insurer-difference.service';
import { PaymentChannelController } from './payment-channel.controller';
import { PaymentChannelService } from './payment-channel.service';
import { ReconciliationController } from './reconciliation.controller';
import { ReconciliationService } from './reconciliation.service';
import { FinancialReportController } from './financial-report.controller';
import { FinancialReportService } from './financial-report.service';
import { RefundController } from './refund.controller';
import { OtherCurrencyService } from './other-currency.service';
import { RefundService } from './refund.service';
import { TrustAccountController } from './trust-account.controller';
import { MoneyDifferenceController } from './money-difference.controller';
import { MoneySettingsController } from './money-settings.controller';
import { ChequeController } from './cheque.controller';
import { UnpaidPremiumController } from './unpaid-premium.controller';
import { ClaimMoneyController } from './claim-money.controller';
import { TrustAccountService } from './trust-account.service';
import { MoneySettingsService } from './money-settings.service';
import { MoneyDeclarationService } from './money-declaration.service';
import { MoneyDeadlineService } from './money-deadline.service';
import { ChequeService } from './cheque.service';
import { UnpaidPremiumService } from './unpaid-premium.service';
import { ClaimMoneyService } from './claim-money.service';
import { TrustAccountRepository } from '../../repositories/trust-account.repository';
import { MoneySettingsRepository } from '../../repositories/money-settings.repository';
import { ChequeRepository } from '../../repositories/cheque.repository';
import { UnpaidPremiumRepository } from '../../repositories/unpaid-premium.repository';
import { ClaimMoneyRepository } from '../../repositories/claim-money.repository';
import { RefundMoneyRepository } from '../../repositories/refund-money.repository';
import { InsurerAgreementRepository } from '../../repositories/insurer-agreement.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { StaffRepository } from '../../repositories/staff.repository';
import { DocumentRepository } from '../../repositories/document.repository';
import { InvoiceRepository } from '../../repositories/invoice.repository';
import { EndorsementRepository } from '../../repositories/endorsement.repository';
import { BrokerLicenseRepository } from '../../repositories/broker-license.repository';
import { VoucherPaperRepository } from '../../repositories/voucher-paper.repository';
import { VoucherCancellationRepository } from '../../repositories/voucher-cancellation.repository';
import { PremiumToOfficeRepository } from '../../repositories/premium-to-office.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { PaymentChannelRepository } from '../../repositories/payment-channel.repository';
import { ReconciliationRepository } from '../../repositories/reconciliation.repository';
import { FinancialReportRepository } from '../../repositories/financial-report.repository';
import { ProfitabilityPolicyRepository } from '../../repositories/profitability-policy.repository';
import { AuditModule } from '../audit/audit.module';
import { PolicyModule } from '../policy/policy.module';
import { RecommendationModule } from '../recommendation/recommendation.module';
import { CustomerModule } from '../customer/customer.module';
import { MandateWarningModule } from '../mandate/mandate-warning.module';
import { PermissionsModule } from '../rbac/permissions.module';
import { SecurityModule } from '../security/security.module';
import { CommissionModule } from '../commission/commission.module';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';
import { InsurerRepository } from '../../repositories/insurer.repository';

/**
 * Process 31–32 — Premium Billing + Collection (backlog Part C #31–32, Domain
 * D — Finance). `InvoiceService` raises the new-business premium `Invoice`
 * against an issued policy (#31); `CollectionService` drives it through the
 * cycle `INVOICED → COLLECTED → RECONCILED → REMITTED` — recording the
 * client's receipt, reconciling the collected funds, and remitting the insurer's
 * whole share (premium, tax and fees) to the insurer, booking a
 * `MoneyMovement` at each money movement (Part 7.3).
 *
 *   - AuditModule          -> AuditService (CREATE Invoice / Receipt /
 *     Remittance / MoneyMovement rows)
 *   - PolicyModule         -> PolicyRepository (the policy — issued premium,
 *     customer, currency, opportunity, insurer for the remittance)
 *   - RecommendationModule -> RecommendationRepository (the placed quotation's
 *     commissionRatePercent)
 *
 * `Invoice` IS a `WorkflowTransitionService` entity — its `status` moves ONLY
 * through the engine (from the @Global() WorkflowModule, so not imported
 * here). #31 creates it at `@default(INVOICED)`; #32 drives every subsequent
 * hop. The global `PermissionsGuard` + `@CurrentUser` come from RbacModule /
 * the global auth guard (same as CrmModule / LossRatioModule — no AuthModule
 * import needed).
 *
 * `ClientAccountingService` (#33) serves the accounts-receivable / ageing
 * report (`GET /client-accounting/ageing`, `client-accounting.read`);
 * `InsurerAccountingService` (#34) serves the accounts-payable /
 * remittance-obligations report (`GET /insurer-accounting/payables`,
 * `insurer-accounting.read`) — both computed on the fly from the `Invoice` /
 * `Receipt` / `Remittance` rows, no stored aggregate, not audit-logged
 * (invoice / remittance amounts are Confidential, the #31 decision).
 *
 * `PaymentChannelService` (#38) maintains the approved `PaymentChannel` list
 * (`payment-channel.read`/`.create`/`.deactivate` / Finance) — a governed reference list; #32's
 * `CollectionService` validates a supplied `paymentChannelId` against it and
 * records it on the `Receipt` / `Remittance`.
 *
 * `ReconciliationService` (#39) runs the insurer-statement-vs-broker-record
 * variance check (`POST /reconciliation-exceptions/detect`,
 * `reconciliation-exception.investigate` / Finance) — a non-zero variance
 * ALWAYS raises a `ReconciliationException` (never a silent write-off,
 * `money-decimal-jod.md`) and drives the parent `Invoice`
 * `COLLECTED|RECONCILED → EXCEPTION_RAISED` through the engine; the
 * investigate / resolve path closes it and resumes the cycle at the
 * caller-picked `RECONCILED` / `REMITTED`.
 *
 * `FinancialReportService` (#40) serves the consolidated "Financial Dashboard"
 * summary (`GET /financial-report/summary`, `financial-report.view`) —
 * composing #33's AR / ageing totals + #34's insurer AP totals with a new
 * commission income roll-up (by insurer) and a profitability section (written
 * policies grouped by line / customer segment). Computed on the fly; a
 * best-effort `READ` audit row (the profitability section touches
 * HIGHLY_CONFIDENTIAL `Claim` rows — the #30 precedent).
 *
 * `InvoiceDocumentService` (Part F item #7 — bilingual invoice PDF) needs
 * two more imports beyond what #31-40 already required:
 *   - CustomerModule           -> CustomerRepository (legalName,
 *     languagePreference)
 *   - DocumentGenerationModule -> PdfRendererService +
 *     DocumentTemplateRepository (the same shared rendering infrastructure
 *     every other item #7 document type uses)
 * `Invoice` reads are gated on `client-accounting.read` alone — a flat,
 * book-wide permission with no per-customer visibility scoping (unlike
 * Policy/ComparisonMatrix/Recommendation), so no `getByIdWithCustomer`-style
 * helper was needed here; `InvoiceDocumentService` reads
 * `InvoiceRepository`/`CustomerRepository`/`PolicyRepository` (already
 * available via `PolicyModule`) directly.
 */
@Module({
  imports: [
    AuditModule,
    PolicyModule,
    RecommendationModule,
    CustomerModule,
    DocumentGenerationModule,
    // InvoiceService resolves the GOVERNED commission rate (Process 35's
    // CommissionAgreement) before falling back to the placed quotation's rate
    // — IMPROVEMENTS.md §3.1's two-sources-of-truth fix. CommissionModule
    // exports CommissionRepository. One-way: CommissionModule imports
    // AuditModule + PolicyModule only, so no cycle.
    CommissionModule,
    // MODULE 8 — the IBAN and the bank statements are encrypted; claim money received without the
    // collection mandate leaves module 4's warning.
    SecurityModule,
    MandateWarningModule,
    // Who may declare one of the two acts of decision 126.
    PermissionsModule,
  ],
  controllers: [
    InvoiceController,
    InsurerTransferController,
    ClientAccountingController,
    InsurerAccountingController,
    PaymentChannelController,
    ReconciliationController,
    FinancialReportController,
    RefundController,
    OpeningBalanceController,
    TrustAccountController,
    MoneyDifferenceController,
    MoneySettingsController,
    ChequeController,
    UnpaidPremiumController,
    ClaimMoneyController,
    VoucherDocumentController,
    VoucherCancellationController,
    CarriedPaymentController,
  ],
  providers: [
    /* Item 1 — `PaymentChannelService` resolves an insurer owner's NAME through
       `InsurerRepository.namesForInsurerIds`, which goes through the one resolver that decides
       whether a registered company or the global catalogue answers. Provided independently rather
       than by importing InsurerModule: this codebase shares REPOSITORIES, never services.
       `CustomerRepository` needs no line here — CustomerModule is already imported above and
       exports it. */
    InsurerRepository,
    InvoiceService,
    CollectionService,
    InvoiceDocumentService,
    // Module 9 — the receipt, the payment voucher and the notice of a cheque received.
    VoucherDocumentService,
    VoucherPaperRepository,
    // MODULE 14 — a paper cancelled by two people, and a premium that is the office's own.
    VoucherCancellationService,
    VoucherCancellationRepository,
    PremiumToOfficeRepository,
    BrokerLicenseRepository,
    ClientAccountingService,
    InsurerAccountingService,
    InsurerDifferenceService,
    InsurerDifferenceRepository,
    PaymentChannelService,
    ReconciliationService,
    FinancialReportService,
    RefundService,
    OtherCurrencyService,
    OpeningBalanceService,
    // MODULE 8 — the trust account, cheques, unpaid premiums, refunds and claim money.
    TrustAccountService,
    MoneySettingsService,
    MoneyDeclarationService,
    MoneyDeadlineService,
    ChequeService,
    UnpaidPremiumService,
    CarriedPaymentService,
    CarriedPaymentRepository,
    ClaimMoneyService,
    TrustAccountRepository,
    MoneySettingsRepository,
    ChequeRepository,
    UnpaidPremiumRepository,
    ClaimMoneyRepository,
    RefundMoneyRepository,
    InsurerAgreementRepository,
    LegalValueRepository,
    SlaPolicyRepository,
    StaffRepository,
    DocumentRepository,
    InvoiceRepository,
    RetentionArchiveRepository,
    EndorsementRepository,
    PaymentChannelRepository,
    // The invoice paper asks the ACTOR's office whether it prints its commission (221/1).
    OrganizationRepository,
    ReconciliationRepository,
    FinancialReportRepository,
    ProfitabilityPolicyRepository,
  ],
  exports: [InvoiceRepository, InvoiceService, CollectionService],
})
export class FinanceModule {}
