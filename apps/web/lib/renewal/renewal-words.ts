/**
 * MODULE 18 — the words of a policy renewal, one map per kind the api sends.
 *
 * ⚠️ EACH MAP IS A TOTAL `Record`, so a kind the api adds without a word is a build failure
 * here and never a code on a screen. The words themselves are in
 * `lib/i18n/translations/module18-renewal.ts`.
 */
import { formatDate, formatNumber } from '../i18n/format';
import type { Language, TranslationKey } from '../i18n/translations';
import type {
  CustomerIntentNoticeState,
  InsurerNoticeState,
  PolicyEndNoticeKind,
  RenewalChainBreak,
  RenewalLostReason,
  RenewalNextStep,
  RenewalNoticeChannel,
  RenewalOutcome,
  RenewalRequestState,
  RenewalStatementKind,
  TermChange,
  TermKind,
} from './renewal-api';

type Translate = (
  key: TranslationKey,
  params?: Record<string, string | number>,
) => string;

export const RENEWAL_STEP_WORD: Record<RenewalNextStep, TranslationKey> = {
  TELL_END_DATE: 'm18rStepTellEndDate',
  TELL_CUSTOMER_OF_INTENT: 'm18rStepTellIntent',
  RECORD_INSURER_NOTICE: 'm18rStepRecordInsurerNotice',
  REQUEST_NEW_QUOTATIONS: 'm18rStepRequestQuotations',
  FOLLOW_OPPORTUNITY: 'm18rStepFollowOpportunity',
  RECORD_OUTCOME: 'm18rStepRecordOutcome',
  NONE: 'm18rStepNone',
};

export const RENEWAL_OUTCOME_WORD: Record<RenewalOutcome, TranslationKey> = {
  RENEWED_SAME_INSURER: 'm18rOutcomeRenewedSame',
  RENEWED_OTHER_INSURER: 'm18rOutcomeRenewedOther',
  LOST: 'm18rOutcomeLost',
  NOT_WANTED: 'm18rOutcomeNotWanted',
};

/** A renewal that ended and whose outcome nobody recorded — said, never drawn as a blank. */
export const RENEWAL_NO_OUTCOME_WORD: TranslationKey = 'm18rOutcomeNone';

export const RENEWAL_LOST_REASON_WORD: Record<
  RenewalLostReason,
  TranslationKey
> = {
  PRICE: 'm18rLostPrice',
  COVER: 'm18rLostCover',
  SERVICE: 'm18rLostService',
  MOVED_TO_ANOTHER_BROKER: 'm18rLostMovedBroker',
  WENT_DIRECT_TO_INSURER: 'm18rLostWentDirect',
  INSURER_REFUSED: 'm18rLostInsurerRefused',
  RISK_ENDED: 'm18rLostRiskEnded',
  CUSTOMER_UNREACHABLE: 'm18rLostUnreachable',
  OTHER: 'm18rLostOther',
};

export const INSURER_NOTICE_WORD: Record<InsurerNoticeState, TranslationKey> = {
  NO_FIGURE: 'm18rInsurerNoticeNoFigure',
  NOT_YET_DUE: 'm18rInsurerNoticeNotYetDue',
  ON_TIME: 'm18rInsurerNoticeOnTime',
  LATE: 'm18rInsurerNoticeLate',
  NEVER_CAME: 'm18rInsurerNoticeNeverCame',
};

export const CUSTOMER_INTENT_WORD: Record<
  CustomerIntentNoticeState,
  TranslationKey
> = {
  NO_FIGURE: 'm18rIntentNoFigure',
  NOTHING_TO_TELL: 'm18rIntentNothingToTell',
  DUE: 'm18rIntentDue',
  OVERDUE: 'm18rIntentOverdue',
  TOLD_ON_TIME: 'm18rIntentToldOnTime',
  TOLD_LATE: 'm18rIntentToldLate',
};

export const RENEWAL_REQUEST_WORD: Record<RenewalRequestState, TranslationKey> =
  {
    NO_FIGURE: 'm18rRequestNoFigure',
    NOT_DERIVED_COMPULSORY: 'm18rRequestNotDerivedCompulsory',
    BEFORE_THE_LAW: 'm18rRequestBeforeTheLaw',
    NO_REQUEST: 'm18rRequestNone',
    AGREED_OTHERWISE: 'm18rRequestAgreedOtherwise',
    REQUEST_LATE: 'm18rRequestLate',
    NOT_YET_WITH_INSURER: 'm18rRequestNotYetWithInsurer',
    AWAITING_INSURER: 'm18rRequestAwaiting',
    ACCEPTED: 'm18rRequestAccepted',
    REFUSED: 'm18rRequestRefused',
    DEEMED_ACCEPTED: 'm18rRequestDeemedAccepted',
  };

