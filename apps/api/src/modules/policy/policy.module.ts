import { MandateWarningModule } from '../mandate/mandate-warning.module';
import { Module } from '@nestjs/common';
import { PolicyController } from './policy.controller';
import { PolicyService } from './policy.service';
import { PolicyCheckingService } from './policy-checking.service';
import { PolicyDeliveryService } from './policy-delivery.service';
import { PolicyScheduleSummaryDocumentService } from './policy-schedule-summary-document.service';
import { CertificateOfInsuranceDocumentService } from './certificate-of-insurance-document.service';
import { DocumentRepository } from '../../repositories/document.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { PolicyRepository } from '../../repositories/policy.repository';
import { PolicyContractRepository } from '../../repositories/policy-contract.repository';
import { PolicyContractService } from './policy-contract.service';
import { PolicyCheckingRepository } from '../../repositories/policy-checking.repository';
import { PolicyDeliveryRepository } from '../../repositories/policy-delivery.repository';
import { PiPolicyRepository } from '../../repositories/pi-policy.repository';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { OpportunityModule } from '../opportunity/opportunity.module';
import { RecommendationModule } from '../recommendation/recommendation.module';
import { ClientDecisionModule } from '../client-decision/client-decision.module';
import { CustomerModule } from '../customer/customer.module';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import { BranchStampService } from '../../common/branch-stamp.service';

/** Process 18-19 — Policy Placement & Issuance + Process 20 — Policy Checking
 * + Process 21 — Policy Delivery (backlog Part C #18-21, Domain B).
 *
 * WorkflowTransitionService comes from the @Global() WorkflowModule (the
 * Policy `PLACEMENT_CONFIRMED -> ISSUED` transition at issuance, the
 * `(ISSUED | DISCREPANCY) -> CHECKING_IN_PROGRESS -> (VERIFIED | DISCREPANCY)`
 * walk at checking, and `VERIFIED -> DELIVERED -> ACTIVE` at delivery).
 *   - AuditModule           -> AuditService
 *   - AuthModule            -> guards/decorators (RequirePermissions, CurrentUser)
 *   - OpportunityModule     -> OpportunityRepository (the parent Opportunity —
 *     visibility)
 *   - RecommendationModule  -> RecommendationRepository (the accepted
 *     recommendation's quotation — insurer / line / premium / currency)
 *   - ClientDecisionModule  -> ClientDecisionRepository (the ACCEPT decision,
 *     the authoritative placement precondition)
 *   - CustomerModule        -> CustomerRepository (owner, for visibility)
 *   - DocumentGenerationModule -> PdfRendererService +
 *     DocumentTemplateRepository (Part F item #7 — bilingual
 *     policy-schedule-summary PDF, `PolicyScheduleSummaryDocumentService`,
 *     and the certificate-of-insurance PDF,
 *     `CertificateOfInsuranceDocumentService` — both reuse the SAME
 *     `PolicyService.getByIdWithCustomer()` visibility read and
 *     `schedules.length === 0` data-availability gate, deliberately
 *     different CONTENT)
 *
 * `BrokerLicenseRepository` IS NO LONGER PROVIDED HERE, and the reason is the point of this
 * batch. It was here because `PolicyService` read the licence terms itself and derived its own
 * "has it lapsed" answer — the SECOND of three answers to whether the office may practise, and the
 * only one of the three that enforced anything. New business is now blocked by
 * `LicenseGateService.assertMayPractise('PLACE_POLICY')`, a `@Global()` engine beside
 * `WorkflowTransitionService` and `DutySegregationService`, so this module injects the GATE and the
 * repository has no reader here. Removed rather than left dormant: a provider nothing injects is
 * dead wiring, and the paragraph that used to sit here explained why it was needed.
 *
 * The old arrangement avoided a `PolicyModule` <-> `ComplianceRiskModule` dependency for
 * one narrow read. `PolicyService.place()` is the ONLY caller.
 *
 * `PiPolicyRepository` (Process 53-54) is provided the same way —
 * `PolicyCheckingRepository.findLatestPiPolicyId` (Process 20/54's
 * discrepancy auto-link) is its only caller here. */
@Module({
  imports: [
    MandateWarningModule,
    AuditModule,
    AuthModule,
    OpportunityModule,
    RecommendationModule,
    ClientDecisionModule,
    CustomerModule,
    DocumentGenerationModule,
  ],
  controllers: [PolicyController],
  providers: [
    /*
     * 🔴 OWNER DECISION 124 — the branch stamp's one implementation.
     *
     * ⚠️ PROVIDED IN EACH OF THE FOUR MODULES rather than exported from one, which is the shape
     * this repository arrived at the hard way: a Nest import is not transitive and a `@Global()`
     * module shares EXACTLY its exports (message 66 §11). `BranchStampService` takes only
     * `PrismaService`, which `PrismaModule` is global for, so four instances of a stateless reader
     * cost nothing — where a fifth module forgetting an import costs a RUNTIME DI failure `tsc`
     * cannot see, and `module-graph-resolves.spec.ts` is what catches that twenty minutes earlier
     * than the e2e would.
     */
    BranchStampService,
    // Module 0 item (h). A missing provider is a RUNTIME DI failure TypeScript cannot
    // see — item (e) shipped exactly that and only an e2e found it — so this lands in the
    // SAME commit as the constructor dependency rather than after a 500.
    InsuranceLineRepository,
    PolicyService,
    PolicyRepository,
    PolicyContractService,
    PolicyContractRepository,
    PolicyCheckingService,
    PolicyCheckingRepository,
    PolicyDeliveryService,
    PolicyDeliveryRepository,
    PolicyScheduleSummaryDocumentService,
    CertificateOfInsuranceDocumentService,
    // OWNER DECISION 142 — the certificate service stores what it issues. Landed in the
    // SAME commit as its constructor dependency, which is what the note above asks for.
    DocumentRepository,
    // OWNER DECISION 153 RULING 2 — the certificate names the issuing office, which means the
    // service reads the tenant registry. Landed in the SAME commit as its constructor
    // dependency, which is what the note at the head of this list asks for.
    OrganizationRepository,
    PiPolicyRepository,
  ],
  exports: [PolicyContractService, PolicyRepository, PolicyService],
})
export class PolicyModule {}
