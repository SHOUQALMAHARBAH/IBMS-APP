import { describe, expect, it } from 'vitest';
import { withWesternDigits } from './normalize-for-search';

describe('withWesternDigits — a customer number typed on an Arabic keyboard', () => {
  it('reads every Arabic digit, alone or inside a sentence', () => {
    expect(withWesternDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
    expect(withWesternDigits('٥')).toBe('5');
    expect(withWesternDigits('سامر ٥٠')).toBe('سامر 50');
  });

  it('leaves letters and Western digits as they were typed', () => {
    expect(withWesternDigits('مؤسسة 50 — Al-Quds')).toBe('مؤسسة 50 — Al-Quds');
    expect(withWesternDigits('')).toBe('');
  });
});
