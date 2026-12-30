import { Prisma } from '@ibms/db';
import { compareMoney, formatMoney } from '../../common/money.util';

/**
 * MODULE 18 — what a renewal is measured against. Pure: no database, no clock of its own.
 *
 * Three kinds of date stand apart here and are never mixed:
 *
 *   1. THE OFFICE'S OWN WINDOW — how many days before the end the office starts working on a
 *      renewal. A setting (the durations table, and `RenewalWindowLine` per line). Not here.
 *   2. THE LAW'S DATES — counted BACKWARDS from the policy's end, from the legal-values register:
 *      the customer is told at least a month before the end that the insurer wishes to renew
 *      (CBJ 9/2026 art. 15/ن), and the insurer tells the broker at least 45 days before
 *      (art. 19/أ/6). Changing the office's window moves neither.
 *   3. ART. 29/ج OF THE INSURANCE CONTRACTS LAW — a renewal request made thirty days before the
 *      end and not refused within fifteen days of reaching the insurer is deemed accepted, unless
 *      agreed otherwise. Calendar days. The state is SHOWN with its article; nothing is issued.
 *
 * Every day here is a calendar day held as midnight UTC, the way `todayInJordan` answers.
 */

export const RENEWAL_LEGAL_CODES = {
  customerNoticeMonths: 'RENEWAL_INTENT_NOTICE_TO_CUSTOMER',
  insurerNoticeDays: 'INSURER_RENEWAL_NOTICE_MIN_DAYS',
  requestMinDays: 'RENEWAL_REQUEST_MIN_DAYS_BEFORE_END',
  deemedAcceptanceDays: 'RENEWAL_DEEMED_ACCEPTANCE_CALENDAR_DAYS',
  groupMedicalYears: 'GROUP_MEDICAL_RENEWAL_EXEMPTION_MAX_YEARS',
} as const;

export const RENEWAL_LEGAL_CODE_LIST: readonly string[] =
  Object.values(RENEWAL_LEGAL_CODES);

/** A figure of the register as this file needs it. NULL where the register holds no row. */
export interface RenewalFigure {
  value: number;
  article: string | null;
  instrument: string | null;
  /** The day the row began to apply, where it names one. */
  effectiveFrom: Date | null;
}

const DAY_MS = 86_400_000;

export const iso = (day: Date): string => day.toISOString().slice(0, 10);
export const isoOrNull = (day: Date | null): string | null =>
  day === null ? null : iso(day);

export function addDays(day: Date, days: number): Date {
  return new Date(day.getTime() + days * DAY_MS);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

/**
 * `months` calendar months before `day`. Where the earlier month is shorter, its last day: one
 * month before 31 March is the last day of February, never a day in March.
 */
export function monthsBefore(day: Date, months: number): Date {
  const y = day.getUTCFullYear();
  const m = day.getUTCMonth() - months;
  const lastOfTarget = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(day.getUTCDate(), lastOfTarget)));
}

// ─── Item 3 — the law's two dates ────────────────────────────────────────────────────────────

export interface LawDate {
  /** `YYYY-MM-DD`, or NULL where the register holds no figure: nothing is invented. */
  lastDay: string | null;
  figure: number | null;
  article: string | null;
  instrument: string | null;
}

export interface RenewalLawDates {
  /** Art. 15/ن — the last day to tell the customer that the insurer wishes to renew. */
  customerNotice: LawDate;
  /** Art. 19/أ/6 — the last day for the insurer's renewal notice to reach the broker. */
  insurerNotice: LawDate;
}

const lawDate = (
  figure: RenewalFigure | null,
  lastDay: Date | null,
): LawDate => ({
  lastDay: isoOrNull(lastDay),
  figure: figure?.value ?? null,
  article: figure?.article ?? null,
  instrument: figure?.instrument ?? null,
});

export function renewalLawDates(
  endDay: Date | null,
  figures: {
    customerNoticeMonths: RenewalFigure | null;
    insurerNoticeDays: RenewalFigure | null;
  },
): RenewalLawDates {
  const months = figures.customerNoticeMonths;
  const days = figures.insurerNoticeDays;
  return {
    customerNotice: lawDate(
      months,
      endDay === null || months === null
        ? null
        : monthsBefore(endDay, months.value),
    ),
    insurerNotice: lawDate(
      days,
      endDay === null || days === null ? null : addDays(endDay, -days.value),
    ),
  };
}

