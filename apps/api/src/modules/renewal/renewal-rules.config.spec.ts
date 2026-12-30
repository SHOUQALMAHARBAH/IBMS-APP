import { describe, expect, it } from 'vitest';
import { Prisma } from '@ibms/db';
import {
  compareTerms,
  countedInsurerNotice,
  customerIntentNoticeStanding,
  groupMedicalYearsLeft,
  insurerNoticeStanding,
  isInsurerNoticeFault,
  monthsBefore,
  newestInsurerNotice,
  renewalChain,
  renewalLawDates,
  renewalNextStep,
  renewalRatePercent,
  renewalRequestStanding,
  renewedOutcome,
  termsAreWorse,
  unreadableNoticeTerms,
  worseKinds,
  type ChainLink,
  type RenewalFigure,
  type TermsSide,
} from './renewal-rules.config';

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
const d = (value: string) => new Prisma.Decimal(value);
const figure = (
  value: number,
  article: string,
  effectiveFrom: string | null = null,
): RenewalFigure => ({
  value,
  article,
  instrument: 'TEST',
  effectiveFrom: effectiveFrom ? day(effectiveFrom) : null,
});

const MONTH = figure(1, 'المادة ١٥/ن');
const DAYS_45 = figure(45, 'المادة ١٩/أ/٦');
const DAYS_30 = figure(30, 'المادة ٢٩/ج', '2026-08-04');
const DAYS_15 = figure(15, 'المادة ٢٩/ج', '2026-08-04');

describe("item 3 — the law's dates, counted back from the end", () => {
  it('one MONTH before is a calendar month, not thirty days', () => {
    expect(monthsBefore(day('2026-12-31'), 1).toISOString().slice(0, 10)).toBe(
      '2026-11-30',
    );
    expect(monthsBefore(day('2026-03-15'), 1).toISOString().slice(0, 10)).toBe(
      '2026-02-15',
    );
    // 31 March has no 31 February behind it: the last day of February.
    expect(monthsBefore(day('2026-03-31'), 1).toISOString().slice(0, 10)).toBe(
      '2026-02-28',
    );
  });

  it('both dates come from the register, each with its article', () => {
    const dates = renewalLawDates(day('2026-12-31'), {
      customerNoticeMonths: MONTH,
      insurerNoticeDays: DAYS_45,
    });
    expect(dates.customerNotice).toMatchObject({
      lastDay: '2026-11-30',
      figure: 1,
      article: 'المادة ١٥/ن',
    });
    expect(dates.insurerNotice).toMatchObject({
      lastDay: '2026-11-16',
      figure: 45,
      article: 'المادة ١٩/أ/٦',
    });
  });

  it('no end date, or no row: no date is invented', () => {
    const none = renewalLawDates(null, {
      customerNoticeMonths: MONTH,
      insurerNoticeDays: DAYS_45,
    });
    expect(none.customerNotice.lastDay).toBeNull();
    const noRow = renewalLawDates(day('2026-12-31'), {
      customerNoticeMonths: null,
      insurerNoticeDays: null,
    });
    expect(noRow.insurerNotice.lastDay).toBeNull();
    expect(noRow.insurerNotice.article).toBeNull();
  });
});

describe("item 4 — the insurer's renewal notice: on time, late, or never came", () => {
  const LAST = '2026-11-16';
  const notice = (receivedOn: string) => ({
    receivedOn: day(receivedOn),
    wishesToRenew: true,
  });

  it('the boundary: ON the last day is on time, the day after is late by one', () => {
    expect(
      insurerNoticeStanding(notice('2026-11-16'), LAST, day('2026-12-01'))
        .state,
    ).toBe('ON_TIME');
    const late = insurerNoticeStanding(
      notice('2026-11-17'),
      LAST,
      day('2026-12-01'),
    );
    expect(late).toMatchObject({ state: 'LATE', daysLate: 1 });
    expect(isInsurerNoticeFault(late.state)).toBe(true);
  });

  it('none recorded: not yet due ON the last day, never came the day after', () => {
    expect(insurerNoticeStanding(null, LAST, day('2026-11-16')).state).toBe(
      'NOT_YET_DUE',
    );
    const never = insurerNoticeStanding(null, LAST, day('2026-11-17'));
    expect(never.state).toBe('NEVER_CAME');
    expect(isInsurerNoticeFault(never.state)).toBe(true);
  });

  it('with no figure nothing is judged', () => {
    expect(
      insurerNoticeStanding(notice('2026-12-20'), null, day('2026-12-25'))
        .state,
    ).toBe('NO_FIGURE');
    expect(isInsurerNoticeFault('NO_FIGURE')).toBe(false);
  });
});

