import { describe, expect, it } from 'vitest';
import { ARTICLE_6, ARTICLE_7 } from './fitness-ladder.config';
import {
  addMonths,
  examStanding,
  expiryState,
  interruptedTooLong,
  isoDay,
  ladderStanding,
  monthsOfExperience,
  staffStanding,
  substituteStanding,
  vacancyClocks,
  type ExperienceSpan,
  type SubstitutePerson,
} from './staff.config';

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const TODAY = d('2026-12-28');
const work = (
  startsOn: string,
  endsOn: string | null,
  kind: ExperienceSpan['kind'] = 'TECHNICAL_WORK',
  category: ExperienceSpan['category'] = 'GENERAL',
): ExperienceSpan => ({
  kind,
  category,
  startsOn: d(startsOn),
  endsOn: endsOn === null ? null : d(endsOn),
});
const FIGURES = new Map([
  ['FITNESS_MANAGER_TECHNICAL_YEARS_DEGREE', 7],
  ['FITNESS_MANAGER_DEPUTY_YEARS_DEGREE', 2],
  ['FITNESS_MANAGER_TECHNICAL_YEARS_POSTGRADUATE', 5],
  ['FITNESS_MANAGER_TECHNICAL_YEARS_SECONDARY', 10],
  ['FITNESS_MANAGER_DEPUTY_YEARS_SECONDARY', 5],
  ['FITNESS_PRACTITIONER_TECHNICAL_YEARS_DEGREE', 3],
  ['FITNESS_PRACTITIONER_TECHNICAL_YEARS_POSTGRADUATE', 1],
  ['FITNESS_PRACTITIONER_TECHNICAL_YEARS_SECONDARY', 6],
]);

describe('experience', () => {
  it('seven years to the day are eighty-four months, one day less are not', () => {
    const m = (to: string) =>
      monthsOfExperience(
        [work('2019-01-01', to)],
        'TECHNICAL_WORK',
        'GENERAL',
        TODAY,
      );
    expect(m('2025-12-31')).toBe(84);
    expect(m('2025-12-29')).toBe(83);
  });

  it('two jobs at once count once, and another insurance type counts nothing', () => {
    const spans = [
      work('2020-01-01', '2021-12-31'),
      work('2021-01-01', '2022-12-31'),
      work('2015-01-01', '2019-12-31', 'TECHNICAL_WORK', 'LIFE'),
    ];
    expect(monthsOfExperience(spans, 'TECHNICAL_WORK', 'GENERAL', TODAY)).toBe(
      36,
    );
    expect(monthsOfExperience(spans, 'TECHNICAL_WORK', 'LIFE', TODAY)).toBe(60);
  });

  it('a post still held counts up to today', () => {
    expect(
      monthsOfExperience(
        [work('2026-01-01', null)],
        'TECHNICAL_WORK',
        'GENERAL',
        d('2026-12-31'),
      ),
    ).toBe(12);
  });
});

describe('the ladder', () => {
  const reached = (
    ladder: typeof ARTICLE_6,
    levels: never[] | string[],
    spans: ExperienceSpan[],
  ) =>
    ladderStanding(ladder, levels as never, spans, 'GENERAL', FIGURES, TODAY)
      .flatMap((s) => s.options)
      .filter((o) => o.reached)
      .map((o) => o.clause);

  it('a manager with a degree and seven years reaches 6/أ/1/أ and nothing else', () => {
    expect(
      reached(ARTICLE_6, ['BACHELOR'], [work('2019-01-01', '2025-12-31')]),
    ).toEqual(['6/أ/1/أ']);
  });

  it('the same seven years without a qualification reach nothing', () => {
    expect(reached(ARTICLE_6, [], [work('2019-01-01', '2025-12-31')])).toEqual(
      [],
    );
  });

  it('a practitioner with secondary school needs six years, not five', () => {
    expect(
      reached(ARTICLE_7, ['SECONDARY'], [work('2020-01-01', '2024-12-31')]),
    ).toEqual([]);
    expect(
      reached(ARTICLE_7, ['SECONDARY'], [work('2020-01-01', '2025-12-31')]),
    ).toEqual(['7/أ/3/أ']);
  });

  it('a general manager is reached with no minimum of years', () => {
    expect(
      reached(
        ARTICLE_6,
        ['BACHELOR'],
        [work('2025-01-01', '2025-03-01', 'GENERAL_MANAGER')],
      ),
    ).toEqual(['6/أ/1/ب', '6/أ/3/ب']);
  });
});

