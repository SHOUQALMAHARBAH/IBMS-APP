import { describe, expect, it } from 'vitest';
import { ltrIsolate, ltrIsolateOrNull } from './bidi';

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
