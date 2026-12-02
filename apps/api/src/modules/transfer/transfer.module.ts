import { Module } from '@nestjs/common';

import { AuditModule } from '../audit/audit.module';
import { OwnerTransferRepository } from '../../repositories/owner-transfer.repository';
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
 * ⚠️ `OrganizationRepository` and `UserRepository` are deliberately absent — this module needs
 * neither. The repository reads `Customer`/`Lead`/`Prospect`/`User` through `PrismaService`, which
 * `PrismaModule` is global for; `module-graph-resolves.spec.ts` compiles the real `AppModule` and
 * resolves this controller and service BY TOKEN, so a missing provider fails in the unit suite
 * rather than at the first request in CI.
 */
@Module({
  imports: [AuditModule],
  controllers: [TransferController],
  providers: [TransferService, OwnerTransferRepository],
  exports: [OwnerTransferRepository],
})
export class TransferModule {}
