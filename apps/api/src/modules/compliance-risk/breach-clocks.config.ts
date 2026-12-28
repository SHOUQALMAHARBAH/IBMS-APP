import type { IncidentNoticeParty, LegalValue } from '@ibms/db';

/**
 * MODULE 11 item 10 — the two notices of a personal-data breach, counted from its discovery: the
 * people concerned first, then the Unit, when serious harm is likely.
 *
 * The hours are rows of the legal-values register (`BREACH_NOTICE_PEOPLE_HOURS`,
 * `BREACH_NOTICE_UNIT_HOURS`), never numbers here. Lateness is SAID and holds nothing back: a
 * notice given late is still given.
 */
export const BREACH_HOUR_CODES = {
  people: 'BREACH_NOTICE_PEOPLE_HOURS',
  unit: 'BREACH_NOTICE_UNIT_HOURS',
} as const;

export interface BreachHours {
  people: number | null;
  unit: number | null;
}
/** The two figures in force on the day of a discovery. */
export type BreachHoursAt = (at: Date) => BreachHours;

interface HistoryReader {
  history(code: string): Promise<LegalValue[]>;
}

/** Two reads for a whole register, each incident then measured by the figure of its own day. */
export async function readBreachHours(
  legalValues: HistoryReader,
): Promise<BreachHoursAt> {
  const [people, unit] = await Promise.all([
    legalValues.history(BREACH_HOUR_CODES.people),
    legalValues.history(BREACH_HOUR_CODES.unit),
  ]);
  const at = (rows: LegalValue[], day: Date): number | null => {
    const row = rows.find(
      (r) =>
        r.correctedAt === null &&
        // The law states these two, so only the provider's own row counts.
        r.organizationId === null &&
        r.effectiveFrom <= day &&
        (r.effectiveTo === null || r.effectiveTo > day),
    );
    return row?.numericValue == null ? null : Number(row.numericValue);
  };
  return (day) => ({ people: at(people, day), unit: at(unit, day) });
}

/** Whether the clocks run at all, and if not, what they wait for. */
export type BreachClockState =
  'NO_DISCOVERY_TIME' | 'WAITING_FOR_ANSWER' | 'NOT_LIKELY' | 'RUNNING';

export type BreachClockStanding =
  'NOT_COUNTED' | 'OPEN' | 'OVERDUE' | 'GIVEN_IN_TIME' | 'GIVEN_LATE';

export interface BreachClock {
  hours: number | null;
  dueAt: string | null;
  givenAt: string | null;
  standing: BreachClockStanding;
}

export interface BreachClocksView {
  state: BreachClockState;
  people: BreachClock;
  unit: BreachClock;
}

const HOUR_MS = 60 * 60 * 1000;

/** The first notice to a party is the one that is on time or late; a later one adds to it. */
export function firstNoticeAt(
  notices: readonly { party: IncidentNoticeParty; givenAt: Date }[],
  party: IncidentNoticeParty,
): Date | null {
  return notices
    .filter((n) => n.party === party)
    .reduce<Date | null>(
      (first, n) => (first === null || n.givenAt < first ? n.givenAt : first),
      null,
    );
}

export function breachClocks(
  incident: {
    discoveredAt: Date | null;
    seriousHarmLikely: boolean | null;
    notices: readonly { party: IncidentNoticeParty; givenAt: Date }[];
  },
  now: Date,
  hoursAt: BreachHoursAt,
): BreachClocksView {
  const { discoveredAt, seriousHarmLikely, notices } = incident;
  const state: BreachClockState =
    discoveredAt === null
      ? 'NO_DISCOVERY_TIME'
      : seriousHarmLikely === null
        ? 'WAITING_FOR_ANSWER'
        : seriousHarmLikely
          ? 'RUNNING'
          : 'NOT_LIKELY';
  const hours =
    discoveredAt === null
      ? { people: null, unit: null }
      : hoursAt(discoveredAt);

  const clock = (
    allowed: number | null,
    party: IncidentNoticeParty,
  ): BreachClock => {
    const given = firstNoticeAt(notices, party);
    const givenAt = given?.toISOString() ?? null;
    if (
      discoveredAt === null ||
      allowed === null ||
      seriousHarmLikely === false
    ) {
      return { hours: allowed, dueAt: null, givenAt, standing: 'NOT_COUNTED' };
    }
    const due = discoveredAt.getTime() + allowed * HOUR_MS;
    const standing: BreachClockStanding =
      given === null
        ? now.getTime() > due
          ? 'OVERDUE'
          : 'OPEN'
        : given.getTime() > due
          ? 'GIVEN_LATE'
          : 'GIVEN_IN_TIME';
    return {
      hours: allowed,
      dueAt: new Date(due).toISOString(),
      givenAt,
      standing,
    };
  };

  return {
    state,
    people: clock(hours.people, 'PEOPLE_CONCERNED'),
    unit: clock(hours.unit, 'DATA_PROTECTION_UNIT'),
  };
}
