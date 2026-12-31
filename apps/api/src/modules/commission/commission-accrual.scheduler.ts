import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PerOrganizationRunner } from '../../common/org-context/per-organization.runner';
import { CommissionAccrualService } from './commission-accrual.service';

/**
 * Every night, each office's commission ledger is brought to what its payments and endorsements say. The acts
 * do it themselves; this is for one that was lost, and for the policies of before there was a ledger.
 */
@Injectable()
export class CommissionAccrualScheduler {
  private readonly logger = new Logger(CommissionAccrualScheduler.name);

  constructor(
    private readonly accrual: CommissionAccrualService,
    private readonly perOrganization: PerOrganizationRunner,
  ) {}

  @Cron('30 2 * * *', { name: 'commission-ledger' })
  async runSweep(): Promise<void> {
    await this.perOrganization.forEach(
      'Commission ledger',
      this.logger,
      async (systemUserId, organizationId) => {
        const { counted, lines } = await this.accrual.bringAll(systemUserId);
        if (lines > 0) {
          this.logger.log(
            `Organization ${organizationId}: ${lines} lines added over ${counted} policies.`,
          );
        }
      },
    );
  }
}
