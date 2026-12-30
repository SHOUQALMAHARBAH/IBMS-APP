import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { QuotationModule } from '../quotation/quotation.module';
import { RfqModule } from '../rfq/rfq.module';
import { SecurityModule } from '../security/security.module';
import { WorkflowModule } from '../workflow/workflow.module';
import { InsurerGateRepository } from '../../repositories/insurer-gate.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { GateCompanyController } from './gate-company.controller';
import { GateCompanyService } from './gate-company.service';
import { GateDocumentService } from './gate-document.service';
import { GateLandingService } from './gate-landing.service';
import { GateOfficeController } from './gate-office.controller';
import { GateOfficeService } from './gate-office.service';

/** MODULE 19, PART 1 — the insurer's portal: pricing. Issuing is `gate-policy.module.ts`. */
@Module({
  imports: [
    AuditModule,
    AuthModule,
    QuotationModule,
    RfqModule,
    SecurityModule,
    WorkflowModule,
  ],
  controllers: [GateOfficeController, GateCompanyController],
  providers: [
    InsurerGateRepository,
    OrganizationRepository,
    GateDocumentService,
    GateLandingService,
    GateOfficeService,
    GateCompanyService,
  ],
  exports: [
    GateOfficeService,
    GateCompanyService,
    GateDocumentService,
    GateLandingService,
    InsurerGateRepository,
  ],
})
export class InsurerGateModule {}
