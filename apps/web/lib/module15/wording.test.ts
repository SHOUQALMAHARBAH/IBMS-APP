import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { translate, type TranslationKey } from '../i18n/translations';
import {
  HOLD_CONDITIONS,
  PEP_DEFINITION_KEYS,
  holdReasonText,
  listAgeSentences,
  operationConditionText,
  triggerText,
} from './wording';

const t = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const LATIN_WORD = /[A-Za-z]{2,}/;

describe('MODULE 15 item 11 — a screening-hold reason is worded in Arabic', () => {
  /*
   * The api's own source is read, so a condition added there and not here fails by name —
   * `apps/web` cannot import `apps/api`.
   */
  it('knows every condition the api can send', () => {
    const src = readFileSync(
      join(
        __dirname,
        '../../../api/src/modules/customer/screening-hold.config.ts',
      ),
      'utf8',
    );
    const block = /export type ScreeningHoldCondition =([\s\S]*?);/.exec(src);
    expect(
      block,
      'the api no longer declares ScreeningHoldCondition',
    ).not.toBeNull();
    const api = [...(block?.[1] ?? '').matchAll(/'([A-Z_]+)'/g)].map(
      (m) => m[1],
    );
    expect(api.length).toBeGreaterThanOrEqual(10);
    expect([...api].sort()).toEqual([...HOLD_CONDITIONS].sort());
  });

  it('every condition reads as an Arabic sentence with no Latin word and no open slot', () => {
    for (const condition of HOLD_CONDITIONS) {
      const text = holdReasonText(t, {
        condition,
        params: {
          outcomes: 'NOT_CONFIGURED, SCREENING_FAILED',
          count: 3,
          ageDays: 40,
          limitDays: 30,
        },
        detail: 'English that must not be drawn',
      });
      expect(text, condition).toMatch(/[\u0600-\u06FF]/);
      expect(text, condition).not.toMatch(LATIN_WORD);
      expect(text, condition).not.toMatch(/[{}]/);
      expect(text).not.toContain('English');
    }
  });

  it('puts the params into the sentence', () => {
    expect(
      holdReasonText(t, {
        condition: 'PENDING_MATCH_REVIEW',
        params: { count: 7 },
      }),
    ).toContain('7');
    const stale = holdReasonText(t, {
      condition: 'SCREENING_STALE',
      params: { ageDays: 41, limitDays: 30 },
    });
    expect(stale).toContain('41');
    expect(stale).toContain('30');
    const unresolved = holdReasonText(t, {
      condition: 'UNRESOLVED_SCREENING',
      params: { outcomes: 'UNABLE_TO_SCREEN' },
    });
    expect(unresolved).toContain(t('m15OutcomeUnableToScreen'));
    expect(unresolved).not.toContain('UNABLE_TO_SCREEN');
  });

  it('words the two variants of a changed identity differently', () => {
    const changed = holdReasonText(t, {
      condition: 'IDENTITY_CHANGED_SINCE_SCREENING',
      variant: 'CHANGED',
    });
    const notRecorded = holdReasonText(t, {
      condition: 'IDENTITY_CHANGED_SINCE_SCREENING',
      variant: 'NOT_RECORDED',
    });
    expect(changed).toBe(t('m15HoldIdentityChanged'));
    expect(notRecorded).toBe(t('m15HoldIdentityNotRecorded'));
    expect(changed).not.toBe(notRecorded);
  });

  it('an unknown condition never prints its code or the English detail', () => {
    const text = holdReasonText(t, {
      condition: 'SOMETHING_NEW',
      detail: 'A new English sentence.',
    });
    expect(text).toBe(t('m15HoldUnknown'));
    expect(operationConditionText(t, 'SOMETHING_NEW')).toBe(
      t('m15CondUnknown'),
    );
    expect(triggerText(t, null)).toBe(t('m15TrigUnknown'));
  });
});

describe('MODULE 15 item 5 — a result says which list was older than the office allows', () => {
  it('names the list and its age, and says nothing about a list within the limit', () => {
    const lines = listAgeSentences(t, [
      {
        source: 'OFAC_SDN',
        version: 'v1',
        asOf: '2026-12-01',
        ageDays: 26,
        limit: { unit: 'DAYS', value: 7 },
        state: 'OLDER',
      },
      {
        source: 'UN_CONSOLIDATED',
        version: 'v2',
        asOf: '2026-12-26',
        ageDays: 1,
        limit: { unit: 'DAYS', value: 7 },
        state: 'WITHIN',
      },
      {
        source: 'JO_NATIONAL',
        version: null,
        asOf: null,
        ageDays: null,
        limit: { unit: 'MONTHS', value: 6 },
        state: 'NOT_LOADED',
      },
    ]);
    expect(lines.map((l) => l.source)).toEqual(['OFAC_SDN', 'JO_NATIONAL']);
    expect(lines[0].text).toContain(t('m15ListOfacSdn'));
    expect(lines[0].text).toContain('26');
    expect(lines[0].text).toContain('7');
    expect(lines[1].text).toContain(t('m15ListJoNational'));
    expect(listAgeSentences(t, null)).toEqual([]);
  });
});

describe('MODULE 15 item 8 — the three definitions are the instrument’s own words', () => {
  /*
   * ⛔ Legal text is never reworded. The paper is sliced AT TEST TIME: the three rows of its
   * definitions table are found by their term, the markdown bold markers are removed and
   * NOTHING else, and each cell is compared with the dictionary character for character.
   */
  const paper = readFileSync(
    join(__dirname, '../../../../docs/legal/aml-instructions-2-2016.md'),
    'utf8',
  );
  const rows = paper
    .split('\n')
    .filter((line) => line.startsWith('| **'))
    .map((line) =>
      line.split('|').map((cell) => cell.trim().replaceAll('**', '')),
    );

  it('finds the table it slices from', () => {
    expect(rows.length).toBeGreaterThan(10);
  });

  for (const { term, text } of PEP_DEFINITION_KEYS) {
    it(`${term} and ${text} match the paper`, () => {
      const row = rows.find((cells) => cells[1] === t(term));
      expect(row, `no row of the paper is headed «${t(term)}»`).toBeDefined();
      expect(t(text)).toBe(row?.[2]);
      // And the same words reach a reader in either language: the Arabic IS the instrument.
      expect(translate('EN', text)).toBe(t(text));
      expect(translate('EN', term)).toBe(t(term));
    });
  }
});
