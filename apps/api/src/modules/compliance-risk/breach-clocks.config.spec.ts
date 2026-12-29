import { describe, expect, it } from 'vitest';
import type { LegalValue } from '@ibms/db';
import { breachClocks, readBreachHours } from './breach-clocks.config';

const DISCOVERED = new Date('2026-09-06T09:00:00.000Z');
const HOURS_AT = () => ({ people: 24, unit: 72 });
const after = (hours: number, minutes = 0) =>
  new Date(DISCOVERED.getTime() + (hours * 60 + minutes) * 60_000);
const given = (
  party: 'PEOPLE_CONCERNED' | 'DATA_PROTECTION_UNIT',
  at: Date,
) => ({ party, givenAt: at });

const running = (notices: ReturnType<typeof given>[] = []) => ({
  discoveredAt: DISCOVERED,
  seriousHarmLikely: true,
  notices,
});

describe('the two breach clocks (module 11 item 10)', () => {
  it('count from the discovery, 24 hours for the people and 72 for the Unit', () => {
    const c = breachClocks(running(), after(1), HOURS_AT);
    expect(c.state).toBe('RUNNING');
    expect(c.people).toEqual({
      hours: 24,
      dueAt: after(24).toISOString(),
      givenAt: null,
      standing: 'OPEN',
    });
    expect(c.unit.dueAt).toBe(after(72).toISOString());
  });

  it('are still open at the last minute and late one minute after it', () => {
    expect(breachClocks(running(), after(24), HOURS_AT).people.standing).toBe(
      'OPEN',
    );
    const past = breachClocks(running(), after(24, 1), HOURS_AT);
    expect(past.people.standing).toBe('OVERDUE');
    expect(past.unit.standing).toBe('OPEN');
    expect(breachClocks(running(), after(72, 1), HOURS_AT).unit.standing).toBe(
      'OVERDUE',
    );
  });

  it('a notice is judged by its own moment, and the first one to a party counts', () => {
    const now = after(200);
    expect(
      breachClocks(
        running([given('PEOPLE_CONCERNED', after(24))]),
        now,
        HOURS_AT,
      ).people.standing,
    ).toBe('GIVEN_IN_TIME');
    const late = breachClocks(
      running([
        given('DATA_PROTECTION_UNIT', after(90)),
        given('DATA_PROTECTION_UNIT', after(72, 1)),
      ]),
      now,
      HOURS_AT,
    );
    expect(late.unit.standing).toBe('GIVEN_LATE');
    expect(late.unit.givenAt).toBe(after(72, 1).toISOString());
    expect(late.people.standing).toBe('OVERDUE');
  });

  it('say what they wait for: no answer, no serious harm, no discovery time', () => {
    const waiting = breachClocks(
      { ...running(), seriousHarmLikely: null },
      after(1),
      HOURS_AT,
    );
    // Unanswered is not «no»: the deadline is still shown, for the case that it is likely.
    expect(waiting.state).toBe('WAITING_FOR_ANSWER');
    expect(waiting.people.dueAt).toBe(after(24).toISOString());

    const no = breachClocks(
      { ...running(), seriousHarmLikely: false },
      after(100),
      HOURS_AT,
    );
    expect([no.state, no.people.standing, no.unit.dueAt]).toEqual([
      'NOT_LIKELY',
      'NOT_COUNTED',
      null,
    ]);

    const old = breachClocks(
      { ...running(), discoveredAt: null },
      after(100),
      HOURS_AT,
    );
    expect([old.state, old.people.standing, old.unit.hours]).toEqual([
      'NO_DISCOVERY_TIME',
      'NOT_COUNTED',
      null,
    ]);
  });

  it('count nothing where the register holds no figure for that day', () => {
    const none = breachClocks(running(), after(1), () => ({
      people: null,
      unit: 72,
    }));
    expect(none.people.standing).toBe('NOT_COUNTED');
    expect(none.unit.standing).toBe('OPEN');
  });

  it('read the provider’s row in force on the day, never a corrected or an office one', async () => {
    const row = (over: Partial<LegalValue>) =>
      ({
        organizationId: null,
        correctedAt: null,
        effectiveFrom: new Date('2024-03-17'),
        effectiveTo: null,
        numericValue: 24,
        ...over,
      }) as LegalValue;
    const at = await readBreachHours({
      history: (code) =>
        Promise.resolve(
          code === 'BREACH_NOTICE_PEOPLE_HOURS'
            ? [
                row({ correctedAt: new Date(), numericValue: 1 as never }),
                row({ organizationId: 'office', numericValue: 2 as never }),
                row({
                  effectiveFrom: new Date('2027-01-01'),
                  numericValue: 12 as never,
                }),
                row({ effectiveTo: new Date('2027-01-01') }),
              ]
            : [],
        ),
    });
    expect(at(new Date('2026-12-31T23:59:00Z'))).toEqual({
      people: 24,
      unit: null,
    });
    expect(at(new Date('2027-01-01T00:00:00Z')).people).toBe(12);
    expect(at(new Date('2024-03-16T00:00:00Z')).people).toBeNull();
  });
});
