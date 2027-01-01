import { Module } from '@nestjs/common';
import { OfficeFormGradeRepository } from '../../repositories/office-form-grade.repository';
import { PermissionsModule } from '../rbac/permissions.module';
import { FieldGradeController } from './field-grade.controller';
import { FieldGradeService } from './field-grade.service';

@Module({
  imports: [PermissionsModule],
  controllers: [FieldGradeController],
  providers: [FieldGradeService, OfficeFormGradeRepository],
})
export class FieldGradeModule {}
