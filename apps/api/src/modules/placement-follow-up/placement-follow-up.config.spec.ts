import { Prisma, type LegalValue } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  COVER_NOTE_ALERT_HOURS_DEFAULT,
  DEEMED_ACCEPTANCE_ARTICLE,
  DEEMED_ACCEPTANCE_ARTICLE_EN,
  DEEMED_ACCEPTANCE_LEGAL_VALUE_CODE,
  deemedAcceptanceRuleFrom,
  deriveApplicationStanding,
  deriveCoverNoteStanding,
  effectiveReceiptDate,
  LETTER_BODY,
  withdrawnResponseIds,
} from './placement-follow-up.config';

const LAST = '2027-02-01';

describe('deriveApplicationStanding — Law 11 of 2026 art. 4/b, owner decision 218 ruling 7', () => {
  it('waits through the last day, and is deemed accepted the day after — a fixture on each side', () => {
    expect(deriveApplicationStanding(LAST, [], '2027-02-01').state).toBe(
      'AWAITING_INSURER',
    );
    expect(deriveApplicationStanding(LAST, [], '2027-02-02').state).toBe(
      'DEEMED_ACCEPTED',
    );
  });

  it('a WRITTEN refusal on the last day is a refusal', () => {
    expect(
      deriveApplicationStanding(
        LAST,
        [{ kind: 'REFUSED', respondedOn: LAST, inWriting: true }],
        '2027-03-01',
      ),
    ).toEqual({
      state: 'REFUSED',
      lastDayToRefuse: LAST,
      lateOrUnwrittenRefusal: null,
    });
  });

  it('🔴 a LATE refusal is recorded BESIDE the deemed acceptance, never over it', () => {
    const late = {
      kind: 'REFUSED',
      respondedOn: '2027-02-05',
      inWriting: true,
    } as const;
    expect(deriveApplicationStanding(LAST, [late], '2027-02-10')).toEqual({
      state: 'DEEMED_ACCEPTED',
      lastDayToRefuse: LAST,
      lateOrUnwrittenRefusal: late,
    });
  });

  it('a refusal that was NOT in writing does not stop the acceptance either — the article says «in writing»', () => {
    const spoken = {
      kind: 'REFUSED',
      respondedOn: '2027-01-20',
      inWriting: false,
    } as const;
    const standing = deriveApplicationStanding(LAST, [spoken], '2027-02-10');
    expect(standing.state).toBe('DEEMED_ACCEPTED');
    expect(standing.lateOrUnwrittenRefusal).toEqual(spoken);
  });

  it('an acceptance in writing is an acceptance, before or after the last day', () => {
    expect(
      deriveApplicationStanding(
        LAST,
        [{ kind: 'ACCEPTED', respondedOn: '2027-01-15', inWriting: true }],
        '2027-01-16',
      ).state,
    ).toBe('ACCEPTED');
  });
});

describe('the two letters — owner decision 212', () => {
  it("are the owner's own sentences, byte for byte", () => {
    expect(LETTER_BODY.ACCEPTANCE).toBe(
      'نعلمكم بموافقتنا على عرض السعر، نرجو تصدير البوليصة',
    );
    expect(LETTER_BODY.APOLOGY).toBe(
      'نشكركم على تقديم عرض السعر، ولكن يؤسفنا إبلاغكم بعدم الموافقة',
    );
  });
});

