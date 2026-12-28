import { appendFileSync } from 'node:fs';
import type { INestApplication } from '@nestjs/common';
import type { Request, Response } from 'express';
import { rawPrisma } from '../tenant-prisma';
import {
  isOwnFieldName,
  isOwnRecordId,
  mayStandInTheTrail,
} from '../../src/modules/audit/audit-safe-value';

/**
 * OWNER DECISION 240/1, ON EVERY ROUTE A SPEC DRIVES: NOTHING A PERSON TYPED STANDS IN THE AUDIT TRAIL.
 *
 * Every e2e spec here already sends names, addresses, reasons and numbers through the product's own
 * routes. So the whole suite is the planted-values test: each text of each request is remembered, each
 * audit row written while the request ran is read back whole — every column of it — and a text that is
 * found in one fails the spec at its very end, after its own clean-up (`trail-verdict.setup.ts`). A route written next month is covered by its own
 * spec, on the day that spec is written.
 *
 * `AUDIT_WATCH_OUT=<file>` also writes down which routes answered with a success.
 */
interface Row {
  id: string;
  entry: Record<string, unknown>;
}

/** Below this, a text is only ever found whole: «ok» inside another word is not a finding. */
const LONG_ENOUGH = 9;

export class AuditWatch {
  private readonly typed = new Set<string>();
  private readonly seen = new Set<string>();
  private readonly found = new Set<string>();
  private readonly running = new Set<Promise<void>>();

  /** The request's texts, once its body has been read by whichever parser read it. */
  readonly middleware = (
    req: Request,
    res: Response,
    next: () => void,
  ): void => {
    const since = new Date(Date.now() - 1000);
    res.once('finish', () => {
      this.remember(req.body);
      this.remember(req.query);
      const file = (req as Request & { file?: { originalname: string } }).file;
      this.remember(file?.originalname);
      if (req.method === 'GET' && this.typed.size === 0) return;
      const read = this.sweep(since);
      this.running.add(read);
      void read.finally(() => this.running.delete(read));
      const out = process.env.AUDIT_WATCH_OUT;
      const { route: matched } = req as { route?: { path?: unknown } };
      const route = matched?.path;
      if (out && req.method !== 'GET' && typeof route === 'string') {
        appendFileSync(out, `${req.method} ${route} ${res.statusCode}\n`);
      }
    });
    next();
  };

  remember(value: unknown): void {
    if (typeof value === 'string') {
      const text = value.trim();
      // «100» is a page size as often as it is the end of a card: `audit-safe-value.spec.ts` holds that one.
      const long = /^\d+$/.test(text) ? 5 : 3;
      if (text.length >= long && !isOurs(text)) this.typed.add(text);
    } else if (typeof value === 'number') {
      if (value > 99_999_999) this.typed.add(String(value));
    } else if (Array.isArray(value)) value.forEach((v) => this.remember(v));
    else if (value !== null && typeof value === 'object')
      Object.values(value).forEach((v) => this.remember(v));
  }

  private codes?: Promise<{ code: string }[]>;

  private async sweep(since: Date): Promise<void> {
    const rows = await rawPrisma.$queryRaw<Row[]>`
      SELECT "id", to_jsonb(a) AS "entry" FROM "AuditLogEntry" a
       WHERE "occurredAt" >= ${since}`;
    // A permission's code is ours, and a role's change says which. It is chosen from a list, not typed.
    this.codes ??= rawPrisma.permission.findMany({ select: { code: true } });
    for (const { code } of await this.codes) this.typed.delete(code);
    for (const { id, entry } of rows) {
      if (this.seen.has(id)) continue;
      this.seen.add(id);
      // The office's own name for a role, kept as it stood. It is about no person, and here a spec names
      // its role and its employee by the same words.
      delete entry.actorRoleNames;
      for (const text of plantsIn(entry, this.typed)) {
        this.found.add(
          `${String(entry.action)} ${String(entry.entityType)}: «${text}» in ${JSON.stringify(entry.afterValue ?? entry.beforeValue).slice(0, 300)}`,
        );
      }
    }
  }

  async finish(): Promise<string[]> {
    await Promise.all(this.running);
    return [...this.found];
  }
}

/** A date, an id, an amount, one of our words or the name of a field: it says nothing about anybody. */
const isOurs = (text: string): boolean =>
  mayStandInTheTrail('', text) || isOwnRecordId(text) || isOwnFieldName(text);

/** Every text of `typed` that stands anywhere in `entry`: as a value, as a key, or inside either. */
export function plantsIn(entry: unknown, typed: ReadonlySet<string>): string[] {
  const strings: string[] = [];
  const collect = (value: unknown): void => {
    if (typeof value === 'string') strings.push(value);
    else if (typeof value === 'number') strings.push(String(value));
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value !== null && typeof value === 'object') {
      for (const [key, inner] of Object.entries(value)) {
        strings.push(key);
        collect(inner);
      }
    }
  };
  collect(entry);
  const whole = new Set(strings);
  // «Corrected» stands inside our own `fieldsCorrected`, and that says nothing.
  const theirs = strings.filter((s) => !isOurs(s));
  return [...typed].filter(
    (text) =>
      whole.has(text) ||
      (text.length >= LONG_ENOUGH && theirs.some((s) => s.includes(text))),
  );
}

const findings: string[] = [];

/** Everything the watches of this spec file found, once. */
export const takeTrailFindings = (): string[] => findings.splice(0);

/**
 * Puts the watch on an app that is about to start. ⚠️ `close` never throws: a spec closes its app first
 * and removes its offices after, and a finding must not leave them behind for the next spec.
 */
export function watchTheTrail(app: INestApplication): AuditWatch {
  const watch = new AuditWatch();
  app.use(watch.middleware);
  const close = app.close.bind(app) as () => Promise<void>;
  app.close = async () => {
    findings.push(...(await watch.finish()));
    await close();
  };
  return watch;
}
