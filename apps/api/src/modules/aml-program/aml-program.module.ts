import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { AmlProgramRepository } from '../../repositories/aml-program.repository';
import { DocumentRepository } from '../../repositories/document.repository';
import { AmlProgramController } from './aml-program.controller';
import { AmlProgramService } from './aml-program.service';
import { SuspicionReportController } from './suspicion-report.controller';
import { SuspicionReportService } from './suspicion-report.service';

/**
 * MODULE 15 part 3 — the office's anti-money-laundering programme: the notification officer and
 * his deputy, the suspicion reports employees send him, and the yearly risk assessment.
 *
 * ⛔ Nothing is exported: no other module reads a suspicion report (art. 16/ج — no tipping off),
 * and no other module asks whether an officer is in post before it lets work proceed.
 */
@Module({
  imports: [AuditModule, AuthModule],
  controllers: [AmlProgramController, SuspicionReportController],
  providers: [
    AmlProgramService,
    SuspicionReportService,
    AmlProgramRepository,
    DocumentRepository,
    LegalValueRepository,
  ],
})
export class AmlProgramModule {}
