import { describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

vi.setConfig({ testTimeout: 30_000 });

/**
 * MODULE 3 ITEM 5 — NO PRICE, PREMIUM, SCORE OR RECOMMENDATION READS A CUSTOMER'S DISABILITY.
 *
 * The whole api is read and only the files below may name the table, its service or its rule. A
 * premium calculation that wanted the fact would have to appear here first, by name.
 */
const API_SRC = join(__dirname, '..', '..');

const MAY_NAME_IT = [
  // Module 11: the permission's name alone, so that the audit screen names no customer beside such a row.
  'modules/audit-trail/audit-disclosure.config.ts',
  // Module 11: the word such a row is filed under, and nothing about anybody.
  'modules/audit/audit-vocabulary.ts',
  'modules/customer/customer-disability.controller.ts',
  'modules/customer/customer-disability.service.ts',
  // Registers the three classes and reads nothing.
  'modules/customer/customer.module.ts',
  'modules/customer/dto/customer-disability.dto.ts',
  // Module 11: the table's name in the list of what an office's copy of its own data holds.
  'modules/office-export/office-export.config.ts',
  // Module 11: his own copy of his data, handed to him by the data-protection officer. Nothing else
  // may read what these three open.
  'modules/pdpl/customer-copy.config.ts',
  'modules/pdpl/dsr-handling.service.ts',
  'repositories/customer-copy.repository.ts',
  // Module 11: a replaced report is deleted seven days after another replaced it.
  'modules/record-life/record-deletion.service.ts',
  // Closing stage 1: the name of the permission that opens what is graded highest in an application.
  'modules/office-form/filled-answers.service.ts',
  // The permission's name and the encrypted column's name, never a value.
  'modules/rbac/new-permission-mark.config.ts',
  'modules/security/encrypted-fields.ts',
  // The name of that number of days.
  'modules/sla/sla-registry.config.ts',
  // The table's name, among those a blocked customer's record is kept out of.
  'prisma/blocked-record-scope.ts',
  'repositories/customer-disability.repository.ts',
  'repositories/record-deletion.repository.ts',
  // The day a report was replaced, which is how that record is named on a screen, and nothing else of it.
  'repositories/record-names.repository.ts',
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name.endsWith('.ts') && !name.includes('.spec.')) out.push(path);
  }
  return out;
}

const strip = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const SOURCES = walk(API_SRC).map((file) => ({
  file: relative(API_SRC, file).split(sep).join('/'),
  code: strip(readFileSync(file, 'utf8')),
}));

describe('nothing but its own screen reads a disability', () => {
  it('names every api file that mentions it, and there is no other', () => {
    expect(
      SOURCES.filter((s) => /customer.?disabilit|medicalReport/i.test(s.code))
        .map((s) => s.file)
        // The refusal codes' own catalogue holds the words of a refusal, not the fact.
        .filter((f) => !f.endsWith('domain-refusal-codes.ts'))
        // Nor does the table of every field and its grade: names, and no value of anybody.
        .filter((f) => !f.startsWith('modules/field-grade/'))
        .sort(),
    ).toEqual([...MAY_NAME_IT].sort());
  });

  it('really reads the files where a premium, a score and a recommendation are worked out', () => {
    for (const word of ['premium', 'riskProfile', 'recommendedCoverageLines'])
      expect(
        SOURCES.some((s) => s.code.includes(word)),
        word,
      ).toBe(true);
  });
});
