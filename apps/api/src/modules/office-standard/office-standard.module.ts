import { Module } from '@nestjs/common';
import { OfficeStandardRepository } from '../../repositories/office-standard.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';
import { PermissionsModule } from '../rbac/permissions.module';
import { OfficeStandardController } from './office-standard.controller';
import { OfficeStandardService } from './office-standard.service';

@Module({
  imports: [
    AuditModule,
    AuthModule,
    DocumentGenerationModule,
    PermissionsModule,
  ],
  controllers: [OfficeStandardController],
  providers: [
    OfficeStandardService,
    OfficeStandardRepository,
    OrganizationRepository,
  ],
})
export class OfficeStandardModule {}
