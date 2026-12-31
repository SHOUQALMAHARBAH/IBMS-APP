import { Module } from '@nestjs/common';
import { DocumentRepository } from '../../repositories/document.repository';
import { OrganizationEmailIntegrationRepository } from '../../repositories/organization-email-integration.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { AuthModule } from '../auth/auth.module';
import { CustomerServiceModule } from '../customer-service/customer-service.module';
import { EmailModule } from '../email/email.module';
import { SecurityModule } from '../security/security.module';
import { CustomerLinkGate } from './customer-link.gate';
import { CustomerPageController } from './customer-page.controller';
import { CustomerPageService } from './customer-page.service';
import { MandateController } from './mandate.controller';
import { MandateLinkService } from './mandate-link.service';
import { MandateService } from './mandate.service';
import { MandateTextController } from './mandate-text.controller';
import { MandateTextService } from './mandate-text.service';
import { MandateWarningModule } from './mandate-warning.module';

/** MODULE 4 — the mandate, its text, its link, and the customer's own page. */
@Module({
  imports: [
    AuthModule,
    CustomerServiceModule,
    EmailModule,
    MandateWarningModule,
    SecurityModule,
  ],
  controllers: [
    MandateController,
    MandateTextController,
    CustomerPageController,
  ],
  providers: [
    MandateService,
    MandateTextService,
    MandateLinkService,
    CustomerPageService,
    CustomerLinkGate,
    DocumentRepository,
    OrganizationRepository,
    OrganizationEmailIntegrationRepository,
  ],
  exports: [CustomerLinkGate, OrganizationEmailIntegrationRepository],
})
export class MandateModule {}
