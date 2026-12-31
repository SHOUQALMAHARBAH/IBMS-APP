import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PerOrganizationRunner } from '../../common/org-context/per-organization.runner';
import { CustomerStatementService } from './customer-statement.service';

/**
 * MODULE 17 item 4 — the office's own choice to send by itself, every month or every quarter.
 *
 * Every day at 07:30 UTC, half past ten in Jordan: a statement reaches nobody in the night, and an
 * office whose mailbox was connected late in the month still sends. One customer has one statement for
 * one period (`CustomerStatement_one_scheduled`), so a second run sends nothing twice.
 */
@Injectable()
export class CustomerStatementScheduler {
  private readonly logger = new Logger(CustomerStatementScheduler.name);

  constructor(
    private readonly statements: CustomerStatementService,
    private readonly perOrganization: PerOrganizationRunner,
  ) {}

  @Cron('30 7 * * *', { name: 'customer-statements' })
  async run(): Promise<void> {
    await this.perOrganization.forEach(
      'Scheduled statements of account',
      this.logger,
      async (systemUserId, organizationId) => {
        const { sent, failed } = await this.statements.runSchedule(
          systemUserId,
          organizationId,
        );
        if (sent + failed > 0) {
          this.logger.log(
            `Statements of account for organization ${organizationId}: ${sent} sent, ${failed} not sent.`,
          );
        }
      },
    );
  }
}
