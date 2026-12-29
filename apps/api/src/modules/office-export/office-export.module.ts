import { Module } from '@nestjs/common';
import { DocumentRepository } from '../../repositories/document.repository';
import { OfficeExportRepository } from '../../repositories/office-export.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditModule } from '../audit/audit.module';
import { SecurityModule } from '../security/security.module';
import { OfficeExportController } from './office-export.controller';
import { OfficeExportService } from './office-export.service';

@Module({
  imports: [AuditModule, SecurityModule],
  controllers: [OfficeExportController],
  providers: [
    OfficeExportService,
    OfficeExportRepository,
    DocumentRepository,
    UserRepository,
  ],
})
export class OfficeExportModule {}
