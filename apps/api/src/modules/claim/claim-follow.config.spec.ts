import { describe, expect, it } from 'vitest';
import { ClaimStatus, Prisma } from '@ibms/db';
import type { ClaimCompanyDecisionKind } from '@ibms/db';
import {
  CLAIM_COMPANY_DECISION_DAYS_CODE,
  CLAIM_DECIDED_STATES,
  CLAIM_REASON_MIN_LENGTH,
  CLAIM_WITH_COMPANY_STATES,
  CLAIMS_COUNTED_BY_FIGURES_WHERE,
  LIGHT_CLAIM_STATES,
  LIGHT_STATE_FOR_OLD,
  MOTOR_CLAIM_REFERENCE_CODES,
  RETIRED_CLAIM_STATES,
  SETTLEMENT_COUNTED_BEFORE,
  addCalendarDays,
  adjusterLicenceExpired,
  calendarDaysBetween,
  claimAmountForFigures,
  companyDecisionPeriod,
  figureAmountOf,
  isClaimStale,
  isLightState,
  nextStepFor,
  type FigureClaimRow,
} from './claim-follow.config';
import { REFERENCE_ONLY_LEGAL_VALUE_CODES } from '../compliance-risk/legal-value-names.config';
import { WORKFLOW_TRANSITIONS } from '../workflow/workflow-transitions.config';

/**
 * MODULE 10 («قرارات ٩ تشرين الأول» رقم ٤٣ and owner decision 223) — the PURE rules of a claim the office FOLLOWS.
 *
 * Everything here needs no database and no clock of its own: the states and the mapping the
 * migration applied, the amount the figures read, the next step a claim's record shows, the
 * company's fourteen days, «راكد», and the loss adjuster's licence. What moves a claim is
 * `ClaimFollowService`; what the old six acts now answer is `claim.service.spec.ts`.
 */

const d = (iso: string) => new Date(iso);
const money = (v: string) => new Prisma.Decimal(v);

describe('the light states and the eight older words', () => {
  it('there are six light states, in the order a claim walks them', () => {
    expect([...LIGHT_CLAIM_STATES]).toEqual([
      'REPORTED',
      'SENT_TO_COMPANY',
      'COMPANY_ASKED_FOR_PAPERS',
      'COMPANY_DECIDED',
      'CUSTOMER_TOLD',
      'CLOSED',
    ]);
  });

  it('and eight older words no claim is in any longer', () => {
    expect([...RETIRED_CLAIM_STATES]).toEqual([
      'NOTIFIED',
      'REGISTERED',
      'DOCUMENTATION_IN_PROGRESS',
      'UNDER_ASSESSMENT',
      'APPROVED',
      'PARTIALLY_APPROVED',
      'DECLINED',
      'SETTLED',
    ]);
  });

  it('⛔ together they are EVERY ClaimStatus, with none in both — a status added to the enum must be put in one', () => {
    expect([...LIGHT_CLAIM_STATES, ...RETIRED_CLAIM_STATES].sort()).toEqual(
      Object.values(ClaimStatus).sort(),
    );
    expect(
      LIGHT_CLAIM_STATES.filter((s) =>
        (RETIRED_CLAIM_STATES as readonly string[]).includes(s),
      ),
    ).toEqual([]);
  });

  it('isLightState answers true for the six and false for the eight, and for a word that is no status', () => {
    for (const s of LIGHT_CLAIM_STATES) expect(isLightState(s)).toBe(true);
    for (const s of RETIRED_CLAIM_STATES) expect(isLightState(s)).toBe(false);
    expect(isLightState('SOMETHING_ELSE')).toBe(false);
    expect(isLightState('')).toBe(false);
  });

  it('every older word leads nowhere in the transition map, and no light state leads into one', () => {
    for (const old of RETIRED_CLAIM_STATES) {
      expect(WORKFLOW_TRANSITIONS.Claim[old]).toEqual([]);
    }
    const targets = Object.values(WORKFLOW_TRANSITIONS.Claim).flat();
    expect(
      targets.filter((t) =>
        (RETIRED_CLAIM_STATES as readonly string[]).includes(t),
      ),
    ).toEqual([]);
  });
});

