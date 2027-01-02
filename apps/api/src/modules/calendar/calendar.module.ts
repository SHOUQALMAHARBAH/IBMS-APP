import { Global, Module } from '@nestjs/common';

import { WorkingCalendarService } from './working-calendar.service';
import { DeadlineExtensionService } from './deadline-extension.service';
import { WorkingWeekService } from './working-week.service';
import { WorkingWeekController } from './working-week.controller';
import { OfficeHolidayService } from './office-holiday.service';
import { OfficeHolidayController } from './office-holiday.controller';
import { AuditModule } from '../audit/audit.module';

/**
 * THE CALENDAR EVERY DEADLINE IN THE SYSTEM READS — owner decision 200, module 2.
 *
 * ## 🔴 `@Global`, AND THAT IS A MEASUREMENT RATHER THAN A CONVENIENCE
 *
 * `docs/module-2-old-assumption.md` counts the call sites: thirteen, in eleven non-spec files,
 * across the claim, RFQ, customer-service, PDPL, RBAC and SLA modules. Six of those would each
 * have to import this module, and a seventh would be added the next time somebody wrote a
 * deadline — which is how a call site ends up computing on a hard-coded week instead, because
 * that path needs no import at all. ⟶ The thing to make easy is the right one.
 *
 * ⚠️ IT IS THE SAME CALL `sla.module.ts` MADE, one layer down, and for the same stated reason:
 * SLA timers are read from everywhere. ⛔ And it imports nothing, so it cannot close a module
 * cycle — which is the failure that module's own header records paying for.
 */
@Global()
@Module({
  /*
   * ⚠️ `AuditModule` IS THE ONE IMPORT, AND IT IS WHY THE «imports NOTHING» CLAIM ABOVE IS NOW
   * QUALIFIED RATHER THAN DELETED. Declaring a working week writes an audit row, and the audit
   * module imports nothing from here, so the cycle this header warns about still cannot close.
   */
  imports: [AuditModule],
  controllers: [WorkingWeekController, OfficeHolidayController],
  providers: [
    WorkingCalendarService,
    WorkingWeekService,
    OfficeHolidayService,
    DeadlineExtensionService,
  ],
  /*
   * ⛔ ONLY THE READER IS EXPORTED. `WorkingWeekService` writes, and a deadline-computing caller
   * has no business being able to declare a week — the `@Global` reach is for the calendar every
   * deadline reads, not for everything in this directory.
   */
  exports: [WorkingCalendarService, DeadlineExtensionService],
})
export class CalendarModule {}
