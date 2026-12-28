import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { SlaModule } from '../sla/sla.module';
import { BlockedRecordRepository } from '../../repositories/blocked-record.repository';
import { ErasureRepository } from '../../repositories/erasure.repository';
import { RecordDeletionRepository } from '../../repositories/record-deletion.repository';
import { OfficeRecordsRepository } from '../../repositories/office-records.repository';
import { DutySegregationModule } from '../duty-segregation/duty-segregation.module';
import { UserRepository } from '../../repositories/user.repository';
import { BlockedRecordsController } from './blocked-records.controller';
import { BlockedRecordsService } from './blocked-records.service';
import { ErasureLedgerService } from './erasure-ledger.service';
import { ErasureService } from './erasure.service';
import { BackupDeletionsController } from './backup-deletions.controller';
import { OfficeRecordsController } from './office-records.controller';
import { OfficeRecordsService } from './office-records.service';
import { RecordDeletionService } from './record-deletion.service';

/**
 * MODULE 11 PART 1 — the life of a record: in use, blocked, erased.
 *
 * `BlockedRecordGuard` belongs here and is registered in `RbacModule`, because it must run after the
 * permissions guard: a person without the code is told that, and nothing about whose file it is.
 */
@Module({
  imports: [AuditModule, DutySegregationModule, SlaModule],
  controllers: [
    BackupDeletionsController,
    BlockedRecordsController,
    OfficeRecordsController,
  ],
  providers: [
    BlockedRecordRepository,
    BlockedRecordsService,
    ErasureLedgerService,
    ErasureRepository,
    ErasureService,
    OfficeRecordsRepository,
    OfficeRecordsService,
    RecordDeletionRepository,
    RecordDeletionService,
    UserRepository,
  ],
  exports: [
    BlockedRecordRepository,
    ErasureLedgerService,
    ErasureRepository,
    ErasureService,
    RecordDeletionRepository,
    RecordDeletionService,
  ],
})
export class RecordLifeModule {}
