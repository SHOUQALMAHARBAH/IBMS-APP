import { describe, expect, it, vi } from 'vitest';
import { GateLandingService } from './gate-landing.service';

/** What lands in an office is read step by step, and one that fails holds up none after it. */
describe('GateLandingService.land', () => {
  it('a quotation that cannot land stops no transfer and no notice', async () => {
    const gate = {
      dueToExpire: vi.fn().mockResolvedValue([]),
      unlandedQuotations: vi.fn().mockRejectedValue(new Error('no')),
      unlandedApplications: vi
        .fn()
        .mockResolvedValue({ opened: [], responses: [] }),
    };
    const landing = new GateLandingService(
      gate as never,
      { runAs: (_: string, act: () => Promise<void>) => act() } as never,
      {} as never,
      {} as never,
    );
    const broken = vi.fn().mockRejectedValue(new Error('no'));
    const transfers = vi.fn().mockResolvedValue(undefined);
    landing.alsoLand(broken);
    landing.alsoLand(transfers);

    await expect(landing.land('office-1')).resolves.toBeUndefined();
    expect(gate.unlandedApplications).toHaveBeenCalledWith('office-1');
    expect(broken).toHaveBeenCalledWith('office-1');
    expect(transfers).toHaveBeenCalledWith('office-1');
  });
});
