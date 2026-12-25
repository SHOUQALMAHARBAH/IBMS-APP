import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  figureWithUnit,
  LEGAL_VALUE_UNIT_KEY,
  type LegalValueKindName,
} from '../lib/legal-value/legal-value-unit';
import { lookupOptional, type TranslationKey } from '../lib/i18n/translations';

/**
 * 🔴 «٧ ماذا؟» — WALK 2 ROW 55, 24 DECEMBER 2026.
 *
 *   > «القيمة القانونية بلا وحدة (٧ ماذا؟)، والنوع يبدأ على «مبلغ بالدينار» حتى لو فُتحت من مهلة»
 *
 * Both registers printed `formatNumber(numericValue)` and nothing else, so art. 15/ي/١'s seven
 * WORKING days, art. 15/ن's one month and art. 15/ل's fifteen hours were three bare numerals. The
 * `kind` was on the wire throughout.
 */

const t = (key: TranslationKey): string => lookupOptional('AR', key) ?? '';

/** Every member of the Prisma enum, read from the schema so the mirror cannot go stale. */
function schemaKinds(): string[] {
  const schema = readFileSync(
    join(__dirname, '..', '..', '..', 'packages', 'db', 'prisma', 'schema.prisma'),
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

describe('the unit a legal figure is counted in', () => {
  it('🔴 covers every member of the Prisma enum, in both directions', () => {
    /*
     * ⚠️ THE NON-VACUITY FLOOR, AND THE REASON IT IS THE SCHEMA: `LegalValueKind` grew by THREE in
     * message 77 because art. 15's units could not be expressed at all. A map that merely compiled
     * against a hand-written union would go quietly silent on the eleventh member.
     */
    const fromSchema = schemaKinds().sort();
    expect(fromSchema.length).toBe(10);
    expect(Object.keys(LEGAL_VALUE_UNIT_KEY).sort()).toEqual(fromSchema);
  });

  it('names the four duration units from the shipped SLA words', () => {
    expect(figureWithUnit('٧', 'WORKING_DAYS', t)).toBe('٧ أيام عمل');
    expect(figureWithUnit('٤٥', 'CALENDAR_DAYS', t)).toBe('٤٥ أيام');
    expect(figureWithUnit('١', 'MONTHS', t)).toBe('١ أشهر');
    expect(figureWithUnit('١٥', 'HOURS', t)).toBe('١٥ ساعات');
  });

  it('⚠️ and «سنوات» is the shipped option with its «عدد » dropped, not a second spelling', () => {
    /*
     * `SLA_UNIT_LABEL_KEY` has no YEARS member — an SLA duration is never in years — so this is
     * the one unit word that had to come from elsewhere. ⛔ It is NOT written: it is the suffix of
     * `legalValueKindYears`, the select's own option, which is the same move
     * `statusContainmentOverdueTile` made with its brackets. Asserting the relation is what stops
     * the two drifting.
     */
    const option = t('legalValueKindYears');
    const unit = t('legalValuesUnitYears');
    expect(option).toBe(`عدد ${unit}`);
    expect(figureWithUnit('٣', 'YEARS', t)).toBe(`٣ ${unit}`);
  });

  it('⛔ adds no word where one would say less than the figure does', () => {
    /*
     * Four declared `null`s, each for its own reason — see the map. The assertion is that the
     * figure comes back UNCHANGED, which is what «no unit» has to mean on a screen.
     */
    for (const kind of [
      'MONEY_JOD',
      'COUNT',
      'PERCENT',
      'DATE',
      'TEXT_LIST',
    ] as LegalValueKindName[]) {
      expect(LEGAL_VALUE_UNIT_KEY[kind]).toBeNull();
      expect(figureWithUnit('٣', kind, t)).toBe('٣');
    }
  });

  it('⚠️ returns the figure unchanged for a kind this build does not know', () => {
    /*
     * `kind` arrives as a string on the wire. A row written under a future member must still show
     * its number — the `vendorTypeWord` lesson, where an unknown enum value rendered an EMPTY cell
     * and read as a product defect.
     */
    expect(figureWithUnit('٣', 'FURLONGS', t)).toBe('٣');
  });

  it('every unit key it names actually resolves in both languages', () => {
    for (const key of Object.values(LEGAL_VALUE_UNIT_KEY)) {
      if (key === null) continue;
      expect(lookupOptional('AR', key), `${key} has no Arabic`).toBeTruthy();
      expect(lookupOptional('EN', key), `${key} has no English`).toBeTruthy();
    }
  });
});
