import { UnprocessableEntityException } from '@nestjs/common';
import { refusal } from './domain-refusal-codes';

/** A row of a list the provider keeps that he has stopped, as somebody tried to choose it. */
export interface StoppedRow {
  /** What a record holds of the row: its id, its code or its name. */
  value: string;
  nameAr: string;
}

/**
 * A stopped row is chosen nowhere. What already holds it keeps it: a value the record had before
 * this save is not a new choice.
 */
export function refuseStopped(
  stopped: readonly StoppedRow[],
  held: readonly (string | null | undefined)[] = [],
): void {
  const chosen = stopped.find((row) => !held.includes(row.value));
  if (chosen === undefined) return;
  throw new UnprocessableEntityException(
    refusal(
      'REFERENCE_ROW_IS_STOPPED',
      `"${chosen.nameAr}" was stopped by the platform provider and may not be chosen for a new record.`,
      { الاسم: chosen.nameAr },
    ),
  );
}
