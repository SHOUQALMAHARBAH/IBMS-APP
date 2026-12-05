import { Module } from '@nestjs/common';
import { RecommendationController } from './recommendation.controller';
import { RecommendationService } from './recommendation.service';
import { RecommendationReportDocumentService } from './recommendation-report-document.service';
import { RecommendationRepository } from '../../repositories/recommendation.repository';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { OpportunityModule } from '../opportunity/opportunity.module';
import { QuotationModule } from '../quotation/quotation.module';
import { CustomerModule } from '../customer/customer.module';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';

import { OrganizationRepository } from '../../repositories/organization.repository';
import { BranchStampService } from '../../common/branch-stamp.service';
/** Process 16 — Broker Recommendation (backlog Part C #16, Domain B).
 *
 * WorkflowTransitionService comes from the @Global() WorkflowModule (the
 * best-effort Opportunity COMPARISON_BUILT -> RECOMMENDATION_DRAFTED and
 * RECOMMENDATION_DRAFTED -> SENT_TO_CLIENT moves).
 *   - AuditModule       -> AuditService
 *   - AuthModule        -> guards/decorators (RequirePermissions, CurrentUser)
 *   - OpportunityModule -> OpportunityRepository (the parent Opportunity —
 *     visibility, status gate, targetPremiumThreshold)
 *   - QuotationModule   -> QuotationRepository (the recommended quote + the
 *     competing quotes for the conflict-of-interest check)
 *   - CustomerModule    -> CustomerRepository (owner, for visibility)
 *   - DocumentGenerationModule -> PdfRendererService +
 *     DocumentTemplateRepository (Part F item #7 — bilingual
 *     recommendation-report PDF, `RecommendationReportDocumentService`) */
@Module({
  imports: [
    AuditModule,
    AuthModule,
    OpportunityModule,
    QuotationModule,
    CustomerModule,
    DocumentGenerationModule,
  ],
  controllers: [RecommendationController],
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
    RecommendationService,
    RecommendationReportDocumentService,
    RecommendationRepository,
    // OWNER DECISION 167/4 — the report service reads the office's «print the commission rate»
    // setting. A repository, which is what this codebase shares across modules.
    OrganizationRepository,
  ],
  // ClientDecisionModule (backlog Part C #17) reads the sent Recommendation
  // as the precondition for capturing a client decision.
  exports: [RecommendationRepository],
})
export class RecommendationModule {}
