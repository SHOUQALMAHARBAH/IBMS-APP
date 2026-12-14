import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { WorkingWeekService } from './working-week.service';
import { DeclareWorkingWeekDto } from './dto/working-week.dto';

/**
 * THE OFFICE'S OWN WORKING WEEK — OWNER DECISION 200 RULING 1, message 73 row 9.
 *
 * ## 🔴 THE READ IS `sla.policy.read` AND THE WRITE IS A NEW CODE, WHICH IS MEASURED
 *
 * `permissions.ts` already settled this exact question for the holiday calendar, in its own words:
 * *«The holiday READ stays on `sla.policy.read`: viewing the calendar is part of understanding how
 * a deadline is counted, and a code nothing needs is worse than a shared one.»* The office's week
 * is the same fact at one remove — anybody reading a deadline needs to know which days it skipped —
 * so it takes the same read code rather than a seventh one nobody asked for.
 *
 * ⛔ AND THE WRITE IS NOT `sla.holiday.create`. That code says «Add a public holiday», and using it
 * to gate «declare which days this office rests» would be a lie about what the code gates — which
 * is the reason that same file gives for splitting an umbrella rather than stretching one of its
 * successors.
 *
 * ## ⛔ AND THE NEW CODE IS GRANTED TO NO ROLE, WHICH IS NOT AN OVERSIGHT
 *
 * Owner decision 131: *«إحنا بنطلّع كل صلاحيات النظام بالمصفوفة وما بنعطي ولا وحدة لحدا؛ الصلاحية
 * الجديدة بتنزل معلَّمة بالأخضر إنها جديدة ويوصل إشعار للأدمن، وهو بيقرر لمين يعطيها وعلى أي دور.»*
 * So it ships with `roles: []` and an `introducedAt`, the office administrator is told it exists,
 * and WHO may declare the office's week is the office's decision rather than ours — the
 * `consent-text.publish` precedent, by name.
 */
@ApiTags('calendar')
@Controller('calendar/working-week')
export class WorkingWeekController {
  constructor(private readonly weeks: WorkingWeekService) {}

  /*
   * 🔴 ANY-OF, AND THE SECOND CODE IS WHY. A role granted ONLY `calendar.working-week.declare`
   * could change the office's week and could not READ it — decision 170's defect, and exactly what
   * `consent-text.controller.ts` records paying for one code earlier («the reader who can PUBLISH
   * the office's consent text was being refused the read of it»).
   */
  @RequirePermissions('sla.policy.read', 'calendar.working-week.declare')
  @Get()
  read() {
    return this.weeks.readChain();
  }

  @RequirePermissions('calendar.working-week.declare')
  @Post()
  declare(
    @Body() dto: DeclareWorkingWeekDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.weeks.declare(dto, user);
  }
}
