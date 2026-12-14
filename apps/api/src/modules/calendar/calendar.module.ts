import { Global, Module } from '@nestjs/common';

import { WorkingCalendarService } from './working-calendar.service';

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
  providers: [WorkingCalendarService],
  exports: [WorkingCalendarService],
})
export class CalendarModule {}