// ─── Item 4 — the insurer's renewal notice ───────────────────────────────────────────────────

export type InsurerNoticeState =
  /** The register holds no figure for art. 19/أ/6: nothing is judged. */
  | 'NO_FIGURE'
  /** No notice yet, and its last day has not passed. */
  | 'NOT_YET_DUE'
  /** It arrived on or before its last day. */
  | 'ON_TIME'
  /** It arrived after its last day. */
  | 'LATE'
  /** Its last day passed and none has been recorded. */
  | 'NEVER_CAME';

export interface InsurerNoticeStanding {
  state: InsurerNoticeState;
  receivedOn: string | null;
  /** How many days after the last day it arrived, or how many have passed with none. */
  daysLate: number | null;
  wishesToRenew: boolean | null;
}

/**
 * OF SEVERAL NOTICES FOR ONE RENEWAL, WHICH ONE COUNTS — and it is not one of them.
 *
 * An insurer that told the office in time and sent revised terms a month later was not late: art.
 * 19/أ/٦ is about the day the office FIRST heard. What the insurer wishes and offers is what it
 * said LAST. So the day is the earliest `receivedOn`, and the wish is the newest notice's — newest
 * by the day it arrived, then by the moment it was recorded, never by the order of typing alone.
 * The work list, the record and module 12's offer all read this one function.
 */
export function newestInsurerNotice<
  T extends { receivedOn: Date; recordedAt: Date },
>(notices: readonly T[]): T | null {
  let newest: T | null = null;
  for (const notice of notices) {
    if (
      newest === null ||
      notice.receivedOn.getTime() > newest.receivedOn.getTime() ||
      (notice.receivedOn.getTime() === newest.receivedOn.getTime() &&
        notice.recordedAt.getTime() > newest.recordedAt.getTime())
    )
      newest = notice;
  }
  return newest;
}

export function countedInsurerNotice(
  notices: readonly {
    receivedOn: Date;
    recordedAt: Date;
    wishesToRenew: boolean;
  }[],
): { receivedOn: Date; wishesToRenew: boolean } | null {
  const newest = newestInsurerNotice(notices);
  if (newest === null) return null;
  const first = notices.reduce(
    (earliest, n) =>
      n.receivedOn.getTime() < earliest.getTime() ? n.receivedOn : earliest,
    newest.receivedOn,
  );
  return { receivedOn: first, wishesToRenew: newest.wishesToRenew };
}

export function insurerNoticeStanding(
  newest: { receivedOn: Date; wishesToRenew: boolean } | null,
  lastDayIso: string | null,
  today: Date,
): InsurerNoticeStanding {
  const base = {
    receivedOn: newest ? iso(newest.receivedOn) : null,
    wishesToRenew: newest?.wishesToRenew ?? null,
  };
  if (lastDayIso === null)
    return { state: 'NO_FIGURE', daysLate: null, ...base };
  const lastDay = new Date(`${lastDayIso}T00:00:00.000Z`);
  if (newest === null) {
    const passed = daysBetween(lastDay, today);
    return passed > 0
      ? { state: 'NEVER_CAME', daysLate: passed, ...base }
      : { state: 'NOT_YET_DUE', daysLate: null, ...base };
  }
  const late = daysBetween(lastDay, newest.receivedOn);
  return late > 0
    ? { state: 'LATE', daysLate: late, ...base }
    : { state: 'ON_TIME', daysLate: null, ...base };
}

/** A notice that is late or never came is something module 12's register of violations may take. */
export const isInsurerNoticeFault = (state: InsurerNoticeState): boolean =>
  state === 'LATE' || state === 'NEVER_CAME';

// ─── Item 3 again — telling the customer of the insurer's wish (art. 15/ن) ───────────────────