describe('item 4 — more than one notice: the first gives the day, the last gives the wish and the terms', () => {
  const notice = (receivedOn: string, at: string, wishesToRenew: boolean) => ({
    receivedOn: day(receivedOn),
    recordedAt: new Date(`2027-05-01T${at}:00.000Z`),
    wishesToRenew,
  });

  it('none is none; revised terms do not move the day; the order they are read in does not matter', () => {
    expect(countedInsurerNotice([])).toBeNull();
    const first = notice('2027-04-01', '08:00', true);
    const revised = notice('2027-04-20', '09:00', false);
    for (const both of [
      [first, revised],
      [revised, first],
    ])
      expect(countedInsurerNotice(both)).toEqual({
        receivedOn: day('2027-04-01'),
        wishesToRenew: false,
      });
  });

  it('two of one day: the one recorded last counts', () => {
    const wrong = notice('2027-04-01', '08:00', true);
    const corrected = notice('2027-04-01', '09:00', false);
    expect(newestInsurerNotice([corrected, wrong])).toBe(corrected);
    expect(newestInsurerNotice([wrong, corrected])).toBe(corrected);
  });
});

describe('item 4 — the terms a notice carries are names and amounts', () => {
  const rules = {
    money: /^\d{1,15}(\.\d{1,3})?$/,
    noLongDigitRun: /^(?!.*\d{12})/s,
  };
  it('readable terms name no field; each unreadable one names its own', () => {
    expect(
      unreadableNoticeTerms(
        {
          sumsInsured: { المباني: '900000.000' },
          limits: { 'لكل حادث': '50000' },
          namedPerils: ['الحريق'],
          extensions: [],
        },
        rules,
      ),
    ).toBeNull();
    expect(unreadableNoticeTerms({}, rules)).toBeNull();
    for (const [field, value] of [
      ['sumsInsured', { المباني: 900000 }],
      ['sumsInsured', ['المباني']],
      ['limits', { 'لكل حادث': 'خمسون ألفاً' }],
      ['limits', { ' ': '1' }],
      ['limits', { 'هوية 987654321012': '1' }],
      ['namedPerils', [5]],
      ['extensions', ['هوية 987654321012']],
    ] as const)
      expect(unreadableNoticeTerms({ [field]: value }, rules), field).toBe(
        field,
      );
  });
});

describe('item 3 — the customer is told the insurer wishes to renew (art. 15/ن)', () => {
  const LAST = '2026-11-30';
  const wishes = { receivedOn: day('2026-11-10'), wishesToRenew: true };

  it('nothing to tell until the insurer has said it wishes to renew', () => {
    for (const insurerNotice of [
      null,
      { receivedOn: day('2026-11-10'), wishesToRenew: false },
    ]) {
      expect(
        customerIntentNoticeStanding({
          lastDayIso: LAST,
          insurerNotice,
          told: null,
          today: day('2026-12-05'),
        }).state,
      ).toBe('NOTHING_TO_TELL');
    }
  });

  it('due up to and ON the last day, overdue the day after', () => {
    const on = customerIntentNoticeStanding({
      lastDayIso: LAST,
      insurerNotice: wishes,
      told: null,
      today: day('2026-11-30'),
    });
    expect(on).toMatchObject({ state: 'DUE', daysLeft: 0 });
    expect(
      customerIntentNoticeStanding({
        lastDayIso: LAST,
        insurerNotice: wishes,
        told: null,
        today: day('2026-12-01'),
      }).state,
    ).toBe('OVERDUE');
  });

  it('told ON the last day is on time; told the day after is late', () => {
    const told = (on: string) =>
      customerIntentNoticeStanding({
        lastDayIso: LAST,
        insurerNotice: wishes,
        told: { toldOn: day(on), channel: 'PHONE' },
        today: day('2026-12-10'),
      }).state;
    expect(told('2026-11-30')).toBe('TOLD_ON_TIME');
    expect(told('2026-12-01')).toBe('TOLD_LATE');
  });

  it("says so where the insurer's own notice came after the customer's last day — the office could not have been on time", () => {
    const standing = customerIntentNoticeStanding({
      lastDayIso: LAST,
      insurerNotice: { receivedOn: day('2026-12-03'), wishesToRenew: true },
      told: null,
      today: day('2026-12-04'),
    });
    expect(standing.state).toBe('OVERDUE');
    expect(standing.insurerNoticeCameAfterLastDay).toBe(true);
  });
});

