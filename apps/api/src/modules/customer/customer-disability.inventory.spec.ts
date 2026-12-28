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
  'modules/customer/customer-disability.controller.ts',
  'modules/customer/customer-disability.service.ts',
  // Registers the three classes and reads nothing.
  'modules/customer/customer.module.ts',
  'modules/customer/dto/customer-disability.dto.ts',
  // Module 11: a replaced report is deleted seven days after another replaced it.
  'modules/record-life/record-deletion.service.ts',
  // The permission's name and the encrypted column's name, never a value.
  'modules/rbac/new-permission-mark.config.ts',
  'modules/security/encrypted-fields.ts',
  // The name of that number of days.
  'modules/sla/sla-registry.config.ts',
  'repositories/customer-disability.repository.ts',
  'repositories/record-deletion.repository.ts',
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