export type CustomerIntentNoticeState =
  /** The register holds no figure for art. 15/ن. */
  | 'NO_FIGURE'
  /** The insurer has not said it wishes to renew: there is nothing to tell yet. */
  | 'NOTHING_TO_TELL'
  /** The insurer wishes to renew, the customer is not told, and the last day has not passed. */
  | 'DUE'
  /** …and the last day has passed. */
  | 'OVERDUE'
  | 'TOLD_ON_TIME'
  | 'TOLD_LATE';

export interface CustomerIntentNoticeStanding {
  state: CustomerIntentNoticeState;
  toldOn: string | null;
  channel: string | null;
  /** Calendar days left to the last day, where the state is DUE. */
  daysLeft: number | null;
  /**
   * The insurer's own notice arrived after the customer's last day: the broker could not have
   * told the customer in time, and the screen says so beside the state.
   */
  insurerNoticeCameAfterLastDay: boolean;
}

export function customerIntentNoticeStanding(input: {
  lastDayIso: string | null;
  insurerNotice: { receivedOn: Date; wishesToRenew: boolean } | null;
  told: { toldOn: Date; channel: string } | null;
  today: Date;
}): CustomerIntentNoticeStanding {
  const told = input.told;
  const base = {
    toldOn: told ? iso(told.toldOn) : null,
    channel: told?.channel ?? null,
    daysLeft: null as number | null,
    insurerNoticeCameAfterLastDay: false,
  };
  if (input.lastDayIso === null) return { state: 'NO_FIGURE', ...base };
  const lastDay = new Date(`${input.lastDayIso}T00:00:00.000Z`);
  const cameAfter =
    input.insurerNotice !== null &&
    input.insurerNotice.receivedOn.getTime() > lastDay.getTime();
  if (told !== null) {
    return {
      state:
        told.toldOn.getTime() <= lastDay.getTime()
          ? 'TOLD_ON_TIME'
          : 'TOLD_LATE',
      ...base,
      insurerNoticeCameAfterLastDay: cameAfter,
    };
  }
  if (input.insurerNotice === null || !input.insurerNotice.wishesToRenew) {
    return { state: 'NOTHING_TO_TELL', ...base };
  }
  const left = daysBetween(input.today, lastDay);
  return left >= 0
    ? {
        state: 'DUE',
        ...base,
        daysLeft: left,
        insurerNoticeCameAfterLastDay: cameAfter,
      }
    : { state: 'OVERDUE', ...base, insurerNoticeCameAfterLastDay: cameAfter };
}

// ─── Item 6 — art. 29/ج ──────────────────────────────────────────────────────────────────────

export type RenewalRequestState =
  /** The register holds no figure for art. 29/ج. */
  | 'NO_FIGURE'
  /** Compulsory insurance has its own legislation (art. 98/ب): nothing is derived for it. */
  | 'NOT_DERIVED_COMPULSORY'
  /** The contract was concluded before the law applied (art. 3). */
  | 'BEFORE_THE_LAW'
  /** No renewal request is recorded. */
  | 'NO_REQUEST'
  /** The parties agreed otherwise: the article's own exception. Nothing is deemed. */
  | 'AGREED_OTHERWISE'
  /** The request was made later than the article's days before the end. Nothing is deemed. */
  | 'REQUEST_LATE'
  /** Made in time; the day it reached the insurer is not recorded, so no period runs. */
  | 'NOT_YET_WITH_INSURER'
  | 'AWAITING_INSURER'
  | 'ACCEPTED'
  | 'REFUSED'
  /** The insurer's days passed with no refusal: «يُعتبر الطلب مقبولاً حكماً». */
  | 'DEEMED_ACCEPTED';

export interface RenewalRequestStanding {
  state: RenewalRequestState;
  article: string | null;
  instrument: string | null;
  /** The last day a request may be made to fall under the article. */
  lastDayToRequest: string | null;
  /** The last day the insurer may refuse. */
  lastDayToRefuse: string | null;
  requestedOn: string | null;
  reachedInsurerOn: string | null;
  /**
   * What the insurer answered, as recorded — whatever the state reads. A request made late, or
   * one on a contract the article does not judge, still shows the answer that was written down,
   * and the form that corrects it opens with it.
   */
  answer: 'ACCEPTED' | 'REFUSED' | null;
  answeredOn: string | null;
  /** «Unless agreed otherwise», as recorded — also where no request is recorded yet. */
  agreedOtherwise: boolean;
  /** A refusal dated after the last day stands BESIDE the deemed acceptance, never over it. */
  lateRefusalOn: string | null;
  /** The day the law began to apply, where the state is BEFORE_THE_LAW. */
  lawAppliesFrom: string | null;
}

