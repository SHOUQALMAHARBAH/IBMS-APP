import { Injectable } from '@nestjs/common';
import {
  addBusinessDays,
  type BusinessDayOptions,
} from '../../common/business-days.util';
import {
  PrivacyReportRepository,
  type Span,
} from '../../repositories/privacy-report.repository';
import { businessDayOptionsFor } from '../calendar/working-calendar.config';
import { WorkingCalendarService } from '../calendar/working-calendar.service';
import {
  breachClocks,
  readBreachHours,
} from '../compliance-risk/breach-clocks.config';
import { LegalValueService } from '../compliance-risk/legal-value.service';
import { RetentionNoticeService } from '../pdpl/retention-notice.service';
import {
  jordanDayBounds,
  todayInJordan,
} from '../regulatory-returns/regulatory-shared';
import { isSecureDataSharingChannel } from '../security/secure-channel.util';
import {
  INDICATOR_KEYS,
  reportFigure,
  type IndicatorKey,
  type Measured,
  type ReportFigure,
} from './privacy-indicators.config';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const share = <T>(
  rows: readonly T[],
  holds: (row: T) => boolean,
): Measured => ({
  count: rows.filter(holds).length,
  total: rows.length,
});
const average = (values: readonly number[]): Measured => ({
  average: values.length
    ? values.reduce((sum, n) => sum + n, 0) / values.length
    : null,
  of: values.length,
});
/** Whole working days from one day to another: the same day is none. */
function workingDaysBetween(
  from: Date,
  to: Date,
  calendar: BusinessDayOptions,
): number {
  const last = todayInJordan(to).getTime();
  let days = 0;
  let at = addBusinessDays(todayInJordan(from), 1, calendar);
  while (at.getTime() <= last) {
    days += 1;
    at = addBusinessDays(at, 1, calendar);
  }
  return days;
}

/** Every indicator of the standards and procedures, counted from the records of one period. */
@Injectable()
export class PrivacyIndicatorService {
  constructor(
    private readonly records: PrivacyReportRepository,
    private readonly retention: RetentionNoticeService,
    private readonly calendars: WorkingCalendarService,
    private readonly legalValues: LegalValueService,
  ) {}

  async figures(periodStart: Date, periodEnd: Date): Promise<ReportFigure[]> {
    const measured = await this.measure({
      from: jordanDayBounds(periodStart).from,
      before: jordanDayBounds(periodEnd).to,
    });
    return INDICATOR_KEYS.map((key) => reportFigure(key, measured[key]));
  }

  private async onTime(workflow: string, span: Span): Promise<Measured> {
    const now = Date.now();
    const rows = (await this.records.deadlines(workflow, span)).filter(
      (row) => row.resolvedAt || row.dueAt.getTime() <= now,
    );
    return share(
      rows,
      (row) => row.resolvedAt !== null && row.resolvedAt <= row.dueAt,
    );
  }

  private async vendorReviews(span: Span): Promise<Measured> {
    const now = Date.now();
    const [rows, active] = await Promise.all([
      this.records.deadlines('vendor_annual_review', span),
      this.records.activeVendorIds(),
    ]);
    const ids = new Set(active.map((v) => v.id));
    return share(
      rows.filter(
        (row) =>
          ids.has(row.entityId) &&
          (row.resolvedAt !== null || row.dueAt.getTime() <= now),
      ),
      (row) => row.resolvedAt !== null && row.resolvedAt <= row.dueAt,
    );
  }

  private async subjectRequests(span: Span): Promise<Measured> {
    const now = Date.now();
    const rows = (await this.records.subjectRequests(span)).filter(
      (r) => r.closedAt || r.slaDueAt.getTime() <= now,
    );
    return share(rows, (r) => {
      const answered = r.answeredOn ?? r.closedAt;
      return answered !== null && answered <= r.slaDueAt;
    });
  }

  private async materialNotified(span: Span): Promise<Measured> {
    const [incidents, hoursAt] = await Promise.all([
      this.records.materialIncidents(span),
      readBreachHours(this.legalValues),
    ]);
    const clocks = incidents
      .map((incident) => breachClocks(incident, new Date(), hoursAt))
      .filter((view) => view.state === 'RUNNING')
      .map((view) =>
        [view.people, view.unit]
          .map((clock) => clock.standing)
          .filter((standing) => standing !== 'NOT_COUNTED'),
      )
      .filter((all) => all.length > 0 && !all.includes('OPEN'));
    return share(clocks, (all) => all.every((s) => s === 'GIVEN_IN_TIME'));
  }

