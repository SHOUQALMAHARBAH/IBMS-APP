import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lookupOptional } from '../i18n/translations';
import { CHART_PROBLEMS, ACCOUNT_KINDS } from './ledger-api';
import { LEDGER_EVENT_KINDS, LEDGER_PARTS } from './ledger-words';

const LEDGER = join(__dirname, '../../../api/src/modules/ledger');
const source = (file: string) => readFileSync(join(LEDGER, file), 'utf8');
const ar = (key: string) => lookupOptional('AR', key);

/** `KEY: 'word'` pairs of one map in the api's own file. */
function words(file: string, map: string): Record<string, string> {
  const text = source(file);
  const start = text.indexOf(`export const ${map}`);
  expect(start, map).toBeGreaterThanOrEqual(0);
  const body = text.slice(start, text.indexOf('\n};', start));
  return Object.fromEntries(
    [...body.matchAll(/^\s+([A-Z_]+):\s*'([^']+)'/gm)].map((m) => [m[1], m[2]]),
  );
}

/** Module 14 — a movement is called one thing on the screen and on the paper the office prints. */
describe('the words of the ledger', () => {
  it('every kind of movement is worded, as the api prints it', () => {
    const printed = words('posting-words.ts', 'EVENT_WORD');
    expect(Object.keys(printed).sort()).toEqual([...LEDGER_EVENT_KINDS].sort());
    for (const [kind, word] of Object.entries(printed))
      expect(ar(`m14lEvent_${kind}`), kind).toBe(word);
  });

  it('and every part of one', () => {
    const printed = words('posting-words.ts', 'PART_WORD');
    expect(Object.keys(printed).sort()).toEqual([...LEDGER_PARTS].sort());
    for (const [part, word] of Object.entries(printed))
      expect(ar(`m14lPart_${part}`), part).toBe(word);
  });

  it('the kinds of account are the words an Excel file is read by', () => {
    const read = words('chart-import.config.ts', 'ACCOUNT_KIND_WORD');
    const key = {
      ASSET: 'Asset',
      LIABILITY: 'Liability',
      EQUITY: 'Equity',
      INCOME: 'Income',
      EXPENSE: 'Expense',
    };
    expect(Object.keys(read)).toEqual([...ACCOUNT_KINDS]);
    for (const kind of ACCOUNT_KINDS)
      expect(ar(`m14sKind${key[kind]}`), kind).toBe(read[kind]);
  });

  it('every reason a line of the file is refused for is one the screen has a sentence for', () => {
    const text = source('chart-import.config.ts');
    const start = text.indexOf('export type ChartRowProblem');
    const union = text.slice(start, text.indexOf(';', start));
    expect([...union.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1])).toEqual([
      ...CHART_PROBLEMS,
    ]);
  });
});
