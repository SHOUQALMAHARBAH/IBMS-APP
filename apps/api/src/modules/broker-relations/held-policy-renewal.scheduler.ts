import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PerOrganizationRunner } from '../../common/org-context/per-organization.runner';
import { BrokerRelationsService } from './broker-relations.service';

/**
 * MODULE 13 item 2 — every night, per office: a policy a customer holds through another broker
 * that ends within the lead time raises ONE renewal opportunity for that customer.
 */
@Injectable()
export class HeldPolicyRenewalScheduler {
  private readonly logger = new Logger(HeldPolicyRenewalScheduler.name);

  constructor(
    private readonly relations: BrokerRelationsService,
    private readonly perOrganization: PerOrganizationRunner,
  ) {}

  @Cron('20 5 * * *', { name: 'held-policy-renewal-sweep' })
  async runSweep(): Promise<void> {
    await this.perOrganization.forEach(
      'Held-policy renewal sweep',
      this.logger,
      async (systemUserId) => {
        try {
          await this.relations.raiseDueRenewals(systemUserId);
        } catch (err) {
          this.logger.error(
            `Held-policy renewal sweep failed: ${(err as Error).message}`,
          );
        }
      },
    );
  }
}
