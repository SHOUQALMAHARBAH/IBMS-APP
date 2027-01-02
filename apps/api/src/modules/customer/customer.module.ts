import { Module } from '@nestjs/common';
import { InsuredPersonSearchController } from './insured-person-search.controller';
import { InsuredPersonSearchService } from './insured-person-search.service';
import { CustomerController } from './customer.controller';
import { RecordLifeModule } from '../record-life/record-life.module';
import { CustomerDisabilityController } from './customer-disability.controller';
import { CustomerDisabilityService } from './customer-disability.service';
import { CustomerDisabilityRepository } from '../../repositories/customer-disability.repository';
import { DocumentRepository } from '../../repositories/document.repository';
import { CustomerFileDetailsController } from './customer-file-details.controller';
import { CustomerFileDetailsService } from './customer-file-details.service';
import { NationalNumberBackfillService } from './national-number-backfill.service';
import { WatchlistPassportService } from './watchlist-passport.service';
import { CustomerService } from './customer.service';
import { RecordFileService } from './record-file.service';
import { RecordFileRepository } from '../../repositories/record-file.repository';
import { OnboardingDraftService } from './onboarding-draft.service';
import { CustomerOnboardingDraftRepository } from '../../repositories/customer-onboarding-draft.repository';
import { KycController } from './kyc.controller';
import { KycService } from './kyc.service';
import { ScreeningController } from './screening.controller';
import { ProviderScreeningService } from './provider-screening.service';
import { ScreeningService } from './screening.service';
import { ScreeningListAgeService } from './screening-list-age.service';
import { ScreeningListAgeController } from './screening-list-age.controller';
import { ScreeningCoverageService } from './screening-coverage.service';
import { ScreeningCoverageController } from './screening-coverage.controller';
import { NationalListService } from './national-list.service';
import { NationalListController } from './national-list.controller';
import { ScreeningOperationGateService } from './screening-operation-gate.service';
import { PepDeclarationService } from './pep-declaration.service';
import { PepDeclarationController } from './pep-declaration.controller';
import { RiskReviewService } from './risk-review.service';
import { RiskReviewController } from './risk-review.controller';
import { WatchlistDatasetVersionRepository } from '../../repositories/watchlist-dataset-version.repository';
import { LegacyImportService } from './legacy-import.service';
import { ImportLandingService } from './import/import-landing.service';
import { ImportListsService } from './import/import-lists.service';
import { ImportReportService } from './import/import-report.service';
import { ImportPoliciesService } from './import/import-policies.service';
import { ImportRowsService } from './import/import-rows.service';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import { BroughtInPolicyRepository } from '../../repositories/brought-in-policy.repository';
import { InsurerRepository } from '../../repositories/insurer.repository';
import { LegacyImportController } from './legacy-import.controller';
import { ScreeningHoldService } from './screening-hold.service';
import { ScreeningOperationsService } from './screening-operations.service';
import { ScreeningCaseService } from './screening-case.service';
import { ScreeningMatchService } from './screening-match.service';
import { ScreeningBatchScheduler } from './screening-batch.scheduler';
import { KycPeriodicReviewScheduler } from './kyc-periodic-review.scheduler';
import { CustomerRepository } from '../../repositories/customer.repository';
import { LegacyImportBatchRepository } from '../../repositories/legacy-import-batch.repository';
import { DuplicateNameWarningRepository } from '../../repositories/duplicate-name-warning.repository';
import { KycRecordRepository } from '../../repositories/kyc-record.repository';
import { CountryRepository } from '../../repositories/country.repository';
import { WatchlistEntryRepository } from '../../repositories/watchlist-entry.repository';
import { ScreeningMatchRepository } from '../../repositories/screening-match.repository';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { SecurityModule } from '../security/security.module';
import { ProspectModule } from '../prospect/prospect.module';
import { PermissionsModule } from '../rbac/permissions.module';