export const TERM_KIND_WORD: Record<TermKind, TranslationKey> = {
  PREMIUM: 'm18rTermPremium',
  DEDUCTIBLE: 'm18rTermDeductible',
  SUM_INSURED: 'm18rTermSumInsured',
  LIMIT: 'm18rTermLimit',
  PERIL: 'm18rTermPeril',
  EXTENSION: 'm18rTermExtension',
  EXCLUSIONS: 'm18rTermExclusions',
};

export const TERM_CHANGE_WORD: Record<TermChange, TranslationKey> = {
  SAME: 'm18rChangeSame',
  BETTER: 'm18rChangeBetter',
  WORSE: 'm18rChangeWorse',
  CHANGED: 'm18rChangeChanged',
  UNKNOWN: 'm18rChangeUnknown',
};

export const CHAIN_BREAK_WORD: Record<RenewalChainBreak, TranslationKey> = {
  NO_RECORD_BEFORE: 'm18rChainNoRecordBefore',
  ANOTHER_INSURER: 'm18rChainAnotherInsurer',
  GAP_IN_COVER: 'm18rChainGapInCover',
  DATE_NOT_RECORDED: 'm18rChainDateNotRecorded',
};

/** The two statements about a renewal, wherever they are shown. */
export const STATEMENT_WORD: Record<RenewalStatementKind, TranslationKey> = {
  RISK_CHANGED: 'renRiskChanged',
  TERMS_WORSENED: 'renInsurerTermsWorsened',
};

export const END_NOTICE_KIND_WORD: Record<PolicyEndNoticeKind, TranslationKey> =
  {
    END_DATE: 'm18rNoticeKindEndDate',
    INSURER_WISHES_TO_RENEW: 'm18rNoticeKindInsurerIntent',
  };

/**
 * The channels a customer is told by — module 10's own words, so one channel has one name.
 * ⛔ WhatsApp is not offered (it is refused by the api); an old row that holds it still reads.
 */
export const NOTICE_CHANNEL_WORD: Record<
  RenewalNoticeChannel | 'WHATSAPP',
  TranslationKey
> = {
  PHONE: 'm10ChPhone',
  IN_PERSON: 'm10ChInPerson',
  EMAIL: 'm10ChEmail',
  TEXT_MESSAGE: 'm10ChText',
  LETTER: 'm10ChLetter',
  WHATSAPP: 'm10ChWhatsapp',
};

/**
 * The instrument an article belongs to, in Arabic where the legal-values row holds its English
 * name (the rows of Instructions 9/2026 do). Any other name is drawn as the row holds it.
 */
export function instrumentName(t: Translate, stored: string): string {
  return stored === 'CBJ Instructions No. 9 of 2026'
    ? t('m18rInstrumentCbj9')
    : stored;
}

const isStep = (value: string): value is RenewalNextStep =>
  Object.prototype.hasOwnProperty.call(RENEWAL_STEP_WORD, value);

/**
 * The second line of a renewal on the day home: its next step, and how near its end is on the
 * office's working calendar.
 */
export function renewalHomeLine(
  renewal: {
    endsOn: string | null;
    workingDaysToEnd: number | null;
    nextStep: string;
  },
  language: Language,
  t: Translate,
): string {
  const step = t(
    isStep(renewal.nextStep)
      ? RENEWAL_STEP_WORD[renewal.nextStep]
      : 'm18rStepNone',
  );
  if (renewal.endsOn === null)
    return t('m18rHomeRecordNoDate', { الخطوة: step });
  const day = formatDate(renewal.endsOn, language);
  if (renewal.workingDaysToEnd === null || renewal.workingDaysToEnd < 0) {
    return t('m18rHomeRecordEnded', { الخطوة: step, التاريخ: day });
  }
  return t('m18rHomeRecordLine', {
    الخطوة: step,
    التاريخ: day,
    الأيام: formatNumber(renewal.workingDaysToEnd, language),
  });
}
