import { WorkingCalendarService } from '../../calendar/working-calendar.service';
import { addBusinessDaysOn } from '../../calendar/working-calendar.config';
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AccessRecertificationService } from './access-recertification.service';
import { todayInJordan } from '../../regulatory-returns/regulatory-shared';
import { PerOrganizationRunner } from '../../../common/org-context/per-organization.runner';

const CYCLE_SLA_BUSINESS_DAYS = 15; // Part A.8 — "quarterly access review (15 business days)"

/** Part 10.1 — fires the quarterly access-recertification cycle
 * automatically. See access-recertification.controller.ts for the
 * manual-trigger endpoint used for ops/testing between real firings. */
@Injectable()
export class AccessRecertificationScheduler {
  private readonly logger = new Logger(AccessRecertificationScheduler.name);

  constructor(
    private readonly recertification: AccessRecertificationService,
    private readonly perOrganization: PerOrganizationRunner,
    private readonly calendars: WorkingCalendarService,
  ) {}

  // 00:00 on day-of-month 1 in January, April, July, October.
  @Cron('0 0 1 1,4,7,10 *', { name: 'quarterly-access-recertification' })
  async runQuarterlyCycle(): Promise<void> {
    await this.perOrganization.forEach(
      'Quarterly access-recertification cycle',
      this.logger,
      (systemUserId) => this.startCycleForOrganization(systemUserId),
    );
  }

  /**
   * One Organization's recertification cycle. Multi-tenancy Phase 2 (step 7):
   * each office recertifies its OWN people's access on its own cycle row — a
   * single platform-wide cycle would have put one office's reviewers in front
   * of another office's grants.
   */
  private async startCycleForOrganization(systemUserId: string): Promise<void> {
    const now = new Date();
    // The quarter of the office's own day, not of the universal one.
    const today = todayInJordan(now);
    const label = `Q${Math.floor(today.getUTCMonth() / 3) + 1}-${today.getUTCFullYear()}`;
    /*
     * 🔴 THE OFFICE'S OWN WEEK — owner decision 200, the same deadline as the controller's and
     * resolved the same way. ⛔ Two entry points to one cycle must not count on two calendars:
     * a quarter started by the scheduler and one started by hand would otherwise be due on
     * different days for the same office.
     */
    const dueAt = addBusinessDaysOn(
      now,
      CYCLE_SLA_BUSINESS_DAYS,
      await this.calendars.forOffice(now),
    );
    try {
      const cycle = await this.recertification.startCycle(
        label,
        dueAt,
        systemUserId,
      );
      this.logger.log(
        `Started scheduled access-recertification cycle ${cycle.id} (${label})`,
      );
    } catch (err) {
      // Never let a scheduled job crash the process — surface loudly and
      // let ops start the cycle manually via the admin endpoint instead.
      this.logger.error(
        `Scheduled access-recertification cycle failed to start: ${(err as Error).message}`,
      );
    }
  }
}
