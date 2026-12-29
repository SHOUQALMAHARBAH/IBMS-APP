import { describe, expect, it, vi } from 'vitest';
import { StaffVacancyGateService } from './staff-vacancy-gate.service';

/**
 * The administrator's bell counts the acts declared after the longest term of art. 22/ج. An act
 * carries an instant and the term ends on a day: the first day after it begins at midnight in
 * Jordan, three hours before UTC's. CI found the difference by running across that midnight.
 */
describe('StaffVacancyGateService.actsAfterTheTerm', () => {
  const FIGURES = {
    VACANCY_CBJ_NOTICE_MAX_DAYS: 14,
    VACANCY_FILL_MAX_DAYS: 60,
    VACANCY_EXTENSION_MAX_DAYS: 30,
  };

  function gate(vacantSince: string) {
    const repo = {
      openRegulatedVacancies: vi.fn().mockResolvedValue([
        {
          id: 'v-1',
          post: 'BUSINESS_MANAGER',
          vacantSince: new Date(`${vacantSince}T00:00:00.000Z`),
          cbjNotifiedOn: null,
          extensionDays: null,
          filledOn: null,
          lines: [],
          substitute: null,
        },
      ]),
      countDeclarationsSince: vi.fn().mockResolvedValue(3),
    };
    const service = new StaffVacancyGateService(
      repo as never,
      {} as never,
      {} as never,
    );
    vi.spyOn(service, 'figures').mockResolvedValue({
      noticeDays: FIGURES.VACANCY_CBJ_NOTICE_MAX_DAYS,
      fillDays: FIGURES.VACANCY_FILL_MAX_DAYS,
      extensionDays: FIGURES.VACANCY_EXTENSION_MAX_DAYS,
    });
    return { repo, service };
  }

  it('counts from the midnight of Jordan, so an act at one in the morning is not lost', async () => {
    // Vacant since 29 September: day ninety is 28 December, and the first day after it is the 29th.
    const { repo, service } = gate('2026-09-29');
    // One in the morning of the 29th in Amman is still the 28th in UTC.
    const now = new Date('2026-12-28T22:00:00.000Z');
    expect(await service.actsAfterTheTerm(now)).toBe(3);
    const since = repo.countDeclarationsSince.mock.calls[0][1] as Date;
    expect(since.toISOString()).toBe('2026-12-28T21:00:00.000Z');
  });

  it('says nothing a minute before that midnight: the ninetieth day is still inside the term', async () => {
    const { repo, service } = gate('2026-09-29');
    expect(
      await service.actsAfterTheTerm(new Date('2026-12-28T20:59:00.000Z')),
    ).toBe(0);
    expect(repo.countDeclarationsSince).not.toHaveBeenCalled();
  });
});
