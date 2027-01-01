import { Module } from '@nestjs/common';
import { CountryRepository } from '../../repositories/country.repository';
import { DocumentRepository } from '../../repositories/document.repository';
import { FilledFormRepository } from '../../repositories/filled-form.repository';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import { OfficeFormRepository } from '../../repositories/office-form.repository';
import { RfqRepository } from '../../repositories/rfq.repository';
import { AuthModule } from '../auth/auth.module';
import { CustomerModule } from '../customer/customer.module';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';
import { SecurityModule } from '../security/security.module';
import { ApplicationCarryService } from './application-carry.service';
import { FilledAnswersService } from './filled-answers.service';
import { FilledFormController } from './filled-form.controller';
import { FilledFormService } from './filled-form.service';
import { FormFactsService } from './form-facts.service';
import { FormPaperService } from './form-paper.service';
import { OfficeFormController } from './office-form.controller';
import { OfficeFormManageService } from './office-form-manage.service';

/** CLOSING STAGE 1 — the office's forms, and what it fills in them with its customers. */
@Module({
  imports: [
    AuthModule,
    CustomerModule,
    DocumentGenerationModule,
    SecurityModule,
  ],
  controllers: [OfficeFormController, FilledFormController],
  providers: [
    OfficeFormManageService,
    FilledFormService,
    ApplicationCarryService,
    FilledAnswersService,
    FormFactsService,
    FormPaperService,
    OfficeFormRepository,
    FilledFormRepository,
    DocumentRepository,
    CountryRepository,
    InsuranceLineRepository,
    // Prisma-only: the one reading of «did he agree that his data be given to this company».
    RfqRepository,
  ],
  exports: [
    ApplicationCarryService,
    FilledFormService,
    FilledAnswersService,
    FormFactsService,
    FormPaperService,
  ],
})
export class OfficeFormModule {}
