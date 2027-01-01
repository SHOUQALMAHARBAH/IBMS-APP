/** PRIV-STD-02, 6.6: a register's line is confirmed once a year at least. Both days are calendar days. */
export function isDueForYearlyReview(
  lastReviewedOn: Date | null,
  today: Date,
): boolean {
  if (!lastReviewedOn) return true;
  const nextOn = new Date(lastReviewedOn);
  nextOn.setUTCFullYear(nextOn.getUTCFullYear() + 1);
  return nextOn <= today;
}
