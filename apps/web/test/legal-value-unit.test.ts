import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  LEGAL_VALUE_UNIT,
  legalFigureText,
} from '../lib/legal-value/legal-value-unit';
import { legalValueSentence } from '../lib/notification/legal-value-sentence';
import { translate } from '../lib/i18n/translations';

/**
 * 🔴 OWNER DECISION 252/12 — «الأرقام القانونية معها وحدتها: «٤ أشهر» لا «٤»»; and before it walk 2 row 55,
 * «القيمة القانونية بلا وحدة (٧ ماذا؟)». Every screen that shows a figure of the register takes it from here.
 */
/** Every member of the Prisma enum, read from the schema so the mirror cannot go stale. */
function schemaKinds(): string[] {
  const schema = readFileSync(
    join(
      __dirname,
      '..',
      '..',
      '..',
      'packages',
      'db',
      'prisma',
      'schema.prisma',
    ),
    'utf8',
  );
  const start = schema.indexOf('enum LegalValueKind {');
  expect(start, 'enum LegalValueKind is not in the schema').toBeGreaterThan(-1);
  const body = schema.slice(start, schema.indexOf('}', start));
  return body
    .split('\n')
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => /^[A-Z_]+$/.test(line));
}

const ar = (value: number | string, kind: string) =>
  legalFigureText(value, kind, 'AR');

describe('a legal figure and what it is counted in', () => {
  it('covers every member of the Prisma enum, in both directions', () => {
    const fromSchema = schemaKinds().sort();
    expect(fromSchema.length).toBe(10);
    expect(Object.keys(LEGAL_VALUE_UNIT).sort()).toEqual(fromSchema);
  });

  it('🔴 never a bare number, and the word agrees with its number', () => {
    expect(ar('4.000', 'MONTHS')).toBe('4 أشهر');
    expect(ar(1, 'MONTHS')).toBe('شهر واحد');
    expect(ar(2, 'MONTHS')).toBe('شهران');
    expect(ar(7, 'WORKING_DAYS')).toBe('7 أيام عمل');
    expect(ar(45, 'CALENDAR_DAYS')).toBe('45 يوماً');
    expect(ar(15, 'HOURS')).toBe('15 ساعة');
    expect(ar(5, 'YEARS')).toBe('5 سنوات');
    expect(ar(50, 'PERCENT')).toContain('50%');
    expect(ar('5000', 'MONEY_JOD')).toMatch(/5,000\.000/);
    expect(legalFigureText(4, 'MONTHS', 'EN')).toBe('4 months');
  });

  it('a count is a count of what its row is named, and an unknown kind still shows its number', () => {
    expect(ar(3, 'COUNT')).toBe('3');
    expect(ar(3, 'FURLONGS')).toBe('3');
  });

  it('the bell says both figures with their unit', () => {
    const notice = {
      code: 'X',
      nameAr: 'مدة الإبلاغ',
      kind: 'MONTHS',
      value: '2',
      previousValue: '4',
      effectiveFrom: '2026-06-24',
      article: '15/ن',
      printedPage: 9,
      isCorrection: false,
    };
    expect(
      legalValueSentence(notice, (k, v) => translate('AR', k, v), 'AR'),
    ).toContain('صار شهرين بدل 4 أشهر');
  });
});
