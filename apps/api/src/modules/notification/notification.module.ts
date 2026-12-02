import { Module } from '@nestjs/common';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
import { NotificationRepository } from '../../repositories/notification.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { PermissionsModule } from '../rbac/permissions.module';
import { TransferModule } from '../transfer/transfer.module';

/**
 * Imports `PermissionsModule`, never `RbacModule` — that module imports
 * `AuthModule` and the dependency would be circular. `PermissionsModule` was
 * extracted for exactly this, and its own doc explains why a duplicated
 * provider would be worse than a cycle: `PermissionsService` holds a 60-second
 * cache, and a second instance would miss the admin's `invalidateCache()`.
 */
@Module({
  /**
   * ⚠️ `TransferModule` FOR ITS REPOSITORY — owner decisions 185/187's «نقل» item.
   *
   * It exports `OwnerTransferRepository` and this imports the MODULE rather than listing the
   * repository as a provider here, which is the non-transitivity lesson message 65 paid for twice:
   * a Nest import is not transitive in either direction, and a second provider instance is how two
   * counts of one thing start to disagree.
   */
  imports: [PermissionsModule, TransferModule],
  controllers: [NotificationController],
  /** `OrganizationRepository` for decision 131's mark: a code is only «جديدة» for an office if it
   *  arrived AFTER that office's own `createdAt`, so the bell needs the office's row. */
  providers: [
    NotificationService,
    NotificationRepository,
    OrganizationRepository,
  ],
  /**
   * ⚠️ EXPORTED FOR `HomeModule` (owner decision 182), AND THE SERVICE RATHER THAN THE
   * REPOSITORY.
   *
   * The house rule is to share a REPOSITORY and never a service — but the thing the home screen
   * needs from here is precisely the GATING, which lives in the service: *«you are only notified
   * about work you could already open»*. Reaching past it to `NotificationRepository` would hand
   * the home screen counts the bell itself would have withheld.
   */
  exports: [NotificationService],
})
export class NotificationModule {}