describe('LIGHT_STATE_FOR_OLD — the mapping the migration applied', () => {
  it('maps EVERY ClaimStatus, and only ClaimStatuses', () => {
    expect(Object.keys(LIGHT_STATE_FOR_OLD).sort()).toEqual(
      Object.values(ClaimStatus).sort(),
    );
  });

  it('every answer is a light state — nothing is mapped onto an older word', () => {
    for (const [from, to] of Object.entries(LIGHT_STATE_FOR_OLD)) {
      expect(isLightState(to), `${from} -> ${to}`).toBe(true);
    }
  });

  it.each(LIGHT_CLAIM_STATES.map((s) => [s] as const))(
    'the light state %s maps to ITSELF',
    (state) => {
      expect(LIGHT_STATE_FOR_OLD[state]).toBe(state);
    },
  );

  it.each([
    ['NOTIFIED', 'REPORTED'],
    ['REGISTERED', 'SENT_TO_COMPANY'],
    ['DOCUMENTATION_IN_PROGRESS', 'SENT_TO_COMPANY'],
    ['UNDER_ASSESSMENT', 'SENT_TO_COMPANY'],
    ['APPROVED', 'COMPANY_DECIDED'],
    ['PARTIALLY_APPROVED', 'COMPANY_DECIDED'],
    ['DECLINED', 'COMPANY_DECIDED'],
    ['SETTLED', 'COMPANY_DECIDED'],
  ] as const)('the older word %s maps to %s', (old, light) => {
    expect(LIGHT_STATE_FOR_OLD[old]).toBe(light);
  });

  it('⛔ nothing is guessed: no older word maps to «customer told», and only CLOSED maps to CLOSED', () => {
    // A SETTLED claim reads «company decided» because that much is certain; whether the customer
    // was told is not on record, so it is not claimed — and a settled claim is not closed for him.
    const fromOld = RETIRED_CLAIM_STATES.map((s) => LIGHT_STATE_FOR_OLD[s]);
    expect(fromOld).not.toContain('CUSTOMER_TOLD');
    expect(fromOld).not.toContain('CLOSED');
    expect(LIGHT_STATE_FOR_OLD.CLOSED).toBe('CLOSED');
  });

  it('the mapping is idempotent — applying it twice changes nothing', () => {
    for (const status of Object.values(ClaimStatus)) {
      const once = LIGHT_STATE_FOR_OLD[status];
      expect(LIGHT_STATE_FOR_OLD[once]).toBe(once);
    }
  });
});

describe('the named state sets', () => {
  it('the company still owes an answer in «sent» and «papers asked» only', () => {
    expect([...CLAIM_WITH_COMPANY_STATES]).toEqual([
      'SENT_TO_COMPANY',
      'COMPANY_ASKED_FOR_PAPERS',
    ]);
  });

  it('the figures read the amount in «decided», «told» and «closed» only', () => {
    expect([...CLAIM_DECIDED_STATES]).toEqual([
      'COMPANY_DECIDED',
      'CUSTOMER_TOLD',
      'CLOSED',
    ]);
  });

  it('the old settlement is counted only where the claim had been SETTLED or CLOSED', () => {
    expect([...SETTLEMENT_COUNTED_BEFORE]).toEqual(['SETTLED', 'CLOSED']);
  });

  it('a reason is a sentence: ten characters, the transfer reason’s own floor (decision 188/1)', () => {
    expect(CLAIM_REASON_MIN_LENGTH).toBe(10);
  });
});

