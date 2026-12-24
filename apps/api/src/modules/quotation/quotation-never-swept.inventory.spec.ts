import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { CATEGORY_RESOLUTIONS } from '../pdpl/retention-resolution.config';

/**
 * NO QUOTATION IS EVER DELETED OR SWEPT, EXPIRED OR NOT — module 6 item 9, the owner's own
 * sentence, as an inventory over the source rather than a hope.
 *
 * Module 6 gave a quotation a validity date. A date that ends is exactly what a later hand turns
 * into a sweep: a nightly job that removes «expired» rows, a retention trigger keyed on the end
 * of validity, a status that hides the row from the comparison. Her ruling is that an ended
 * validity WARNS the employee who accepts the quotation and asks for the company's confirmation,
 * and does nothing else. So this spec holds three absences, each with its non-vacuity floor:
 *
 *   1. no code in the api, its scripts or the seed deletes a quotation or one of its versions;
 *   2. no scheduled job reads the validity date at all;
 *   3. the retention notice still counts a quotation from the CLIENT'S REFUSAL and from nothing
 *      else — the validity date is not its trigger.
 *
 * ⚠️ What this cannot see is a raw SQL `DELETE`; the migrations are read for that separately
 * below. The behavioural half — an expired quotation is still listed, still compared and can
 * still be accepted — is `module-6-quotation-validity.e2e-spec.ts`.
 */
const API_ROOT = join(__dirname, '..', '..', '..');
const REPO_ROOT = join(API_ROOT, '..', '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name.endsWith('.ts') && !name.includes('.spec.')) out.push(path);
  }
  return out;
}

/** Comments are not code: this file's own header would otherwise match every pattern below. */
function strip(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

const SOURCES = [
  ...walk(join(API_ROOT, 'src')),
  ...walk(join(API_ROOT, 'scripts')),
  ...walk(join(REPO_ROOT, 'packages', 'db', 'prisma')).filter(
    (f) => !f.includes(`${sep}migrations${sep}`),
  ),
].map((file) => ({
  file: relative(REPO_ROOT, file).split(sep).join('/'),
  code: strip(readFileSync(file, 'utf8')),
}));

describe('no quotation is ever deleted or swept', () => {
  it('no code deletes a quotation or a quotation version', () => {
    const DELETES =
      /\b(quotation|quotationVersion)\s*\.\s*(delete|deleteMany)\s*\(/;
    expect(
      SOURCES.filter((s) => DELETES.test(s.code)).map((s) => s.file),
    ).toEqual([]);
    // Non-vacuity: the delegate really is spelled this way where quotations are WRITTEN.
    expect(
      SOURCES.some((s) =>
        /\bquotation\s*\.\s*(create|update)\s*\(/.test(s.code),
      ),
    ).toBe(true);
  });

  it('no migration deletes from the quotation tables', () => {
    const dir = join(REPO_ROOT, 'packages', 'db', 'prisma', 'migrations');
    const offenders: string[] = [];
    let read = 0;
    for (const name of readdirSync(dir)) {
      const file = join(dir, name, 'migration.sql');
      try {
        const sql = readFileSync(file, 'utf8').replace(/^\s*--.*$/gm, '');
        read += 1;
        if (/DELETE\s+FROM\s+"Quotation(Version)?"/i.test(sql))
          offenders.push(name);
      } catch {
        // not a migration directory (the lock file)
      }
    }
    expect(offenders).toEqual([]);
    expect(read).toBeGreaterThan(200);
  });

  it('no scheduled job reads the validity date', () => {
    const scheduled = SOURCES.filter((s) => s.code.includes('@Cron('));
    expect(
      scheduled.filter((s) => /validUntil/.test(s.code)).map((s) => s.file),
    ).toEqual([]);
    // Non-vacuity, both halves: there ARE scheduled jobs, and the date IS read somewhere.
    expect(scheduled.length).toBeGreaterThan(5);
    expect(SOURCES.some((s) => /validUntil/.test(s.code))).toBe(true);
  });

  it('the retention notice counts a quotation from the refusal, never from its validity', () => {
    const quotation = CATEGORY_RESOLUTIONS.filter(
      (r) => r.recordCategory === 'Quotation',
    );
    expect(quotation).toHaveLength(1);
    expect(quotation[0].triggerColumn).toBe(
      'rfq.opportunity.clientDecision.decidedAt',
    );
    expect(JSON.stringify(quotation[0])).not.toContain('validUntil');
  });
});
