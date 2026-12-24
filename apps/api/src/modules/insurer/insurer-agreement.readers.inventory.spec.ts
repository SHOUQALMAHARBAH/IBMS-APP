import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * MODULE 5 — «NOTHING COMPUTES A REMITTANCE OR COMMISSION DEADLINE FROM THESE FIELDS YET».
 *
 * Her «done means», as an inventory rather than a promise. The agreement's durations are
 * RECORDED AND SHOWN; the day one of them starts deciding when money is due is module 7's, and
 * it must arrive as a decision — not as an import somebody added to a finance service because
 * the figure was conveniently there.
 *
 * So every file under `apps/api/src` that names one of the agreement's term columns is listed
 * here BY NAME, with what it does with it. A new reader fails this spec until it is declared,
 * and a declared file that stops reading fails it too (both directions), so the list cannot rot
 * into a list of files that once mattered.
 *
 * Comments are stripped before the scan: a file EXPLAINING why it does not read a term is not a
 * reader — the class of false positive this repository has recorded ten times.
 */

const SRC = join(__dirname, '..', '..');

const TERMS = [
  'remittanceDays',
  'remittanceBasis',
  'maxClientCreditDays',
  'commissionPaymentDays',
  'commissionSettlementCycle',
  'premiumCollectionBy',
  'quoteResponseDays',
] as const;

/** Who reads the terms, and what for. Nobody here computes a date or an amount. */
const DECLARED_READERS: Record<string, string> = {
  'repositories/insurer-agreement.repository.ts':
    'the type of the terms a version carries; writes them, reads them back whole',
  'modules/insurer/insurer-agreement.config.ts':
    'the view, and the comparison that decides whether a submission is a change',
  'modules/insurer/insurer-agreement.service.ts':
    'copies the request body into a version; nothing is derived',
  'modules/insurer/dto/record-insurer-agreement.dto.ts':
    'validates the shape of each term',
  'repositories/insurer-performance.repository.ts':
    'quoteResponseDays ONLY — the target the performance score compares a response time against, which is the read the retired InsurerSlaAgreement table existed for',
};

function strip(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\s\/\/ .*$/gm, '');
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name.endsWith('.ts') && !name.endsWith('.spec.ts')) out.push(path);
  }
  return out;
}

describe('who reads the insurer agreement’s terms', () => {
  const files = walk(SRC);
  const readers = new Map<string, string[]>();
  for (const file of files) {
    const source = strip(readFileSync(file, 'utf8'));
    const hits = TERMS.filter((t) => new RegExp(`\\b${t}\\b`).test(source));
    if (hits.length > 0) {
      readers.set(relative(SRC, file).split('\\').join('/'), hits);
    }
  }

  it('scanned the real source tree — an empty walk would pass everything below', () => {
    expect(files.length).toBeGreaterThan(500);
    expect(readers.size).toBeGreaterThan(0);
  });

  it('is EXACTLY the declared files — a new reader must be declared, with what it does', () => {
    expect([...readers.keys()].sort()).toEqual(
      Object.keys(DECLARED_READERS).sort(),
    );
  });

  it('the performance reader touches the quote-response figure and NO money-side term', () => {
    expect(readers.get('repositories/insurer-performance.repository.ts')).toEqual(
      ['quoteResponseDays'],
    );
  });

  it('⛔ no file under the finance modules names a term at all', () => {
    const FINANCE = [
      'modules/invoice/',
      'modules/receipt/',
      'modules/remittance/',
      'modules/commission/',
      'modules/bank-reconciliation/',
      'modules/client-funds/',
    ];
    const offenders = [...readers.keys()].filter((f) =>
      FINANCE.some((dir) => f.startsWith(dir)),
    );
    expect(offenders).toEqual([]);
    // Non-vacuity: the commission module really is where this spec thinks it is.
    expect(
      files.some((f) => f.includes(join('modules', 'commission') + '/')),
    ).toBe(true);
  });
});
