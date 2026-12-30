import { describe, expect, it } from 'vitest';
import { addBusinessDays } from '../../common/business-days.util';
import {
  classifyRenewalCaseForRetention,
  deriveRetentionCaseView,
  isRenewalCaseConcluded,
  isRetentionCaseReason,
  isTerminalRetentionCaseStatus,
  retentionCaseAuditSnapshot,
  type RetentionCaseRow,
} from './retention-case.config';

/*
 * 🔴 THE CALENDAR IS A PARAMETER NOW — owner decision 200 (MODULE 2 CALENDAR), message 73 row 13.
 *
 * ⚠️ EVERY CLAIM IN THIS FILE IS UNCHANGED. The Friday+Saturday week these figures were computed
 * against is now stated BY THE TEST rather than hidden in the function, which is the whole change:
 * the week stopped being a constant and became an organisation's answer.
 */
const JORDAN_WEEK = { weekendDays: [5, 6], holidays: new Set<string>() };
/*
 * MODULE 18 ITEM 2 — the thirty working days are the OFFICE's row now, handed in. This is that
 * row's first value on the same week, so every claim below is the one it always was.
 */
const IDLE_AFTER = (days: number) => (from: Date) =>
  addBusinessDays(from, days, JORDAN_WEEK);
const NOW = new Date('2026-09-04T00:00:00.000Z');
// Well past the 30-business-day threshold from NOW.
const LONG_AGO = new Date('2026-06-01T00:00:00.000Z');
// Well within the threshold.
const RECENTLY = new Date('2026-09-01T00:00:00.000Z');

describe('classifyRenewalCaseForRetention (Process 46)', () => {
  it('LAPSED -> lapse_risk, regardless of how recently it was triggered', () => {
    expect(
      classifyRenewalCaseForRetention(
        { status: 'LAPSED', triggeredAt: RECENTLY },
        NOW,
        IDLE_AFTER(30),
      ),
    ).toBe('lapse_risk');
  });

  it('a stale, unresolved case (RENEWAL_DUE past the threshold) -> renewal_inactivity', () => {
    expect(
      classifyRenewalCaseForRetention(
        { status: 'RENEWAL_DUE', triggeredAt: LONG_AGO },
        NOW,
        IDLE_AFTER(30),
      ),
    ).toBe('renewal_inactivity');
  });

  it('every non-terminal status is eligible for the inactivity check, not just RENEWAL_DUE', () => {
    for (const status of [
      'IN_PROGRESS',
      'QUOTES_OBTAINED',
      'RECOMMENDED',
      'CLIENT_DECISION',
    ] as const) {
      expect(
        classifyRenewalCaseForRetention(
          { status, triggeredAt: LONG_AGO },
          NOW,
          IDLE_AFTER(30),
        ),
      ).toBe('renewal_inactivity');
    }
  });

  it('a fresh, unresolved case -> null (not due yet)', () => {
    expect(
      classifyRenewalCaseForRetention(
        { status: 'RENEWAL_DUE', triggeredAt: RECENTLY },
        NOW,
        IDLE_AFTER(30),
      ),
    ).toBeNull();
  });

  it('module 18 item 2: the same case is idle for an office that waits 10 days and not for one that waits 90', () => {
    const triggeredAt = new Date('2026-08-03T00:00:00.000Z');
    const open = { status: 'IN_PROGRESS' as const, triggeredAt };
    expect(classifyRenewalCaseForRetention(open, NOW, IDLE_AFTER(10))).toBe(
      'renewal_inactivity',
    );
    expect(
      classifyRenewalCaseForRetention(open, NOW, IDLE_AFTER(90)),
    ).toBeNull();
  });

  it('module 18 item 2: an office with no such row in force has no idle case — no figure of the code stands in', () => {
    expect(
      classifyRenewalCaseForRetention(
        { status: 'RENEWAL_DUE', triggeredAt: LONG_AGO },
        NOW,
        () => null,
      ),
    ).toBeNull();
  });

  it('RENEWED -> null, even if triggered long ago', () => {
    expect(
      classifyRenewalCaseForRetention(
        { status: 'RENEWED', triggeredAt: LONG_AGO },
        NOW,
        IDLE_AFTER(30),
      ),
    ).toBeNull();
  });

  it('CANCELLED -> null, even if triggered long ago', () => {
    expect(
      classifyRenewalCaseForRetention(
        { status: 'CANCELLED', triggeredAt: LONG_AGO },
        NOW,
        IDLE_AFTER(30),
      ),
    ).toBeNull();
  });

  it('isRenewalCaseConcluded is true only for RENEWED / CANCELLED, LAPSED is NOT concluded', () => {
    expect(isRenewalCaseConcluded('RENEWED')).toBe(true);
    expect(isRenewalCaseConcluded('CANCELLED')).toBe(true);
    expect(isRenewalCaseConcluded('LAPSED')).toBe(false);
    expect(isRenewalCaseConcluded('RENEWAL_DUE')).toBe(false);
  });
});

describe('isRetentionCaseReason / isTerminalRetentionCaseStatus (Process 46)', () => {
  it('accepts the two documented reasons, rejects anything else', () => {
    expect(isRetentionCaseReason('renewal_inactivity')).toBe(true);
    expect(isRetentionCaseReason('lapse_risk')).toBe(true);
    expect(isRetentionCaseReason('churn')).toBe(false);
  });

  it('only "closed" is terminal', () => {
    expect(isTerminalRetentionCaseStatus('closed')).toBe(true);
    expect(isTerminalRetentionCaseStatus('open')).toBe(false);
  });
});

describe('deriveRetentionCaseView (Process 46)', () => {
  const row: RetentionCaseRow = {
    id: 'rc-1',
    customerId: 'cust-1',
    // RULE 2 — supplied because the Row type REQUIRES it: the strict type is what names
    // every read path, which is why it is not optional.
    customer: { legalName: 'Al-Yarmouk Trading Company' },
    reason: 'lapse_risk',
    status: 'open',
    createdAt: new Date('2026-09-04T09:00:00.000Z'),
    closedAt: null,
  };

  it('renders an open case with ISO timestamps', () => {
    expect(deriveRetentionCaseView(row)).toEqual({
      id: 'rc-1',
      customerId: 'cust-1',
      customerName: 'Al-Yarmouk Trading Company',
      reason: 'lapse_risk',
      status: 'open',
      isClosed: false,
      createdAt: '2026-09-04T09:00:00.000Z',
      closedAt: null,
    });
  });

  it('a closed case carries closedAt + isClosed: true', () => {
    const v = deriveRetentionCaseView({
      ...row,
      status: 'closed',
      closedAt: new Date('2026-09-05T09:00:00.000Z'),
    });
    expect(v.isClosed).toBe(true);
    expect(v.closedAt).toBe('2026-09-05T09:00:00.000Z');
  });
});

describe('retentionCaseAuditSnapshot (Process 46)', () => {
  it('carries ids + reason + status only', () => {
    expect(
      retentionCaseAuditSnapshot({
        retentionCaseId: 'rc-1',
        customerId: 'cust-1',
        reason: 'renewal_inactivity',
        status: 'open',
      }),
    ).toEqual({
      retentionCaseId: 'rc-1',
      customerId: 'cust-1',
      reason: 'renewal_inactivity',
      status: 'open',
    });
  });
});
