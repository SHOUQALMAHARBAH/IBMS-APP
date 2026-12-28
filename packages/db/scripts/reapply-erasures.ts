import { readFile } from 'node:fs/promises';
import { PrismaClient } from '@prisma/client';

/**
 * AFTER A RESTORE, BEFORE THE SYSTEM OPENS — `npm run db:erasures:reapply`.
 *
 * A backup taken before a customer was erased brings him back. This reads the list kept outside the
 * database (`ERASURE_LEDGER_PATH`: office, kind and record id, no identity) and applies each erasure
 * again. It runs as the database's owner; the api's role cannot call what it calls.
 */
export interface LedgerLine {
  organizationId: string;
  kind: string;
  recordId: string;
}

export function readLedger(text: string): LedgerLine[] {
  const seen = new Map<string, LedgerLine>();
  text.split('\n').forEach((line, i, all) => {
    if (line.trim() === '') return;
    try {
      const row = JSON.parse(line) as LedgerLine;
      seen.set(`${row.kind}:${row.recordId}`, row);
    } catch {
      // Only the last line can be half written. A broken line anywhere else is a damaged list.
      if (all.slice(i + 1).some((rest) => rest.trim() !== '')) {
        throw new Error(`Line ${i + 1} of the list cannot be read. Nothing was applied.`);
      }
    }
  });
  return [...seen.values()];
}

export async function reapplyErasures(
  db: Pick<PrismaClient, '$transaction'>,
  lines: readonly LedgerLine[],
): Promise<{ applied: number; already: number }> {
  let applied = 0;
  for (const line of lines) {
    const did = await db.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ did: boolean }[]>`
        SELECT "erasure_private"."apply_again"(${line.organizationId}, ${line.kind}, ${line.recordId}) AS did`;
      return row.did;
    });
    if (did) applied += 1;
  }
  return { applied, already: lines.length - applied };
}

async function main(): Promise<void> {
  const path = process.env.ERASURE_LEDGER_PATH?.trim();
  if (!path) {
    throw new Error('ERASURE_LEDGER_PATH is not set: there is no list to read. Do not open the system.');
  }
  const lines = readLedger(await readFile(path, 'utf8'));
  const db = new PrismaClient();
  try {
    const { applied, already } = await reapplyErasures(db, lines);
    console.log(`Records in the list: ${lines.length}. Erased again: ${applied}. Already erased or not in this copy: ${already}.`);
  } finally {
    await db.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err: Error) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
