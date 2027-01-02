import { WorkingCalendarService } from '../calendar/working-calendar.service';
import { describe, expect, it, vi } from 'vitest';
import type { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { SlaTimerService } from './sla-timer.service';
import { applyDuration } from '../../common/business-days.util';
import type { AuditService } from '../audit/audit.service';
import type { PrismaService } from '../../prisma/prisma.service';
import type { UserRepository } from '../../repositories/user.repository';

/** The transaction's own date for the fixtures below. `startTimer` takes it as a REQUIRED
 *  parameter so the policy lookup honours the effective dating — see
 *  `StartSlaTimerParams.baseDate`. Its value is irrelevant to every test that configures no
 *  policy; the test that DOES care declares its own dates. */
const SPEC_BASE_DATE = new Date('2026-08-26T00:00:00.000Z');

function makeDeps(overrides?: {
  createImpl?: (data: unknown) => { id: string } & Record<string, unknown>;
  findManyResult?: unknown[];
  updateManyCount?: number;
  systemUser?: { id: string } | null;
  policies?: Record<string, unknown>;
}) {
  let createCounter = 0;
  const create = vi
    .fn()
    .mockImplementation(({ data }: { data: Record<string, unknown> }) => {
      createCounter += 1;
      return Promise.resolve(
        overrides?.createImpl?.(data) ?? {
          id: `timer-${createCounter}`,
          ...data,
        },
      );
    });
  const findMany = vi.fn().mockResolvedValue(overrides?.findManyResult ?? []);
  const updateMany = vi
    .fn()
    .mockResolvedValue({ count: overrides?.updateManyCount ?? 1 });

  // `pause`/`resume` read the row back after their status-conditional write, so the
  // entity-level methods below need these two as well.
  const findUniqueOrThrow = vi.fn((args: { where: { id: string } }) =>
    Promise.resolve({
      id: args.where.id,
      entityType: 'DataSubjectRequest',
      entityId: 'dsr-1',
      workflowName: 'dsr_access_deletion',
      pausedAt: new Date('2026-09-28T00:00:00.000Z'),
      pausedTotalMs: 0,
      pauseReason: 'stated',
      dueAt: new Date('2026-10-20T00:00:00.000Z'),
      resolvedAt: null,
    }),
  );
  const findUnique = vi.fn((args: { where: { id: string } }) =>
    Promise.resolve({
      id: args.where.id,
      pausedAt: new Date('2026-09-28T00:00:00.000Z'),
      pausedTotalMs: 0,
    }),
  );

  const prisma = {
    client: {
      slaTimer: { create, findMany, updateMany, findUniqueOrThrow, findUnique },
    },
  } as unknown as PrismaService;

  const record = vi.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;

  const findByEmail = vi
    .fn()
    .mockResolvedValue(
      overrides?.systemUser === undefined
        ? { id: 'system-user-1' }
        : overrides.systemUser,
    );
  const users = { findByEmail } as unknown as UserRepository;

  const policies = {
    ...policiesRepoMock(),
    ...((overrides as { policies?: object } | undefined)?.policies ?? {}),
  } as unknown as SlaPolicyRepository;

  /*
   * 🔴 THE WORKING CALENDAR — owner decision 200, message 73 row 13. ⚠️ The stub answers the
   * Friday+Saturday week every figure in this file was computed against, so the claims are
   * unchanged: what moved is that the week is now a question rather than a constant.
   */
  const calendars = {
    forOffice: vi.fn().mockResolvedValue({
      restDays: [5, 6],
      officialHolidays: new Set<string>(),
      officeHolidays: [],
    }),
    forCounterparty: vi.fn().mockResolvedValue({
      restDays: [5, 6],
      officialHolidays: new Set<string>(),
      officeHolidays: [],
    }),
  };

  return {
    calendars,

    service: new SlaTimerService(
      prisma,
      audit,
      users,
      policies,
      calendars as unknown as WorkingCalendarService,
    ),
    create,
    findMany,
    updateMany,
    findUniqueOrThrow,
    findUnique,
    record,
    findByEmail,
    policies,
  };
}

/** No SLA policies configured — every existing test exercises the
 * registry-fallback path, which is exactly the behaviour that must keep
 * working on a database that has not been seeded with policies. */
function policiesRepoMock() {
  return {
    findActiveFor: vi.fn().mockResolvedValue(null),
    findHolidays: vi.fn().mockResolvedValue([]),
  } as unknown as SlaPolicyRepository;
}

describe('SlaTimerService.computeDueAt — reads the CONFIGURED policy', () => {
  it('REFUSES when no policy is in force, rather than computing from the registry', async () => {
    /*
     * 🔴 INVERTED, WITH ITS CLAIM INTACT — module 2 quality criterion 5, «ولا رقمَ مهلةٍ في
     * الكود» (message 74 row 9).
     *
     * This asserted the opposite: «falls back to the registry duration when no policy is
     * configured … behaviour must be exactly what it was before SLA policies existed». That was
     * the right call when the policy table was new and the registry was still the authority —
     * and it is the thing criterion 5 names, because a live deadline was then computed from a
     * compile-time constant with nothing on any screen saying so.
     *
     * ⛔ The test is INVERTED rather than deleted, which is this repository's own rule for a
     * claim whose subject leaves the product: the SUBJECT is still «what happens with no policy
     * in force», and the answer changed.
     *
     * ⚠️ And it was measured before it was changed: 20 workflows in `SLA_REGISTRY`, 20 in
     * `SLA_POLICY_SEEDS`, not one registry entry without a seeded policy — so this refusal
     * cannot fire on a seeded database.
     */
    const { service } = makeDeps();
    const base = new Date('2026-08-26T00:00:00.000Z');
    await expect(
      service.computeDueAt('consent_withdrawal', base),
    ).rejects.toThrow(/SLA_POLICY_NOT_IN_FORCE|no SLA policy is in force/i);
  });

  it('and the registry computation is still there for the SEED baseline', () => {
    /*
     * ⚠️ THE OTHER HALF, WHICH THE REFUSAL ABOVE COULD HIDE. `computeDueAtFromRegistry` is what
     * `SLA_POLICY_SEEDS` is built from, and a change that removed it altogether would break the
     * seed while every runtime test stayed green. ⛔ It is reachable on purpose, and only from
     * callers that are asking for the compile-time default by name.
     */
    const { service } = makeDeps();
    const base = new Date('2026-08-26T00:00:00.000Z');
    expect(
      service.computeDueAtFromRegistry('consent_withdrawal', base),
    ).toEqual(applyDuration(base, { value: 2, unit: 'businessDays' }));
  });

  it('PREFERS the configured policy over the registry constant', async () => {
    // The whole point: changing a deadline is a row update, not a deploy.
    const { service } = makeDeps({
      policies: {
        findActiveFor: vi.fn().mockResolvedValue({
          id: 'p-1',
          durationValue: 9,
          durationUnit: 'BUSINESS_DAYS',
          calendarType: 'JORDAN_STANDARD',
          customWeekendDays: [],
          escalationEnabled: true,
          escalations: [],
        }),
        findHolidays: vi.fn().mockResolvedValue([]),
      },
    });
    const base = new Date('2026-08-26T00:00:00.000Z');
    await expect(
      service.computeDueAt('consent_withdrawal', base),
    ).resolves.toEqual(applyDuration(base, { value: 9, unit: 'businessDays' }));
  });

  it('applies the configured HOLIDAY calendar', async () => {
    /*
     * 🔴 RE-POINTED AT THE CALENDAR SERVICE — owner decision 200, message 73 row 13. THE CLAIM IS
     * UNCHANGED: a holiday inside the window pushes the deadline out by a day, same base date,
     * same three working days, same answer.
     *
     * What moved is WHERE a holiday comes from. It used to be `SlaPolicyRepository.findHolidays()`
     * — every office's rows in one table, with no official calendar at all. Decision 200 splits
     * that in two (`OfficialHoliday` is the provider's and applies to everyone; `SlaHoliday` is
     * each office's own), and `WorkingCalendarService` is the one place that reads both. ⟶ A test
     * stubbing the old source would have gone on passing while the product read a different one.
     */
    const { service, calendars } = makeDeps({
      policies: {
        findActiveFor: vi.fn().mockResolvedValue({
          id: 'p-1',
          durationValue: 3,
          durationUnit: 'BUSINESS_DAYS',
          calendarType: 'JORDAN_STANDARD',
          calendarOwner: 'OFFICE',
          customWeekendDays: [],
          escalationEnabled: true,
          escalations: [],
        }),
      },
    });
    calendars.forOffice.mockResolvedValue({
      restDays: [5, 6],
      officialHolidays: new Set(['2027-01-10']),
      officeHolidays: [],
    });
    const due = await service.computeDueAt(
      'consent_withdrawal',
      new Date('2027-01-07T00:00:00.000Z'),
    );
    expect(due.toISOString().slice(0, 10)).toBe('2027-01-13');
  });

  it('🔴 counts the SAME deadline on the office’s OWN week — decision 200', async () => {
    /*
     * THE TWO-OFFICE EXAMPLE, at the level the SLA timer works on. Module 2's own §1: an office
     * open Saturday to Wednesday and one open Sunday to Thursday take the same action on the same
     * day and are due on two different dates — *«الفرقُ يومٌ كاملٌ — وهو فرق «متأخّر» أو «لا» أمام
     * البنكِ المركزيّ»*.
     *
     * ⛔ WITHOUT THIS, EVERY TEST ABOVE WOULD PASS AGAINST A SERVICE THAT IGNORED THE CALENDAR
     * ENTIRELY, because they all stub the Friday+Saturday week the old constant hard-coded.
     */
    const policy = {
      id: 'p-1',
      durationValue: 3,
      durationUnit: 'BUSINESS_DAYS' as const,
      calendarType: 'JORDAN_STANDARD' as const,
      calendarOwner: 'OFFICE' as const,
      customWeekendDays: [],
      escalationEnabled: true,
      escalations: [],
    };
    const base = new Date('2027-01-07T00:00:00.000Z'); // a Thursday

    const friSat = makeDeps({
      policies: { findActiveFor: vi.fn().mockResolvedValue(policy) },
    });
    friSat.calendars.forOffice.mockResolvedValue({
      restDays: [5, 6],
      officialHolidays: new Set<string>(),
      officeHolidays: [],
    });

    const thuFri = makeDeps({
      policies: { findActiveFor: vi.fn().mockResolvedValue(policy) },
    });
    thuFri.calendars.forOffice.mockResolvedValue({
      restDays: [4, 5],
      officialHolidays: new Set<string>(),
      officeHolidays: [],
    });

    const a = await friSat.service.computeDueAt('consent_withdrawal', base);
    const b = await thuFri.service.computeDueAt('consent_withdrawal', base);

    expect(a.toISOString().slice(0, 10)).toBe('2027-01-12');
    expect(b.toISOString().slice(0, 10)).toBe('2027-01-11');
    expect(
      a.getTime(),
      'two offices on two weeks must not get one date — that is decision 200',
    ).not.toBe(b.getTime());
  });

  it('keeps the regulatory-channel FAST TRACK on its registry value', async () => {
    // A policy models one duration, so serving the standard one here would
    // LENGTHEN a deadline that exists specifically to be shorter.
    const { service } = makeDeps({
      policies: {
        findActiveFor: vi.fn().mockResolvedValue({
          id: 'p-1',
          durationValue: 30,
          durationUnit: 'BUSINESS_DAYS',
          calendarType: 'JORDAN_STANDARD',
          customWeekendDays: [],
          escalationEnabled: true,
          escalations: [],
        }),
        findHolidays: vi.fn().mockResolvedValue([]),
      },
    });
    const base = new Date('2026-08-26T00:00:00.000Z');
    await expect(
      service.computeDueAt('data_sharing_decision', base, {
        regulatoryChannel: true,
      }),
    ).resolves.toEqual(applyDuration(base, { value: 1, unit: 'businessDays' }));
  });

  it('still throws for an unknown workflow with no policy', async () => {
    /*
     * ⚠️ THE SENTENCE MOVED AND THE CLAIM DID NOT — message 74 row 9. With no policy in force
     * this reached `getSlaRegistryEntry`, which refused «Unknown SLA workflow»; the no-policy
     * branch refuses FIRST now, so an unknown workflow with no policy is refused for the reason
     * that is true of it SOONER. ⛔ The test is not deleted: «an unknown workflow with no policy
     * is refused» is the claim, and it still holds.
     */
    const { service } = makeDeps();
    await expect(
      service.computeDueAt('not_a_workflow', new Date()),
    ).rejects.toThrow(/SLA_POLICY_NOT_IN_FORCE|no SLA policy is in force/i);
  });

  it('and an unknown workflow is STILL refused when it reaches the registry', () => {
    /*
     * 🔴 THE HALF THE MOVE ABOVE WOULD OTHERWISE HIDE. `getSlaRegistryEntry`'s own refusal is
     * what stops a typo'd workflow name from silently producing a date, and after this row the
     * no-policy branch gets there first — so nothing would be left asserting it.
     */
    const { service } = makeDeps();
    expect(() =>
      service.computeDueAtFromRegistry('not_a_workflow', new Date()),
    ).toThrow(/Unknown SLA workflow/);
  });

  it('computeDueAtFromRegistry stays synchronous for the default path', () => {
    const { service } = makeDeps();
    const base = new Date('2026-08-26T00:00:00.000Z');
    expect(
      service.computeDueAtFromRegistry('consent_withdrawal', base),
    ).toEqual(applyDuration(base, { value: 2, unit: 'businessDays' }));
  });
});

describe('SlaTimerService.startTimer', () => {
  it('creates one row for a single-stage workflow and audits it', async () => {
    const { service, create, record } = makeDeps();
    const dueAt = new Date('2026-09-01T00:00:00.000Z');

    const created = await service.startTimer({
      entityType: 'ConsentRecord',
      entityId: 'consent-1',
      workflowName: 'consent_withdrawal',
      dueAt,
      baseDate: SPEC_BASE_DATE,
      actorUserId: 'user-1',
    });

    expect(created).toHaveLength(1);
    expect(create).toHaveBeenCalledWith({
      data: {
        entityType: 'ConsentRecord',
        entityId: 'consent-1',
        workflowName: 'consent_withdrawal',
        dueAt,
        escalatedTo: null,
        // Null because no policy is configured in this fixture. When one is,
        // the timer records WHICH policy set its deadline, so a historical
        // timer can still say whether it was regulatory or internal.
        slaPolicyId: null,
        /*
         * 🔴 OWNER DECISION 200 RULING 5 — what the office's own holidays did to this deadline,
         * recorded at the moment it was produced.
         *
         * ⚠️ AND THIS FIXTURE'S ANSWER IS «NOTHING», which is the ordinary case and is worth
         * pinning: the without-date EQUALS the real one and the list is EMPTY. «The question was
         * asked and nothing moved it» is a different fact from «nobody asked», and the second is
         * what `null` would mean here.
         */
        dueAtWithoutOfficeHolidays: dueAt,
        extendedByOfficeHolidays: [],
      },
    });
    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        action: 'CREATE',
        entityType: 'ConsentRecord',
        entityId: 'consent-1',
      }),
    );
  });

  it('only a deadline counted in working days is written down as moved by a holiday of the office', async () => {
    const { service, create, calendars } = makeDeps();
    calendars.forOffice.mockResolvedValue({
      restDays: [5, 6],
      officialHolidays: new Set<string>(),
      officeHolidays: [
        {
          startsOn: new Date('2026-08-27T00:00:00.000Z'),
          endsOn: null,
          name: 'يوم المكتب',
          nameAr: 'يوم المكتب',
        },
      ],
    });
    const start = (workflowName: string, dayWasTyped?: boolean) =>
      service.startTimer({
        entityType: 'Any',
        entityId: 'any-1',
        workflowName,
        dueAt: new Date('2026-08-31T00:00:00.000Z'),
        baseDate: SPEC_BASE_DATE,
        actorUserId: 'user-1',
        dayWasTyped,
      });
    const moved = () =>
      (
        create.mock.lastCall![0] as {
          data: { extendedByOfficeHolidays: string[] };
        }
      ).data.extendedByOfficeHolidays;

    await start('consent_withdrawal');
    expect(moved()).toEqual(['يوم المكتب']);
    // Hours run through a holiday, and a day a person typed moved for nobody.
    await start('incident_containment');
    expect(moved()).toEqual([]);
    await start('consent_withdrawal', true);
    expect(moved()).toEqual([]);
  });

  it('creates one row per escalation stage for a multi-stage workflow, in order', async () => {
    const { service, create } = makeDeps();
    const dueAt = new Date('2026-09-15T00:00:00.000Z');

    const created = await service.startTimer({
      entityType: 'DataSubjectRequest',
      entityId: 'dsr-1',
      workflowName: 'dsr_access_deletion',
      dueAt,
      baseDate: SPEC_BASE_DATE,
      actorUserId: 'dpo-1',
    });

    expect(created).toHaveLength(2);
    expect(create).toHaveBeenNthCalledWith(1, {
      data: {
        entityType: 'DataSubjectRequest',
        entityId: 'dsr-1',
        workflowName: 'dsr_access_deletion::data_protection_officer',
        dueAt: applyDuration(dueAt, { value: -3, unit: 'businessDays' }),
        escalatedTo: 'DATA_PROTECTION_OFFICER',
        slaPolicyId: null,
        /*
         * ⚠️ THE SAME EXTENSION ON EVERY STAGE — owner decision 200 ruling 5. The stages are
         * offsets from one deadline, so whatever the office's holidays did to it is what they did
         * to all of them; a stage claiming an extension its own deadline does not have would be a
         * warning that disagrees with the date it warns about.
         */
        dueAtWithoutOfficeHolidays: dueAt,
        extendedByOfficeHolidays: [],
      },
    });
    expect(create).toHaveBeenNthCalledWith(2, {
      data: {
        entityType: 'DataSubjectRequest',
        entityId: 'dsr-1',
        workflowName: 'dsr_access_deletion::general_manager',
        dueAt: applyDuration(dueAt, { value: 0, unit: 'businessDays' }),
        escalatedTo: 'GENERAL_MANAGER',
        slaPolicyId: null,
        dueAtWithoutOfficeHolidays: dueAt,
        extendedByOfficeHolidays: [],
      },
    });
  });

  it('throws for an unknown workflow and creates nothing', async () => {
    const { service, create } = makeDeps();
    await expect(
      service.startTimer({
        entityType: 'X',
        entityId: 'x-1',
        workflowName: 'not_a_workflow',
        dueAt: new Date(),
        baseDate: SPEC_BASE_DATE,
        actorUserId: 'user-1',
      }),
    ).rejects.toThrow(/Unknown SLA workflow/);
    expect(create).not.toHaveBeenCalled();
  });
});

