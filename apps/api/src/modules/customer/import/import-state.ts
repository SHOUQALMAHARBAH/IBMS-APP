import type { LegacyImportBatch } from '@ibms/db';

/** An import writes its progress every few rows. This long without a word, and the server that was
 * reading the file is gone. */
const SILENT_FOR_MS = 3 * 60_000;

export function stateOf(
  batch: Pick<LegacyImportBatch, 'finishedAt' | 'stoppedAt' | 'lastProgressAt'>,
  now = Date.now(),
): 'RUNNING' | 'FINISHED' | 'STOPPED' {
  if (batch.finishedAt) return 'FINISHED';
  if (batch.stoppedAt) return 'STOPPED';
  return now - batch.lastProgressAt.getTime() > SILENT_FOR_MS
    ? 'STOPPED'
    : 'RUNNING';
}
