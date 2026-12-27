import type { ScreeningAttemptOutcome } from './screening-provider.types';

/**
 * WHY A SCREENING PRODUCED NO USABLE ANSWER, AS A FACT AND NOT A SENTENCE.
 *
 * `/screening-health` printed `failureReason`, which the providers compose in English for the log
 * — «The local sanctions cache is empty … Run POST /watchlist-sync/run.» on an Arabic screen. This
 * is decision 214 answer 18 applied to the next field on the same screen: the server sends the
 * fact and the screen writes the sentence.
 *
 * ⚠️ The two UNABLE_TO_SCREEN causes are told apart because their remedies differ (refresh the
 * list · correct the name), and they are told apart by the SAME constants the provider writes, so
 * a reworded reason cannot fall out of the match.
 */
export type ScreeningFailureKind =
  | 'NOT_CONFIGURED'
  | 'LIST_NEVER_REFRESHED'
  | 'NAME_NOT_COMPARABLE'
  | 'PROVIDER_FAILED';

export const LIST_NEVER_REFRESHED_REASON =
  'The local sanctions cache is empty — the watchlist sync has never completed. Run POST /watchlist-sync/run.';

export const NAME_NOT_COMPARABLE_REASON =
  'The subject name contains no screenable characters, so no comparison could be made.';

export function screeningFailureKind(
  outcome: ScreeningAttemptOutcome,
  failureReason: string | null,
): ScreeningFailureKind {
  if (outcome === 'NOT_CONFIGURED') return 'NOT_CONFIGURED';
  if (failureReason === LIST_NEVER_REFRESHED_REASON) {
    return 'LIST_NEVER_REFRESHED';
  }
  if (failureReason === NAME_NOT_COMPARABLE_REASON) {
    return 'NAME_NOT_COMPARABLE';
  }
  return 'PROVIDER_FAILED';
}