/** The platform code of compulsory motor third-party liability. */
export const COMPULSORY_MOTOR_LINE_CODE = 'MOTOR_TPL_COMPULSORY';

export function renewalRequestStanding(input: {
  endDay: Date | null;
  /** The day the contract was concluded, or its first day where that is not recorded. */
  concludedOn: Date | null;
  lineCode: string | null;
  requestMinDays: RenewalFigure | null;
  deemedAcceptanceDays: RenewalFigure | null;
  requestedOn: Date | null;
  reachedInsurerOn: Date | null;
  answer: 'ACCEPTED' | 'REFUSED' | null;
  answeredOn: Date | null;
  agreedOtherwise: boolean;
  today: Date;
}): RenewalRequestStanding {
  const min = input.requestMinDays;
  const deemed = input.deemedAcceptanceDays;
  const lastDayToRequest =
    input.endDay !== null && min !== null
      ? addDays(input.endDay, -min.value)
      : null;
  const lastDayToRefuse =
    input.reachedInsurerOn !== null && deemed !== null
      ? addDays(input.reachedInsurerOn, deemed.value)
      : null;
  const facts = {
    article: (min ?? deemed)?.article ?? null,
    instrument: (min ?? deemed)?.instrument ?? null,
    lastDayToRequest: isoOrNull(lastDayToRequest),
    lastDayToRefuse: null as string | null,
    requestedOn: isoOrNull(input.requestedOn),
    reachedInsurerOn: isoOrNull(input.reachedInsurerOn),
    answer: input.answer,
    answeredOn: isoOrNull(input.answeredOn),
    agreedOtherwise: input.agreedOtherwise,
    lateRefusalOn: null as string | null,
    lawAppliesFrom: null as string | null,
  };
  const as = (
    state: RenewalRequestState,
    more: Partial<RenewalRequestStanding> = {},
  ): RenewalRequestStanding => ({ state, ...facts, ...more });

  if (min === null || deemed === null || input.endDay === null) {
    return as('NO_FIGURE');
  }
  if (input.lineCode === COMPULSORY_MOTOR_LINE_CODE) {
    return as('NOT_DERIVED_COMPULSORY');
  }
  const lawFrom = min.effectiveFrom ?? deemed.effectiveFrom;
  if (
    lawFrom !== null &&
    input.concludedOn !== null &&
    input.concludedOn.getTime() < lawFrom.getTime()
  ) {
    return as('BEFORE_THE_LAW', { lawAppliesFrom: iso(lawFrom) });
  }
  if (input.requestedOn === null) return as('NO_REQUEST');
  if (input.agreedOtherwise) return as('AGREED_OTHERWISE');
  if (input.requestedOn.getTime() > lastDayToRequest!.getTime()) {
    return as('REQUEST_LATE');
  }
  if (input.reachedInsurerOn === null) return as('NOT_YET_WITH_INSURER');

  const withPeriod = { lastDayToRefuse: iso(lastDayToRefuse!) };
  const timely =
    input.answeredOn !== null &&
    input.answeredOn.getTime() <= lastDayToRefuse!.getTime();
  if (input.answer === 'REFUSED' && timely) return as('REFUSED', withPeriod);
  if (input.answer === 'ACCEPTED') return as('ACCEPTED', withPeriod);
  if (input.today.getTime() > lastDayToRefuse!.getTime()) {
    return as('DEEMED_ACCEPTED', {
      ...withPeriod,
      lateRefusalOn:
        input.answer === 'REFUSED' ? isoOrNull(input.answeredOn) : null,
    });
  }
  // A refusal recorded with a day after the last day cannot exist before that day has come.
  return as('AWAITING_INSURER', withPeriod);
}

