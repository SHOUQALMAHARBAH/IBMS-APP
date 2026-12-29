import { describe, expect, it } from 'vitest';
import { MODULE18_RENEWAL } from '../i18n/translations/module18-renewal';
import { MODULE18_RENEWAL_RECORD } from '../i18n/translations/module18-renewal-record';
import { MODULE18_RENEWAL_WORK } from '../i18n/translations/module18-renewal-work';
import { translate } from '../i18n/translations';
import { RENEWAL_STEP_WORD, renewalHomeLine } from './renewal-words';

/**
 * MODULE 18 ITEM 11 — «A renewal under study of the office's own licence (decision 128) is a
 * different thing: do not mix the words.»
 *
 * The renewal of a customer's POLICY has three dictionaries of its own. None of their sentences
 * may speak of a licence, in either language: a reader who meets «التجديد» on a renewal screen
 * is reading about a policy, and the office's licence renewal keeps its own screens and words
 * (`/regulatory-compliance`, the licence card).
 */
const DICTIONARIES = {
  'module18-renewal.ts': MODULE18_RENEWAL,
  'module18-renewal-work.ts': MODULE18_RENEWAL_WORK,
  'module18-renewal-record.ts': MODULE18_RENEWAL_RECORD,
} as const;

describe('module 18 item 11: the renewal of a policy never borrows the licence’s words', () => {
  it('reads sentences at all — an empty dictionary would pass for the wrong reason', () => {
    const count = Object.values(DICTIONARIES).reduce(
      (sum, d) => sum + Object.keys(d.AR).length,
      0,
    );
    expect(count).toBeGreaterThan(60);
  });

  it('no Arabic sentence about a policy’s renewal names a licence', () => {
    const mixed: string[] = [];
    for (const [file, dictionary] of Object.entries(DICTIONARIES)) {
      for (const [key, sentence] of Object.entries(dictionary.AR)) {
        if (/ترخيص|رخص/.test(sentence)) mixed.push(`${file}: ${key}`);
      }
    }
    expect(mixed).toEqual([]);
  });

  it('nor an English one', () => {
    const mixed: string[] = [];
    for (const [file, dictionary] of Object.entries(DICTIONARIES)) {
      for (const [key, sentence] of Object.entries(dictionary.EN)) {
        if (/licen[cs]/i.test(sentence)) mixed.push(`${file}: ${key}`);
      }
    }
    expect(mixed).toEqual([]);
  });

  it('the day home’s renewal row says it is about policies', () => {
    expect(translate('AR', 'm18rHomeOpen')).toMatch(/وثيق|وثائق/);
    expect(translate('EN', 'm18rHomeOpen')).toMatch(/polic/i);
  });
});

describe('the second line of a renewal on the day home', () => {
  const t = (
    key: Parameters<typeof translate>[1],
    params?: Record<string, string | number>,
  ) => translate('AR', key, params);

  it('says the next step and the working days left', () => {
    const line = renewalHomeLine(
      { endsOn: '2027-03-01', workingDaysToEnd: 12, nextStep: 'TELL_END_DATE' },
      'AR',
      t,
    );
    expect(line).toContain(t(RENEWAL_STEP_WORD.TELL_END_DATE));
    expect(line).toMatch(/12|١٢/);
  });

  it('says a passed end as passed, never as a negative number of days', () => {
    const line = renewalHomeLine(
      {
        endsOn: '2026-12-01',
        workingDaysToEnd: -3,
        nextStep: 'RECORD_OUTCOME',
      },
      'AR',
      t,
    );
    expect(line).not.toMatch(/-3|−3|٣-/);
    expect(line).toContain(t(RENEWAL_STEP_WORD.RECORD_OUTCOME));
  });

  it('a step the screen does not know is said as «no step», never drawn as a code', () => {
    const line = renewalHomeLine(
      { endsOn: null, workingDaysToEnd: null, nextStep: 'SOMETHING_NEW' },
      'AR',
      t,
    );
    expect(line).not.toContain('SOMETHING_NEW');
  });
});
