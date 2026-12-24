import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PerOrganizationRunner } from '../../common/org-context/per-organization.runner';
import { PlacementFollowUpService } from './placement-follow-up.service';

/**
 * 🔴 OWNER DECISION 218 RULING 7 — once a day, in every office: applications whose fourteenth
 * working day passed with no written refusal get their notice. ⛔ The sweep issues nothing.
 */
@Injectable()
export class DeemedAcceptanceScheduler {
  private readonly logger = new Logger(DeemedAcceptanceScheduler.name);

  constructor(
    private readonly followUp: PlacementFollowUpService,
    private readonly perOrganization: PerOrganizationRunner,
  ) {}

  @Cron('20 6 * * *', { name: 'insurance-application-deemed-acceptance-sweep' })
  async runSweep(): Promise<void> {
    await this.perOrganization.forEach(
      'Deemed-acceptance sweep',
      this.logger,
      async (systemUserId) => {
        try {
          const result =
            await this.followUp.runDeemedAcceptanceSweep(systemUserId);
          if (result.notified > 0) {
            this.logger.log(
              `Deemed-acceptance sweep: ${result.candidates} application(s) read, ${result.notified} newly deemed accepted.`,
            );
          }
        } catch (err) {
          this.logger.error(
            `Deemed-acceptance sweep could not run: ${(err as Error).message}`,
          );
        }
      },
    );
  }
}
