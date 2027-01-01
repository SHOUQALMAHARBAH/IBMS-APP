import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { ApiError } from '../auth/api-client';
import { fieldErrors } from './field-error';
import { nounOfLabel } from './refusal-noun';
import { lookupOptional, translate, type TranslationKey } from './translations';

/** LEFT FROM MODULE 17, item 3 — «أدخل يسري من.» is no sentence. */
const t = (key: TranslationKey, params?: Record<string, string | number>) =>
  translate('AR', key, params);

const refusalOf = (label: string, rule = 'isNotEmpty') =>
  fieldErrors(
    new ApiError('x', 400, 'VALIDATION_FAILED', ['x'], {
      fields: [{ field: 'box', rule }],
    }),
    t,
    { box: label },
  ).box;

/** Every label a box of a form carries on any screen. */
function labelsOnScreens(): Map<string, string> {
  const out = new Map<string, string>();
  const take = (key: string) => {
    const word = lookupOptional('AR', key);
    if (word) out.set(word, key);
  };
  const read = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name.startsWith('.')) continue;
      const path = join(dir, name);
      if (statSync(path).isDirectory()) read(path);
      else if (path.endsWith('.tsx')) {
        const text = readFileSync(path, 'utf8');
        for (const m of text.matchAll(
          /<(?:\w*Field|CheckRow|PaperUpload|EntitySearch|PickList)\b[^>]*?label=\{\s*t\(\s*'(\w+)'\s*\)/g,
        )) {
          take(m[1]);
        }
        for (const m of text.matchAll(
          /\blabels\s*(?::[^=]*)?=\s*\{([^{}]*)\}/g,
        )) {
          for (const k of m[1].matchAll(/t\(\s*'(\w+)'\s*\)/g)) {
            take(k[1]);
          }
        }
      }
    }
  };
  read(join(__dirname, '../../app'));
  read(join(__dirname, '../../components'));
  return out;
}

describe('a refusal names its box with a noun, or not at all', () => {
  it('«يسري من» is asked for as «يوم السريان»', () => {
    expect(refusalOf('يسري من')).toBe('أدخل يوم السريان.');
    expect(refusalOf('إلى يوم')).toBe('أدخل يوم النهاية.');
    expect(refusalOf('اختر العميل', 'isChosen')).toBe(
      'اختر العميل من القائمة.',
    );
  });

  it('a label that is a question or begins with a particle is said without a name', () => {
    for (const label of [
      'كيف سُلِّمت النسخة؟',
      'ما قاله العميل',
      'دخل أم خرج',
    ]) {
      expect(refusalOf(label)).toBe(t('errRequiredUnnamed'));
    }
  });

  it('a noun stays as it is, in Arabic and in English', () => {
    for (const label of ['رقم الوثيقة', 'تاريخ الإصدار', 'Valid from']) {
      expect(nounOfLabel(label)).toBe(label);
    }
  });

  it('every label of every form: none reaches «أدخل …» beginning with a verb or a particle', () => {
    const labels = labelsOnScreens();
    expect(labels.size).toBeGreaterThan(600);
    const bare = (s: string) => s.replace(/[\u064B-\u0652]/g, '');
    const wrong = [...labels.keys()].filter((label) => {
      const said = nounOfLabel(label);
      if (said === null) return false;
      const first = bare(said).split(/[\s:،(]/)[0];
      // A verb of ours is passive (its damma shows) or begins with «ي», as no noun of a label does but «يوم».
      return (
        /^(?:[تيأ]ُ|[فو]ُ)/.test(said) ||
        (first.startsWith('ي') && !['يوم', 'يد'].includes(first)) ||
        /^(?:من|إلى|حتى|متى|كيف|ما|على|عن|هل|كم|كما)$/.test(first)
      );
    });
    expect(wrong).toEqual([]);
  });
});
