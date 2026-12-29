import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DailyReportService } from './daily-report.service';
import { DailyReportQueryDto } from './dto/regulatory-returns.dto';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';

/**
 * MODULE 12 item 14 — `/daily-activity-report`: what each employee did on one finished day,
 * grouped by record, for whoever holds `audit.daily-report.read`. Its own code: the audit log's
 * code shows values this report never carries.
 */
@ApiTags('daily-activity-report')
@ReachesBlockedRecords('it reports what was done, whoever it was done for')
@Controller('daily-activity-report')
export class DailyReportController {
  constructor(private readonly reports: DailyReportService) {}

  @RequirePermissions('audit.daily-report.read')
  @Get()
  report(
    @Query() query: DailyReportQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reports.report(query.date, user.id);
  }
}
