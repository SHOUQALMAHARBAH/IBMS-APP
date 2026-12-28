import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";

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

export interface Ledger {
  lines: LedgerLine[];
  /** The numbers of the lines that cannot be read. The others are applied all the same. */
  broken: number[];
}

/**
 * A line cut short by a stopped machine stops nobody else's erasure: it is skipped, named, and the
 * command ends with an error so that somebody looks. Its record was written again by the next night.
 */
export function readLedger(text: string): Ledger {
  const seen = new Map<string, LedgerLine>();
  const broken: number[] = [];
  text.split("\n").forEach((line, i) => {
    if (line.trim() === "") return;
    try {
      const row = JSON.parse(line) as LedgerLine;
      seen.set(`${row.kind}:${row.recordId}`, row);
    } catch {
      broken.push(i + 1);
    }
  });
  return { lines: [...seen.values()], broken };
}

export async function reapplyErasures(
  db: Pick<PrismaClient, "$transaction">,
  lines: readonly LedgerLine[],
): Promise<{ applied: number; already: number }> {
  let applied = 0;
  // A right taken away on the database itself is in no copy of it: a restored one lets the api's role make
  // temporary tables again, and the migration that took it away does not run twice.
  await db.$transaction((tx) =>
    tx.$executeRawUnsafe(
      `DO $$ BEGIN EXECUTE format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', current_database()); END $$`,
    ),
  );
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
    throw new Error(
      "ERASURE_LEDGER_PATH is not set: there is no list to read. Do not open the system.",
    );
  }
  const { lines, broken } = readLedger(await readFile(path, "utf8"));
  const db = new PrismaClient();
  try {
    const { applied, already } = await reapplyErasures(db, lines);
    console.log(
      `Records in the list: ${lines.length}. Erased again: ${applied}. Already erased or not in this copy: ${already}.`,
    );
    if (broken.length > 0) {
      throw new Error(
        `Lines that cannot be read: ${broken.join(", ")}. Every other line was applied. Look at the list before the system opens.`,
      );
    }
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
