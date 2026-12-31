import { UnprocessableEntityException } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { parseHistoricalInstant } from '../../common/historical-instant.util';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

/** `YYYY-MM-DD`, for a DTO. */
export const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The day money really moved: a real day of the calendar, on the office's own day, that has come. */
export function moneyDay(day: string): Date {
  const parsed = calendarDay(day);
  if (parsed.getTime() > todayInJordan().getTime()) {
    throw new UnprocessableEntityException(
      refusal(
        'MONEY_DAY_STILL_TO_COME',
        `${day} is a day still to come — money is recorded once it has moved.`,
      ),
    );
  }
  return parsed;
}

/**
 * The day a report is read as at, as midnight UTC of that day: the one asked for, or the office's own
 * today. ⚠️ Never the UTC day: from midnight to three in the morning in Jordan it is still yesterday,
 * and a transfer sent «today» was reported as owed to the insurer still.
 */
export function reportDay(asOf?: string): Date {
  const today = todayInJordan();
  if (asOf === undefined || asOf === '' || asOf === isoDay(today)) return today;
  const at = parseHistoricalInstant(asOf, 'asOf');
  return new Date(
    Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()),
  );
}

export function calendarDay(day: string): Date {
  const parsed = dayFromIso(day);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== day
  ) {
    throw new UnprocessableEntityException(
      refusal('DATE_IS_NOT_A_DAY', `${day} is not a valid date`),
    );
  }
  return parsed;
}

export const isoDay = (value: Date): string => value.toISOString().slice(0, 10);
