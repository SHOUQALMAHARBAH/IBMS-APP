import { Module } from '@nestjs/common';
import { OfficeSearchRepository } from '../../repositories/office-search.repository';
import { AuditModule } from '../audit/audit.module';
import { OfficeSearchController } from './office-search.controller';
import { OfficeSearchService } from './office-search.service';

@Module({
  imports: [AuditModule],
  controllers: [OfficeSearchController],
  providers: [OfficeSearchService, OfficeSearchRepository],
})
export class OfficeSearchModule {}