describe('claimAmountForFigures — the ONE answer every figure reads', () => {
  const row = (over: Partial<FigureClaimRow> = {}): FigureClaimRow => ({
    status: 'COMPANY_DECIDED',
    statusBeforeModule10: null,
    decisionInForce: null,
    settlementNet: null,
    ...over,
  });
  const decision = (
    kind: ClaimCompanyDecisionKind,
    approvedAmount: string | null,
  ) => ({ decision: kind, approvedAmount });

  describe('the decision in force wins, in the three decided states', () => {
    it.each(['COMPANY_DECIDED', 'CUSTOMER_TOLD', 'CLOSED'] as const)(
      'in %s an APPROVED decision is counted with the amount the company approved',
      (status) => {
        expect(
          claimAmountForFigures(
            row({ status, decisionInForce: decision('APPROVED', '17500.000') }),
          ),
        ).toEqual({ counted: true, amount: '17500.000' });
      },
    );

    it('a PARTIALLY_APPROVED decision is counted with its approved amount', () => {
      expect(
        claimAmountForFigures(
          row({ decisionInForce: decision('PARTIALLY_APPROVED', '4000.000') }),
        ),
      ).toEqual({ counted: true, amount: '4000.000' });
    });

    it('🔴 it wins OVER an old settlement — the company’s decision as it arrived, not the office’s old figure', () => {
      expect(
        claimAmountForFigures(
          row({
            status: 'CLOSED',
            statusBeforeModule10: 'SETTLED',
            settlementNet: '15000.000',
            decisionInForce: decision('APPROVED', '17500.000'),
          }),
        ),
      ).toEqual({ counted: true, amount: '17500.000' });
    });

    it('a Decimal amount is handed back as the Decimal it was — no float, no re-rounding', () => {
      const approved = money('17500.125');
      const answer = claimAmountForFigures(
        row({
          decisionInForce: { decision: 'APPROVED', approvedAmount: approved },
        }),
      );
      expect(answer.counted).toBe(true);
      expect(answer.amount).toBe(approved);
    });
  });

  describe('a REFUSED decision', () => {
    it('is COUNTED, with a null amount — a refused claim is a claim the figures know of, and it paid nothing', () => {
      expect(
        claimAmountForFigures(
          row({ decisionInForce: decision('REFUSED', null) }),
        ),
      ).toEqual({ counted: true, amount: null });
    });

    it('⛔ and an amount left on a REFUSED row is NOT read', () => {
      // A corrected decision can leave a figure behind on a row whose kind is now REFUSED. The
      // kind decides: refused is nothing paid.
      expect(
        claimAmountForFigures(
          row({ decisionInForce: decision('REFUSED', '9999.000') }),
        ),
      ).toEqual({ counted: true, amount: null });
    });

    it('and it still wins over an old settlement: the amount is null, not the settlement’s net', () => {
      expect(
        claimAmountForFigures(
          row({
            statusBeforeModule10: 'SETTLED',
            settlementNet: '15000.000',
            decisionInForce: decision('REFUSED', null),
          }),
        ),
      ).toEqual({ counted: true, amount: null });
    });
  });

  describe('the old settlement — only where the figures counted it before', () => {
    it.each(['SETTLED', 'CLOSED'] as const)(
      'a claim that had been %s before module 10 is counted with its settlement’s net',
      (before) => {
        expect(
          claimAmountForFigures(
            row({
              status: LIGHT_STATE_FOR_OLD[before],
              statusBeforeModule10: before,
              settlementNet: '15000.000',
            }),
          ),
        ).toEqual({ counted: true, amount: '15000.000' });
      },
    );

    it('a claim CLOSED before module 10 with no settlement (it had been declined) is counted with a null amount', () => {
      expect(
        claimAmountForFigures(
          row({ status: 'CLOSED', statusBeforeModule10: 'CLOSED' }),
        ),
      ).toEqual({ counted: true, amount: null });
    });

    it.each([
      'NOTIFIED',
      'REGISTERED',
      'DOCUMENTATION_IN_PROGRESS',
      'UNDER_ASSESSMENT',
      'APPROVED',
      'PARTIALLY_APPROVED',
      'DECLINED',
    ] as const)(
      '⛔ a claim that had been %s is NOT counted through its settlement, even if a settlement row exists',
      (before) => {
        // An old settlement still waiting for its second approval sat on an APPROVED claim. It
        // was not counted then, and it is not counted now.
        expect(
          claimAmountForFigures(
            row({
              status: LIGHT_STATE_FOR_OLD[before],
              statusBeforeModule10: before,
              settlementNet: '15000.000',
            }),
          ),
        ).toEqual({ counted: false, amount: null });
      },
    );

    it('🔴 an old APPROVED claim mapped to COMPANY_DECIDED with no decision on record is NOT counted', () => {
      // The case by name: the light state alone says «decided», and nothing says for how much.
      expect(
        claimAmountForFigures({
          status: 'COMPANY_DECIDED',
          statusBeforeModule10: 'APPROVED',
          decisionInForce: null,
          settlementNet: null,
        }),
      ).toEqual({ counted: false, amount: null });
    });
  });

  describe('a decision is read only once the claim is IN a decided state', () => {
    it.each([
      'REPORTED',
      'SENT_TO_COMPANY',
      'COMPANY_ASKED_FOR_PAPERS',
    ] as const)(
      '⛔ a claim still %s is not counted through a decision row it carries',
      (status) => {
        expect(
          claimAmountForFigures(
            row({ status, decisionInForce: decision('APPROVED', '17500.000') }),
          ),
        ).toEqual({ counted: false, amount: null });
      },
    );

    it.each(RETIRED_CLAIM_STATES.map((s) => [s] as const))(
      'nor is a claim somehow left on the older word %s',
      (status) => {
        expect(
          claimAmountForFigures(
            row({ status, decisionInForce: decision('APPROVED', '17500.000') }),
          ),
        ).toEqual({ counted: false, amount: null });
      },
    );

    it('but its OLD settlement still counts if it had been SETTLED — the two routes are independent', () => {
      // A claim settled before the change, re-opened to «sent» by nothing the product does; the
      // function answers from what it is handed and does not need the status to agree.
      expect(
        claimAmountForFigures(
          row({
            status: 'SENT_TO_COMPANY',
            statusBeforeModule10: 'SETTLED',
            settlementNet: '15000.000',
            decisionInForce: decision('APPROVED', '17500.000'),
          }),
        ),
      ).toEqual({ counted: true, amount: '15000.000' });
    });
  });

  it('`counted: false` is an ABSENCE, not a zero: a new claim with nothing decided contributes nothing', () => {
    for (const status of LIGHT_CLAIM_STATES) {
      expect(claimAmountForFigures(row({ status }))).toEqual({
        counted: false,
        amount: null,
      });
    }
  });
});

