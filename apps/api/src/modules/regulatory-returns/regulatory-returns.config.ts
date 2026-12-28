/**
 * MODULE 12 parts 2 and 3 — the arithmetic of the training register and of what the Central Bank
 * is given (CBJ Instructions 9/2026 art. 15/ل، م، ص, 18/أ, 19/أ/6, 21/أ/10).
 *
 * Pure functions, so each boundary the module is asked about has a fixture on both sides of it:
 * 31 December and 1 January, four months after a year end that falls on the 31st, the third
 * insurer, the ninth month.
 *
 * ⛔ NOTHING HERE BLOCKS. Every result is a fact for a screen to show: a shortfall is declared,
 * a late paper is declared, a concentrated book asks for its reasons — and the office goes on.
 *
 * ⚠️ AND NO FIGURE OF THE LAW IS WRITTEN HERE. The fifteen hours, the four months, the forty-five
 * days and the year come in as arguments, read by the service from the legal-values register.
 * What IS here are the office-facing defaults the law does not give, each named as that and each
 * recorded as a question in `docs/questions-for-owner-module-12.md`.
 */

import { Prisma } from '@ibms/db';

/** How long before the year ends the counter starts to alert. Ours, not the law's. */
export const TRAINING_ALERT_DAYS_BEFORE_YEAR_END = 90;

/** The month of idleness from which a licensed line alerts (the brief: «from month nine»). */
export const IDLE_LINE_ALERT_FROM_MONTHS = 9;

export const TRAINING_KINDS = [
  'PROFESSIONAL',
  'AML',
  'SECURITY_AWARENESS',
] as const;
export type TrainingKindName = (typeof TRAINING_KINDS)[number];

export const SUBMISSION_KINDS = [
  'FINAL_ACCOUNTS',
  'BROKERAGE_STATEMENT',
  'PI_POLICY',
  'ASSOCIATION_MEMBERSHIP',
  'FEES_PROOF',
] as const;
export type SubmissionKindName = (typeof SUBMISSION_KINDS)[number];

/** Art. 18/أ's five items, in the article's own order. */
export const SUBMISSION_ARTICLE: Record<SubmissionKindName, string> = {
  FINAL_ACCOUNTS: 'المادة ١٨/أ/١',
  BROKERAGE_STATEMENT: 'المادة ١٨/أ/٢',
  PI_POLICY: 'المادة ١٨/أ/٣',
  ASSOCIATION_MEMBERSHIP: 'المادة ١٨/أ/٤',
  FEES_PROOF: 'المادة ١٨/أ/٥',
};

export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Midnight UTC of a calendar day — every date in this module is a DAY, compared as one. */
export function day(year: number, month: number, dayOfMonth: number): Date {
  return new Date(Date.UTC(year, month - 1, dayOfMonth));
}

