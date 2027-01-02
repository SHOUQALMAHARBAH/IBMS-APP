/** A row of a list the provider keeps, as a screen that names old records reads it. */
export interface MaybeStopped {
  /** Stopped by the provider: it names what a record holds already and is offered to nobody else. */
  stopped?: true;
}

/** What a box offers: the rows in use, and the stopped ones this record already holds. */
export function offeredRows<T extends MaybeStopped>(
  rows: readonly T[],
  held: (row: T) => boolean = () => false,
): T[] {
  return rows.filter((row) => !row.stopped || held(row));
}

/** The office's list with what the record holds beside it, each row once. */
export function withHeld<T extends { id: string }>(
  rows: readonly T[],
  held: readonly T[],
): T[] {
  return [
    ...rows,
    ...held.filter((row) => !rows.some((listed) => listed.id === row.id)),
  ];
}