describe('the figure repositories’ filter and reader agree with the function', () => {
  it('the `where` selects the two routes the function counts — old SETTLED/CLOSED, or a decided state WITH a decision', () => {
    expect(CLAIMS_COUNTED_BY_FIGURES_WHERE).toEqual({
      OR: [
        { statusBeforeModule10: { in: ['SETTLED', 'CLOSED'] } },
        {
          status: { in: ['COMPANY_DECIDED', 'CUSTOMER_TOLD', 'CLOSED'] },
          companyDecisions: { some: {} },
        },
      ],
    });
  });

  const claim = (
    over: Partial<Parameters<typeof figureAmountOf>[0]> = {},
  ): Parameters<typeof figureAmountOf>[0] => ({
    status: 'COMPANY_DECIDED',
    statusBeforeModule10: null,
    settlement: null,
    companyDecisions: [],
    ...over,
  });

  it('figureAmountOf reads the FIRST decision handed to it as the one in force', () => {
    // `CLAIM_FIGURE_SELECT` asks for the uncorrected decisions, newest first, take 1.
    const amount = figureAmountOf(
      claim({
        companyDecisions: [
          { decision: 'APPROVED', approvedAmount: money('17500.000') },
        ],
      }),
    );
    expect(amount?.toFixed(3)).toBe('17500.000');
  });

  it('figureAmountOf answers null for a REFUSED decision and for a claim that is not counted', () => {
    expect(
      figureAmountOf(
        claim({
          companyDecisions: [{ decision: 'REFUSED', approvedAmount: null }],
        }),
      ),
    ).toBeNull();
    expect(figureAmountOf(claim())).toBeNull();
  });

  it('figureAmountOf falls to the old settlement’s net only for a claim SETTLED or CLOSED before', () => {
    const settlement = { netSettlement: money('15000.000') };
    expect(
      figureAmountOf(
        claim({ statusBeforeModule10: 'SETTLED', settlement }),
      )?.toFixed(3),
    ).toBe('15000.000');
    expect(
      figureAmountOf(claim({ statusBeforeModule10: 'APPROVED', settlement })),
    ).toBeNull();
  });

  it('the amount is a Decimal at fils precision — never a float', () => {
    const amount = figureAmountOf(
      claim({
        companyDecisions: [
          { decision: 'PARTIALLY_APPROVED', approvedAmount: money('0.105') },
        ],
      }),
    );
    expect(amount).toBeInstanceOf(Prisma.Decimal);
    expect(amount?.toFixed(3)).toBe('0.105');
  });
});

