import { Module } from '@nestjs/common';

import { HomeController } from './home.controller';
import { HomeService } from './home.service';
import { HomeRepository } from '../../repositories/home.repository';
import { NotificationModule } from '../notification/notification.module';
import { PermissionsModule } from '../rbac/permissions.module';
import { RegulatoryReturnsModule } from '../regulatory-returns/regulatory-returns.module';

import { StaffModule } from '../staff/staff.module';
import { RenewalModule } from '../renewal/renewal.module';

/**
 * Owner decisions 182 and 183 — the home screen's one read.
 *
 * Imports `PermissionsModule` rather than `RbacModule`, for the reason `NotificationModule`'s own
 * header records: `RbacModule` imports `AuthModule` and the dependency would be circular, and a
 * duplicated provider is worse than a cycle because `PermissionsService` holds a 60-second cache
 * that a second instance would miss the admin's `invalidateCache()` on.
 *
 * ⚠️ AND IT IMPORTS `NotificationModule` TO REUSE ITS SERVICE, which is the thing worth a note:
 * §4's book-wide work (the licence warning, the new-permission mark) is already built, gated and
 * tested there. A second copy of those six queries here would be two homes for one fact.
 * `NotificationModule` already exports nothing, so the service is added to its exports — ⛔ the
 * alternative was re-providing `NotificationService` here, which would give it a second
 * `PermissionsService`-backed instance and the same cache problem one layer along.
 */
@Module({
  imports: [
    PermissionsModule,
    NotificationModule,
    RegulatoryReturnsModule,
    StaffModule,
    RenewalModule,
  ],
  controllers: [HomeController],
  providers: [HomeService, HomeRepository],
})
export class HomeModule {}