describe('item 6 — art. 29/ج: a renewal request not refused in time is deemed accepted', () => {
  const base = {
    endDay: day('2027-06-30'),
    concludedOn: day('2026-09-01'),
    lineCode: 'MEDICAL_HEALTH',
    requestMinDays: DAYS_30,
    deemedAcceptanceDays: DAYS_15,
    requestedOn: day('2027-05-20'),
    reachedInsurerOn: day('2027-05-21'),
    answer: null,
    answeredOn: null,
    agreedOtherwise: false,
    today: day('2027-06-04'),
  } as const;

  it('the request must be made thirty days before the end: ON that day counts, the day after is late', () => {
    // 30 June minus 30 days = 31 May.
    const on = renewalRequestStanding({
      ...base,
      requestedOn: day('2027-05-31'),
      reachedInsurerOn: null,
    });
    expect(on.state).toBe('NOT_YET_WITH_INSURER');
    expect(on.lastDayToRequest).toBe('2027-05-31');
    const after = renewalRequestStanding({
      ...base,
      requestedOn: day('2027-06-01'),
      reachedInsurerOn: null,
    });
    expect(after.state).toBe('REQUEST_LATE');
  });

  it('fifteen CALENDAR days from reaching the insurer: day 15 still waits, day 16 is deemed accepted', () => {
    // Reached 21 May; the fifteenth day is 5 June.
    const waiting = renewalRequestStanding({
      ...base,
      today: day('2027-06-05'),
    });
    expect(waiting).toMatchObject({
      state: 'AWAITING_INSURER',
      lastDayToRefuse: '2027-06-05',
    });
    const deemed = renewalRequestStanding({
      ...base,
      today: day('2027-06-06'),
    });
    expect(deemed.state).toBe('DEEMED_ACCEPTED');
    expect(deemed.article).toBe('المادة ٢٩/ج');
  });

  it('a refusal ON the fifteenth day is a refusal; one the day after came too late and the request stands deemed accepted', () => {
    const inTime = renewalRequestStanding({
      ...base,
      answer: 'REFUSED',
      answeredOn: day('2027-06-05'),
      today: day('2027-06-10'),
    });
    expect(inTime.state).toBe('REFUSED');
    const late = renewalRequestStanding({
      ...base,
      answer: 'REFUSED',
      answeredOn: day('2027-06-06'),
      today: day('2027-06-10'),
    });
    expect(late).toMatchObject({
      state: 'DEEMED_ACCEPTED',
      lateRefusalOn: '2027-06-06',
    });
  });

  it('an acceptance is an acceptance whenever it came', () => {
    expect(
      renewalRequestStanding({
        ...base,
        answer: 'ACCEPTED',
        answeredOn: day('2027-06-09'),
        today: day('2027-06-10'),
      }).state,
    ).toBe('ACCEPTED');
  });

  it('«unless agreed otherwise»: nothing is deemed', () => {
    expect(
      renewalRequestStanding({
        ...base,
        agreedOtherwise: true,
        today: day('2027-06-20'),
      }).state,
    ).toBe('AGREED_OTHERWISE');
  });

  it('a contract concluded before the law applies is not counted, and the date the law begins is given', () => {
    const before = renewalRequestStanding({
      ...base,
      concludedOn: day('2026-08-03'),
    });
    expect(before).toMatchObject({
      state: 'BEFORE_THE_LAW',
      lawAppliesFrom: '2026-08-04',
    });
    expect(
      renewalRequestStanding({ ...base, concludedOn: day('2026-08-04') }).state,
    ).not.toBe('BEFORE_THE_LAW');
  });

  it('compulsory motor is not derived: its renewal is governed by its own regulation', () => {
    expect(
      renewalRequestStanding({ ...base, lineCode: 'MOTOR_TPL_COMPULSORY' })
        .state,
    ).toBe('NOT_DERIVED_COMPULSORY');
  });

  it('what was recorded is sent whatever the state reads: the answer of a late request, and «agreed otherwise» with no request', () => {
    // A late request is not judged, and its answer is still the answer that was written down.
    const late = renewalRequestStanding({
      ...base,
      requestedOn: day('2027-06-01'),
      reachedInsurerOn: day('2027-06-02'),
      answer: 'REFUSED',
      answeredOn: day('2027-06-03'),
    });
    expect(late).toMatchObject({
      state: 'REQUEST_LATE',
      answer: 'REFUSED',
      answeredOn: '2027-06-03',
      agreedOtherwise: false,
    });
    // No request yet: the state says so, and the agreement recorded beside it is not lost.
    const none = renewalRequestStanding({
      ...base,
      requestedOn: null,
      reachedInsurerOn: null,
      agreedOtherwise: true,
    });
    expect(none).toMatchObject({
      state: 'NO_REQUEST',
      answer: null,
      agreedOtherwise: true,
    });
    // And on a contract the article does not judge.
    expect(
      renewalRequestStanding({
        ...base,
        lineCode: 'MOTOR_TPL_COMPULSORY',
        answer: 'ACCEPTED',
        answeredOn: day('2027-05-25'),
      }),
    ).toMatchObject({ state: 'NOT_DERIVED_COMPULSORY', answer: 'ACCEPTED' });
  });

  it('no request, and no figure', () => {
    expect(
      renewalRequestStanding({
        ...base,
        requestedOn: null,
        reachedInsurerOn: null,
      }).state,
    ).toBe('NO_REQUEST');
    expect(
      renewalRequestStanding({ ...base, requestMinDays: null }).state,
    ).toBe('NO_FIGURE');
  });
});

