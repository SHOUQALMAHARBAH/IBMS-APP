import { describe, expect, it } from 'vitest';
import { isolateDates, ltrIsolate, ltrIsolateOrNull, textIsolate } from './bidi';
import { translate, type TranslationKey } from './translations';

describe('ltrIsolate — a value that reads left to right inside an Arabic line', () => {
  it('wraps the value in LEFT-TO-RIGHT ISOLATE … POP DIRECTIONAL ISOLATE and changes nothing inside', () => {
    expect(ltrIsolate('+962795469413')).toBe('\u2066+962795469413\u2069');
  });
  it('does not wrap twice, and leaves an empty value empty so a caller’s fallback still fires', () => {
    expect(ltrIsolate(ltrIsolate('a@b.test'))).toBe('\u2066a@b.test\u2069');
    expect(ltrIsolate('')).toBe('');
  });
  it('keeps an absent value absent', () => {
    expect(ltrIsolateOrNull(null)).toBeNull();
    expect(ltrIsolateOrNull(undefined)).toBeNull();
    expect(ltrIsolateOrNull('X-1')).toBe('\u2066X-1\u2069');
  });
});

describe('module 4, left from module 3, item 2 — a date inside an Arabic sentence', () => {
  it('is isolated once, with the words round it untouched', () => {
    const once = isolateDates('اكتبه سنة-شهر-يوم، مثل 2001-05-17.');
    expect(once).toBe('اكتبه سنة-شهر-يوم، مثل \u20662001-05-17\u2069.');
    expect(isolateDates(once)).toBe(once);
  });
  it('a month is a date too, and a long number is not', () => {
    expect(isolateDates('شهر 2026-12 فقط')).toBe('شهر \u20662026-12\u2069 فقط');
    expect(isolateDates('الرقم 12026-12-0077')).toBe('الرقم 12026-12-0077');
  });
  it('🔴 digits inside a record’s own reference are not a date, so nothing is put inside it', () => {
    for (const id of [
      'b80a3738-83ca-4e30-9b1c-5663deff6924',
      '1a2b3c4d-2026-4e30-9b1c-5663deff6924',
      'a1b22026-12-0077',
    ]) {
      expect(isolateDates(`السجل ${id}`)).toBe(`السجل ${id}`);
    }
  });
  it('🔴 a key the dictionary does not know answers nothing, and throws nothing', () => {
    expect(() => translate('AR', 'noSuchKeyAnywhere' as TranslationKey)).not.toThrow();
  });
});

describe('textIsolate', () => {
  it('lets a typed text keep its own order, and leaves an empty one alone', () => {
    // First-strong, never left-to-right: «نسخة تجريبية 06» is read from its own first word.
    expect(textIsolate('نسخة تجريبية 06')).toBe('\u2068نسخة تجريبية 06\u2069');
    expect(textIsolate('')).toBe('');
  });
});
