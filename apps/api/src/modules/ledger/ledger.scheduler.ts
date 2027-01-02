import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PerOrganizationRunner } from '../../common/org-context/per-organization.runner';
import { LedgerPostingRepository } from '../../repositories/ledger-posting.repository';

/** Every night, after the commissions, each office's ledger is brought to its movements. Reading it does the same. */
@Injectable()
export class LedgerScheduler {
  private readonly logger = new Logger(LedgerScheduler.name);

  constructor(
    private readonly posting: LedgerPostingRepository,
    private readonly perOrganization: PerOrganizationRunner,
  ) {}

  @Cron('0 3 * * *', { name: 'ledger-posting' })
  async runSweep(): Promise<void> {
    await this.perOrganization.forEach(
      'Ledger posting',
      this.logger,
      async (_systemUserId, organizationId) => {
        const { posted } = await this.posting.catchUp();
        if (posted > 0) {
          this.logger.log(
            `Organization ${organizationId}: ${posted} entries posted.`,
          );
        }
      },
    );
  }
}
