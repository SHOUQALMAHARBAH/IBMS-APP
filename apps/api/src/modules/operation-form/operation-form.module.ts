import { Module } from '@nestjs/common';
import { FilledFormRepository } from '../../repositories/filled-form.repository';
import { OperationFormRepository } from '../../repositories/operation-form.repository';
import { OperationRecordRepository } from '../../repositories/operation-record.repository';
import { UserRepository } from '../../repositories/user.repository';
import { OfficeFormModule } from '../office-form/office-form.module';
import { SecurityModule } from '../security/security.module';
import { OperationFactsService } from './operation-facts.service';
import { OperationFormService } from './operation-form.service';
import { OperationPaperController } from './operation-paper.controller';
import { OperationPaperService } from './operation-paper.service';

@Module({
  imports: [SecurityModule, OfficeFormModule],
  controllers: [OperationPaperController],
  providers: [
    OperationFormService,
    OperationFactsService,
    OperationPaperService,
    OperationFormRepository,
    OperationRecordRepository,
    FilledFormRepository,
    UserRepository,
  ],
  exports: [OperationFormService],
})
export class OperationFormModule {}
