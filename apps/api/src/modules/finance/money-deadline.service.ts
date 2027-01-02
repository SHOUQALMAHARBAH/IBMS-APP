import { lastDayWithoutOfficeHolidays } from '../calendar/deadline-extension.service';
import { Injectable } from '@nestjs/common';
import { InsurerAgreementRepository } from '../../repositories/insurer-agreement.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import {
  addBusinessDaysOn,
  type WorkingCalendar,
} from '../calendar/working-calendar.config';
import { WorkingCalendarService } from '../calendar/working-calendar.service';
import {
  addDays,
  daysBetween,
} from '../regulatory-returns/regulatory-returns.config';
import { isoDay } from './money-day';

/** Art. 15/ي — the two clocks of money that passes through the office, each a row of the register. */
export const REMITTANCE_TO_INSURER = 'REMITTANCE_TO_INSURER';
export const CLAIM_MONEY_TO_CUSTOMER = 'CLAIM_MONEY_TO_CUSTOMER';

export interface AgreedPeriod {
  remittanceDays: number | null;
  remittanceBasis: string | null;
}

export interface RemittanceDeadline {
  /** The law's last day, or null where the office's register holds no figure for that day. */
  lawDueOn: string | null;
  lawWorkingDays: number | null;
  /** The insurer's agreement, where it names a period. */
  agreementDueOn: string | null;
  agreementDays: number | null;
  /** The earlier of the two: it is the one that alerts. */
  dueOn: string | null;
  /** Owner decision 200/5 — a holiday the office declared moved that day. */
  extendedByOfficeHoliday: boolean;
  /** Days left to it, from the day asked about; negative once it passed. */
  daysLeft: number | null;
  /** Its day is near, today, or past: what the bell counts and the screen can show alone. */
  pressing: boolean;
}

/** How many days before the last day an instalment starts to press. The days themselves are the law's. */
export const REMITTANCE_ALERT_DAYS_BEFORE = 2;

export const NO_DEADLINE: RemittanceDeadline = {
  lawDueOn: null,
  lawWorkingDays: null,
  agreementDueOn: null,
  agreementDays: null,
  dueOn: null,
  extendedByOfficeHoliday: false,
  daysLeft: null,
  pressing: false,
};

/** The agreement's last day: so many days from collecting, or from the end of that month. */
export function agreedLastDay(
  collectedOn: Date,
  agreed: AgreedPeriod | null,
): Date | null {
  if (!agreed || agreed.remittanceDays === null) return null;
  const from =
    agreed.remittanceBasis === 'FROM_MONTH_END'
      ? new Date(
          Date.UTC(
            collectedOn.getUTCFullYear(),
            collectedOn.getUTCMonth() + 1,
            0,
          ),
        )
      : collectedOn;
  return addDays(from, agreed.remittanceDays);
}

export function deadlineOf(input: {
  lawLastDay: Date | null;
  /** The same last day, had the office declared no holiday of its own. */
  lawLastDayWithoutHolidays: Date | null;
  lawWorkingDays: number | null;
  agreementLastDay: Date | null;
  agreementDays: number | null;
  asOf: Date;
}): RemittanceDeadline {
  const earliest = (...days: (Date | null)[]): Date | null => {
    const known = days.filter((d): d is Date => d !== null);
    return known.length
      ? new Date(Math.min(...known.map((d) => d.getTime())))
      : null;
  };
  const due = earliest(input.lawLastDay, input.agreementLastDay);
  const without = earliest(
    input.lawLastDayWithoutHolidays,
    input.agreementLastDay,
  );
  const daysLeft = due && daysBetween(input.asOf, due);
  return {
    lawDueOn: input.lawLastDay && isoDay(input.lawLastDay),
    lawWorkingDays: input.lawWorkingDays,
    agreementDueOn: input.agreementLastDay && isoDay(input.agreementLastDay),
    agreementDays: input.agreementDays,
    dueOn: due && isoDay(due),
    extendedByOfficeHoliday:
      due !== null && without !== null && due.getTime() > without.getTime(),
    daysLeft,
    pressing: daysLeft !== null && daysLeft <= REMITTANCE_ALERT_DAYS_BEFORE,
  };
}

/**
 * MODULE 8 items 7 and 12 — how long money may stand in the trust account (art. 15/ي).
 *
 * ⛔ No figure is typed here: the working days are the legal-values register's, read as at the day the
 * money came, and counted on the office's own working calendar. With no row in force there is no date,
 * and the screen says the figure is not entered.
 */
@Injectable()
export class MoneyDeadlineService {
  constructor(
    private readonly legalValues: LegalValueRepository,
    private readonly calendars: WorkingCalendarService,
    private readonly agreements: InsurerAgreementRepository,
  ) {}

  /** Working days in force on a day, or null. */
  async workingDaysOn(code: string, day: Date): Promise<number | null> {
    const row = await this.legalValues.findInForce(code, day);
    return row?.numericValue?.toNumber() ?? null;
  }

  /** The last day of a legal period that began on `day`, on the office's calendar. */
  async lawLastDay(code: string, day: Date): Promise<Date | null> {
    const days = await this.workingDaysOn(code, day);
    if (days === null) return null;
    return addBusinessDaysOn(day, days, await this.calendars.forOffice(day));
  }

  /** Whether a holiday the office declared moved the last day of a period that began on `from`. */
  async wasExtended(code: string, from: Date, lastDay: Date): Promise<boolean> {
    const days = await this.workingDaysOn(code, from);
    if (days === null) return false;
    const calendar = await this.calendars.forOffice(from);
    return (
      lastDay.getTime() >
      lastDayWithoutOfficeHolidays(from, days, calendar).getTime()
    );
  }

  /** One deadline per collected instalment. A day and an insurer are each asked about once. */
  async remittanceDeadlines(
    rows: readonly {
      id: string;
      collectedOn: Date;
      insurerId: string | null;
    }[],
    asOf: Date,
  ): Promise<Map<string, RemittanceDeadline>> {
    const days = new Map(
      rows.map((r) => [r.collectedOn.getTime(), r.collectedOn]),
    );
    const law = new Map<
      number,
      { workingDays: number; calendar: WorkingCalendar } | null
    >();
    for (const [key, day] of days) {
      const workingDays = await this.workingDaysOn(REMITTANCE_TO_INSURER, day);
      law.set(
        key,
        workingDays === null
          ? null
          : { workingDays, calendar: await this.calendars.forOffice(day) },
      );
    }
    const agreed = new Map<string, AgreedPeriod | null>();
    for (const insurerId of new Set(rows.map((r) => r.insurerId))) {
      if (insurerId) {
        agreed.set(insurerId, await this.agreements.findInForce(insurerId));
      }
    }
    return new Map(
      rows.map((r) => {
        const rule = law.get(r.collectedOn.getTime()) ?? null;
        const agreement = r.insurerId
          ? (agreed.get(r.insurerId) ?? null)
          : null;
        return [
          r.id,
          deadlineOf({
            lawLastDay:
              rule &&
              addBusinessDaysOn(r.collectedOn, rule.workingDays, rule.calendar),
            lawLastDayWithoutHolidays:
              rule &&
              lastDayWithoutOfficeHolidays(
                r.collectedOn,
                rule.workingDays,
                rule.calendar,
              ),
            lawWorkingDays: rule?.workingDays ?? null,
            agreementLastDay: agreedLastDay(r.collectedOn, agreement),
            agreementDays: agreement?.remittanceDays ?? null,
            asOf,
          }),
        ];
      }),
    );
  }
}
