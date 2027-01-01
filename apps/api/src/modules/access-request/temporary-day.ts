import { isoDay } from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

/** The last whole day before the instant a temporary permission stops. */
export const lastDayOf = (endsAt: Date): string =>
  isoDay(todayInJordan(new Date(endsAt.getTime() - 1)));