describe('nextStepFor — ONE step, the one that moves the claim', () => {
  it.each([
    ['REPORTED', 'SEND_TO_COMPANY'],
    ['SENT_TO_COMPANY', 'AWAIT_COMPANY'],
    ['COMPANY_ASKED_FOR_PAPERS', 'COMPLETE_PAPERS'],
    ['CUSTOMER_TOLD', 'CLOSE'],
  ] as const)(
    '%s -> %s, with or without a decision on record',
    (status, step) => {
      expect(nextStepFor({ status, hasDecisionInForce: false })).toBe(step);
      expect(nextStepFor({ status, hasDecisionInForce: true })).toBe(step);
    },
  );

  it('COMPANY_DECIDED with a decision in force -> TELL_CUSTOMER', () => {
    expect(
      nextStepFor({ status: 'COMPANY_DECIDED', hasDecisionInForce: true }),
    ).toBe('TELL_CUSTOMER');
  });

  it('COMPANY_DECIDED with NO decision on record -> RECORD_DECISION_AS_ARRIVED', () => {
    // A claim decided BEFORE the change carries the light word and no decision row: the customer
    // cannot be told of a decision that is not on record as it arrived.
    expect(
      nextStepFor({ status: 'COMPANY_DECIDED', hasDecisionInForce: false }),
    ).toBe('RECORD_DECISION_AS_ARRIVED');
  });

  it('decision 231/2 — opened again after the decision -> the NEW decision first; once it is recorded -> TELL_CUSTOMER', () => {
    const asked = {
      status: 'COMPANY_DECIDED',
      hasDecisionInForce: true,
    } as const;
    expect(nextStepFor({ ...asked, reopenedAfterDecision: true })).toBe(
      'RECORD_NEW_DECISION',
    );
    expect(nextStepFor({ ...asked, reopenedAfterDecision: false })).toBe(
      'TELL_CUSTOMER',
    );
  });

  it('CLOSED has no next step', () => {
    expect(
      nextStepFor({ status: 'CLOSED', hasDecisionInForce: true }),
    ).toBeNull();
    expect(
      nextStepFor({ status: 'CLOSED', hasDecisionInForce: false }),
    ).toBeNull();
  });

  it.each(RETIRED_CLAIM_STATES.map((s) => [s] as const))(
    'the older word %s has no next step — nothing is offered for a state no claim is in',
    (status) => {
      expect(nextStepFor({ status, hasDecisionInForce: true })).toBeNull();
      expect(nextStepFor({ status, hasDecisionInForce: false })).toBeNull();
    },
  );

  it('every OPEN light state has a step — a followed claim is never left with nothing to do', () => {
    for (const status of LIGHT_CLAIM_STATES.filter((s) => s !== 'CLOSED')) {
      expect(nextStepFor({ status, hasDecisionInForce: true })).not.toBeNull();
      expect(nextStepFor({ status, hasDecisionInForce: false })).not.toBeNull();
    }
  });
});

describe('calendar days, on the dates as written', () => {
  it('counts whole days between two dates', () => {
    expect(calendarDaysBetween(d('2026-03-01'), d('2026-03-15'))).toBe(14);
    expect(calendarDaysBetween(d('2026-03-15'), d('2026-03-15'))).toBe(0);
    expect(calendarDaysBetween(d('2026-03-15'), d('2026-03-14'))).toBe(-1);
  });

  it('ignores the time of day — 23:59 and 00:01 on consecutive dates are one day apart', () => {
    expect(
      calendarDaysBetween(
        d('2026-03-01T23:59:00.000Z'),
        d('2026-03-02T00:01:00.000Z'),
      ),
    ).toBe(1);
    expect(
      calendarDaysBetween(
        d('2026-03-01T00:01:00.000Z'),
        d('2026-03-01T23:59:00.000Z'),
      ),
    ).toBe(0);
  });

  it('crosses a month end, a year end and a leap day', () => {
    expect(calendarDaysBetween(d('2026-01-31'), d('2026-02-01'))).toBe(1);
    expect(calendarDaysBetween(d('2026-12-31'), d('2027-01-01'))).toBe(1);
    expect(calendarDaysBetween(d('2028-02-28'), d('2028-03-01'))).toBe(2);
  });

  it('addCalendarDays lands on midnight UTC of the day, across a month end', () => {
    expect(addCalendarDays(d('2026-03-01T15:30:00.000Z'), 14)).toEqual(
      d('2026-03-15T00:00:00.000Z'),
    );
    expect(addCalendarDays(d('2026-01-25'), 14)).toEqual(
      d('2026-02-08T00:00:00.000Z'),
    );
  });
});