// ─── Item 4 — the terms a notice may carry ───────────────────────────────────────────────────

export const NOTICE_TERM_ROWS_MAX = 50;
export const NOTICE_TERM_NAME_MAX = 120;
export const NOTICE_TERM_ITEM_MAX = 200;

/**
 * 🔴 A NOTICE IS NEVER REWRITTEN, SO WHAT GOES INTO IT IS CHECKED BEFORE.
 *
 * Its limits and sums are a NAME and an AMOUNT each. A name is a short label with no long run of
 * digits in it (a telephone or an account typed where «لكل حادث» belongs would be kept for good in
 * a row nobody can correct), and an amount is a decimal STRING — a JSON number has already been
 * through a floating-point value by the time it arrives. Says which part is wrong, or null.
 */
export function unreadableNoticeTerms(
  terms: {
    sumsInsured?: unknown;
    limits?: unknown;
    namedPerils?: readonly unknown[];
    extensions?: readonly unknown[];
  },
  rules: { money: RegExp; noLongDigitRun: RegExp },
): 'sumsInsured' | 'limits' | 'namedPerils' | 'extensions' | null {
  for (const field of ['sumsInsured', 'limits'] as const) {
    const value = terms[field];
    if (value === undefined) continue;
    if (value === null || typeof value !== 'object' || Array.isArray(value))
      return field;
    const rows = Object.entries(value as Record<string, unknown>);
    if (rows.length > NOTICE_TERM_ROWS_MAX) return field;
    for (const [name, amount] of rows) {
      const label = name.trim();
      if (
        label.length === 0 ||
        label.length > NOTICE_TERM_NAME_MAX ||
        !rules.noLongDigitRun.test(label) ||
        typeof amount !== 'string' ||
        !rules.money.test(amount)
      )
        return field;
    }
  }
  for (const field of ['namedPerils', 'extensions'] as const) {
    for (const item of terms[field] ?? []) {
      if (
        typeof item !== 'string' ||
        item.trim().length === 0 ||
        item.length > NOTICE_TERM_ITEM_MAX ||
        !rules.noLongDigitRun.test(item)
      )
        return field;
    }
  }
  return null;
}

// ─── Item 7 — what changed ───────────────────────────────────────────────────────────────────

export type TermChange =
  /** Both sides are known and equal. */
  | 'SAME'
  | 'BETTER'
  | 'WORSE'
  /** Both sides are texts and they differ: a person reads them. */
  | 'CHANGED'
  /** One side is not recorded: nothing is judged. */
  | 'UNKNOWN';

export type TermKind =
  | 'PREMIUM'
  | 'DEDUCTIBLE'
  | 'SUM_INSURED'
  | 'LIMIT'
  | 'PERIL'
  | 'EXTENSION'
  | 'EXCLUSIONS';

export interface TermRow {
  kind: TermKind;
  /** The policy's own Arabic word for a limit, a sum insured, a peril or an extension. */
  word: string | null;
  old: string | null;
  offered: string | null;
  change: TermChange;
}

export interface TermsSide {
  premium: Prisma.Decimal | null;
  deductible: Prisma.Decimal | null;
  limits: Record<string, string>;
  sumsInsured: Record<string, string>;
  namedPerils: string[];
  extensions: string[];
  exclusions: string | null;
}

/** A stored `{ word: amount }` object, read defensively: anything else is no amounts at all. */
export function amountsOf(value: unknown): Record<string, string> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [word, amount] of Object.entries(
    value as Record<string, unknown>,
  )) {
    if (typeof amount === 'string' || typeof amount === 'number') {
      out[word] = String(amount);
    }
  }
  return out;
}

const isAmount = (text: string): boolean => /^-?\d+(\.\d+)?$/.test(text.trim());

/** Higher is better for cover; lower is better for what the customer pays. */
function amountChange(
  old: string | null,
  offered: string | null,
  higherIsBetter: boolean,
): TermChange {
  if (old === null || offered === null) return 'UNKNOWN';
  if (!isAmount(old) || !isAmount(offered)) {
    return old.trim() === offered.trim() ? 'SAME' : 'CHANGED';
  }
  const order = compareMoney(offered, old);
  if (order === 0) return 'SAME';
  return order > 0 === higherIsBetter ? 'BETTER' : 'WORSE';
}

