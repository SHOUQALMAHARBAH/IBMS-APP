import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { OfficeHolidayService } from './office-holiday.service';
import {
  DeclareOfficeHolidayDto,
  EndOfficeHolidayDto,
} from './dto/office-holiday.dto';

/**
 * THE TWO HOLIDAY CALENDARS — OWNER DECISION 200 RULINGS 3 AND 4, message 73 row 11.
 *
 * ## ⚠️ THE CODES ARE THE ONES THE CALENDAR ALREADY HAD
 *
 * `sla.policy.read` to see both calendars and `sla.holiday.create` to declare one of this office's
 * own — which is the code `permissions.ts` wrote for exactly this act («Add a public holiday to
 * the business-day calendar every SLA deadline is counted against») and which three roles already
 * hold. ⛔ No new code: inventing one would put a control that three roles can already press
 * behind a grant nobody has made, which is decision 131's mechanism used as an obstacle rather
 * than as a decision.
 *
 * ⛔ AND THERE IS NO ROUTE THAT WRITES AN OFFICIAL HOLIDAY. Ruling 3 puts the fixed national dates
 * with the provider — `packages/db/prisma/seed.ts` enters them once for everybody — and an office
 * route that could write one would write it for that office alone, which is the duplication the
 * migration removed arriving by another door.
 */
@ApiTags('calendar')
@Controller('calendar/holidays')
export class OfficeHolidayController {
  constructor(private readonly holidays: OfficeHolidayService) {}

  @RequirePermissions('sla.policy.read', 'sla.holiday.create')
  @Get()
  forYear(@Query('year', new ParseIntPipe({ optional: true })) year?: number) {
    return this.holidays.forYear(year ?? todayInJordan().getUTCFullYear());
  }

  /**
   * THE INSPECTION BOOK — owner decision 200 ruling 5.
   *
   * ⚠️ `sla.policy.read` ALONE, which is wider than the write code on purpose: the people who ask
   * «why is this date the 20th» are the ones who read deadlines, and an auditor who can read a
   * deadline must be able to read what moved it. ⛔ Gating the explanation behind the code that
   * DECLARES a holiday would mean only the person who caused an extension could see it.
   */
  @RequirePermissions('sla.policy.read')
  @Get('extended-deadlines')
  inspectionBook() {
    return this.holidays.inspectionBook();
  }

  @RequirePermissions('sla.holiday.create')
  @Post()
  declare(
    @Body() dto: DeclareOfficeHolidayDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.holidays.declare(dto, user);
  }

  /**
   * ⛔ `POST …/end` AND NOT `DELETE`. The verb is the decision: decision 200 ruling 5 makes every
   * office holiday a thing that may already have moved a deadline, so there is no delete to offer
   * — and a `DELETE` route that soft-deleted would be a lie about what the request does.
   */
  @RequirePermissions('sla.holiday.create')
  @Post(':id/end')
  end(
    @Param('id') id: string,
    @Body() dto: EndOfficeHolidayDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.holidays.end(id, dto, user);
  }
}
