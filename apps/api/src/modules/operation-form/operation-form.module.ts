import { Module } from '@nestjs/common';
import { OperationFormRepository } from '../../repositories/operation-form.repository';
import { SecurityModule } from '../security/security.module';
import { OperationFormService } from './operation-form.service';

@Module({
  imports: [SecurityModule],
  providers: [OperationFormService, OperationFormRepository],
  exports: [OperationFormService],
})
export class OperationFormModule {}