const money = (value: Prisma.Decimal | null): string | null =>
  value === null ? null : formatMoney(value);

const amountText = (text: string | undefined): string | null =>
  text === undefined ? null : isAmount(text) ? formatMoney(text) : text;

function amountRows(
  kind: 'LIMIT' | 'SUM_INSURED',
  old: Record<string, string>,
  offered: Record<string, string> | null,
): TermRow[] {
  const words = [
    ...Object.keys(old),
    ...Object.keys(offered ?? {}).filter((w) => !(w in old)),
  ];
  return words.map((word) => {
    const before = old[word];
    const after = offered?.[word];
    let change: TermChange;
    if (offered === null) change = 'UNKNOWN';
    else if (before === undefined) change = 'BETTER';
    // A cover the old policy had and the offer does not name is a cover taken away.
    else if (after === undefined) change = 'WORSE';
    else change = amountChange(before, after, true);
    return {
      kind,
      word,
      old: amountText(before),
      offered: offered === null ? null : amountText(after),
      change,
    };
  });
}

function listRows(
  kind: 'PERIL' | 'EXTENSION',
  old: readonly string[],
  offered: readonly string[] | null,
): TermRow[] {
  const words = [...old, ...(offered ?? []).filter((w) => !old.includes(w))];
  return words.map((word) => {
    const had = old.includes(word);
    const has = offered?.includes(word) ?? false;
    return {
      kind,
      word,
      old: had ? word : null,
      offered: offered === null ? null : has ? word : null,
      change:
        offered === null
          ? 'UNKNOWN'
          : had && has
            ? 'SAME'
            : had
              ? 'WORSE'
              : 'BETTER',
    };
  });
}

function exclusionsChange(
  old: string | null,
  offered: string | null,
): TermChange {
  const before = (old ?? '').trim();
  const after = (offered ?? '').trim();
  if (before === after) return 'SAME';
  // An exclusion where there was none is cover taken away; the reverse is cover given back.
  if (before === '') return 'WORSE';
  if (after === '') return 'BETTER';
  return 'CHANGED';
}

/**
 * The old terms beside the offered ones, row by row.
 *
 * `offered` is NULL while the insurer's notice carries no terms: every row then reads UNKNOWN on
 * its offered side, and nothing is judged worse.
 */
export function compareTerms(
  old: TermsSide,
  offered: TermsSide | null,
): TermRow[] {
  const rows: TermRow[] = [
    {
      kind: 'PREMIUM',
      word: null,
      old: money(old.premium),
      offered: money(offered?.premium ?? null),
      change: amountChange(
        old.premium?.toString() ?? null,
        offered?.premium?.toString() ?? null,
        false,
      ),
    },
    ...amountRows('SUM_INSURED', old.sumsInsured, offered?.sumsInsured ?? null),
    ...amountRows('LIMIT', old.limits, offered?.limits ?? null),
    ...listRows('PERIL', old.namedPerils, offered?.namedPerils ?? null),
    ...listRows('EXTENSION', old.extensions, offered?.extensions ?? null),
    {
      kind: 'DEDUCTIBLE',
      word: null,
      old: money(old.deductible),
      offered: money(offered?.deductible ?? null),
      change: amountChange(
        old.deductible?.toString() ?? null,
        offered?.deductible?.toString() ?? null,
        false,
      ),
    },
  ];
  if (offered !== null) {
    rows.push({
      kind: 'EXCLUSIONS',
      word: null,
      old: old.exclusions,
      offered: offered.exclusions,
      change: exclusionsChange(old.exclusions, offered.exclusions),
    });
  } else {
    rows.push({
      kind: 'EXCLUSIONS',
      word: null,
      old: old.exclusions,
      offered: null,
      change: 'UNKNOWN',
    });
  }
  return rows;
}

export const termsAreWorse = (rows: readonly TermRow[]): boolean =>
  rows.some((row) => row.change === 'WORSE');

