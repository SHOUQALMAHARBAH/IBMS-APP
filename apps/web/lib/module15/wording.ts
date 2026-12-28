// MODULE 15 — the Arabic for what the api sends as codes. Pure functions over `t`, so a screen
// never prints an English `detail`, an enum word or a condition code to a broker.

import type { Language, TranslationKey } from '../i18n/translations';
import { formatDate } from '../i18n/format';
import type {
  AutomaticReasonKind,
  ListAgeFinding,
  RiskLevel,
  ScreenedOperation,
  ScreeningTrigger,
} from './module15-api';

type Translate = (
  key: TranslationKey,
  params?: Record<string, string | number>,
) => string;

/** What the screening-hold view sends for one reason (`screening-hold.config.ts`). */
export interface HoldReasonOnWire {
  condition: string;
  /** Only on IDENTITY_CHANGED_SINCE_SCREENING: `CHANGED` or `NOT_RECORDED`. */
  variant?: string | null;
  params?: Readonly<Record<string, string | number>> | null;
  /** English, for the log and the audit trail. NEVER drawn as text — a `title` only. */
  detail?: string;
}

/**
 * ITEM 11 — the ten hold conditions, one Arabic sentence each; IDENTITY_CHANGED_SINCE_SCREENING
 * has two (its `variant`), which makes the eleven sentences the api writes in English.
 *
 * `satisfies` over the literal list keeps this exhaustive: a condition added to the list
 * without a sentence does not compile.
 */
export const HOLD_CONDITIONS = [
  'NEVER_SCREENED',
  'CONFIRMED_SANCTIONS_MATCH',
  'CONFIRMED_PEP_MATCH',
  'CONFIRMED_WATCHLIST_MATCH',
  'PENDING_MATCH_REVIEW',
  'UNRESOLVED_SCREENING',
  'POTENTIAL_MATCH',
  'SCREENING_STALE',
  'IDENTITY_CHANGED_SINCE_SCREENING',
  'LIST_UPDATED_SINCE_SCREENING',
] as const;
export type HoldCondition = (typeof HOLD_CONDITIONS)[number];

export const HOLD_SENTENCE_KEY: Record<HoldCondition, TranslationKey> = {
  NEVER_SCREENED: 'm15HoldNeverScreened',
  CONFIRMED_SANCTIONS_MATCH: 'm15HoldConfirmedSanctions',
  CONFIRMED_PEP_MATCH: 'm15HoldConfirmedPep',
  CONFIRMED_WATCHLIST_MATCH: 'm15HoldConfirmedWatchlist',
  PENDING_MATCH_REVIEW: 'm15HoldPendingReview',
  UNRESOLVED_SCREENING: 'm15HoldUnresolved',
  POTENTIAL_MATCH: 'm15HoldPotentialMatch',
  SCREENING_STALE: 'm15HoldStale',
  IDENTITY_CHANGED_SINCE_SCREENING: 'm15HoldIdentityChanged',
  LIST_UPDATED_SINCE_SCREENING: 'm15HoldListUpdated',
};

/** The second sentence of IDENTITY_CHANGED_SINCE_SCREENING — its `NOT_RECORDED` variant. */
export const HOLD_IDENTITY_NOT_RECORDED_KEY: TranslationKey =
  'm15HoldIdentityNotRecorded';

const ATTEMPT_OUTCOME_KEY: Record<string, TranslationKey> = {
  NOT_CONFIGURED: 'm15OutcomeNotConfigured',
  SCREENING_FAILED: 'm15OutcomeScreeningFailed',
  UNABLE_TO_SCREEN: 'm15OutcomeUnableToScreen',
};

function isHoldCondition(value: string): value is HoldCondition {
  return (HOLD_CONDITIONS as readonly string[]).includes(value);
}

/** `"NOT_CONFIGURED, SCREENING_FAILED"` → the same list in the reader's words. */
function outcomesText(t: Translate, raw: string | number | undefined): string {
  const words = String(raw ?? '')
    .split(',')
    .map((word) => word.trim())
    .filter((word) => word !== '');
  if (words.length === 0) return t('m15OutcomeUnknown');
  return words
    .map((word) => t(ATTEMPT_OUTCOME_KEY[word] ?? 'm15OutcomeUnknown'))
    .join('، ');
}

/** One hold reason, in the reader's language. A condition this screen has never heard of gets
 * a sentence that says so, never its code and never the api's English. */
