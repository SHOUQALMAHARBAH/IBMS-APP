import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';
import { ComplaintRepository } from '../../repositories/complaint.repository';
import { DocumentRepository } from '../../repositories/document.repository';
import { FinancialReportRepository } from '../../repositories/financial-report.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { RegulatoryReturnsRepository } from '../../repositories/regulatory-returns.repository';
import { RenewalCaseRepository } from '../../repositories/renewal-case.repository';
import { RetentionArchiveRepository } from '../../repositories/retention-archive.repository';
import { BrokerageStatementController } from './brokerage-statement.controller';
import { BrokerageStatementService } from './brokerage-statement.service';
import { DailyReportController } from './daily-report.controller';
import { DailyReportService } from './daily-report.service';
import { InsurerViolationController } from './insurer-violation.controller';
import { InsurerViolationService } from './insurer-violation.service';
import { RegulatorCorrespondenceController } from './regulator-correspondence.controller';
import { RegulatorCorrespondenceService } from './regulator-correspondence.service';
import { RegulatorSubmissionController } from './regulator-submission.controller';
import { RegulatorSubmissionService } from './regulator-submission.service';
import { TrainingController } from './training.controller';
import { TrainingService } from './training.service';

/**
 * MODULE 12 parts 2 and 3 — the training register and what the Central Bank is given
 * (CBJ Instructions 9/2026 art. 15/ل، م، ص, 18, 19/أ/6, 21/أ/10).
 */
@Module({
  imports: [AuditModule, AuthModule, DocumentGenerationModule],
  controllers: [
    TrainingController,
    RegulatorSubmissionController,
    BrokerageStatementController,
    InsurerViolationController,
    RegulatorCorrespondenceController,
    DailyReportController,
  ],
  providers: [
    TrainingService,
    RegulatorSubmissionService,
    BrokerageStatementService,
    InsurerViolationService,
    RegulatorCorrespondenceService,
    DailyReportService,
    RegulatoryReturnsRepository,
    ComplaintRepository,
    DocumentRepository,
    FinancialReportRepository,
    LegalValueRepository,
    RetentionArchiveRepository,
    // Module 18 item 4 — a Prisma-only reader; the renewals whose notice is late or missing.
    RenewalCaseRepository,
  ],
  exports: [
    TrainingService,
    RegulatorSubmissionService,
    InsurerViolationService,
  ],
})
export class RegulatoryReturnsModule {}
