/**
 * MODULE 16 — the arithmetic of an employee's file, a vacant post and the office's staff (CBJ
 * Instructions 9/2026 arts. 3/أ/1, 4/ز, 6, 7, 9/ج, 13/أ/2 and 22).
 *
 * Pure functions, so every boundary has a fixture on both sides of it.
 *
 * ⛔ NOTHING HERE SAYS «FIT» AND NOTHING HERE BLOCKS. The Central Bank approves; the system shows
 * which clause the file reaches and what it still lacks.
 *
 * ⚠️ AND NO FIGURE OF THE LAW IS WRITTEN HERE. Each comes in as an argument from the legal-values
 * register; what is here are the office-facing defaults the law does not give.
 */
import type {
  CbjApprovalStatus,
  ExamOutcome,
  ExperienceKind,
  InsuranceLineCategory,
  QualificationLevel,
  RegulatedCapacity,
} from '@ibms/db';
import type { Ladder, LadderLevel } from './fitness-ladder.config';

/** The office's own row of the durations table: how long before an end date the alert starts (239). */
export const STAFF_EXPIRY_ALERT_WORKFLOW = 'staff_approval_expiry_alert';

/** How long before a day of the vacancy clocks turns yellow. Ours; no instrument states it. */
export const VACANCY_CLOCK_ALERT_DAYS = 5;

/** The two lines of our catalogue the extra condition of 6/ب and 7/ب reaches. The third the
 *  article names — managing group pension funds — has no line of its own here. */
export const SPECIAL_LINE_CODES: readonly string[] = [
  'LIFE_PENSION_ANNUITY',
  'LIFE_SAVINGS_INVESTMENT',
];

/** Who art. 22/هـ and 22/و's yearly declaration are asked of (the brief, item 7). */
export const REGULATED_CAPACITIES: readonly RegulatedCapacity[] = [
  'NATURAL_BROKER',
  'BUSINESS_MANAGER',
  'PRACTITIONER',
];

const DAY_MS = 86_400_000;

export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** The same day so many months on; the last day of the month where that day does not exist. */
export function addMonths(date: Date, months: number): Date {
  const first = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1),
  );
  const last = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(
      first.getUTCFullYear(),
      first.getUTCMonth(),
      Math.min(date.getUTCDate(), last),
    ),
  );
}

// ── Item 2 — experience, counted ─────────────────────────────────────────────────────────

export interface ExperienceSpan {
  kind: ExperienceKind;
  category: InsuranceLineCategory;
  startsOn: Date;
  endsOn: Date | null;
}