describe('deriveCoverNoteStanding — by hour and minute', () => {
  const note = {
    issuedAt: new Date('2027-01-10T08:30:00.000Z'),
    expiresAt: new Date('2027-01-20T16:45:00.000Z'),
  };
  const at = (iso: string) =>
    deriveCoverNoteStanding(
      note,
      new Date(iso),
      COVER_NOTE_ALERT_HOURS_DEFAULT,
    );

  it('is not started one minute before its start, and in force at it', () => {
    expect(at('2027-01-10T08:29:00.000Z')).toBe('NOT_STARTED');
    expect(at('2027-01-10T08:30:00.000Z')).toBe('IN_FORCE');
  });

  it('warns from the alert window, to the minute', () => {
    const windowStart = new Date(
      note.expiresAt.getTime() - COVER_NOTE_ALERT_HOURS_DEFAULT * 3_600_000,
    );
    expect(
      deriveCoverNoteStanding(
        note,
        new Date(windowStart.getTime() - 60_000),
        COVER_NOTE_ALERT_HOURS_DEFAULT,
      ),
    ).toBe('IN_FORCE');
    expect(
      deriveCoverNoteStanding(
        note,
        windowStart,
        COVER_NOTE_ALERT_HOURS_DEFAULT,
      ),
    ).toBe('ENDING_SOON');
  });

  it('decision 221/2 — the window is the OFFICE’s own hours: the same minute reads differently for 48 and for 6', () => {
    // 20 hours before the end: inside a 48-hour window, outside a 6-hour one.
    const twentyHoursBefore = new Date(
      note.expiresAt.getTime() - 20 * 3_600_000,
    );
    expect(deriveCoverNoteStanding(note, twentyHoursBefore, 48)).toBe(
      'ENDING_SOON',
    );
    expect(deriveCoverNoteStanding(note, twentyHoursBefore, 6)).toBe(
      'IN_FORCE',
    );
    // And the 6-hour office is alerted at its own minute, not a minute before.
    const sixBefore = new Date(note.expiresAt.getTime() - 6 * 3_600_000);
    expect(
      deriveCoverNoteStanding(note, new Date(sixBefore.getTime() - 60_000), 6),
    ).toBe('IN_FORCE');
    expect(deriveCoverNoteStanding(note, sixBefore, 6)).toBe('ENDING_SOON');
  });

  it('has ended AT its end minute, not a day later', () => {
    expect(at('2027-01-20T16:44:00.000Z')).toBe('ENDING_SOON');
    expect(at('2027-01-20T16:45:00.000Z')).toBe('ENDED');
  });
});

describe('module 19 part 0 — the law’s name, and corrections', () => {
  it('item 3 — it is the law of insurance CONTRACTS, in both languages', () => {
    expect(DEEMED_ACCEPTANCE_ARTICLE).toBe(
      'قانون عقود التأمين رقم (11) لسنة 2026، المادة 4/ب',
    );
    expect(DEEMED_ACCEPTANCE_ARTICLE_EN).toBe(
      'Insurance Contracts Law No. 11 of 2026, art. 4/b',
    );
    // The wrong name, by its exact words: «قانون التأمين رقم» with no «عقود».
    expect(DEEMED_ACCEPTANCE_ARTICLE).not.toContain('قانون التأمين رقم');
    expect(DEEMED_ACCEPTANCE_ARTICLE_EN).not.toMatch(/(^|[^s] )Insurance Law/);
  });

  const at = (iso: string) => new Date(iso);

  it('item 5 — the date in force is the LATEST correction’s; with none it is the one first typed', () => {
    expect(effectiveReceiptDate('2027-01-04', [])).toBe('2027-01-04');
    expect(
      effectiveReceiptDate('2027-01-04', [
        {
          responseId: null,
          correctedReceivedOn: '2027-01-11',
          createdAt: at('2027-02-02T10:00:00Z'),
        },
        {
          responseId: null,
          correctedReceivedOn: '2027-01-06',
          createdAt: at('2027-02-01T10:00:00Z'),
        },
      ]),
    ).toBe('2027-01-11');
  });

  it('item 5 — a withdrawn answer does not move the receipt date, and is named', () => {
    const corrections = [
      {
        responseId: 'r-1',
        correctedReceivedOn: null,
        createdAt: at('2027-02-03T10:00:00Z'),
      },
    ];
    expect(effectiveReceiptDate('2027-01-04', corrections)).toBe('2027-01-04');
    expect([...withdrawnResponseIds(corrections)]).toEqual(['r-1']);
    expect(withdrawnResponseIds([]).size).toBe(0);
  });

  it('item 5 — the standing is derived WITHOUT a withdrawn refusal: a fixture on each side', () => {
    const refusal = {
      kind: 'REFUSED' as const,
      respondedOn: '2027-01-20',
      inWriting: true,
    };
    // Standing with the mistyped refusal on the record…
    expect(deriveApplicationStanding(LAST, [refusal], '2027-02-05').state).toBe(
      'REFUSED',
    );
    // …and with it withdrawn (the service filters it out before deriving).
    expect(deriveApplicationStanding(LAST, [], '2027-02-05').state).toBe(
      'DEEMED_ACCEPTED',
    );
  });
});