export function holdReasonText(t: Translate, reason: HoldReasonOnWire): string {
  if (!isHoldCondition(reason.condition)) return t('m15HoldUnknown');
  const params = reason.params ?? {};
  switch (reason.condition) {
    case 'UNRESOLVED_SCREENING':
      return t('m15HoldUnresolved', {
        النتائج: outcomesText(t, params.outcomes),
      });
    case 'CONFIRMED_SANCTIONS_MATCH':
      return t('m15HoldConfirmedSanctions', { العدد: params.count ?? 1 });
    case 'PENDING_MATCH_REVIEW':
      return t('m15HoldPendingReview', { العدد: params.count ?? 1 });
    case 'SCREENING_STALE':
      return t('m15HoldStale', {
        العمر: params.ageDays ?? '—',
        الحد: params.limitDays ?? '—',
      });
    case 'IDENTITY_CHANGED_SINCE_SCREENING':
      return t(
        reason.variant === 'NOT_RECORDED'
          ? HOLD_IDENTITY_NOT_RECORDED_KEY
          : 'm15HoldIdentityChanged',
      );
    default:
      return t(HOLD_SENTENCE_KEY[reason.condition]);
  }
}

/**
 * ITEM 7 — what stood in the customer's screening when an operation went ahead. The hold's ten
 * conditions and the two the operation gate adds; no parameters travel with a warning, so each
 * is a short statement.
 */
export const OPERATION_CONDITION_KEY: Record<string, TranslationKey> = {
  NO_KYC_FILE: 'm15CondNoKycFile',
  LIST_OLDER_THAN_OFFICE_ALLOWS: 'm15CondListOlder',
  NEVER_SCREENED: 'm15CondNeverScreened',
  UNRESOLVED_SCREENING: 'm15CondUnresolved',
  POTENTIAL_MATCH: 'm15CondPotentialMatch',
  CONFIRMED_SANCTIONS_MATCH: 'm15CondConfirmedSanctions',
  CONFIRMED_PEP_MATCH: 'm15CondConfirmedPep',
  CONFIRMED_WATCHLIST_MATCH: 'm15CondConfirmedWatchlist',
  PENDING_MATCH_REVIEW: 'm15CondPendingReview',
  IDENTITY_CHANGED_SINCE_SCREENING: 'm15CondIdentityChanged',
  LIST_UPDATED_SINCE_SCREENING: 'm15CondListUpdated',
  SCREENING_STALE: 'm15CondStale',
};

export function operationConditionText(
  t: Translate,
  condition: string,
): string {
  return t(OPERATION_CONDITION_KEY[condition] ?? 'm15CondUnknown');
}

const OPERATION_KEY: Record<ScreenedOperation, TranslationKey> = {
  POLICY_ISSUANCE: 'm15OpPolicyIssuance',
  POLICY_MATERIAL_CHANGE: 'm15OpPolicyChange',
  PAYMENT_OUT: 'm15OpPaymentOut',
};

export function operationText(t: Translate, operation: string): string {
  return t(OPERATION_KEY[operation as ScreenedOperation] ?? 'm15OpUnknown');
}

const LIST_NAME_KEY: Record<string, TranslationKey> = {
  OFAC_SDN: 'm15ListOfacSdn',
  UN_CONSOLIDATED: 'm15ListUnConsolidated',
  JO_NATIONAL: 'm15ListJoNational',
};

export function listName(t: Translate, source: string): string {
  return t(LIST_NAME_KEY[source] ?? 'm15ListUnknown');
}

/**
 * MODULE 12 leftovers (owner decision 235) — `JO_NATIONAL@2026-12-01T09:00:00.000Z` WAS DRAWN.
 *
 * A list generation is stored under a label built for a machine: the source's code, an «@» and
 * the instant it was brought in; the automatic lists' own label is `local-` and an instant. A
 * broker is shown the LIST'S NAME AND ITS DATE instead. Several labels joined by «+» are worded
 * one by one.
 *
 * ⚠️ `null` MEANS «not a label this system writes» — a provider's own version string. The
 * caller then draws it as it is, left to right, as before; inventing a name for it would be a
 * claim about somebody else's data.
 */
/* A list an office brought in by hand carries that office's first eight characters after the instant. */
const LIST_VERSION =
  /^([A-Z][A-Z_]*)@(\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z?)?)(?:-[0-9a-f]{8})?$/;
const LOCAL_VERSION = /^local-(\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z?)?)$/;

