import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { SlaModule } from '../sla/sla.module';
import { BlockedRecordRepository } from '../../repositories/blocked-record.repository';
import { ErasureRepository } from '../../repositories/erasure.repository';
import { RecordDeletionRepository } from '../../repositories/record-deletion.repository';
import { BlockedRecordsController } from './blocked-records.controller';
import { BlockedRecordsService } from './blocked-records.service';
import { ErasureLedgerService } from './erasure-ledger.service';
import { ErasureService } from './erasure.service';
import { RecordDeletionService } from './record-deletion.service';

/**
 * MODULE 11 PART 1 — the life of a record: in use, blocked, erased.
 *
 * `BlockedRecordGuard` belongs here and is registered in `RbacModule`, because it must run after the
 * permissions guard: a person without the code is told that, and nothing about whose file it is.
 */
@Module({
  imports: [AuditModule, SlaModule],
  controllers: [BlockedRecordsController],
  providers: [
    BlockedRecordRepository,
    BlockedRecordsService,
    ErasureLedgerService,
    ErasureRepository,
    ErasureService,
    RecordDeletionRepository,
    RecordDeletionService,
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