/** The kinds of term that got worse, once each, in the order the comparison lists them. */
export function worseKinds(rows: readonly TermRow[]): TermKind[] {
  return [
    ...new Set(rows.filter((r) => r.change === 'WORSE').map((r) => r.kind)),
  ];
}

// ─── Item 7 again — the consecutive years of one contract ────────────────────────────────────

/** One year of a contract, as the chain needs it. Oldest first when handed in. */
export interface ChainLink {
  policyId: string;
  insurerId: string;
  inceptionDay: Date | null;
  endDay: Date | null;
  /** How this policy came to be: by a renewal of the one before it, recorded here. */
  viaRenewalOf: string | null;
  /**
   * Whether the renewal that produced this policy rested on the group-medical exemption of
   * art. 15/د/2 — read off the exemption row of that renewal's own request, never assumed.
   */
  viaGroupMedicalExemption: boolean;
}

export type ChainBreak =
  /** No renewal record ties this policy to one before it: the chain starts here. */
  | 'NO_RECORD_BEFORE'
  /** The year before was with another insurer. */
  | 'ANOTHER_INSURER'
  /** Cover stopped between the two: the new year began after the old one ended. */
  | 'GAP_IN_COVER'
  /** A date the count needs is not recorded. */
  | 'DATE_NOT_RECORDED';

export interface RenewalChain {
  /**
   * Consecutive contract years with the SAME insurer that end with the policy being renewed,
   * that one included. One where no earlier year is tied to it.
   */
  consecutiveYears: number;
  /** Why the count stops where it does. */
  stoppedBy: ChainBreak;
  /**
   * Renewals in a row, ending with the one that produced the policy being renewed, that each
   * rested on the group-medical exemption. A renewal for which quotations were gathered, or that
   * rested on another exemption, ends this count: the instruction limits the years the EXEMPTION
   * is used in a row, not the years with one insurer.
   */
  exemptRenewalsInARow: number;
}

/** The longest gap that still reads as cover continuing: the new year starts the next day. */
const CONTINUOUS_COVER_MAX_GAP_DAYS = 1;

/**
 * Walks back from the policy being renewed (`links[0]`) through the policies each was a renewal
 * of. `links` is NEWEST FIRST: `links[i + 1]` is the policy `links[i]` renewed.
 *
 * ⛔ A year is counted only where a recorded renewal ties it to the next one, the insurer is the
 * same, and cover did not stop between them. A policy of the same customer on the same line that
 * no renewal record ties to this one is NOT counted, however alike it looks.
 */
export function renewalChain(links: readonly ChainLink[]): RenewalChain {
  let years = 1;
  let exempt = 0;
  let exemptRunOpen = true;
  const done = (stoppedBy: ChainBreak): RenewalChain => ({
    consecutiveYears: years,
    stoppedBy,
    exemptRenewalsInARow: exempt,
  });
  for (let i = 0; i + 1 < links.length; i += 1) {
    const current = links[i];
    const previous = links[i + 1];
    if (current.viaRenewalOf !== previous.policyId) {
      return done('NO_RECORD_BEFORE');
    }
    if (current.insurerId !== previous.insurerId) {
      return done('ANOTHER_INSURER');
    }
    if (current.inceptionDay === null || previous.endDay === null) {
      return done('DATE_NOT_RECORDED');
    }
    if (
      daysBetween(previous.endDay, current.inceptionDay) >
      CONTINUOUS_COVER_MAX_GAP_DAYS
    ) {
      return done('GAP_IN_COVER');
    }
    years += 1;
    if (exemptRunOpen && current.viaGroupMedicalExemption) exempt += 1;
    else exemptRunOpen = false;
  }
  return done('NO_RECORD_BEFORE');
}

/**
 * Art. 15/د/2 — a group medical renewal is exempt «لمدة لا تزيد على ثلاث سنوات متتالية».
 *
 * What is counted is what the register can PROVE: renewals in a row, with the same insurer and
 * with cover that did not stop, that each rested on this exemption. Where the chain is broken
 * the count restarts, and the years before the break are the declaration's, as they always were.
 */