describe('SlaTimerService.resolve', () => {
  it('resolves every open row for the entity+workflow and audits the count', async () => {
    const { service, updateMany, record } = makeDeps({ updateManyCount: 2 });
    const resolvedAt = new Date('2026-09-20T00:00:00.000Z');

    const result = await service.resolve({
      entityType: 'DataSubjectRequest',
      entityId: 'dsr-1',
      workflowName: 'dsr_access_deletion',
      actorUserId: 'dpo-1',
      resolvedAt,
    });

    expect(result).toEqual({ count: 2 });
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        entityType: 'DataSubjectRequest',
        entityId: 'dsr-1',
        workflowName: { startsWith: 'dsr_access_deletion' },
        resolvedAt: null,
      },
      data: { resolvedAt },
    });
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'dpo-1',
        action: 'UPDATE',
        entityType: 'DataSubjectRequest',
        entityId: 'dsr-1',
      }),
    );
  });

  it('does not audit when nothing was open to resolve', async () => {
    const { service, record } = makeDeps({ updateManyCount: 0 });

    const result = await service.resolve({
      entityType: 'ConsentRecord',
      entityId: 'consent-1',
      workflowName: 'consent_withdrawal',
      actorUserId: 'user-1',
    });

    expect(result).toEqual({ count: 0 });
    expect(record).not.toHaveBeenCalled();
  });

  it('with createdBefore, only matches rows created before that instant — for a caller that starts the new timer(s) first and must not resolve them too', async () => {
    const { service, updateMany } = makeDeps({ updateManyCount: 2 });
    const cutoff = new Date('2026-09-20T00:00:00.000Z');

    await service.resolve({
      entityType: 'DataSubjectRequest',
      entityId: 'dsr-1',
      workflowName: 'dsr_access_deletion',
      actorUserId: 'dpo-1',
      createdBefore: cutoff,
    });

    const call = updateMany.mock.calls[0]?.[0] as {
      where: Record<string, unknown>;
      data: { resolvedAt: unknown };
    };
    expect(call.where).toEqual({
      entityType: 'DataSubjectRequest',
      entityId: 'dsr-1',
      workflowName: { startsWith: 'dsr_access_deletion' },
      resolvedAt: null,
      createdAt: { lt: cutoff },
    });
    expect(call.data.resolvedAt).toBeInstanceOf(Date);
  });
});

