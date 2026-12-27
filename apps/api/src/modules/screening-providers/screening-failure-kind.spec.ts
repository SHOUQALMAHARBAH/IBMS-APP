import { describe, expect, it, vi } from 'vitest';
import { BuiltInWatchlistProvider } from './built-in-watchlist.provider';
import { screeningFailureKind } from './screening-failure-kind';

describe('screeningFailureKind', () => {
  /* Driven through the provider itself: the claim is that what it WRITES is what this READS. */
  it.each([
    ['LIST_NEVER_REFRESHED', false, 'Ahmad Nasser'],
    ['NAME_NOT_COMPARABLE', true, '…'],
  ] as const)(
    'reads %s from the provider’s own answer',
    async (kind, hasEntries, fullName) => {
      const provider = new BuiltInWatchlistProvider({
        hasUsableEntries: vi.fn().mockResolvedValue(hasEntries),
      } as never);
      const result = await provider.screenIndividual(
        { fullName, role: 'CUSTOMER' } as never,
        'corr-1',
      );
      expect(result.outcome).toBe('UNABLE_TO_SCREEN');
      expect(
        screeningFailureKind(result.outcome, result.failureReason ?? null),
      ).toBe(kind);
    },
  );

  it('an unconfigured provider is that, and anything else is the provider failing', () => {
    expect(screeningFailureKind('NOT_CONFIGURED', 'whatever')).toBe(
      'NOT_CONFIGURED',
    );
    expect(screeningFailureKind('SCREENING_FAILED', 'timed out')).toBe(
      'PROVIDER_FAILED',
    );
    expect(screeningFailureKind('SCREENING_FAILED', null)).toBe(
      'PROVIDER_FAILED',
    );
  });
});
