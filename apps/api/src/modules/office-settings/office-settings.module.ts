import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { OfficeSettingsController } from './office-settings.controller';
import { OfficeSettingsService } from './office-settings.service';
import { OfficeCapitalSplitController } from './office-capital-split.controller';
import { Module6SmallItemsRepository } from '../../repositories/module-6-small-items.repository';

/**
 * The office's own operating values. See the controller for why this is its own module, and why
 * the permission is `duty-segregation.mode.declare`.
 *
 * ⚠️ `OrganizationRepository` IS **NOT** A PROVIDER HERE, which is the opposite of what the first
 * version of this file did and said. `OrgContextModule` is `@Global()` and EXPORTS it, so it is
 * available everywhere — measured by planting its removal from `LeadModule`, where the module
 * graph spec stayed GREEN. ⛔ Listing it would build a second instance for no reason.
 *
 * ⟶ The rule the plant actually established: **a global module shares exactly its exports.**
 *   `OrgContextModule` provides `UserRepository` too and does NOT export it, so a module needing
 *   that one must list it — which `LeadModule` does, and its own comment records why.
 *
 * `module-graph-resolves.spec.ts` resolves this service AND its controller by token, so a module
 * written and not registered in `AppModule` fails in the unit suite rather than as a 404 nobody
 * notices.
 */
@Module({
  imports: [AuditModule],
  controllers: [OfficeSettingsController, OfficeCapitalSplitController],
  providers: [OfficeSettingsService, Module6SmallItemsRepository],
  exports: [OfficeSettingsService],
})
export class OfficeSettingsModule {}
