import type { CommissionSettlementCycle } from '@ibms/db';
import {
  addBusinessDaysOn,
  type WorkingCalendar,
} from '../calendar/working-calendar.config';
import { addDays } from '../regulatory-returns/regulatory-returns.config';

/** Art. 19/أ/٢ — so many working days from the end of the month, a row of the register the provider enters. */
export const COMMISSION_FROM_INSURER = 'COMMISSION_FROM_INSURER';
/** Art. 8/أ/١ of Instructions 4/2011 — the free-look clause of life annuities, counted from concluding. */
export const FREE_LOOK_LIFE_ANNUITY = 'FREE_LOOK_LIFE_ANNUITY';
/** The one line whose contract carries the free-look clause. */
export const LIFE_ANNUITY_LINE_CODE = 'LIFE_PENSION_ANNUITY';

/** The last day of a day's month. */
export function monthEnd(day: Date): Date {
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0));
}

export interface CommissionDue {
  /** The day the month is counted from: the payment, or the end of the free look where that is later. */
  countedFrom: Date;
  /** The last day of the free look, for a life annuity whose figure is entered. */
  freeLookEndsOn: Date | null;
  /** The free look of a life annuity has no figure in force, so no date can be given. */
  freeLookNotEntered: boolean;
  lawDueOn: Date | null;
  agreementDueOn: Date | null;
  /** The earlier of the two. NULL while the register holds no figure and the agreement names no period. */
  dueOn: Date | null;
}

export function commissionDue(input: {
  occurredOn: Date;
  /** For a life annuity: the day the contract was concluded and the days of the register. */
  freeLook: { concludedOn: Date; days: number | null } | null;
  lawWorkingDays: number | null;
  /** The days an agreement names, from the same end of month. */
  agreedDays: number | null;
  /** The insurer's own calendar, for a day of that month. */
  calendar: WorkingCalendar;
}): CommissionDue {
  const freeLookEndsOn =
    input.freeLook && input.freeLook.days !== null
      ? addDays(input.freeLook.concludedOn, input.freeLook.days)
      : null;
  const freeLookNotEntered =
    input.freeLook !== null && input.freeLook.days === null;
  const countedFrom =
    freeLookEndsOn && freeLookEndsOn.getTime() > input.occurredOn.getTime()
      ? freeLookEndsOn
      : input.occurredOn;
  const from = monthEnd(countedFrom);
  const lawDueOn =
    freeLookNotEntered || input.lawWorkingDays === null
      ? null
      : addBusinessDaysOn(from, input.lawWorkingDays, input.calendar);
  const agreementDueOn =
    freeLookNotEntered || input.agreedDays === null
      ? null
      : addDays(from, input.agreedDays);
  const days = [lawDueOn, agreementDueOn].filter((d): d is Date => d !== null);
  return {
    countedFrom,
    freeLookEndsOn,
    freeLookNotEntered,
    lawDueOn,
    agreementDueOn,
    dueOn: days.length
      ? new Date(Math.min(...days.map((d) => d.getTime())))
      : null,
  };
}

const MONTHS: Record<CommissionSettlementCycle, number> = {
  MONTHLY: 1,
  QUARTERLY: 3,
  SEMI_ANNUAL: 6,
  ANNUAL: 12,
};

/** The period of the calendar year a day lies in, by the agreed cycle. */
export function periodOf(
  day: Date,
  cycle: CommissionSettlementCycle,
): { from: Date; to: Date } {
  const months = MONTHS[cycle];
  const first = Math.floor(day.getUTCMonth() / months) * months;
  return {
    from: new Date(Date.UTC(day.getUTCFullYear(), first, 1)),
    to: new Date(Date.UTC(day.getUTCFullYear(), first + months, 0)),
  };
}
