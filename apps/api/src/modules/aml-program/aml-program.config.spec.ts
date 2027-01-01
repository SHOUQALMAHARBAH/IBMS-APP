import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ASSESSMENT_ALERT_DAYS,
  nextAssessmentDue,
  officerEndMissingFacts,
  officerMissingFacts,
  suspicionState,
} from './aml-program.config';

const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

describe('art. 13/د — when the next yearly assessment is due', () => {
  it('none ever recorded: it says so, and no date is invented', () => {
    expect(nextAssessmentDue(null, day('2026-12-28'))).toEqual({
      state: 'NEVER_RECORDED',
      dueOn: null,
      alert: false,
      overdue: false,
    });
  });

  it('is due one year after the END of the last period assessed', () => {
    const due = nextAssessmentDue(day('2025-12-31'), day('2026-06-01'));
    expect(due).toEqual({
      state: 'DUE',
      dueOn: '2026-12-31',
      alert: false,
      overdue: false,
    });
  });

  it('alerts from exactly the alert window before the day — one day earlier it does not', () => {
    expect(ASSESSMENT_ALERT_DAYS).toBe(30);
    // 2026-12-31 minus 30 days is 2026-12-01.
    expect(nextAssessmentDue(day('2025-12-31'), day('2026-11-30')).alert).toBe(
      false,
    );
    expect(nextAssessmentDue(day('2025-12-31'), day('2026-12-01')).alert).toBe(
      true,
    );
  });

  it('on the day itself it alerts and is not overdue; the day after it is overdue and still alerts', () => {
    expect(
      nextAssessmentDue(day('2025-12-31'), day('2026-12-31')),
    ).toMatchObject({ alert: true, overdue: false });
    expect(
      nextAssessmentDue(day('2025-12-31'), day('2027-01-01')),
    ).toMatchObject({ alert: true, overdue: true });
  });

  it('reads the day and not the hour: late on the eve of the window is still outside it', () => {
    expect(
      nextAssessmentDue(day('2025-12-31'), new Date('2026-11-30T20:59:59.000Z'))
        .alert,
    ).toBe(false);
  });
});

describe('art. 15 as amended — what is not recorded yet about a designation', () => {
  const none = {
    cbjNonObjectionOn: null,
    unitNotifiedOn: null,
    cbjNotifiedOn: null,
  };

  it('names each missing fact, and nothing once all three are recorded', () => {
    expect(officerMissingFacts(none)).toEqual([
      'NON_OBJECTION',
      'UNIT_NOTICE',
      'CENTRAL_BANK_NOTICE',
    ]);
    expect(
      officerMissingFacts({ ...none, cbjNonObjectionOn: day('2026-01-01') }),
    ).toEqual(['UNIT_NOTICE', 'CENTRAL_BANK_NOTICE']);
    expect(
      officerMissingFacts({
        cbjNonObjectionOn: day('2026-01-01'),
        unitNotifiedOn: day('2026-01-02'),
        cbjNotifiedOn: day('2026-01-02'),
      }),
    ).toEqual([]);
  });

  it('asks for the END facts only of a designation that ended', () => {
    const end = {
      endNonObjectionOn: null,
      endUnitNotifiedOn: null,
      endCbjNotifiedOn: null,
    };
    expect(officerEndMissingFacts({ ...end, endedOn: null })).toEqual([]);
    expect(
      officerEndMissingFacts({ ...end, endedOn: day('2026-05-01') }),
    ).toEqual([
      'END_NON_OBJECTION',
      'END_UNIT_NOTICE',
      'END_CENTRAL_BANK_NOTICE',
    ]);
    expect(
      officerEndMissingFacts({
        endedOn: day('2026-05-01'),
        endNonObjectionOn: day('2026-04-20'),
        endUnitNotifiedOn: day('2026-05-02'),
        endCbjNotifiedOn: null,
      }),
    ).toEqual(['END_CENTRAL_BANK_NOTICE']);
  });
});

describe('where a suspicion report stands is derived, never stored', () => {
  it('covers the four states', () => {
    expect(suspicionState({ decision: null, unitNotifiedAt: null })).toBe(
      'AWAITING_DECISION',
    );
    expect(suspicionState({ decision: 'FILED', unitNotifiedAt: null })).toBe(
      'FILED',
    );
    expect(
      suspicionState({ decision: 'NOTIFY_UNIT', unitNotifiedAt: null }),
    ).toBe('TO_NOTIFY_UNIT');
    expect(
      suspicionState({ decision: 'NOTIFY_UNIT', unitNotifiedAt: new Date() }),
    ).toBe('UNIT_NOTIFIED');
  });
});

/**
 * 🔴 ART. 16/ج — NO TIPPING OFF, HELD IN THE SOURCE. The ordinary audit view reads
 * `AuditLogEntry`, so the suspicion service must never be able to write one. This reads the
 * service's own text: an `AuditService` import or injection there fails by name.
 *
 * The plant: add `private readonly audit: AuditService` to `SuspicionReportService` — this fails.
 */
describe('the suspicion service cannot write to the ordinary audit log', () => {
  const source = readFileSync(
    join(__dirname, 'suspicion-report.service.ts'),
    'utf8',
  );
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

  it('neither imports nor injects the audit service', () => {
    expect(code).not.toMatch(/AuditService/);
    expect(code).not.toMatch(/audit\.service/);
    expect(code).not.toMatch(/auditLogEntry/i);
  });

  it('non-vacuity: the text read IS the service, and it writes its own trail', () => {
    expect(code).toMatch(/export class SuspicionReportService/);
    expect(code).toMatch(/recordSuspicionEvent/);
  });

  it('the answer to the reporter is `{ received: true }` and carries no id', () => {
    const report = code.slice(
      code.indexOf('async report('),
      code.indexOf('private listView('),
    );
    expect(report).toMatch(/return \{ received: true \};/);
    expect(report.match(/return /g)).toHaveLength(1);
  });
});