describe('SlaTimerService.runEscalationSweep', () => {
  const overdueTimer = {
    id: 'timer-1',
    entityType: 'DisposalBatch',
    entityId: 'batch-1',
    workflowName: 'disposal_batch_execution',
    dueAt: new Date('2026-08-01T00:00:00.000Z'),
    escalatedTo: null,
    escalatedAt: null,
    resolvedAt: null,
    createdAt: new Date('2026-07-01T00:00:00.000Z'),
  };

  it('returns [] and escalates nothing when nothing is due', async () => {
    const { service, updateMany } = makeDeps({ findManyResult: [] });

    const result = await service.runEscalationSweep('system-1');

    expect(result).toEqual([]);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('escalates each overdue, unescalated row and audits SLA_ESCALATED', async () => {
    const now = new Date('2026-08-26T10:00:00.000Z');
    vi.useFakeTimers();
    vi.setSystemTime(now);
    try {
      const { service, updateMany, record } = makeDeps({
        findManyResult: [overdueTimer],
        updateManyCount: 1,
      });

      const result = await service.runEscalationSweep('system-1');

      expect(result).toEqual([{ ...overdueTimer, escalatedAt: now }]);
      expect(updateMany).toHaveBeenCalledWith({
        where: { id: 'timer-1', escalatedAt: null },
        data: { escalatedAt: now },
      });
      expect(record).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'system-1',
          action: 'SLA_ESCALATED',
          entityType: 'DisposalBatch',
          entityId: 'batch-1',
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('skips a row a concurrent sweep already escalated, without auditing it', async () => {
    const { service, record } = makeDeps({
      findManyResult: [overdueTimer],
      updateManyCount: 0,
    });

    const result = await service.runEscalationSweep('system-1');

    expect(result).toEqual([]);
    expect(record).not.toHaveBeenCalled();
  });

  // The "no system service account" case moved OUT of this service in
  // multi-tenancy Phase 2: `PerOrganizationRunner` resolves each Organization's
  // own account and skips that org before ever calling this method, so the
  // service now simply receives an id. Covered by
  // per-organization.runner.spec.ts.
});

describe('startTimer uses the CONFIGURED policy, not the registry constant', () => {
  const configuredPolicy = (over: Record<string, unknown> = {}) => ({
    id: 'p-1',
    durationValue: 3,
    durationUnit: 'BUSINESS_DAYS',
    calendarType: 'JORDAN_STANDARD',
    customWeekendDays: [],
    escalationEnabled: true,
    escalations: [
      {
        stageOrder: 0,
        offsetValue: -2,
        offsetUnit: 'BUSINESS_DAYS',
        escalateTo: 'COMPLIANCE_OFFICER',
      },
      {
        stageOrder: 1,
        offsetValue: 0,
        offsetUnit: 'BUSINESS_DAYS',
        escalateTo: null,
      },
    ],
    ...over,
  });

  it('records WHICH policy set the deadline on every timer it creates', async () => {
    // Without this a historical timer cannot say whether the deadline it
    // missed was regulatory or internal — the policy may have been edited
    // since.
    const { service, create } = makeDeps({
      policies: {
        findActiveFor: vi.fn().mockResolvedValue(configuredPolicy()),
        findHolidays: vi.fn().mockResolvedValue([]),
      },
    });
    await service.startTimer({
      entityType: 'ConsentRecord',
      entityId: 'consent-1',
      workflowName: 'consent_withdrawal',
      dueAt: new Date('2026-09-01T00:00:00.000Z'),
      baseDate: SPEC_BASE_DATE,
      actorUserId: 'user-1',
    });
    for (const call of create.mock.calls as [
      { data: { slaPolicyId: string } },
    ][]) {
      expect(call[0].data.slaPolicyId).toBe('p-1');
    }
  });

  it('uses the POLICY escalation stages, not the registry ones', async () => {
    // consent_withdrawal has ONE registry stage. The configured policy has
    // two, so the count proves which source was read.
    const { service, create } = makeDeps({
      policies: {
        findActiveFor: vi.fn().mockResolvedValue(configuredPolicy()),
        findHolidays: vi.fn().mockResolvedValue([]),
      },
    });
    const created = await service.startTimer({
      entityType: 'ConsentRecord',
      entityId: 'consent-1',
      workflowName: 'consent_withdrawal',
      dueAt: new Date('2026-09-01T00:00:00.000Z'),
      baseDate: SPEC_BASE_DATE,
      actorUserId: 'user-1',
    });
    expect(created).toHaveLength(2);
    const escalatedTo = (
      create.mock.calls as [{ data: { escalatedTo: string | null } }][]
    ).map((c) => c[0].data.escalatedTo);
    expect(escalatedTo).toEqual(['COMPLIANCE_OFFICER', null]);
  });

  it('escalationEnabled=false keeps the DEADLINE but drops the notifications', async () => {
    // Turning escalation off must not turn the SLA off: a queryable,
    // sweep-checked deadline row is the whole point of the registry.
    const { service, create } = makeDeps({
      policies: {
        findActiveFor: vi
          .fn()
          .mockResolvedValue(configuredPolicy({ escalationEnabled: false })),
        findHolidays: vi.fn().mockResolvedValue([]),
      },
    });
    const dueAt = new Date('2026-09-01T00:00:00.000Z');
    const created = await service.startTimer({
      entityType: 'ConsentRecord',
      entityId: 'consent-1',
      workflowName: 'consent_withdrawal',
      dueAt,
      baseDate: SPEC_BASE_DATE,
      actorUserId: 'user-1',
    });
    expect(created).toHaveLength(1);
    const [call] = create.mock.calls as [
      { data: { dueAt: Date; escalatedTo: string | null } },
    ][];
    expect(call[0].data.dueAt).toEqual(dueAt);
    expect(call[0].data.escalatedTo).toBeNull();
  });

  it('falls back to registry stages when no policy is configured', async () => {
    const { service, create } = makeDeps();
    await service.startTimer({
      entityType: 'ConsentRecord',
      entityId: 'consent-1',
      workflowName: 'consent_withdrawal',
      dueAt: new Date('2026-09-01T00:00:00.000Z'),
      baseDate: SPEC_BASE_DATE,
      actorUserId: 'user-1',
    });
    expect(create).toHaveBeenCalledTimes(1);
  });

  /*
   * MESSAGE 35 §1.6 — THE POLICY IS READ AT THE TRANSACTION'S DATE, NOT AT TODAY'S.
   *
   * `startTimer` called `findActiveFor(workflowName, null)` with no `at`, so it took the
   * repository's `new Date()` default. A timer started for a transaction dated under a SUPERSEDED
   * policy therefore drew its escalation stages from the REPLACEMENT row — while `resolveDueAt`
   * four methods up had already honoured the effective dating for the deadline itself. One record,
   * two dates, and only the deadline was right.
   *
   * The fixture is the only honest shape for this: `findActiveFor` answers as the real repository
   * does, BY DATE. A mock that ignores its third argument would pass with the defect restored.
   */
  it('reads the policy in force on the TRANSACTION date, not today', async () => {
    const CUTOVER = new Date('2026-07-01T00:00:00.000Z');
    const SUPERSEDED = configuredPolicy({
      id: 'p-old',
      escalations: [
        {
          stageOrder: 0,
          offsetValue: -2,
          offsetUnit: 'BUSINESS_DAYS',
          escalateTo: 'COMPLIANCE_OFFICER',
        },
        {
          stageOrder: 1,
          offsetValue: 0,
          offsetUnit: 'BUSINESS_DAYS',
          escalateTo: null,
        },
      ],
    });
    const REPLACEMENT = configuredPolicy({
      id: 'p-new',
      escalations: [
        {
          stageOrder: 0,
          offsetValue: 0,
          offsetUnit: 'BUSINESS_DAYS',
          escalateTo: 'GENERAL_MANAGER',
        },
      ],
    });
    const findActiveFor = vi
      .fn()
      .mockImplementation(
        (_process: string, _state: string | null, at: Date = new Date()) =>
          Promise.resolve(
            at.getTime() < CUTOVER.getTime() ? SUPERSEDED : REPLACEMENT,
          ),
      );
    const { service, create } = makeDeps({
      policies: {
        findActiveFor,
        findHolidays: vi.fn().mockResolvedValue([]),
      },
    });

    // A transaction from BEFORE the cutover. Today is after it, by construction — this spec runs
    // in 2026-11 or later, and the assertion does not depend on the clock beyond that.
    const transactionDate = new Date('2026-05-10T00:00:00.000Z');
    const created = await service.startTimer({
      entityType: 'ConsentRecord',
      entityId: 'consent-1',
      workflowName: 'consent_withdrawal',
      dueAt: new Date('2026-05-20T00:00:00.000Z'),
      baseDate: transactionDate,
      actorUserId: 'user-1',
    });

    // 1. The lookup was asked about the transaction's own date.
    expect(findActiveFor).toHaveBeenCalledWith(
      'consent_withdrawal',
      null,
      transactionDate,
    );
    // 2. And the SUPERSEDED row's stages are what the timer carries — two of them, the first
    //    escalating to Compliance. The replacement has one stage and escalates to the General
    //    Manager, so the count AND the target each distinguish the two on their own.
    expect(created).toHaveLength(2);
    const calls = create.mock.calls as [
      { data: { slaPolicyId: string; escalatedTo: string | null } },
    ][];
    expect(calls.map((c) => c[0].data.slaPolicyId)).toEqual(['p-old', 'p-old']);
    expect(calls.map((c) => c[0].data.escalatedTo)).toEqual([
      'COMPLIANCE_OFFICER',
      null,
    ]);
  });
});

describe('SlaTimerService — one record, several clocks (IMPROVEMENTS § 1.61)', () => {
  /*
   * A record does not have A clock. Measured on db-test: one data-subject request carries
   * FOUR `SlaTimer` rows — two escalation stages, and a second pair once an extension
   * re-bases the deadline. Pausing one of them leaves the others running, so the request
   * still escalates on a deadline the office believes it stopped.
   *
   * **A control that pauses one of four looks exactly like a control that worked**, which
   * is why this is asserted on the number of WRITES rather than on the return value.
   */

  it('pauses EVERY open clock on the record', async () => {
    const { service, updateMany } = makeDeps({
      findManyResult: [
        { id: 't-1', pausedAt: null },
        { id: 't-2', pausedAt: null },
        { id: 't-3', pausedAt: null },
        { id: 't-4', pausedAt: null },
      ],
    });

    const result = await service.pauseForEntity(
      'DataSubjectRequest',
      'dsr-1',
      'Waiting for the identity documents the subject was asked for',
      'dpo-1',
    );

    expect(result).toEqual({ paused: 4, alreadyPaused: 0, open: 4 });
    // FOUR conditional writes, one per timer — the observable a "pause the first one"
    // implementation cannot fake.
    expect(updateMany).toHaveBeenCalledTimes(4);
    const ids = updateMany.mock.calls.map(
      (c) => (c[0] as { where: { id: string } }).where.id,
    );
    expect(ids).toEqual(['t-1', 't-2', 't-3', 't-4']);
  });

  it('SKIPS a clock that is already paused rather than failing the act', async () => {
    // The caller asked for the record's clock to be stopped, and it is. Reporting a
    // conflict because one of four was already stopped would describe a success as a
    // failure.
    const { service, updateMany } = makeDeps({
      findManyResult: [
        { id: 't-1', pausedAt: new Date('2026-09-01T00:00:00.000Z') },
        { id: 't-2', pausedAt: null },
      ],
    });

    const result = await service.pauseForEntity(
      'DataSubjectRequest',
      'dsr-1',
      'A stated reason, long enough',
      'dpo-1',
    );

    expect(result).toEqual({ paused: 1, alreadyPaused: 1, open: 2 });
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('resumes every paused clock and leaves the running ones alone', async () => {
    const { service, updateMany } = makeDeps({
      findManyResult: [
        { id: 't-1', pausedAt: new Date('2026-09-01T00:00:00.000Z') },
        { id: 't-2', pausedAt: new Date('2026-09-02T00:00:00.000Z') },
        { id: 't-3', pausedAt: null },
      ],
    });

    const result = await service.resumeForEntity(
      'DataSubjectRequest',
      'dsr-1',
      'dpo-1',
    );

    expect(result).toEqual({ resumed: 2, notPaused: 1 });
    expect(updateMany).toHaveBeenCalledTimes(2);
  });

  it('reports the clock state as COUNTS, with the most recent stated basis', async () => {
    // "Two of four paused" is a real state an extension can produce, and a boolean would
    // round it to "paused" or "running" and be wrong about the rest.
    const { service } = makeDeps({
      findManyResult: [
        {
          pausedAt: new Date('2026-09-28T00:00:00.000Z'),
          pauseReason: 'Awaiting documents',
        },
        {
          pausedAt: new Date('2026-09-20T00:00:00.000Z'),
          pauseReason: 'Older',
        },
        { pausedAt: null, pauseReason: null },
        { pausedAt: null, pauseReason: null },
      ],
    });

    const state = await service.entityClockState('DataSubjectRequest', 'dsr-1');
    expect(state.open).toBe(4);
    expect(state.paused).toBe(2);
    expect(state.pauseReason).toBe('Awaiting documents');
    expect(state.pausedAt).toBe('2026-09-28T00:00:00.000Z');
  });
});
