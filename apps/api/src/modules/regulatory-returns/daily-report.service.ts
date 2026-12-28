import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { refusal } from '../../common/domain-refusal-codes';
import { RegulatoryReturnsRepository } from '../../repositories/regulatory-returns.repository';
import {
  buildDailyReport,
  DAILY_REPORT_EXCLUDED_DOCUMENT_CATEGORIES,
} from './daily-report.config';
import { addDays, dayFromIso, isoDay } from './regulatory-returns.config';
import { jordanDayBounds, todayInJordan } from './regulatory-shared';

@Injectable()
export class DailyReportService {
  constructor(
    private readonly repo: RegulatoryReturnsRepository,
    private readonly audit: AuditService,
  ) {}

  /** One finished day. With no date: yesterday, in Jordan's calendar. */
  async report(dateAsked: string | undefined, actorUserId: string) {
    const today = todayInJordan();
    const chosen =
      dateAsked === undefined ? addDays(today, -1) : dayFromIso(dateAsked);
    if (chosen.getTime() >= today.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'DAILY_REPORT_DAY_NOT_OVER',
          'The report is for a day that has ended. Choose yesterday or an earlier day.',
        ),
      );
    }
    const { from, to } = jordanDayBounds(chosen);
    const rows = await this.repo.auditDay(from, to);

    const idsByType = new Map<string, string[]>();
    for (const row of rows) {
      const list = idsByType.get(row.entityType) ?? [];
      list.push(row.entityId);
      idsByType.set(row.entityType, list);
    }
    const [userNames, recordNames, excludedDocuments] = await Promise.all([
      this.repo.userNames(rows.map((row) => row.userId)),
      this.repo.recordNames(
        new Map([...idsByType].map(([type, ids]) => [type, [...new Set(ids)]])),
      ),
      this.repo.documentsOutsideTheReport(
        [...new Set(idsByType.get('Document') ?? [])],
        DAILY_REPORT_EXCLUDED_DOCUMENT_CATEGORIES,
      ),
    ]);
    const employees = buildDailyReport(
      rows,
      userNames,
      recordNames,
      excludedDocuments,
    );
    await this.audit.record({
      userId: actorUserId,
      action: 'READ',
      entityType: 'DailyActivityReport',
      entityId: actorUserId,
      afterValue: { date: isoDay(chosen), employees: employees.length },
    });
    return {
      date: isoDay(chosen),
      yesterday: isoDay(addDays(today, -1)),
      employees,
      totalActs: employees.reduce((sum, e) => sum + e.total, 0),
      /** The day held more rows than one report reads: it is the first 20,000, and says so. */
      truncated: rows.length >= 20_000,
    };
  }
}
