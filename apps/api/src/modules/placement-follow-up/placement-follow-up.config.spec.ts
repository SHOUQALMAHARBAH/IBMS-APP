import { describe, expect, it } from 'vitest';
import {
  COVER_NOTE_ALERT_HOURS_BEFORE_END,
  deriveApplicationStanding,
  deriveCoverNoteStanding,
  LETTER_BODY,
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
  const at = (iso: string) => deriveCoverNoteStanding(note, new Date(iso));

  it('is not started one minute before its start, and in force at it', () => {
    expect(at('2027-01-10T08:29:00.000Z')).toBe('NOT_STARTED');
    expect(at('2027-01-10T08:30:00.000Z')).toBe('IN_FORCE');
  });

  it('warns from the alert window, to the minute', () => {
    const windowStart = new Date(
      note.expiresAt.getTime() - COVER_NOTE_ALERT_HOURS_BEFORE_END * 3_600_000,
    );
    expect(
      deriveCoverNoteStanding(note, new Date(windowStart.getTime() - 60_000)),
    ).toBe('IN_FORCE');
    expect(deriveCoverNoteStanding(note, windowStart)).toBe('ENDING_SOON');
  });

  it('has ended AT its end minute, not a day later', () => {
    expect(at('2027-01-20T16:44:00.000Z')).toBe('ENDING_SOON');
    expect(at('2027-01-20T16:45:00.000Z')).toBe('ENDED');
  });
});