describe('module 19 part 1, what was left, item 3 — an application received before the law applied', () => {
  const row = (effectiveFrom: string, extra: Record<string, unknown> = {}) =>
    ({
      code: DEEMED_ACCEPTANCE_LEGAL_VALUE_CODE,
      organizationId: null,
      correctedAt: null,
      kind: 'WORKING_DAYS',
      numericValue: new Prisma.Decimal(14),
      effectiveFrom: new Date(`${effectiveFrom}T00:00:00.000Z`),
      effectiveTo: null,
      ...extra,
    }) as unknown as LegalValue;
  const inForce = row('2026-08-04');

  it('the day BEFORE the law applies has no deemed acceptance; the day it applies has the figure — a fixture on each side', () => {
    expect(deemedAcceptanceRuleFrom([], [inForce], '2026-08-03')).toEqual({
      applies: false,
      lawAppliesFrom: '2026-08-04',
    });
    expect(
      deemedAcceptanceRuleFrom([inForce], [inForce], '2026-08-04'),
    ).toEqual({ applies: true, workingDays: 14 });
  });

  it('the CORRECTED row (6/5/2026) does not count as a start: a date between the two is before the law', () => {
    const wrong = row('2026-05-06', { correctedAt: new Date() });
    expect(
      deemedAcceptanceRuleFrom([], [inForce, wrong], '2026-06-15'),
    ).toEqual({ applies: false, lawAppliesFrom: '2026-08-04' });
  });

  it('a register with NO row for the code still refuses by the register’s own code — that is a fault, not a state', () => {
    expect(() => deemedAcceptanceRuleFrom([], [], '2026-06-15')).toThrow(
      /LEGAL_VALUE|not in force|INSURANCE_APPLICATION_DEEMED_ACCEPTANCE_WORKING_DAYS/,
    );
  });

  it('⛔ it never becomes «مقبول حكماً», however long ago: it waits, and says so', () => {
    expect(deriveApplicationStanding(null, [], '2030-01-01')).toEqual({
      state: 'BEFORE_THE_LAW',
      lastDayToRefuse: null,
      lateOrUnwrittenRefusal: null,
    });
  });

  it('the company’s own answer still stands: a written refusal refuses, an acceptance accepts, an unwritten refusal is shown beside', () => {
    expect(
      deriveApplicationStanding(
        null,
        [{ kind: 'REFUSED', respondedOn: '2026-07-20', inWriting: true }],
        '2026-12-25',
      ).state,
    ).toBe('REFUSED');
    expect(
      deriveApplicationStanding(
        null,
        [{ kind: 'ACCEPTED', respondedOn: '2026-07-20', inWriting: true }],
        '2026-12-25',
      ).state,
    ).toBe('ACCEPTED');
    const spoken = deriveApplicationStanding(
      null,
      [{ kind: 'REFUSED', respondedOn: '2026-07-20', inWriting: false }],
      '2026-12-25',
    );
    expect(spoken.state).toBe('BEFORE_THE_LAW');
    expect(spoken.lateOrUnwrittenRefusal?.respondedOn).toBe('2026-07-20');
  });
});
