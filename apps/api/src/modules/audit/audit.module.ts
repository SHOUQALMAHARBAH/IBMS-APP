import { Global, Module } from '@nestjs/common';
import { AuditService } from './audit.service';
import { AuditTextVault } from './audit-text-vault.service';
import { KeyRegistryService } from '../security/key-registry.service';
import { AuditAnomalyDetectionService } from './audit-anomaly-detection.service';
import { AccessAnomalyAlertRepository } from '../../repositories/access-anomaly-alert.repository';

@Global()
@Module({
  providers: [
    AuditService,
    AuditAnomalyDetectionService,
    AuditTextVault,
    // Not `SecurityModule`: it injects `AuditService`, and this module is what provides that.
    KeyRegistryService,
    AccessAnomalyAlertRepository,
  ],
  exports: [AuditService, AuditAnomalyDetectionService, AuditTextVault],
})
export class AuditModule {}