export function groupMedicalYearsLeft(
  chain: RenewalChain,
  maxYears: number | null,
): number | null {
  if (maxYears === null) return null;
  return Math.max(0, maxYears - chain.exemptRenewalsInARow);
}

// ─── Item 8 — outcomes ───────────────────────────────────────────────────────────────────────

export const RENEWAL_LOST_REASONS = [
  'PRICE',
  'COVER',
  'SERVICE',
  'MOVED_TO_ANOTHER_BROKER',
  'WENT_DIRECT_TO_INSURER',
  'INSURER_REFUSED',
  'RISK_ENDED',
  'CUSTOMER_UNREACHABLE',
  'OTHER',
] as const;

/** The least a written note may be, where a note is asked for. */
export const RENEWAL_NOTE_MIN_LENGTH = 10;

export function renewedOutcome(
  oldInsurerId: string,
  newInsurerId: string,
): 'RENEWED_SAME_INSURER' | 'RENEWED_OTHER_INSURER' {
  return oldInsurerId === newInsurerId
    ? 'RENEWED_SAME_INSURER'
    : 'RENEWED_OTHER_INSURER';
}

// ─── Item 10 — the next step ─────────────────────────────────────────────────────────────────

export type RenewalNextStep =
  /** Art. 16/م — the customer has not been told his end date. */
  | 'TELL_END_DATE'
  /** The insurer wishes to renew and the customer has not been told (art. 15/ن). */
  | 'TELL_CUSTOMER_OF_INTENT'
  /** The insurer's notice is due and none is recorded. */
  | 'RECORD_INSURER_NOTICE'
  /** Worse terms or a changed risk: new quotations are asked for. */
  | 'REQUEST_NEW_QUOTATIONS'
  /** The renewal is worked through its opportunity. */
  | 'FOLLOW_OPPORTUNITY'
  /** A new policy was issued for it, or the end has passed: say how it ended. */
  | 'RECORD_OUTCOME'
  /** It ended. */
  | 'NONE';

export function renewalNextStep(input: {
  open: boolean;
  endDateTold: boolean;
  insurerNotice: InsurerNoticeState;
  customerIntent: CustomerIntentNoticeState;
  requiresRemarketing: boolean;
  /** The renewal opportunity already has a request for quotations. */
  quotationsRequested: boolean;
  /** The renewal opportunity has a policy issued for it. */
  newPolicyIssued: boolean;
  endPassed: boolean;
}): RenewalNextStep {
  if (!input.open) return 'NONE';
  if (input.newPolicyIssued || input.endPassed) return 'RECORD_OUTCOME';
  if (!input.endDateTold) return 'TELL_END_DATE';
  if (input.customerIntent === 'DUE' || input.customerIntent === 'OVERDUE') {
    return 'TELL_CUSTOMER_OF_INTENT';
  }
  if (input.insurerNotice === 'NEVER_CAME') return 'RECORD_INSURER_NOTICE';
  if (input.requiresRemarketing && !input.quotationsRequested) {
    return 'REQUEST_NEW_QUOTATIONS';
  }
  return 'FOLLOW_OPPORTUNITY';
}

// ─── Item 10 again — the renewal rate ────────────────────────────────────────────────────────

export interface RateCounts {
  renewedSameInsurer: number;
  renewedOtherInsurer: number;
  lost: number;
  notWanted: number;
  /** Ended before module 18 recorded how: counted apart, in no rate. */
  endedWithNoOutcome: number;
}

/**
 * Renewed over everything that ended with a recorded outcome, as a whole percentage — or NULL
 * where nothing ended, because 0% of nothing is not a rate.
 *
 * ⛔ «Not wanted» stays in the denominator: a customer who did not want to renew is a renewal the
 * office did not make, and leaving him out would flatter the figure.
 */
export function renewalRatePercent(counts: RateCounts): number | null {
  const renewed = counts.renewedSameInsurer + counts.renewedOtherInsurer;
  const ended = renewed + counts.lost + counts.notWanted;
  if (ended === 0) return null;
  return Math.round((renewed * 100) / ended);
}