export function dayFromIso(value: string): Date {
  return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

/**
 * `months` calendar months after a day, clamped to the month's last day: four months after
 * 31 October is 28 (or 29) February, never 3 March.
 */
export function addMonths(date: Date, months: number): Date {
  const total = date.getUTCFullYear() * 12 + date.getUTCMonth() + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return day(
    year,
    month,
    Math.min(date.getUTCDate(), daysInMonth(year, month)),
  );
}

/** Whole months that have fully passed from `from` to `to` — never negative. */
export function wholeMonthsBetween(from: Date, to: Date): number {
  if (to.getTime() <= from.getTime()) return 0;
  let months =
    (to.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (to.getUTCMonth() - from.getUTCMonth());
  if (addMonths(from, months).getTime() > to.getTime()) months -= 1;
  return Math.max(0, months);
}

// ── Part 2 item 7 — the fifteen hours, on the CALENDAR year ─────────────────────────────────

export interface CountableCourse {
  /** The day the course ended — the day its hours are counted on. Null is counted nowhere. */
  endsOn: Date | null;
  hours: number | null;
  withdrawn: boolean;
}

export interface TrainingStanding {
  year: number;
  required: number;
  done: number;
  /** What is still owed for the year — zero once the hours are done, never negative. */
  left: number;
  short: boolean;
  /** The year is over and the hours were not done: declared, never blocked. */
  yearEndedShort: boolean;
  /** Inside the last days of the year, the year not over, hours still owed. */
  alert: boolean;
  daysLeftInYear: number;
}

/**
 * A course counts in the calendar year its LAST day falls in: one that ends on 31 December is
 * that year's, one that ends on 1 January is the next year's — whenever it began.
 */
export function hoursInYear(
  courses: readonly CountableCourse[],
  year: number,
): number {
  let total = 0;
  for (const course of courses) {
    if (course.withdrawn || course.endsOn === null || course.hours === null) {
      continue;
    }
    if (course.endsOn.getUTCFullYear() === year) total += course.hours;
  }
  return Math.round(total * 100) / 100;
}

export function trainingStanding(
  courses: readonly CountableCourse[],
  year: number,
  required: number,
  today: Date,
): TrainingStanding {
  const done = hoursInYear(courses, year);
  const left = Math.max(0, Math.round((required - done) * 100) / 100);
  const lastDay = day(year, 12, 31);
  const daysLeftInYear = daysBetween(today, lastDay);
  const short = left > 0;
  return {
    year,
    required,
    done,
    left,
    short,
    yearEndedShort: short && daysLeftInYear < 0,
    alert:
      short &&
      daysLeftInYear >= 0 &&
      daysLeftInYear <= TRAINING_ALERT_DAYS_BEFORE_YEAR_END &&
      today.getUTCFullYear() === year,
    daysLeftInYear,
  };
}

// ── Part 3 item 8 — the final accounts' due date ────────────────────────────────────────────

/**
 * The last day of the financial year the office calls `year` — the one that ENDS in that
 * calendar year. A year end of 29 February in a year without one is 28 February.
 */
export function financialYearEnd(
  year: number,
  endMonth: number,
  endDay: number,
): Date {
  return day(year, endMonth, Math.min(endDay, daysInMonth(year, endMonth)));
}

/** Art. 18/أ/1: «خلال مدة لا تتجاوز أربع أشهر من نهاية السنة المالية» — the last day allowed. */
export function finalAccountsDueOn(yearEnd: Date, months: number): Date {
  return addMonths(yearEnd, months);
}

export type SubmissionStatus = 'SENT' | 'SENT_LATE' | 'NOT_SENT' | 'OVERDUE';

/**
 * Where one yearly item stands. An item whose text gives no date is only SENT or NOT_SENT — it
 * is never called late, because nothing we hold says when it is due.
 */
export function submissionStatus(
  firstSentOn: Date | null,
  dueOn: Date | null,
  today: Date,
): SubmissionStatus {
  if (firstSentOn !== null) {
    return dueOn !== null && firstSentOn.getTime() > dueOn.getTime()
      ? 'SENT_LATE'
      : 'SENT';
  }
  return dueOn !== null && today.getTime() > dueOn.getTime()
    ? 'OVERDUE'
    : 'NOT_SENT';
}

// ── Part 3 item 10 — fewer than three insurers, or concentration (art. 15/م) ────────────────

/*
 * Art. 15/م: «وإذا قل عدد الشركات التي يتعامل معها عن ثلاث شركات خلال العام». The three is the
 * legal-values row `MIN_INSURERS_PER_YEAR` and is HANDED IN — no literal of it lives here
 * (decision 123). With no row in force nothing is called «fewer than»: a figure nobody holds
 * is not judged against.
 */

export interface InsurerShareInput {
  insurerId: string;
  /** Money: read as a decimal, never as a floating-point number (money-decimal-jod). */
  premium: Prisma.Decimal | string | number;
}

export interface ConcentrationStanding {
  insurerCount: number;
  fewerThanThree: boolean;
  /** Each insurer's share of the year's premium, in percent, two decimals; largest first. */
  shares: { insurerId: string; sharePercent: number }[];
  topSharePercent: number | null;
  /** The office's own percentage — null while it has set none. */
  thresholdPercent: number | null;
  /** True only against the OFFICE's percentage; with none set, concentration is not judged. */
  concentrated: boolean;
  reasonsAsked: boolean;
}

export function concentrationStanding(
  insurers: readonly InsurerShareInput[],
  thresholdPercent: number | null,
  minInsurers: number | null,
): ConcentrationStanding {
  const total = insurers.reduce(
    (sum, row) => sum.plus(row.premium),
    new Prisma.Decimal(0),
  );
  const shares = insurers
    .map((row) => ({
      insurerId: row.insurerId,
      // A share is a percentage, not money: two decimals, half up, then a plain number.
      sharePercent: total.greaterThan(0)
        ? new Prisma.Decimal(row.premium)
            .div(total)
            .mul(100)
            .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
            .toNumber()
        : 0,
    }))
    .sort(
      (a, b) =>
        b.sharePercent - a.sharePercent ||
        a.insurerId.localeCompare(b.insurerId),
    );
  const topSharePercent = shares.length > 0 ? shares[0].sharePercent : null;
  // A year with no business at all is not «fewer than three»: there is nothing to explain.
  const fewerThanThree =
    minInsurers !== null &&
    insurers.length > 0 &&
    insurers.length < minInsurers;
  const concentrated =
    thresholdPercent !== null &&
    topSharePercent !== null &&
    topSharePercent > thresholdPercent;
  return {
    insurerCount: insurers.length,
    fewerThanThree,
    shares,
    topSharePercent,
    thresholdPercent,
    concentrated,
    reasonsAsked: fewerThanThree || concentrated,
  };
}

// ── Part 3 item 11 — a licensed line with no business (art. 21/أ/10) ────────────────────────

export interface IdleLineStanding {
  /** The day the idleness is counted from: the last contract, or the day the line was licensed. */
  countedFrom: Date;
  hadBusiness: boolean;
  monthsIdle: number;
  alert: boolean;
  /** The article's own period has passed. Declared; nothing is blocked. */
  reachedLegalPeriod: boolean;
}

export function idleLineStanding(
  lastContractOn: Date | null,
  licensedOn: Date,
  today: Date,
  legalMonths: number,
): IdleLineStanding {
  const countedFrom = lastContractOn ?? licensedOn;
  const monthsIdle = wholeMonthsBetween(countedFrom, today);
  return {
    countedFrom,
    hadBusiness: lastContractOn !== null,
    monthsIdle,
    alert: monthsIdle >= IDLE_LINE_ALERT_FROM_MONTHS,
    reachedLegalPeriod: monthsIdle >= legalMonths,
  };
}

// ── Part 3 item 12 — a renewal notice later than the article's days (art. 19/أ/6) ───────────

/** How many days before the contract's end the notice came. Negative: it came after the end. */
export function renewalNoticeDaysBeforeEnd(
  contractEndsOn: Date,
  noticeReceivedOn: Date,
): number {
  return daysBetween(noticeReceivedOn, contractEndsOn);
}

export function renewalNoticeIsLate(
  contractEndsOn: Date,
  noticeReceivedOn: Date,
  minDays: number,
): boolean {
  return renewalNoticeDaysBeforeEnd(contractEndsOn, noticeReceivedOn) < minDays;
}

// ── Part 3 item 9 — the year a contract is counted in ───────────────────────────────────────

/**
 * A contract is counted in the calendar year its cover BEGINS; one with no start date recorded
 * is counted in the year it was entered. Ours (a question), and said on the statement.
 */
export function contractYear(
  inceptionDate: Date | null,
  createdAt: Date,
): number {
  return (inceptionDate ?? createdAt).getUTCFullYear();
}

export function contractDay(inceptionDate: Date | null, createdAt: Date): Date {
  const source = inceptionDate ?? createdAt;
  return day(
    source.getUTCFullYear(),
    source.getUTCMonth() + 1,
    source.getUTCDate(),
  );
}
