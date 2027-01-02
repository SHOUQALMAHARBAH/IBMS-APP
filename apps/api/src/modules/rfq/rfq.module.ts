import { MandateWarningModule } from '../mandate/mandate-warning.module';
import { SecurityModule } from '../security/security.module';
import { Module } from '@nestjs/common';
import { RfqController } from './rfq.controller';
import { RfqInsurerController } from './rfq-insurer.controller';
import { RfqService } from './rfq.service';
import { RenewalChainReader } from '../renewal/renewal-chain.reader';
import { RenewalCaseRepository } from '../../repositories/renewal-case.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { RfqPackageService } from './rfq-package.service';
import { RfqMailService } from './rfq-mail.service';
import { EmailModule } from '../email/email.module';
import { CustomerMessageRepository } from '../../repositories/customer-message.repository';
import { OrganizationEmailIntegrationRepository } from '../../repositories/organization-email-integration.repository';
import { RfqLineFormController } from './rfq-line-form.controller';
import { RfqSendReadinessController } from './rfq-send-readiness.controller';
import { DataTransferController } from './data-transfer.controller';
import { DocumentRepository } from '../../repositories/document.repository';
import { RfqFollowUpScheduler } from './rfq-followup.scheduler';
import { RfqRepository } from '../../repositories/rfq.repository';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { CustomerModule } from '../customer/customer.module';
import { OpportunityModule } from '../opportunity/opportunity.module';
import { InsuranceProgramModule } from '../insurance-program/insurance-program.module';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import { DsrRepository } from '../../repositories/dsr.repository';
import { ScreeningMatchRepository } from '../../repositories/screening-match.repository';
import { CustomerFileAnchorService } from './customer-file-anchor.service';
import { PermissionsModule } from '../rbac/permissions.module';
import { BranchStampService } from '../../common/branch-stamp.service';

/** Process 11 — RFQ / Market Submission (backlog Part C #11, Domain B).
 *
 * WorkflowTransitionService comes from the @Global() WorkflowModule (the
 * Opportunity NEEDS_CONFIRMED -> RFQ_ISSUED move on the first RFQ, and every
 * RFQInsurer response-status move).
 *   - AuditModule            -> AuditService (CREATE per RFQ, UPDATE per
 *     shortlist extension / follow-up alert; TRANSITION rows come from the
 *     engine)
 *   - AuthModule             -> UserRepository (the scheduler resolves the
 *     system service account, same as the cross-sell / up-sell schedulers)
 *   - OpportunityModule      -> OpportunityRepository (the parent Opportunity
 *     — loaded for visibility and for the RFQ_ISSUED transition)
 *   - InsuranceProgramModule -> InsuranceProgramRepository (the designed
 *     programme's canonical line set — an RFQ line must be one of them)
 *   - CustomerModule         -> CustomerRepository (that Opportunity's
 *     Customer owner, for visibility) */
@Module({
  imports: [
    MandateWarningModule,
    AuditModule,
    AuthModule,
    OpportunityModule,
    InsuranceProgramModule,
    CustomerModule,
    /* ART. 15/d's declaration has its OWN permission, checked in the BRANCH rather than by a
     * route decorator -- the route is `POST /rfqs` and its code is `rfq.create`, so a decorator
     * would demand the declaration permission of every quote request. `PermissionsModule` rather
     * than `RbacModule`: that module imports `AuthModule` and the dependency would be circular,
     * which is the reason `PermissionsModule` was extracted in the first place. */
    PermissionsModule,
    // Decision 221/3 — the package opens the customer's own number, phone and email for the
    // boxes that name them; `EncryptionService` audits each opening.
    SecurityModule,
    // ط٥٩ — the request leaves from the office's own mailbox, through module 17's outbox.
    EmailModule,
  ],
  controllers: [
    RfqController,
    RfqInsurerController,
    RfqLineFormController,
    RfqSendReadinessController,
    DataTransferController,
  ],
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
    RfqService,
    // MODULE 18 item 7 — the chain reader and the two Prisma-only repositories it takes. Provided
    // here rather than imported with `RenewalModule`, for the reason given above this list.
    RenewalChainReader,
    RenewalCaseRepository,
    LegalValueRepository,
    RfqRepository,
    // MODULE 6 — the form, the package and the transfer register of a request for quotes.
    RfqPackageService,
    RfqMailService,
    CustomerMessageRepository,
    OrganizationEmailIntegrationRepository,
    DocumentRepository,
    RfqFollowUpScheduler,
    // Module 0 item (h). A missing provider is a RUNTIME DI failure TypeScript cannot see —
    // item (e) shipped exactly that — so it lands in the SAME commit as the dependency.
    InsuranceLineRepository,
    // DOOR FOUR, and the same rule applies: the service plus the two repositories it injects, in
    // this commit. The repositories are the established cross-module shape (a repository, never a
    // service), and they are listed HERE rather than imported from their own modules so this
    // module's dependency on them is visible in one place.
    CustomerFileAnchorService,
    DsrRepository,
    ScreeningMatchRepository,
  ],
  // QuotationModule (backlog Part C #13) reads the parent RFQ + its insurer
  // shortlist through RfqRepository — a quote can only come from a
  // shortlisted insurer.
  exports: [RfqRepository, RfqService, RfqPackageService],
})
export class RfqModule {}
