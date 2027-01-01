import { Module } from '@nestjs/common';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { PrivacyReportRepository } from '../../repositories/privacy-report.repository';
import { AuditModule } from '../audit/audit.module';
import { CalendarModule } from '../calendar/calendar.module';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';
import { PdplModule } from '../pdpl/pdpl.module';
import { PrivacyIndicatorService } from './privacy-indicator.service';
import { PrivacyReportController } from './privacy-report.controller';
import { PrivacyReportService } from './privacy-report.service';

@Module({
  imports: [AuditModule, CalendarModule, DocumentGenerationModule, PdplModule],
  controllers: [PrivacyReportController],
  providers: [
    PrivacyReportService,
    PrivacyIndicatorService,
    PrivacyReportRepository,
    OrganizationRepository,
  ],
})
export class PrivacyReportModule {}
