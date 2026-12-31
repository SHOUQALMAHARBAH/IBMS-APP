import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PerOrganizationRunner } from '../../common/org-context/per-organization.runner';
import { BlockedRecordRepository } from '../../repositories/blocked-record.repository';
import { ErasureLedgerService } from '../record-life/erasure-ledger.service';
import { RecordDeletionService } from '../record-life/record-deletion.service';
import { DisposalBatchService } from './disposal-batch.service';

/**
 * MODULE 11 — every night, office by office: whose relationship ended is blocked; what was approved
 * and has waited its days is erased; what was told about is deleted; and the list of erased ids goes
 * to its place outside the database. Each step on its own, so one that fails does not stop the others.
 */
@Injectable()
export class RecordLifeScheduler {
  private readonly logger = new Logger(RecordLifeScheduler.name);

  constructor(
    private readonly perOrganization: PerOrganizationRunner,
    private readonly blocked: BlockedRecordRepository,
    private readonly disposals: DisposalBatchService,
    private readonly deletions: RecordDeletionService,
    private readonly ledger: ErasureLedgerService,
  ) {}

  @Cron('40 1 * * *', { name: 'record-life-sweep' })
  async runSweep(): Promise<void> {
    await this.perOrganization.forEach(
      'Record-life sweep',
      this.logger,
      async (systemUserId, organizationId) => {
        const steps: [string, () => Promise<unknown>][] = [
          ['blocking', () => this.blocked.refresh(organizationId)],
          ['approved erasures', () => this.disposals.runDue(systemUserId)],
          ['notices and deletions', () => this.deletions.sweep(systemUserId)],
          ['list of erased records', () => this.ledger.writeMissing()],
        ];
        for (const [name, step] of steps) {
          try {
            await step();
          } catch (err) {
            this.logger.error(
              `Record-life sweep, ${name}, organization ${organizationId}: ${(err as Error).message}`,
            );
          }
        }
      },
    );
    // MODULE 17 — what the platform runs for the insurance companies: their unsaved papers and the
    // list of what was erased, and nothing else of the offices' records.
    await this.perOrganization.forEachCompany(
      'Unsaved papers of insurance companies',
      this.logger,
      async (systemUserId) => {
        await this.deletions.sweepUnsavedPapers(systemUserId);
        await this.ledger.writeMissing();
      },
    );
  }
}
