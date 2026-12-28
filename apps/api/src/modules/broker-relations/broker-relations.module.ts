import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { RecordLifeModule } from '../record-life/record-life.module';
import { RenewalModule } from '../renewal/renewal.module';
import { BrokerRelationsRepository } from '../../repositories/broker-relations.repository';
import { DocumentRepository } from '../../repositories/document.repository';
import { RenewalCaseRepository } from '../../repositories/renewal-case.repository';
import { RegulatoryActionRepository } from '../../repositories/regulatory-action.repository';
import { BrokerRelationsService } from './broker-relations.service';
import { BrokerMoveController } from './broker-move.controller';
import { CoBrokerageController } from './co-brokerage.controller';
import { LicenseWindDownController } from './license-wind-down.controller';
import { HeldPolicyRenewalScheduler } from './held-policy-renewal.scheduler';

/**
 * MODULE 13 part 1 — customers moving between brokers, co-brokerage, and the licence wind-down
 * list. `LicenseGateService` and `LegalValueService` come from the global licence-gate module.
 */
@Module({
  imports: [AuditModule, AuthModule, RecordLifeModule, RenewalModule],
  controllers: [
    BrokerMoveController,
    CoBrokerageController,
    LicenseWindDownController,
  ],
  providers: [
    BrokerRelationsService,
    BrokerRelationsRepository,
    DocumentRepository,
    RenewalCaseRepository,
    RegulatoryActionRepository,
    HeldPolicyRenewalScheduler,
  ],
})
export class BrokerRelationsModule {}
