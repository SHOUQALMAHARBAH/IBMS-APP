import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PerOrganizationRunner } from '../../common/org-context/per-organization.runner';
import { PrivacySampleService } from './privacy-sample.service';

/** Every night: the samples whose period has passed are drawn. */
@Injectable()
export class PrivacyProgramScheduler {
  private readonly logger = new Logger(PrivacyProgramScheduler.name);

  constructor(
    private readonly samples: PrivacySampleService,
    private readonly perOrganization: PerOrganizationRunner,
  ) {}

  @Cron('20 1 * * *', { name: 'privacy-samples' })
  async runSweep(): Promise<void> {
    await this.perOrganization.forEach(
      'Privacy samples',
      this.logger,
      async (systemUserId, organizationId) => {
        const drawn = await this.samples.drawDue(systemUserId);
        if (drawn > 0) {
          this.logger.log(`Organization ${organizationId}: ${drawn} drawn.`);
        }
      },
    );
  }
}
