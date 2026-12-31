/**
 * The year it is in the office. A test's own clock is universal time, so for the first three hours of
 * January it still answers last year, while the screens and the numbers already say the new one.
 */
export const officeYear = (): number =>
  Number(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Amman',
      year: 'numeric',
    }).format(new Date()),
  );