describe('item 7 — the old terms beside the new ones', () => {
  const old: TermsSide = {
    premium: d('1000.000'),
    deductible: d('250.000'),
    limits: { 'لكل حادث': '50000.000' },
    sumsInsured: { المبنى: '200000.000' },
    namedPerils: ['حريق', 'سرقة'],
    extensions: ['زلازل'],
    exclusions: 'الحرب',
  };

  it('with nothing offered every row is «not known», and nothing is called worse', () => {
    const rows = compareTerms(old, null);
    expect(rows.every((row) => row.change === 'UNKNOWN')).toBe(true);
    expect(termsAreWorse(rows)).toBe(false);
  });

  it('the same terms are the same', () => {
    const rows = compareTerms(old, { ...old });
    expect(rows.every((row) => row.change === 'SAME')).toBe(true);
  });

  it('a higher premium, a higher deductible, a lower limit and a peril taken away are each WORSE, by name', () => {
    const rows = compareTerms(old, {
      ...old,
      premium: d('1100.000'),
      deductible: d('500.000'),
      limits: { 'لكل حادث': '40000.000' },
      namedPerils: ['حريق'],
    });
    expect(termsAreWorse(rows)).toBe(true);
    expect(worseKinds(rows)).toEqual(
      expect.arrayContaining(['PREMIUM', 'DEDUCTIBLE', 'LIMIT', 'PERIL']),
    );
  });

  it('a lower premium and a higher limit are BETTER, and nothing asks for new quotations', () => {
    const rows = compareTerms(old, {
      ...old,
      premium: d('900.000'),
      limits: { 'لكل حادث': '60000.000' },
    });
    expect(termsAreWorse(rows)).toBe(false);
    expect(rows.find((row) => row.kind === 'PREMIUM')?.change).toBe('BETTER');
  });

  it('OWNER DECISION 243/4 — a limit, a sum insured, a peril and an extension the old policy did not have are BETTER, each on a row of its own', () => {
    const rows = compareTerms(old, {
      ...old,
      limits: { ...old.limits, 'لكل سنة': '90000.000' },
      sumsInsured: { ...old.sumsInsured, المحتويات: '15000.000' },
      namedPerils: [...old.namedPerils, 'فيضان'],
      extensions: [...old.extensions, 'أضرار المياه'],
    });
    const added = (item: string) => rows.find((row) => row.word === item);
    for (const [kind, item, now] of [
      ['LIMIT', 'لكل سنة', '90000.000'],
      ['SUM_INSURED', 'المحتويات', '15000.000'],
      ['PERIL', 'فيضان', null],
      ['EXTENSION', 'أضرار المياه', null],
    ] as const) {
      expect(added(item), item).toMatchObject({ kind, change: 'BETTER' });
      if (now !== null)
        expect(added(item)).toMatchObject({ old: null, offered: now });
    }
    expect(termsAreWorse(rows)).toBe(false);
    // An addition does not hide what was taken away beside it.
    expect(
      worseKinds(compareTerms(old, { ...old, namedPerils: ['حريق', 'فيضان'] })),
    ).toEqual(['PERIL']);
  });

  it('changed exclusions are CHANGED — a text is not ranked — and still ask for a look', () => {
    const rows = compareTerms(old, { ...old, exclusions: 'الحرب والشغب' });
    expect(rows.find((row) => row.kind === 'EXCLUSIONS')?.change).toBe(
      'CHANGED',
    );
  });
});

