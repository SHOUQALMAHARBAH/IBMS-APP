import type { TranslationKey } from '../../lib/i18n/translations';
import type {
  CheckResult,
  RoundKind,
  RoundState,
} from '../../lib/privacy-program/privacy-rounds-api';
import type { BadgeTone } from '../ui';

/** What a round is called, and the one line that says what it is. */
export const ROUND_WORDS: Record<
  RoundKind,
  { name: TranslationKey; about: TranslationKey }
> = {
  CABINET_INSPECTION: { name: 'c1rKindCabinet', about: 'c1rAboutCabinet' },
  ELECTRONIC_RECORDS_REVIEW: {
    name: 'c1rKindElectronic',
    about: 'c1rAboutElectronic',
  },
  PAPER_RECORDS_REVIEW: { name: 'c1rKindPaper', about: 'c1rAboutPaper' },
  RETENTION_SCHEDULE_REVIEW: {
    name: 'c1rKindSchedule',
    about: 'c1rAboutSchedule',
  },
  NOTICES_REVIEW: { name: 'c1rKindNotices', about: 'c1rAboutNotices' },
  DATA_INVENTORY_REVIEW: {
    name: 'c1rKindInventory',
    about: 'c1rAboutInventory',
  },
  PROCESSING_REGISTER_REVIEW: {
    name: 'c1rKindRegister',
    about: 'c1rAboutRegister',
  },
  STANDARDS_REVIEW: { name: 'c1rKindStandards', about: 'c1rAboutStandards' },
};

export const STATE_WORD: Record<RoundState, TranslationKey> = {
  LATE: 'c1rStateLate',
  TODAY: 'c1rStateToday',
  COMING: 'c1rStateComing',
  NO_PERIOD: 'c1rStateNoPeriod',
};
export const STATE_TONE: Record<RoundState, BadgeTone> = {
  LATE: 'danger',
  TODAY: 'warning',
  COMING: 'success',
  NO_PERIOD: 'neutral',
};

export const RESULT_WORD: Record<CheckResult, TranslationKey> = {
  IN_ORDER: 'c1rResultInOrder',
  FAULT_FOUND: 'c1rResultFault',
};
export const RESULT_TONE: Record<CheckResult, BadgeTone> = {
  IN_ORDER: 'success',
  FAULT_FOUND: 'danger',
};

/** What was sent to an insurance company, and how it went. */
export const TRANSFER_KIND_WORD = {
  REQUEST_PACKAGE: 'c1rSentRequest',
  INFORMATION_ANSWER: 'c1rSentAnswer',
  POLICY_CHANGE: 'c1rSentChange',
  APPLICATION_FORM: 'c1rSentForm',
} as const satisfies Record<string, TranslationKey>;
export const TRANSFER_CHANNEL_WORD = {
  DOWNLOADED_BY_EMPLOYEE: 'c1rChannelDownloaded',
  OFFICE_MAILBOX: 'c1rChannelMailbox',
  PORTAL: 'c1rChannelPortal',
} as const satisfies Record<string, TranslationKey>;

export const FORM_KIND_WORD = {
  NEW: 'c1rAppNew',
  RENEWAL: 'c1rAppRenewal',
  CHANGE: 'c1rAppChange',
  CANCELLATION: 'c1rAppCancellation',
} as const satisfies Record<string, TranslationKey>;
