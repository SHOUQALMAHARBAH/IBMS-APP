import { Module } from '@nestjs/common';
import { AccessGrantRepository } from '../../repositories/access-grant.repository';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { RbacModule } from '../rbac/rbac.module';
import {
  AccessRequestController,
  TemporaryPermissionController,
} from './access-request.controller';
import { AccessRequestService } from './access-request.service';
import { TemporaryPermissionService } from './temporary-permission.service';

/** PRIV-SOP-03 — temporary permissions and requests for access. */
@Module({
  imports: [AuditModule, AuthModule, RbacModule],
  controllers: [TemporaryPermissionController, AccessRequestController],
  providers: [
    TemporaryPermissionService,
    AccessRequestService,
    AccessGrantRepository,
  ],
})
export class AccessRequestModule {}
