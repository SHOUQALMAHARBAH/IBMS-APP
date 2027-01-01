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
  'commissionEarning',
  'premiumCollectionBy',
  'quoteResponseDays',
] as const;

/** Who reads the terms, and what for. Nobody here computes a date or an amount. */
const DECLARED_READERS: Record<string, string> = {
  // CLOSING STAGE 1 — «الأدوات»: the names of the columns, in Arabic and with their grade. No row is read.
  'modules/field-grade/record-words.ts':
    'the Arabic name of each column, never a value',
  'modules/field-grade/system-field-grades.ts':
    'the grade of each column, never a value',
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
  /*
   * MODULE 6 ITEM 4 (owner decision 211 part 3) — the company's own response time replaces the
   * office's 9 for THAT company's line of a request for quotes. Three files, one term, and no
   * money-side term in any of them: the test below asserts it for each.
   */
  'repositories/rfq.repository.ts':
    'quoteResponseDays ONLY — read from the agreement row in force when a request line is created, and stored on the line so an open request keeps the number it began with',
  'modules/rfq/rfq.service.ts':
    'quoteResponseDays ONLY — decides the line threshold: the agreement figure when there is one, else the request figure',
  'modules/rfq/rfq-package.service.ts':
    'quoteResponseDays ONLY — tells the sending screen where each company line threshold came from',
  // MODULE 8 item 7 («قرارات ٩ تشرين الأول» رقم ٧): the agreed period beside the law's; the earlier
  // of the two alerts, and a longer agreement never moves the law's date.
  'modules/finance/money-deadline.service.ts':
    'remittanceDays and remittanceFrom — the date the agreement gives, shown beside the date of art. 15/ي/١',
  // MODULE 9 items 3, 4 and 5 (owner decision 225): the commission is due, earned and settled as agreed.
  'modules/commission/commission-due.service.ts':
    'commissionPaymentDays — the date the agreement gives, beside the date of art. 19/أ/٢; the earlier one counts',
  'modules/commission/commission-settlement.service.ts':
    'commissionSettlementCycle — the period one settlement covers; monthly, and said so, where none is agreed',
  'repositories/commission-accrual.repository.ts':
    'commissionEarning — whether the first instalment paid earns all of the commission or each its share',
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
    expect(
      readers.get('repositories/insurer-performance.repository.ts'),
    ).toEqual(['quoteResponseDays']);
  });

  it('the three request-for-quotes readers touch the quote-response figure and NO money-side term', () => {
    for (const file of [
      'repositories/rfq.repository.ts',
      'modules/rfq/rfq.service.ts',
      'modules/rfq/rfq-package.service.ts',
    ]) {
      expect(readers.get(file), file).toEqual(['quoteResponseDays']);
    }
  });

  it('the commission module reads the commission’s own terms and none of the premium’s', () => {
    const terms = [...readers.entries()].filter(
      ([file]) =>
        file.startsWith('modules/commission/') ||
        file === 'repositories/commission-accrual.repository.ts',
    );
    expect(terms.length).toBe(3);
    for (const [file, hits] of terms) {
      expect(
        hits.every((t) => t.startsWith('commission')),
        file,
      ).toBe(true);
    }
  });
});
