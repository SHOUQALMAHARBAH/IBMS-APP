import { Module } from '@nestjs/common';
import { NeedsAssessmentController } from './needs-assessment.controller';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { NeedsQuestionnaireRepository } from '../../repositories/needs-questionnaire.repository';
import { QuestionnaireController } from './questionnaire.controller';
import { QuestionnaireService } from './questionnaire.service';
import { NeedsAssessmentService } from './needs-assessment.service';
import { NeedsAssessmentRepository } from '../../repositories/needs-assessment.repository';
import { UserRepository } from '../../repositories/user.repository';
import { CoverageLineNamesRepository } from '../../repositories/coverage-line-names.repository';
import { AuditModule } from '../audit/audit.module';
import { CustomerModule } from '../customer/customer.module';
import { OfficeFormModule } from '../office-form/office-form.module';
import { RiskProfileModule } from '../risk-profile/risk-profile.module';

// WorkflowTransitionService comes from the @Global() WorkflowModule
// (imported once in AppModule) — no explicit import needed here.
@Module({
  imports: [
    AuditModule,
    // RiskProfileModule exports RiskProfileRepository (resolve a Needs
    // Assessment's parent Risk Profile); CustomerModule exports
    // CustomerRepository (resolve that Risk Profile's Customer owner for
    // visibility).
    RiskProfileModule,
    CustomerModule,
    OfficeFormModule,
    DocumentGenerationModule,
  ],
  controllers: [NeedsAssessmentController, QuestionnaireController],
  // `UserRepository` PROVIDED here rather than imported from AuthModule, which is this
  // codebase's convention for a repository: repositories are shared across modules and
  // services never are. Decision 48's resolver answers WHO REVIEWED and WHO APPROVED by
  // name, which the screen rendered as two uuids under their Arabic labels.
  providers: [
    NeedsAssessmentService,
    NeedsAssessmentRepository,
    NeedsQuestionnaireRepository,
    QuestionnaireService,
    UserRepository,
    OrganizationRepository,
    CoverageLineNamesRepository,
  ],
  // Exported so InsuranceProgramModule (Part C #7) can resolve the APPROVED
  // Needs Assessment whose recommendedCoverageLines drive program assembly —
  // same "export the repository for a downstream consumer" shape
  // RiskProfileModule uses for this module.
  exports: [NeedsAssessmentRepository],
})
export class NeedsAssessmentModule {}
