import { mkdir, open, readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { ErasureRepository } from '../../repositories/erasure.repository';

export interface LedgerStanding {
  /** Whether this installation names a place outside its database for the list. */
  kept: boolean;
  /** Erased records of this office the list does not hold yet. */
  waiting: number;
}

/**
 * OWNER DECISION 240/2 — «نسخة احتياطية مستعادة لا تعيده».
 *
 * The ids of what was erased, one JSON line each and no identity, in a file OUTSIDE the database:
 * a list inside it goes back in time with the restore it is meant to survive. Where that file lives is
 * the hosting decision's (`docs/go-live-list.md`); until `ERASURE_LEDGER_PATH` names one, this answers
 * `kept: false` and the disposal screen says so.
 *
 * `npm run db:erasures:reapply` reads it back.
 */
@Injectable()
export class ErasureLedgerService {
  private readonly logger = new Logger(ErasureLedgerService.name);

  constructor(private readonly repo: ErasureRepository) {}

  private get path(): string | null {
    return process.env.ERASURE_LEDGER_PATH?.trim() || null;
  }

  async standing(): Promise<LedgerStanding> {
    const missing = await this.missing();
    return { kept: this.path !== null, waiting: missing.length };
  }

  /** Appends whatever the file does not hold, read from the file itself: a lost file is written again. */
  async writeMissing(): Promise<number> {
    const path = this.path;
    if (path === null) return 0;
    const missing = await this.missing();
    if (missing.length === 0) return 0;
    await mkdir(dirname(path), { recursive: true });
    // A line cut short by a stopped machine is closed first, or the next one would be glued to it.
    const cut = await this.endsMidLine(path);
    const file = await open(path, 'a', 0o600);
    try {
      await file.appendFile(
        (cut ? '\n' : '') +
          missing
            .map(
              (r) =>
                `${JSON.stringify({ organizationId: r.organizationId, kind: r.kind, recordId: r.recordId, erasedAt: r.erasedAt.toISOString() })}\n`,
            )
            .join(''),
      );
      await file.sync();
    } finally {
      await file.close();
    }
    await this.repo.markLedgered(missing.map((r) => r.id));
    this.logger.log(`${missing.length} erased record(s) added to the list.`);
    return missing.length;
  }

  private async endsMidLine(path: string): Promise<boolean> {
    const text = await this.read(path);
    return text !== '' && !text.endsWith('\n');
  }

  private async read(path: string): Promise<string> {
    try {
      return await readFile(path, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return '';
      throw err;
    }
  }

  private async missing() {
    const held = await this.heldKeys();
    return (await this.repo.erasedRecords()).filter(
      (r) => !held.has(`${r.kind}:${r.recordId}`),
    );
  }

  private async heldKeys(): Promise<Set<string>> {
    if (this.path === null) return new Set();
    const text = await this.read(this.path);
    const keys = new Set<string>();
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue;
      try {
        const row = JSON.parse(line) as { kind: string; recordId: string };
        keys.add(`${row.kind}:${row.recordId}`);
      } catch {
        // A line cut short by a stopped machine. Its record is written again below.
      }
    }
    return keys;
  }
}
