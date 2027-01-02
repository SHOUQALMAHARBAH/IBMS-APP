import type { PrivacyReportRepository } from '../../repositories/privacy-report.repository';
import type { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { officePeriodEnd } from '../sla/office-period';

export const REPORT_PERIOD = 'privacy_status_report';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The report that is next: it begins the day after the last one ended, or with the office's own first day,
 * and its day comes one period of the office's durations later.
 */
export async function privacyReportDue(
  reports: Pick<PrivacyReportRepository, 'lastEnd' | 'officeSince'>,
  policies: SlaPolicyRepository,
  organizationId: string,
): Promise<{ startsOn: Date; dueOn: Date | null }> {
  const last = await reports.lastEnd();
  const from =
    last?.periodEnd ??
    todayInJordan((await reports.officeSince(organizationId)) ?? new Date());
  return {
    startsOn: last ? new Date(from.getTime() + DAY_MS) : from,
    dueOn: await officePeriodEnd(policies, REPORT_PERIOD, from),
  };
}