describe('an interruption', () => {
  const spans = [work('2018-01-01', '2022-06-30')];
  it('exactly two years is not «more than two»', () => {
    expect(interruptedTooLong(spans, d('2024-06-30'), 2)).toBe(false);
    expect(interruptedTooLong(spans, d('2024-07-01'), 2)).toBe(true);
  });
  it('nobody without recorded work is called interrupted', () => {
    expect(interruptedTooLong([], TODAY, 2)).toBe(false);
  });
});

describe('the exam, art. 9/ج', () => {
  const F = { retakes: 2, windowMonths: 6, waitMonths: 12 };
  const fail = (on: string, app = '2026-01-10') => ({
    outcome: 'FAILED' as const,
    applicationOn: d(app),
    happenedOn: d(on),
  });
  it('after the first failure two sittings are left, inside six months of the application', () => {
    const s = examStanding([fail('2026-02-01')], F, d('2026-07-10'));
    expect(s).toEqual({
      state: 'MAY_SIT_AGAIN',
      retakesLeft: 2,
      until: d('2026-07-10'),
    });
  });
  it('the day after the six months he waits a year from the last failure', () => {
    expect(examStanding([fail('2026-02-01')], F, d('2026-07-11'))).toEqual({
      state: 'MUST_WAIT',
      from: d('2027-02-01'),
    });
  });
  it('after the third failure he waits, whatever is left of the six months', () => {
    const s = [fail('2026-02-01'), fail('2026-03-01'), fail('2026-04-01')];
    expect(examStanding(s.slice(0, 2), F, d('2026-04-02')).state).toBe(
      'MAY_SIT_AGAIN',
    );
    expect(examStanding(s, F, d('2026-04-02'))).toEqual({
      state: 'MUST_WAIT',
      from: d('2027-04-01'),
    });
  });
  it('a pass ends it', () => {
    expect(
      examStanding(
        [
          fail('2026-02-01'),
          {
            outcome: 'PASSED',
            applicationOn: d('2026-01-10'),
            happenedOn: d('2026-03-01'),
          },
        ],
        F,
        TODAY,
      ).state,
    ).toBe('PASSED');
  });
});

describe('an end date', () => {
  it('the last day is valid and the next is not', () => {
    expect(expiryState(TODAY, TODAY, 60)).toBe('ENDING');
    expect(expiryState(d('2026-12-27'), TODAY, 60)).toBe('ENDED');
    expect(expiryState(null, TODAY, 60)).toBe('NONE');
    expect(expiryState(d('2027-12-28'), TODAY, 60)).toBe('VALID');
  });

  it("the alert starts on the office's own figure, a day on each side of it", () => {
    // 60 days after 28 December 2026 is 26 February 2027.
    expect(expiryState(d('2027-02-26'), TODAY, 60)).toBe('ENDING');
    expect(expiryState(d('2027-02-27'), TODAY, 60)).toBe('VALID');
    // The office wrote ninety: the same later day is inside the alert now.
    expect(expiryState(d('2027-02-27'), TODAY, 90)).toBe('ENDING');
    expect(expiryState(d('2027-03-28'), TODAY, 90)).toBe('ENDING');
    expect(expiryState(d('2027-03-29'), TODAY, 90)).toBe('VALID');
  });
});

describe('a substitute, art. 22/د', () => {
  const branch = (id: string, expiresOn: Date | null = null) => ({
    insuranceLineId: id,
    officeInsuranceLineId: null,
    expiresOn,
  });
  const person: SubstitutePerson = {
    capacity: 'PRACTITIONER',
    approvalStatus: 'CURRENT',
    left: false,
    branches: [branch('motor'), branch('fire')],
  };
  const asked = ['std:motor', 'std:fire'];

  it('covers when he holds every line', () => {
    expect(substituteStanding(asked, person, TODAY).covers).toBe(true);
  });
  it('one line short is not a match, and the line is named', () => {
    expect(substituteStanding([...asked, 'std:marine'], person, TODAY)).toEqual(
      {
        covers: false,
        gap: 'LINES_MISSING',
        missing: ['std:marine'],
      },
    );
  });
  it('a line whose approval ended yesterday is missing', () => {
    const p = {
      ...person,
      branches: [branch('motor'), branch('fire', d('2026-12-27'))],
    };
    expect(substituteStanding(asked, p, TODAY).missing).toEqual(['std:fire']);
  });
  it('says each other reason by name', () => {
    expect(substituteStanding(asked, null, TODAY).gap).toBe('NO_SUBSTITUTE');
    expect(
      substituteStanding(asked, { ...person, left: true }, TODAY).gap,
    ).toBe('LEFT_THE_OFFICE');
    expect(
      substituteStanding(
        asked,
        { ...person, approvalStatus: 'SUSPENDED' },
        TODAY,
      ).gap,
    ).toBe('NOT_APPROVED');
    expect(
      substituteStanding(
        asked,
        { ...person, capacity: 'APPROVED_EMPLOYEE' },
        TODAY,
      ).gap,
    ).toBe('NOT_A_MANAGER_OR_PRACTITIONER');
  });
});