describe('companyDecisionPeriod — the fourteen days (decision 223/1)', () => {
  const PAPERS = d('2026-03-01T00:00:00.000Z');
  const period = (
    over: Partial<Parameters<typeof companyDecisionPeriod>[0]> = {},
  ) =>
    companyDecisionPeriod({
      days: 14,
      papersCompleteOn: PAPERS,
      decided: false,
      today: d('2026-03-05T00:00:00.000Z'),
      ...over,
    });

  it('the register code this period is read by is the vehicle-claim CALENDAR-days one', () => {
    expect(CLAIM_COMPANY_DECISION_DAYS_CODE).toBe(
      'MOTOR_CLAIM_COMPANY_DECISION_CALENDAR_DAYS',
    );
    expect(MOTOR_CLAIM_REFERENCE_CODES).toContain(
      CLAIM_COMPANY_DECISION_DAYS_CODE,
    );
  });

  it('⛔ every figure shown beside a motor claim is one an office may NOT declare — the two lists are one set', () => {
    expect([...REFERENCE_ONLY_LEGAL_VALUE_CODES].sort()).toEqual(
      [...MOTOR_CLAIM_REFERENCE_CODES].sort(),
    );
  });

  describe('⛔ nothing is counted without the papers-complete date', () => {
    it('no papersCompleteOn -> no last day, no days elapsed, not passed — however long ago «today» is', () => {
      expect(
        period({ papersCompleteOn: null, today: d('2030-01-01') }),
      ).toEqual({
        days: 14,
        papersCompleteOn: null,
        lastDay: null,
        daysElapsed: null,
        passed: false,
      });
    });

    it('and with no figure in force nothing is counted either — the date is echoed, the period is not invented', () => {
      expect(period({ days: null, today: d('2030-01-01') })).toEqual({
        days: null,
        papersCompleteOn: PAPERS,
        lastDay: null,
        daysElapsed: null,
        passed: false,
      });
    });

    it('neither', () => {
      expect(period({ days: null, papersCompleteOn: null })).toEqual({
        days: null,
        papersCompleteOn: null,
        lastDay: null,
        daysElapsed: null,
        passed: false,
      });
    });
  });

  it('counts fourteen CALENDAR days from the day the papers were complete — weekends included', () => {
    // 1 March 2026 is a Sunday; fourteen calendar days later is Sunday 15 March — two Fridays
    // and two Saturdays inside the count. Counted in working days the last day would fall later.
    const view = period();
    expect(view.lastDay).toEqual(d('2026-03-15T00:00:00.000Z'));
    expect(view.daysElapsed).toBe(4);
    expect(view.days).toBe(14);
    expect(view.papersCompleteOn).toBe(PAPERS);
    expect(view.passed).toBe(false);
  });

  describe('the boundary', () => {
    it('on the day the papers were complete: day 0, not passed', () => {
      const view = period({ today: PAPERS });
      expect(view.daysElapsed).toBe(0);
      expect(view.passed).toBe(false);
    });

    it('day 13: not passed', () => {
      const view = period({ today: d('2026-03-14T00:00:00.000Z') });
      expect(view.daysElapsed).toBe(13);
      expect(view.passed).toBe(false);
    });

    it('🔴 day 14 — the last day itself — is NOT passed', () => {
      const view = period({ today: d('2026-03-15T00:00:00.000Z') });
      expect(view.daysElapsed).toBe(14);
      expect(view.lastDay).toEqual(d('2026-03-15T00:00:00.000Z'));
      expect(view.passed).toBe(false);
    });

    it('and is still not passed at the last minute of day 14', () => {
      const view = period({ today: d('2026-03-15T23:59:59.999Z') });
      expect(view.daysElapsed).toBe(14);
      expect(view.passed).toBe(false);
    });

    it('🔴 day 15 IS passed', () => {
      const view = period({ today: d('2026-03-16T00:00:00.000Z') });
      expect(view.daysElapsed).toBe(15);
      expect(view.passed).toBe(true);
    });
  });

  describe('a decided claim', () => {
    it('is NOT passed on day 15', () => {
      const view = period({
        decided: true,
        today: d('2026-03-16T00:00:00.000Z'),
      });
      expect(view.passed).toBe(false);
      // The count itself is still shown: how long the company took is a fact worth reading.
      expect(view.daysElapsed).toBe(15);
      expect(view.lastDay).toEqual(d('2026-03-15T00:00:00.000Z'));
    });

    it('nor a year later', () => {
      expect(
        period({ decided: true, today: d('2027-03-16T00:00:00.000Z') }).passed,
      ).toBe(false);
    });
  });

  it('the figure is the register’s, not fourteen written here: a row saying 10 moves the last day and the verdict', () => {
    const view = period({ days: 10, today: d('2026-03-12T00:00:00.000Z') });
    expect(view.lastDay).toEqual(d('2026-03-11T00:00:00.000Z'));
    expect(view.daysElapsed).toBe(11);
    expect(view.passed).toBe(true);
  });
});