/** Whole months of one span; both its days are worked, so the day after the last closes it. */
function monthsAndDays(from: Date, toInclusive: Date): [number, number] {
  const end = addDays(toInclusive, 1);
  let months =
    (end.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    (end.getUTCMonth() - from.getUTCMonth());
  if (addMonths(from, months).getTime() > end.getTime()) months -= 1;
  const rest = Math.round(
    (end.getTime() - addMonths(from, months).getTime()) / DAY_MS,
  );
  return [months, rest];
}

/** Months of one kind of work in one insurance type. Two jobs held at once count once. */
export function monthsOfExperience(
  spans: readonly ExperienceSpan[],
  kind: ExperienceKind,
  category: InsuranceLineCategory,
  today: Date,
): number {
  const own = spans
    .filter((s) => s.kind === kind && s.category === category)
    .map((s) => ({
      from: s.startsOn,
      to:
        s.endsOn === null || s.endsOn.getTime() > today.getTime()
          ? today
          : s.endsOn,
    }))
    .filter((s) => s.from.getTime() <= s.to.getTime())
    .sort((a, b) => a.from.getTime() - b.from.getTime());
  const merged: { from: Date; to: Date }[] = [];
  for (const span of own) {
    const last = merged.at(-1);
    if (last && span.from.getTime() <= addDays(last.to, 1).getTime()) {
      if (span.to.getTime() > last.to.getTime()) last.to = span.to;
    } else {
      merged.push({ ...span });
    }
  }
  let months = 0;
  let days = 0;
  for (const span of merged) {
    const [m, d] = monthsAndDays(span.from, span.to);
    months += m;
    days += d;
  }
  return months + Math.floor(days / 30);
}

/** Which steps of the ladder the recorded qualifications open. A later degree opens the earlier. */
export function levelsHeld(
  levels: readonly QualificationLevel[],
): Set<LadderLevel> {
  const held = new Set<LadderLevel>();
  if (levels.includes('POSTGRADUATE')) {
    held.add('POSTGRADUATE').add('DEGREE_OR_CERTIFICATE').add('SECONDARY');
  }
  if (levels.includes('BACHELOR')) {
    held.add('DEGREE_OR_CERTIFICATE').add('SECONDARY');
  }
  if (levels.includes('PROFESSIONAL_CERTIFICATE')) {
    held.add('DEGREE_OR_CERTIFICATE');
  }
  if (levels.includes('SECONDARY')) held.add('SECONDARY');
  return held;
}

export interface LadderOptionStanding {
  kind: ExperienceKind;
  clause: string;
  text: string;
  /** Null where the article names no minimum, or while the register holds no figure. */
  yearsAsked: number | null;
  monthsRecorded: number;
  /** The recorded file reaches this clause's figure. ⛔ Never «fit»: the Central Bank approves. */
  reached: boolean;
}

export interface LadderStepStanding {
  level: LadderLevel;
  clause: string;
  text: string;
  qualificationRecorded: boolean;
  options: LadderOptionStanding[];
}

export function ladderStanding(
  ladder: Ladder,
  levels: readonly QualificationLevel[],
  spans: readonly ExperienceSpan[],
  category: InsuranceLineCategory,
  figures: ReadonlyMap<string, number>,
  today: Date,
): LadderStepStanding[] {
  const held = levelsHeld(levels);
  return ladder.steps.map((step) => ({
    level: step.level,
    clause: step.clause,
    text: step.text,
    qualificationRecorded: held.has(step.level),
    options: step.options.map((option) => {
      const months = monthsOfExperience(spans, option.kind, category, today);
      const yearsAsked =
        option.yearsCode === null
          ? null
          : (figures.get(option.yearsCode) ?? null);
      const enough =
        option.yearsCode === null
          ? spans.some((s) => s.kind === option.kind && s.category === category)
          : yearsAsked !== null && months >= yearsAsked * 12;
      return {
        kind: option.kind,
        clause: option.clause,
        text: option.text,
        yearsAsked,
        monthsRecorded: months,
        reached: held.has(step.level) && enough,
      };
    }),
  }));
}

/** 6/ج and 7/ج — was he away longer than the article allows when he applied? */
export function interruptedTooLong(
  spans: readonly ExperienceSpan[],
  reference: Date,
  years: number,
): boolean {
  if (spans.length === 0) return false;
  const before = spans.filter(
    (s) => s.startsOn.getTime() <= reference.getTime(),
  );
  if (before.length === 0) return false;
  let last = before[0].endsOn ?? reference;
  for (const span of before) {
    const end = span.endsOn ?? reference;
    if (end.getTime() > last.getTime()) last = end;
  }
  return addMonths(last, years * 12).getTime() < reference.getTime();
}

// ── Item 4 — the exam ────────────────────────────────────────────────────────────────────

export interface ExamSitting {
  outcome: ExamOutcome;
  applicationOn: Date | null;
  happenedOn: Date;
}

export type ExamStanding =
  | { state: 'NOT_RECORDED' }
  | { state: 'PASSED'; on: Date }
  | { state: 'EXEMPT'; on: Date }
  | { state: 'MAY_SIT_AGAIN'; retakesLeft: number; until: Date | null }
  | { state: 'MUST_WAIT'; from: Date };

/**
 * Art. 9/ج. The first failure leaves two more sittings inside six months of the application;
 * after them, or after the six months, a new application waits a year from the last failure.
 */
export function examStanding(
  sittings: readonly ExamSitting[],
  figures: { retakes: number; windowMonths: number; waitMonths: number },
  today: Date,
): ExamStanding {
  const passed = sittings.find((s) => s.outcome === 'PASSED');
  if (passed) return { state: 'PASSED', on: passed.happenedOn };
  const exempt = sittings.find((s) => s.outcome === 'EXEMPT');
  if (exempt) return { state: 'EXEMPT', on: exempt.happenedOn };
  const failed = sittings
    .filter((s) => s.outcome === 'FAILED')
    .sort((a, b) => a.happenedOn.getTime() - b.happenedOn.getTime());
  const last = failed.at(-1);
  if (!last) return { state: 'NOT_RECORDED' };
  // The sittings of the application the last failure belongs to.
  const application = last.applicationOn;
  const ofIt = failed.filter(
    (s) => s.applicationOn?.getTime() === application?.getTime(),
  );
  const retakesLeft = figures.retakes - (ofIt.length - 1);
  const until =
    application === null ? null : addMonths(application, figures.windowMonths);
  if (retakesLeft > 0 && (until === null || until >= today)) {
    return { state: 'MAY_SIT_AGAIN', retakesLeft, until };
  }
  return {
    state: 'MUST_WAIT',
    from: addMonths(last.happenedOn, figures.waitMonths),
  };
}

// ── Item 5 — an end date ─────────────────────────────────────────────────────────────────

export type ExpiryState = 'NONE' | 'VALID' | 'ENDING' | 'ENDED';

/** The last day itself is still valid; the day after is not. */
export function hasEnded(expiresOn: Date | null, today: Date): boolean {
  return expiresOn !== null && expiresOn.getTime() < today.getTime();
}

/** `alertDays` has no default: it is the office's figure, read from its durations table. */
export function expiryState(
  expiresOn: Date | null,
  today: Date,
  alertDays: number,
): ExpiryState {
  if (expiresOn === null) return 'NONE';
  if (hasEnded(expiresOn, today)) return 'ENDED';
  return expiresOn.getTime() <= addDays(today, alertDays).getTime()
    ? 'ENDING'
    : 'VALID';
}

// ── Items 8–10 — a vacant post ───────────────────────────────────────────────────────────

/** `std:` or `off:` and the id — a standard line and an office's own never share a key. */
export function lineKey(line: {
  insuranceLineId: string | null;
  officeInsuranceLineId: string | null;
}): string {
  return line.insuranceLineId !== null
    ? `std:${line.insuranceLineId}`
    : `off:${line.officeInsuranceLineId}`;
}

export interface SubstitutePerson {
  capacity: RegulatedCapacity | null;
  approvalStatus: CbjApprovalStatus | null;
  left: boolean;
  branches: {
    insuranceLineId: string | null;
    officeInsuranceLineId: string | null;
    expiresOn: Date | null;
  }[];
}

export type SubstituteGap =
  | 'NO_SUBSTITUTE'
  | 'LEFT_THE_OFFICE'
  | 'NOT_A_MANAGER_OR_PRACTITIONER'
  | 'NOT_APPROVED'
  | 'LINES_MISSING';

/**
 * Art. 22/د — «معتمد في ذات نوع وفروع التأمين». The substitute counts only when he is approved
 * for EVERY line the post answered for; the insurance type follows from the line, so one line
 * short is not a match.
 */
export function substituteStanding(
  vacancyLineKeys: readonly string[],
  person: SubstitutePerson | null,
  today: Date,
): { covers: boolean; gap: SubstituteGap | null; missing: string[] } {
  const no = (gap: SubstituteGap, missing: string[] = []) => ({
    covers: false,
    gap,
    missing,
  });
  if (person === null) return no('NO_SUBSTITUTE');
  if (person.left) return no('LEFT_THE_OFFICE');
  if (
    person.capacity !== 'BUSINESS_MANAGER' &&
    person.capacity !== 'PRACTITIONER'
  ) {
    return no('NOT_A_MANAGER_OR_PRACTITIONER');
  }
  if (person.approvalStatus !== 'CURRENT') return no('NOT_APPROVED');
  const approved = new Set(
    person.branches.filter((b) => !hasEnded(b.expiresOn, today)).map(lineKey),
  );
  const missing = vacancyLineKeys.filter((key) => !approved.has(key));
  return missing.length > 0
    ? no('LINES_MISSING', missing)
    : { covers: true, gap: null, missing: [] };
}

export interface VacancyFigures {
  noticeDays: number;
  fillDays: number;
  extensionDays: number;
}

export type ClockState = 'DONE' | 'DONE_LATE' | 'RUNNING' | 'NEAR' | 'PASSED';

export interface VacancyClock {
  dueOn: Date;
  state: ClockState;
}

function clock(dueOn: Date, doneOn: Date | null, today: Date): VacancyClock {
  if (doneOn !== null) {
    return {
      dueOn,
      state: doneOn.getTime() <= dueOn.getTime() ? 'DONE' : 'DONE_LATE',
    };
  }
  if (today.getTime() > dueOn.getTime()) return { dueOn, state: 'PASSED' };
  return {
    dueOn,
    state:
      today.getTime() >= addDays(dueOn, -VACANCY_CLOCK_ALERT_DAYS).getTime()
        ? 'NEAR'
        : 'RUNNING',
  };
}

export interface VacancyDates {
  post: 'BUSINESS_MANAGER' | 'PRACTITIONER' | 'STAFF_MEMBER';
  vacantSince: Date;
  cbjNotifiedOn: Date | null;
  extensionDays: number | null;
  filledOn: Date | null;
}

/** Art. 22/ج's clocks. The filling clock is the manager's and the practitioner's only. */
export function vacancyClocks(
  vacancy: VacancyDates,
  figures: VacancyFigures,
  today: Date,
): {
  notice: VacancyClock;
  fill: VacancyClock | null;
  /** The last day of the longest term the article allows: the sixty and the thirty. */
  lastDay: Date;
  afterLastDay: boolean;
} {
  const lastDay = addDays(
    vacancy.vacantSince,
    figures.fillDays + figures.extensionDays,
  );
  return {
    notice: clock(
      addDays(vacancy.vacantSince, figures.noticeDays),
      vacancy.cbjNotifiedOn,
      today,
    ),
    fill:
      vacancy.post === 'STAFF_MEMBER'
        ? null
        : clock(
            addDays(
              vacancy.vacantSince,
              figures.fillDays + (vacancy.extensionDays ?? 0),
            ),
            vacancy.filledOn,
            today,
          ),
    lastDay,
    afterLastDay:
      vacancy.filledOn === null && today.getTime() > lastDay.getTime(),
  };
}

// ── Item 11 — the least staff ────────────────────────────────────────────────────────────

export interface StaffPerson {
  capacity: RegulatedCapacity | null;
  approvalStatus: CbjApprovalStatus | null;
  left: boolean;
}

/** The insurance-business manager is not counted (the brief, item 11). */
export function countsTowardMinimum(person: StaffPerson): boolean {
  return (
    !person.left &&
    person.approvalStatus === 'CURRENT' &&
    person.capacity !== 'BUSINESS_MANAGER'
  );
}

export interface StaffStanding {
  insuranceTypes: number;
  approvedAsked: number;
  approvedRecorded: number;
  approvedShort: number;
  /** Art. 13/أ/2 — approved employees against the office's branches. The manager IS one of them. */
  branches: number;
  approvedEmployees: number;
  branchesShort: number;
}

export function staffStanding(
  insuranceTypes: number,
  branches: number,
  people: readonly StaffPerson[],
): StaffStanding {
  const approvedAsked = Math.min(insuranceTypes, 2);
  const approvedRecorded = people.filter(countsTowardMinimum).length;
  const approvedEmployees = people.filter(
    (p) => !p.left && p.approvalStatus === 'CURRENT',
  ).length;
  return {
    insuranceTypes,
    approvedAsked,
    approvedRecorded,
    approvedShort: Math.max(0, approvedAsked - approvedRecorded),
    branches,
    approvedEmployees,
    branchesShort: Math.max(0, branches - approvedEmployees),
  };
}
