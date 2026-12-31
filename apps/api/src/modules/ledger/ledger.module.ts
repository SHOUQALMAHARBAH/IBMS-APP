import { Module } from '@nestjs/common';
import { InsurerStatementRepository } from '../../repositories/insurer-statement.repository';
import { JournalRepository } from '../../repositories/journal.repository';
import { LedgerPartiesRepository } from '../../repositories/ledger-parties.repository';
import { LedgerPeriodRepository } from '../../repositories/ledger-period.repository';
import { LedgerPostingRepository } from '../../repositories/ledger-posting.repository';
import { LedgerReportRepository } from '../../repositories/ledger-report.repository';
import { LedgerSetupRepository } from '../../repositories/ledger-setup.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { StaffRepository } from '../../repositories/staff.repository';
import { AuditModule } from '../audit/audit.module';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';
import { ChartService } from './chart.service';
import { InsurerStatementService } from './insurer-statement.service';
import { JournalService } from './journal.service';
import { LedgerPartiesService } from './ledger-parties.service';
import { LedgerPeriodService } from './ledger-period.service';
import { LedgerReportService } from './ledger-report.service';
import { LedgerController } from './ledger.controller';
import { LedgerScheduler } from './ledger.scheduler';
import { PostingRuleService } from './posting-rule.service';

/** MODULE 14 — the double-entry ledger. It reads the movements of modules 7, 8 and 9 and writes none of them. */
@Module({
  imports: [AuditModule, DocumentGenerationModule],
  controllers: [LedgerController],
  providers: [
    ChartService,
    PostingRuleService,
    JournalService,
    LedgerPeriodService,
    LedgerReportService,
    InsurerStatementService,
    LedgerPartiesService,
    LedgerScheduler,
    LedgerSetupRepository,
    LedgerPostingRepository,
    LedgerPartiesRepository,
    LedgerPeriodRepository,
    LedgerReportRepository,
    JournalRepository,
    InsurerStatementRepository,
    LegalValueRepository,
    OrganizationRepository,
    StaffRepository,
  ],
})
export class LedgerModule {}