describe('isClaimStale — «راكد» (decision 188/3)', () => {
  it('⛔ with NO office limit, no claim is ever stale — «لا يُخترَع رقم»', () => {
    for (const status of Object.values(ClaimStatus)) {
      expect(
        isClaimStale({ status, daysInState: 100_000, officeLimitDays: null }),
      ).toBe(false);
    }
  });

  describe('the boundary, at a limit of 30', () => {
    it.each([
      [0, false],
      [29, false],
      [30, false], // AT the limit: not stale — «longer than» the limit
      [31, true], // one day over
      [365, true],
    ] as const)('%i days in one state -> stale: %s', (daysInState, stale) => {
      expect(
        isClaimStale({
          status: 'SENT_TO_COMPANY',
          daysInState,
          officeLimitDays: 30,
        }),
      ).toBe(stale);
    });
  });

  it.each([
    'REPORTED',
    'SENT_TO_COMPANY',
    'COMPANY_ASKED_FOR_PAPERS',
    'COMPANY_DECIDED',
    'CUSTOMER_TOLD',
  ] as const)(
    'every OPEN state can be stale: %s, one day over the limit',
    (status) => {
      expect(isClaimStale({ status, daysInState: 8, officeLimitDays: 7 })).toBe(
        true,
      );
    },
  );

  it('⛔ a CLOSED claim is never stale, however long ago it closed', () => {
    expect(
      isClaimStale({ status: 'CLOSED', daysInState: 31, officeLimitDays: 30 }),
    ).toBe(false);
    expect(
      isClaimStale({
        status: 'CLOSED',
        daysInState: 100_000,
        officeLimitDays: 1,
      }),
    ).toBe(false);
  });

  it('a limit of ZERO is a limit, not «none»: one day in a state is stale, the same day is not', () => {
    expect(
      isClaimStale({ status: 'REPORTED', daysInState: 0, officeLimitDays: 0 }),
    ).toBe(false);
    expect(
      isClaimStale({ status: 'REPORTED', daysInState: 1, officeLimitDays: 0 }),
    ).toBe(true);
  });
});

describe('adjusterLicenceExpired — declared, never blocked (item 12)', () => {
  const TODAY = d('2026-12-25T10:30:00.000Z');

  it('a licence that expires TODAY has not expired', () => {
    expect(adjusterLicenceExpired(d('2026-12-25T00:00:00.000Z'), TODAY)).toBe(
      false,
    );
    // Whatever time of day either carries: it is the DATE that is compared.
    expect(adjusterLicenceExpired(d('2026-12-25T23:59:59.000Z'), TODAY)).toBe(
      false,
    );
  });

  it('a licence that expired YESTERDAY has expired', () => {
    expect(adjusterLicenceExpired(d('2026-12-24T00:00:00.000Z'), TODAY)).toBe(
      true,
    );
    expect(adjusterLicenceExpired(d('2026-12-24T23:59:59.000Z'), TODAY)).toBe(
      true,
    );
  });

  it('a licence that expires tomorrow, or in a year, has not', () => {
    expect(adjusterLicenceExpired(d('2026-12-26'), TODAY)).toBe(false);
    expect(adjusterLicenceExpired(d('2027-12-25'), TODAY)).toBe(false);
  });

  it('a licence that expired long ago has', () => {
    expect(adjusterLicenceExpired(d('2020-01-01'), TODAY)).toBe(true);
  });

  it('NO recorded expiry is not an expired licence — nothing is declared about a date nobody wrote', () => {
    expect(adjusterLicenceExpired(null, TODAY)).toBe(false);
  });
});