// WorkflowTransitionService and SlaTimerService come from the @Global()
// WorkflowModule/SlaModule (each imported once in AppModule) — no explicit
// import needed here.
@Module({
  imports: [
    AuditModule,
    RecordLifeModule,
    // AuthModule exports UserRepository — needed by both schedulers to
    // resolve the system service account (same reuse rationale as
    // sla.module.ts/rbac.module.ts).
    AuthModule,
    // Field-level encryption + masked/justified-drill-down display (A.3/A.9)
    // for Customer.nationalIdEnc/contactPhoneEnc/contactEmailEnc and
    // UltimateBeneficialOwner.nationalIdEnc — this module is their first
    // real consumer.
    SecurityModule,
    // Validates a Customer's optional prospectId link (mirrors
    // ProspectModule's own leadId validation against LeadModule).
    ProspectModule,
    /*
     * 🔴 `RecordFileService` RESOLVES THE READER'S CODES, AND THIS IMPORT IS WHAT MAKES IT BOOT.
     *
     * It was missing, and CI step 29 is what said so: «Nest can't resolve dependencies of the
     * RecordFileService (RecordFileRepository, CustomerRepository, UserRepository, ?)». ⚠️ The
     * whole api failed to construct, so ~60 e2e FILES fell over at `createTestApp()` and each
     * then reported `Cannot read properties of undefined (reading 'close')` from its own
     * `afterAll` — a sweep that names a teardown and not the cause.
     *
     * ⛔ Nothing local could see it: a DI graph is resolved at RUNTIME, `tsc` is happy, and the
     *   service's own unit tests construct it by hand with four stubs. `AuthModule` is imported
     *   above and exports `UserRepository` and NOT `PermissionsService` — the same
     *   non-transitivity that §5 already recorded one module over, in the direction nobody
     *   checked.
     *
     * ⟶ `PermissionsModule` rather than `RbacModule`, for the reason that module's own header
     *   gives: `RbacModule` imports `AuthModule`, so the dependency would be circular, and a
     *   duplicated provider is worse than a cycle because `PermissionsService` holds a
     *   60-second cache that a second instance would miss `invalidateCache()` on.
     */
    PermissionsModule,
  ],
  controllers: [
    InsuredPersonSearchController,
    // Before CustomerController: `customers/form-lists` must not be read as `customers/:id`.
    CustomerFileDetailsController,
    CustomerDisabilityController,
    CustomerController,
    KycController,
    ScreeningController,
    LegacyImportController,
    ScreeningCoverageController,
    ScreeningListAgeController,
    NationalListController,
    PepDeclarationController,
    RiskReviewController,
  ],
  providers: [
    InsuredPersonSearchService,
    CustomerService,
    CustomerFileDetailsService,
    CustomerDisabilityService,
    CustomerDisabilityRepository,
    DocumentRepository,
    WatchlistPassportService,
    NationalNumberBackfillService,
    /* MESSAGE 74 ROW 1 — the onboarding wizard's draft. Its encryption comes from
       `SecurityModule`, already imported above for `Customer.nationalIdEnc`. */
    OnboardingDraftService,
    CustomerOnboardingDraftRepository,
    /* Owner decisions 182/183 — the record-file read. Exported below so `OpportunityModule` can
       reuse it rather than growing a second copy of the journey and the tab gating. */
    RecordFileService,
    RecordFileRepository,
    KycService,
    ScreeningService,
    // MODULE 15 — list age, coverage, the national list's manual import, the check before an
    // operation, the question about prominent public positions and the rating's history.
    ScreeningListAgeService,
    ScreeningCoverageService,
    NationalListService,
    ScreeningOperationGateService,
    PepDeclarationService,
    RiskReviewService,
    WatchlistDatasetVersionRepository,
    LegacyImportService,
    ImportListsService,
    ImportLandingService,
    ImportRowsService,
    ImportReportService,
    ImportPoliciesService,
    BroughtInPolicyRepository,
    // The insurer and the line are only choices here. Stateless repositories, provided directly as
    // `WatchlistEntryRepository` is below, so this module does not import the insurer's.
    InsurerRepository,
    InsuranceLineRepository,
    // Created 2026-10-02 with migration 20261108100000 — the import's report, which used to be the
    // HTTP response body and an audit row carrying counts.
    LegacyImportBatchRepository,
    DuplicateNameWarningRepository,
    ProviderScreeningService,
    ScreeningHoldService,
    ScreeningOperationsService,
    ScreeningCaseService,
    // Process 49 — the human review queue fuzzy matching feeds. Fuzzy
    // matching over-fires by design, so a person adjudicates every candidate;
    // nothing auto-blocks a customer.
    ScreeningMatchService,
    ScreeningBatchScheduler,
    KycPeriodicReviewScheduler,
    CustomerRepository,
    KycRecordRepository,
    CountryRepository,
    // Process 49 — ScreeningService's real (non-fixture) sanctions/PEP
    // check. A stateless PrismaService wrapper, also provided directly by
    // ComplianceRiskModule (which owns the sync writing these rows) —
    // instantiating it twice is safe and avoids a cross-module import.
    WatchlistEntryRepository,
    ScreeningMatchRepository,
  ],
  // RiskProfileModule (Part C #5) reads a Customer's owner to resolve
  // visibility on Risk Profiles / Needs Assessments hung off it — reuses
  // this repository rather than duplicating a near-identical one (same
  // rationale as ProspectModule exporting ProspectRepository).
  /* `RecordFileService` is exported for `OpportunityModule` (owner decision 182): the journey,
     the tab gating and the next-step rule are ONE implementation, and a second copy on the
     opportunity side would drift the first time a stage moved. */
  exports: [
    CustomerRepository,
    RecordFileService,
    // MODULE 15 item 7 — issuing, a material change and a payment out each ask it.
    ScreeningOperationGateService,
  ],
})
export class CustomerModule {}
