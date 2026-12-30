import { describe, expect, it } from 'vitest';
import { DURATION_FLOOR_DAYS, isBelowFloor } from './duration-floor.config';
import { SLA_REGISTRY } from './sla-registry.config';

describe('the waits before a deletion (owner decisions 233/2, 234, 240)', () => {
  it('names the seven and the figure the decisions state', () => {
    expect(DURATION_FLOOR_DAYS).toEqual({
      erasure_cancellation_window: 7,
      unattached_paper: 7,
      unsaved_paper: 7,
      deletion_notice_lead: 2,
      replaced_medical_report: 7,
      refused_import_row: 30,
      cheque_due_alert: 1,
    });
  });

  it.each(Object.entries(DURATION_FLOOR_DAYS))(
    '%s: %i days is kept, one day fewer is refused, more is the office’s to choose',
    (process, floor) => {
      expect(isBelowFloor(process, floor, 'CALENDAR_DAYS')).toBe(false);
      expect(isBelowFloor(process, floor - 1, 'CALENDAR_DAYS')).toBe(true);
      expect(isBelowFloor(process, floor + 1, 'CALENDAR_DAYS')).toBe(false);
      // Another unit makes the same number mean something else.
      expect(isBelowFloor(process, floor * 100, 'HOURS')).toBe(true);
    },
  );

  it('every one is a real process whose own default stands on its floor', () => {
    for (const [process, floor] of Object.entries(DURATION_FLOOR_DAYS)) {
      const entry = SLA_REGISTRY.find((e) => e.workflowName === process);
      expect(entry?.duration, process).toEqual({
        value: floor,
        unit: 'calendarDays',
      });
    }
  });

  it('the staff alert has no floor: the office may make it one day', () => {
    expect(
      isBelowFloor('staff_approval_expiry_alert', 1, 'CALENDAR_DAYS'),
    ).toBe(false);
  });
});