  private async measure(
    span: Span,
  ): Promise<Record<IndicatorKey, Measured | null>> {
    const calendar = businessDayOptionsFor(await this.calendars.forOffice());
    const r = this.records;
    const [
      formsWithNotice,
      excessData,
      faults,
      leavers,
      withdrawalsInTime,
      marketing,
      requests,
      referrals,
      shares,
      departmentsReviewed,
      notices,
      batches,
      batchesOverdue,
      contained,
      materialNotified,
      rootCauseWritten,
      vendors,
      vendorsReviewed,
      noticesReviewed,
      assetsConfirmed,
      holdsReviewed,
      withoutBasis,
    ] = await Promise.all([
      r.formsCompleted(span),
      r.sampledForms(span),
      r.accessFaults(span),
      r.leavers(span),
      this.onTime('consent_withdrawal', span),
      r.marketingUnchecked(span),
      this.subjectRequests(span),
      r.referrals(span),
      r.sharesApproved(span),
      r.departmentsReviewed(span),
      this.retention.list(),
      r.batchesExecuted(span),
      r.batchesOverdue(span),
      r.criticalContained(span),
      this.materialNotified(span),
      r.incidentsClosed(span),
      r.riskyVendors(new Date()),
      this.vendorReviews(span),
      r.noticesReviewed(span),
      r.assetsConfirmed(),
      this.onTime('legal_hold_necessity_review', span),
      r.transfersWithoutBasis(span),
    ]);
    const today = todayInJordan().getTime();
    const sameDay = (a: Date, b: Date) =>
      todayInJordan(a).getTime() === todayInJordan(b).getTime();
    const certified = batches.filter((b) => b.certificateOfDestruction).length;
    const inThirtyDays = batches.filter(
      (b) => b.slaDueAt && b.executedAt && b.executedAt <= b.slaDueAt,
    ).length;
    return {
      formsWithNotice,
      excessData,
      encryptedStores: null,
      unusedRevoked: faults,
      leaversSameDay: share(
        // Whoever left today still has the day.
        leavers.filter(
          (l) =>
            l.systemAccessRevokedAt ??
            todayInJordan(l.triggeredAt).getTime() < today,
        ),
        (l) =>
          l.systemAccessRevokedAt !== null &&
          sameDay(l.triggeredAt, l.systemAccessRevokedAt),
      ),
      excessPermissions: { count: faults.total },
      consentsRecorded: null,
      withdrawalsInTime,
      marketingUnchecked: { count: marketing },
      requestsInTime: requests,
      referralTime: average(
        referrals.map((d) =>
          workingDaysBetween(d.receivedAt, d.referredToDpoAt as Date, calendar),
        ),
      ),
      secureShares: share(shares, (s) => isSecureDataSharingChannel(s.channel)),
      topGradeByPlainMail: {
        count: shares.filter(
          (s) =>
            s.classification === 'HIGHLY_CONFIDENTIAL' &&
            s.channel === 'UNENCRYPTED_EMAIL',
        ).length,
      },
      departmentsReviewed,
      pastTheirPeriod: {
        count: notices.reduce((sum, n) => sum + n.elapsedCount, 0),
      },
      batchesCertified: { count: certified, total: batches.length },
      daysToDestroy: average(
        batches.flatMap((b) =>
          b.dpoApprovedAt && b.executedAt
            ? [(b.executedAt.getTime() - b.dpoApprovedAt.getTime()) / DAY_MS]
            : [],
        ),
      ),
      hoursToContain: average(
        contained.map(
          (i) =>
            ((i.containedAt as Date).getTime() -
              (i.discoveredAt ?? i.reportedAt).getTime()) /
            HOUR_MS,
        ),
      ),
      materialNotified,
      rootCauseWritten,
      vendorsWithoutAgreement: {
        count: vendors.total - vendors.signed,
        total: vendors.total,
      },
      vendorsReviewed,
      subjectRequestsInTime: requests,
      noticesReviewed,
      activitiesUnscreened: null,
      assetsConfirmed,
      topGradeUnencrypted: null,
      removableMedia: {
        count: shares.filter((s) => s.channel === 'IN_PERSON_ENCRYPTED_MEDIA')
          .length,
      },
      batchesInThirtyDays: {
        count: inThirtyDays,
        total: batches.length + batchesOverdue,
      },
      batchesUncertified: { count: batches.length - certified },
      holdsReviewed,
      vendorsWithAgreement: { count: vendors.signed, total: vendors.total },
      activeVendorsReviewed: vendorsReviewed,
      transfersWithoutBasis: { count: withoutBasis },
    };
  }
}