describe('item 7 — the chain of consecutive years, and what breaks it', () => {
  const link = (
    policyId: string,
    year: number,
    over: Partial<ChainLink> = {},
  ): ChainLink => ({
    policyId,
    insurerId: 'ins-1',
    inceptionDay: day(`${year}-01-01`),
    endDay: day(`${year}-12-31`),
    viaRenewalOf: null,
    viaGroupMedicalExemption: false,
    ...over,
  });

  it('a policy with no renewal record behind it is one year, and nothing is proved', () => {
    const chain = renewalChain([link('p3', 2028)]);
    expect(chain).toEqual({
      consecutiveYears: 1,
      stoppedBy: 'NO_RECORD_BEFORE',
      exemptRenewalsInARow: 0,
    });
    expect(groupMedicalYearsLeft(chain, 3)).toBe(3);
  });

  it('three exempt renewals in a row use the three years up; two leave one', () => {
    const exempt = { viaGroupMedicalExemption: true };
    const three = renewalChain([
      link('p4', 2029, { viaRenewalOf: 'p3', ...exempt }),
      link('p3', 2028, { viaRenewalOf: 'p2', ...exempt }),
      link('p2', 2027, { viaRenewalOf: 'p1', ...exempt }),
      link('p1', 2026),
    ]);
    expect(three.consecutiveYears).toBe(4);
    expect(three.exemptRenewalsInARow).toBe(3);
    expect(groupMedicalYearsLeft(three, 3)).toBe(0);
    const two = renewalChain([
      link('p3', 2028, { viaRenewalOf: 'p2', ...exempt }),
      link('p2', 2027, { viaRenewalOf: 'p1', ...exempt }),
      link('p1', 2026),
    ]);
    expect(groupMedicalYearsLeft(two, 3)).toBe(1);
  });

  it('a renewal for which quotations were gathered restarts the count of exempt years', () => {
    const exempt = { viaGroupMedicalExemption: true };
    const chain = renewalChain([
      link('p4', 2029, { viaRenewalOf: 'p3', ...exempt }),
      link('p3', 2028, { viaRenewalOf: 'p2' }), // quotations gathered that year
      link('p2', 2027, { viaRenewalOf: 'p1', ...exempt }),
      link('p1', 2026),
    ]);
    expect(chain.consecutiveYears).toBe(4);
    expect(chain.exemptRenewalsInARow).toBe(1);
  });

  it('another insurer breaks it', () => {
    const chain = renewalChain([
      link('p2', 2027, { viaRenewalOf: 'p1', viaGroupMedicalExemption: true }),
      link('p1', 2026, { insurerId: 'ins-2' }),
    ]);
    expect(chain).toMatchObject({
      consecutiveYears: 1,
      stoppedBy: 'ANOTHER_INSURER',
      exemptRenewalsInARow: 0,
    });
  });

  it('a gap in cover breaks it: the next day continues, two days later does not', () => {
    const next = renewalChain([
      link('p2', 2027, { viaRenewalOf: 'p1' }),
      link('p1', 2026),
    ]);
    expect(next.consecutiveYears).toBe(2);
    const gap = renewalChain([
      link('p2', 2027, { viaRenewalOf: 'p1', inceptionDay: day('2027-01-02') }),
      link('p1', 2026),
    ]);
    expect(gap).toMatchObject({
      consecutiveYears: 1,
      stoppedBy: 'GAP_IN_COVER',
    });
  });

  it('a date that is not recorded breaks it, and so does a look-alike policy no renewal ties to this one', () => {
    expect(
      renewalChain([
        link('p2', 2027, { viaRenewalOf: 'p1', inceptionDay: null }),
        link('p1', 2026),
      ]).stoppedBy,
    ).toBe('DATE_NOT_RECORDED');
    expect(
      renewalChain([link('p2', 2027), link('p1', 2026)]).consecutiveYears,
    ).toBe(1);
  });

  it('with no figure in the register nothing is said about years left', () => {
    expect(
      groupMedicalYearsLeft(renewalChain([link('p1', 2026)]), null),
    ).toBeNull();
  });
});

