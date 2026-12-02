import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { OwnerTransferRepository } from '../../repositories/owner-transfer.repository';
import { UserRepository } from '../../repositories/user.repository';
import { TransferController } from './transfer.controller';
import { TransferService } from './transfer.service';

/**
 * «نقل العميل لموظف آخر» — owner decisions 185 and 187. See the controller for why there is one
 * route pair for all three records.
 *
 * ## ⚠️ `OwnerTransferRepository` IS EXPORTED, AND THAT IS WHAT THE BELL CONSUMES
 *
 * `NotificationService` counts unacknowledged transfers through this repository — **the
 * repository, never this service**, which is the house rule every cross-module read in this
 * codebase follows. The bell asking `TransferService` would mean the bell could one day write.
 *
 * ⛔ And the count is not re-implemented inside `NotificationRepository` either: two
 * implementations of «how many transfers has this reader not seen» is two answers the day one of
 * them learns about a new column.
 *
 * ⚠️ `UserRepository` IS LISTED, AND THE FIRST VERSION OF THIS COMMENT SAID IT WAS «deliberately
 * absent — this module needs neither». That stopped being true the moment `history()` had to
 * resolve «الموظف المسؤول» by NAME, which `check:unreachable-routes-by-verb` is what forced:
 * it refused the history route for having a client function and no control, and the measurement
 * that answered it found that BRANCH_DEPARTMENT_MANAGER holds no audit-reading code at all.
 *
 * ⟶ And it must be LISTED rather than inherited: `OrgContextModule` is `@Global()` and PROVIDES
 *   `UserRepository` without EXPORTING it, so a global module shares exactly its exports —
 *   `LeadModule` records the same finding at its own providers, where a plant proved
 *   `OrganizationRepository` (which IS exported) needs no listing and this one does.
 *
 * ⛔ `OrganizationRepository` is still absent, and still for the original reason: nothing here
 * reads the office's own row.
 *
 * `module-graph-resolves.spec.ts` compiles the real `AppModule` and resolves this controller and
 * service BY TOKEN, so a missing provider fails in the unit suite rather than at the first
 * request in CI.
 */
@Module({
  imports: [AuditModule],
  controllers: [TransferController],
  providers: [TransferService, OwnerTransferRepository, UserRepository],
  exports: [OwnerTransferRepository],
})
export class TransferModule {}
