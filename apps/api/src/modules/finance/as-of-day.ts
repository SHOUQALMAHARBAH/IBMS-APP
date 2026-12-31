import { parseHistoricalInstant } from '../../common/historical-instant.util';
import { jordanDayOf } from '../../repositories/money-paper';

/**
 * The day a figure is read as at, as midnight UTC of that day: the one asked for, else today.
 * 🔴 Today is the OFFICE's day. Read in universal time, money received or sent between midnight and three
 * in the morning in Jordan was missing from every one of these figures until three o'clock.
 */
export function asOfDay(asked: string | undefined, now = new Date()): Date {
  const today = jordanDayOf(now);
  if (!asked || new Date(asked).getTime() === today.getTime()) return today;
  const at = parseHistoricalInstant(asked, 'asOf');
  return new Date(
    Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()),
  );
}