describe('item 8 and 10 — outcomes, the next step and the rate', () => {
  it('same insurer or another is read off the two policies', () => {
    expect(renewedOutcome('ins-1', 'ins-1')).toBe('RENEWED_SAME_INSURER');
    expect(renewedOutcome('ins-1', 'ins-2')).toBe('RENEWED_OTHER_INSURER');
  });

  it('the rate: renewed over everything that ended, «not wanted» included; nothing ended is no rate', () => {
    expect(
      // 6 renewed of 10 that ended with an outcome; the 4 that ended before module 18 recorded
      // how are counted apart and are in no rate.
      renewalRatePercent({
        renewedSameInsurer: 5,
        renewedOtherInsurer: 1,
        lost: 2,
        notWanted: 2,
        endedWithNoOutcome: 4,
      }),
    ).toBe(60);
    expect(
      renewalRatePercent({
        renewedSameInsurer: 0,
        renewedOtherInsurer: 0,
        lost: 0,
        notWanted: 0,
        endedWithNoOutcome: 0,
      }),
    ).toBeNull();
  });

  const step = (over: Partial<Parameters<typeof renewalNextStep>[0]> = {}) =>
    renewalNextStep({
      open: true,
      endDateTold: true,
      insurerNotice: 'ON_TIME',
      customerIntent: 'TOLD_ON_TIME',
      requiresRemarketing: false,
      quotationsRequested: false,
      newPolicyIssued: false,
      endPassed: false,
      ...over,
    });

  it('the next step, in its order', () => {
    expect(step({ open: false })).toBe('NONE');
    expect(step({ newPolicyIssued: true })).toBe('RECORD_OUTCOME');
    expect(step({ endPassed: true })).toBe('RECORD_OUTCOME');
    expect(step({ endDateTold: false })).toBe('TELL_END_DATE');
    expect(step({ customerIntent: 'DUE' })).toBe('TELL_CUSTOMER_OF_INTENT');
    expect(
      step({ insurerNotice: 'NEVER_CAME', customerIntent: 'NOTHING_TO_TELL' }),
    ).toBe('RECORD_INSURER_NOTICE');
    expect(step({ requiresRemarketing: true })).toBe('REQUEST_NEW_QUOTATIONS');
    expect(step({ requiresRemarketing: true, quotationsRequested: true })).toBe(
      'FOLLOW_OPPORTUNITY',
    );
    expect(step()).toBe('FOLLOW_OPPORTUNITY');
  });
});
