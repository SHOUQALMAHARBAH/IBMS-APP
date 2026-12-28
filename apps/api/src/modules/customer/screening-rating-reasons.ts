/**
 * The automatic rating's reason, as stored. These three are DATA a screen words in Arabic by
 * their kind (`risk-review.service.ts` `describeRatingRow`), never sentences shown raw.
 */
export const RATING_REASON_HIT =
  'Automatic: the sanctions screening found a match';
export const RATING_REASON_CLEAR =
  'Automatic: the sanctions screening found no match';
export const RATING_REASON_NOT_SCREENABLE =
  'Automatic: no sanctions list could be consulted, so nothing was cleared';