describe('the clocks of art. 22/ج', () => {
  const F = { noticeDays: 14, fillDays: 60, extensionDays: 30 };
  const v = {
    post: 'PRACTITIONER' as const,
    vacantSince: d('2026-10-01'),
    cbjNotifiedOn: null,
    extensionDays: null,
    filledOn: null,
  };
  it('two weeks: the fourteenth day is in time and the fifteenth is late', () => {
    expect(isoDay(vacancyClocks(v, F, TODAY).notice.dueOn)).toBe('2026-10-15');
    expect(
      vacancyClocks({ ...v, cbjNotifiedOn: d('2026-10-15') }, F, TODAY).notice
        .state,
    ).toBe('DONE');
    expect(
      vacancyClocks({ ...v, cbjNotifiedOn: d('2026-10-16') }, F, TODAY).notice
        .state,
    ).toBe('DONE_LATE');
  });
  it('sixty days, and the recorded extension moves the day', () => {
    expect(isoDay(vacancyClocks(v, F, TODAY).fill!.dueOn)).toBe('2026-11-30');
    expect(
      isoDay(vacancyClocks({ ...v, extensionDays: 20 }, F, TODAY).fill!.dueOn),
    ).toBe('2026-12-20');
  });
  it('the ninetieth day is still inside, the next is after it', () => {
    expect(isoDay(vacancyClocks(v, F, TODAY).lastDay)).toBe('2026-12-30');
    expect(vacancyClocks(v, F, d('2026-12-30')).afterLastDay).toBe(false);
    expect(vacancyClocks(v, F, d('2026-12-31')).afterLastDay).toBe(true);
    expect(
      vacancyClocks({ ...v, filledOn: d('2026-12-20') }, F, d('2027-02-01'))
        .afterLastDay,
    ).toBe(false);
  });
  it('another employee’s post is notified and has no filling clock', () => {
    expect(
      vacancyClocks({ ...v, post: 'STAFF_MEMBER' }, F, TODAY).fill,
    ).toBeNull();
  });
});

describe('the least staff', () => {
  const p = (
    capacity: SubstitutePerson['capacity'],
    approvalStatus: SubstitutePerson['approvalStatus'] = 'CURRENT',
  ) => ({
    capacity,
    approvalStatus,
    left: false,
  });
  it('the manager is not one of the two', () => {
    const s = staffStanding(2, 1, [p('BUSINESS_MANAGER'), p('PRACTITIONER')]);
    expect(s.approvedShort).toBe(1);
    expect(
      staffStanding(2, 1, [p('PRACTITIONER'), p('PRACTITIONER')]).approvedShort,
    ).toBe(0);
    expect(staffStanding(1, 1, [p('BUSINESS_MANAGER')]).approvedShort).toBe(1);
  });
  it('approved employees against branches, both sides', () => {
    const two = [p('BUSINESS_MANAGER'), p('APPROVED_EMPLOYEE')];
    expect(staffStanding(1, 2, two).branchesShort).toBe(0);
    expect(staffStanding(1, 3, two).branchesShort).toBe(1);
    expect(
      staffStanding(1, 2, [...two, p('PRACTITIONER', 'SUSPENDED')])
        .branchesShort,
    ).toBe(0);
  });
});

it('the last day of a month stays the last day', () => {
  expect(isoDay(addMonths(d('2026-01-31'), 1))).toBe('2026-02-28');
});

describe('the article references a screen prints', () => {
  it('are in Western digits (owner decision 146)', () => {
    const references = [ARTICLE_6, ARTICLE_7].flatMap((ladder) =>
      [
        ...JSON.stringify(ladder).matchAll(/"(?:clause|article)":"([^"]+)"/g),
      ].map((m) => m[1]),
    );
    expect(references.length).toBeGreaterThan(20);
    expect(references.filter((r) => /[\u0660-\u0669]/.test(r))).toEqual([]);
  });
});
