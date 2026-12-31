/**
 * The day and the year it is in the office. A test's own clock is universal time, so for the first three
 * hours of every night it still answers yesterday, while the screens and the api already say today.
 */
const DAY_MS = 86_400_000;

/** A day counted from today in Jordan. */
export function officeDay(offset = 0): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Amman' }).format(
    new Date(Date.now() + offset * DAY_MS),
  );
}

export const officeYear = (): number => Number(officeDay().slice(0, 4));
