import { WorkHandOverRepository } from '../../repositories/work-hand-over.repository';
import { WorkHandOverController } from './work-hand-over.controller';
import { WorkHandOverService } from './work-hand-over.service';
import { Module } from '@nestjs/common';
import { BrokerLicenseRepository } from '../../repositories/broker-license.repository';
import { BrokerLicenseScopeRepository } from '../../repositories/broker-license-scope.repository';
import { DocumentRepository } from '../../repositories/document.repository';
import { EmployeeLeavingRepository } from '../../repositories/employee-leaving.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { StaffRepository } from '../../repositories/staff.repository';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { DpoOfficerController } from './dpo-officer.controller';
import { DpoOfficerService } from './dpo-officer.service';
import { EmployeeFitnessController } from './employee-fitness.controller';
import { EmployeeFitnessService } from './employee-fitness.service';
import { EmployeeLeavingController } from './employee-leaving.controller';
import { EmployeeLeavingService } from './employee-leaving.service';
import { JobTitleController } from './job-title.controller';
import { JobTitleService } from './job-title.service';
import {
  OfficeStaffController,
  OfficeVacancyController,
} from './office-staff.controller';
import { OfficeStaffService } from './office-staff.service';

/**
 * MODULE 16 — staff: fitness, vacancies, the data-protection officer and leaving.
 *
 * `StaffVacancyGateService` is NOT provided here: it comes from the global `LicenseGateModule`,
 * so the screens and the gate read one answer.
 */
@Module({
  imports: [AuditModule, AuthModule],
  controllers: [
    JobTitleController,
    EmployeeFitnessController,
    OfficeStaffController,
    OfficeVacancyController,
    DpoOfficerController,
    EmployeeLeavingController,
    WorkHandOverController,
  ],
  providers: [
    JobTitleService,
    EmployeeFitnessService,
    OfficeStaffService,
    DpoOfficerService,
    EmployeeLeavingService,
    WorkHandOverService,
    WorkHandOverRepository,
    StaffRepository,
    EmployeeLeavingRepository,
    LegalValueRepository,
    DocumentRepository,
    BrokerLicenseRepository,
    BrokerLicenseScopeRepository,
  ],
  exports: [OfficeStaffService, DpoOfficerService],
})
export class StaffModule {}
