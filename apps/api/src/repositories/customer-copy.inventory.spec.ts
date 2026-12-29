import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  COPY_NOTES,
  COPY_SECTIONS,
} from '../modules/pdpl/customer-copy.config';
import { HIS_PAPERS } from './customer-copy.repository';

/**
 * MODULE 11 ITEM 12 — what a customer's own copy may never be built from. A file handed to him that
 * showed a suspicion, a screening or a rating, or another person, is a wrong nobody can take back,
 * so the source itself is read: a table nobody reads cannot leak.
 */
const strip = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const code = (path: string) =>
  strip(readFileSync(join(__dirname, path), 'utf8'));
const SOURCE = code('customer-copy.repository.ts');

const NEVER = [
  /suspicio/i,
  /screening/i,
  /alert/i,
  /watchlist/i,
  /riskRating/i,
  /ultimateBeneficialOwner|beneficialOwner/i,
  /insuredPerson/i,
  /riskLevel/i,
  /enhancedDueDiligence/i,
  /auditLogEntry/i,
];

describe("the customer's copy", () => {
  it.each(NEVER)('never reads %s', (word) => {
    expect(SOURCE).not.toMatch(word);
    expect(code('../modules/pdpl/customer-copy.config.ts')).not.toMatch(word);
  });

  it('really reads a file that names its tables, so the block above can fail', () => {
    const tables = [...SOURCE.matchAll(/\bc\.([a-zA-Z]+)\.find/g)].map(
      (m) => m[1],
    );
    expect(tables).toContain('customer');
    expect(tables).toContain('policy');
    expect(tables.length).toBeGreaterThan(20);
    expect(`${SOURCE} c.suspicionReport.findMany`).toMatch(NEVER[0]);
  });

  it('names no paper of the compliance work', () => {
    for (const kind of HIS_PAPERS) {
      expect(kind).not.toMatch(/SUSPICION|KYC|SCREENING|AML|EXPORT/);
    }
  });

  it('prints one fixed list of sheets, and says of none that something was held back', () => {
    expect(new Set(COPY_SECTIONS).size).toBe(COPY_SECTIONS.length);
    for (const line of [...COPY_NOTES, ...COPY_SECTIONS]) {
      expect(line).not.toMatch(/اشتباه|فحص|عقوبات|مخاطر|استُثني|حُجب/);
    }
  });
});
