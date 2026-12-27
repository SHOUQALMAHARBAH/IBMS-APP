import type { TranslationKey } from '../i18n/translations';
import type { ScreeningFailureKind } from './screening-config-api';

/** One sentence per cause — the api sends the fact, this names what to do about it. */
export const SCREENING_FAILURE_KEY: Record<
  ScreeningFailureKind,
  TranslationKey
> = {
  NOT_CONFIGURED: 'shHealthNotConfigured',
  LIST_NEVER_REFRESHED: 'shHealthNeverRefreshed',
  NAME_NOT_COMPARABLE: 'shFailNameNotComparable',
  PROVIDER_FAILED: 'shFailProvider',
};