export function listVersionText(
  t: Translate,
  language: Language,
  label: string | null | undefined,
): string | null {
  if (!label) return null;
  const parts: string[] = [];
  for (const piece of label.split('+')) {
    const named = LIST_VERSION.exec(piece.trim());
    const local = named ? null : LOCAL_VERSION.exec(piece.trim());
    if (named && LIST_NAME_KEY[named[1]] !== undefined) {
      parts.push(
        t('m12lListVersion', {
          القائمة: listName(t, named[1]),
          التاريخ: formatDate(named[2], language),
        }),
      );
    } else if (local) {
      parts.push(
        t('m12lListVersionLocal', { التاريخ: formatDate(local[1], language) }),
      );
    } else return null;
  }
  return parts.join(t('m12lListVersionSeparator'));
}

/**
 * MODULE 12 leftovers — a level nobody assessed is not «عادية». The stored level is drawn only
 * when a real check or a person determined it; otherwise the word is «غير محدَّدة».
 */
const RISK_LEVEL_KEY: Record<RiskLevel, TranslationKey> = {
  STANDARD: 'm15RiskLevelStandard',
  HIGH: 'm15RiskLevelHigh',
};

export function riskLevelText(
  t: Translate,
  level: RiskLevel,
  levelDetermined: boolean | undefined,
): string {
  if (levelDetermined === false) return t('m12lRiskLevelUndetermined');
  return t(RISK_LEVEL_KEY[level] ?? 'm15NotRecorded');
}

/**
 * The three sentences the system stores with a rating are English («Automatic: …»). The api
 * sends WHICH one a row holds and never its words, so an old row reads in Arabic too and no
 * stored row is rewritten. What a person typed is drawn as typed, by the caller.
 */
const AUTOMATIC_REASON_KEY: Record<AutomaticReasonKind, TranslationKey> = {
  AUTOMATIC_HIT: 'm12lRiskAutoHit',
  AUTOMATIC_CLEAR: 'm12lRiskAutoClear',
  AUTOMATIC_NOT_SCREENABLE: 'm12lRiskAutoNotScreenable',
};

export function automaticReasonText(
  t: Translate,
  kind: AutomaticReasonKind | null | undefined,
): string | null {
  if (!kind) return null;
  const key = AUTOMATIC_REASON_KEY[kind];
  return key ? t(key) : null;
}

/**
 * ITEM 5 — what a result says about ITSELF when a list it used was older than the office
 * allows, or was not loaded at all. One sentence per such list, naming the list and its age;
 * a list within the limit says nothing.
 */
export function listAgeSentences(
  t: Translate,
  findings: readonly ListAgeFinding[] | null | undefined,
): { source: string; state: 'OLDER' | 'NOT_LOADED'; text: string }[] {
  const out: { source: string; state: 'OLDER' | 'NOT_LOADED'; text: string }[] =
    [];
  for (const finding of findings ?? []) {
    const name = listName(t, finding?.source);
    if (finding?.state === 'NOT_LOADED') {
      out.push({
        source: finding.source,
        state: 'NOT_LOADED',
        text: t('m15ListNotLoaded', { القائمة: name }),
      });
    } else if (finding?.state === 'OLDER') {
      out.push({
        source: finding.source,
        state: 'OLDER',
        text: t(
          finding.limit?.unit === 'MONTHS'
            ? 'm15ListOlderMonths'
            : 'm15ListOlderDays',
          {
            القائمة: name,
            العمر: finding.ageDays ?? '—',
            الحد: finding.limit?.value ?? '—',
          },
        ),
      });
    }
  }
  return out;
}

const TRIGGER_KEY: Record<ScreeningTrigger, TranslationKey> = {
  FILE_SUBMITTED: 'm15TrigFileSubmitted',
  PERSON_ASKED: 'm15TrigPersonAsked',
  IDENTITY_CHANGED: 'm15TrigIdentityChanged',
  NEW_LIST_PUBLISHED: 'm15TrigNewListPublished',
  RECURRING_BATCH: 'm15TrigRecurringBatch',
  LEGACY_IMPORT: 'm15TrigLegacyImport',
};

export function triggerText(t: Translate, trigger: string | null): string {
  return t(
    (trigger !== null ? TRIGGER_KEY[trigger as ScreeningTrigger] : undefined) ??
      'm15TrigUnknown',
  );
}

/**
 * ITEM 8 — the three definitions of article 2, as dictionary keys. The TEXT is the
 * instrument's own; `lib/module15/wording.test.ts` compares each with the paper.
 */
export const PEP_DEFINITION_KEYS: readonly {
  term: TranslationKey;
  text: TranslationKey;
}[] = [
  { term: 'm15PepDefForeignTerm', text: 'm15PepDefForeignText' },
  { term: 'm15PepDefDomesticTerm', text: 'm15PepDefDomesticText' },
  { term: 'm15PepDefIntlTerm', text: 'm15PepDefIntlText' },
];
