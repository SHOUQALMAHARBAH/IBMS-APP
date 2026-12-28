/**
 * MODULE 12 part 1 — what the complaints REGISTER adds to a complaint (CBJ Instructions 9/2026
 * art. 15/س and 17/أ/9): its serial, the way it arrived, who complained when that is not the
 * customer, and which of the three levels it has reached.
 *
 * Kept apart from `complaint.config.ts` so the complaint's own view — and the fixtures that build
 * it by hand — stay exactly as they were; a complaint is sent with `register` beside it.
 */

/** Art. 15/س: «سواء لديه أو لدى شركة التأمين أو البنك المركزي» — in that order. */
export const COMPLAINT_LEVELS = ['OFFICE', 'INSURER', 'CENTRAL_BANK'] as const;
export type ComplaintLevelName = (typeof COMPLAINT_LEVELS)[number];

export const COMPLAINT_CHANNELS = [
  'IN_PERSON',
  'PHONE',
  'EMAIL',
  'LETTER',
  'WEBSITE',
  'THROUGH_INSURER',
  'THROUGH_CENTRAL_BANK',
  'OTHER',
] as const;
export type ComplaintChannelName = (typeof COMPLAINT_CHANNELS)[number];

export function levelRank(level: ComplaintLevelName): number {
  return COMPLAINT_LEVELS.indexOf(level);
}

/**
 * The year a complaint's serial belongs to: the calendar year in the office's own day. One
 * zone, named once — the migration numbered the complaints already on record with the same one.
 */
export const REGISTER_TIME_ZONE = 'Asia/Amman';

export function registerYear(at: Date): number {
  return Number(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: REGISTER_TIME_ZONE,
      year: 'numeric',
    }).format(at),
  );
}

/**
 * The office's own day at an instant, as the date column stores a day (midnight UTC). ⚠️ Between
 * midnight and three in the morning in Jordan the UTC day is still yesterday: a rule written on
 * `Date.now()` refused «today» for those hours.
 */
export function registerDay(at: Date): Date {
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: REGISTER_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
  return new Date(`${day}T00:00:00.000Z`);
}

/** «2026/7» — the year, then the number within it. Null on a row that was never numbered. */
export function complaintSerialText(
  year: number | null,
  number: number | null,
): string | null {
  return year === null || number === null ? null : `${year}/${number}`;
}

export interface ComplaintRegisterRow {
  serialYear: number | null;
  serialNumber: number | null;
  channel: string | null;
  complainantName: string | null;
  complainantRelation: string | null;
  complainantContact: string | null;
  levelReached: string;
  levelMoves: Array<{
    id: string;
    fromLevel: string;
    toLevel: string;
    movedOn: Date;
    documentId: string | null;
    paperReference: string | null;
    note: string | null;
    recordedByUserId: string;
    recordedAt: Date;
  }>;
}

export interface ComplaintRegisterView {
  serial: string | null;
  serialYear: number | null;
  serialNumber: number | null;
  /** Null on a complaint recorded before the register asked: the screen says so. */
  channel: string | null;
  complainantIsCustomer: boolean;
  complainantName: string | null;
  complainantRelation: string | null;
  complainantContact: string | null;
  levelReached: string;
  /** The levels above the one reached — what the move panel may offer. Empty at the top. */
  levelsAbove: string[];
  levelMoves: Array<{
    id: string;
    fromLevel: string;
    toLevel: string;
    movedOn: string;
    hasPaper: boolean;
    paperReference: string | null;
    note: string | null;
    recordedByUserId: string;
    recordedByName: string | null;
    recordedAt: string;
  }>;
}

export function complaintRegisterView(
  row: ComplaintRegisterRow,
  names: ReadonlyMap<string, string>,
): ComplaintRegisterView {
  const reached = row.levelReached as ComplaintLevelName;
  return {
    serial: complaintSerialText(row.serialYear, row.serialNumber),
    serialYear: row.serialYear,
    serialNumber: row.serialNumber,
    channel: row.channel,
    complainantIsCustomer: row.complainantName === null,
    complainantName: row.complainantName,
    complainantRelation: row.complainantRelation,
    complainantContact: row.complainantContact,
    levelReached: row.levelReached,
    levelsAbove: COMPLAINT_LEVELS.filter(
      (level) => levelRank(level) > levelRank(reached),
    ),
    levelMoves: [...row.levelMoves]
      .sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime())
      .map((move) => ({
        id: move.id,
        fromLevel: move.fromLevel,
        toLevel: move.toLevel,
        movedOn: move.movedOn.toISOString().slice(0, 10),
        hasPaper: move.documentId !== null,
        paperReference: move.paperReference,
        note: move.note,
        recordedByUserId: move.recordedByUserId,
        recordedByName: names.get(move.recordedByUserId) ?? null,
        recordedAt: move.recordedAt.toISOString(),
      })),
  };
}
