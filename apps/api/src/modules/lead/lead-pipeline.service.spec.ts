import { describe, expect, it, vi } from 'vitest';
import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { LeadService } from './lead.service';
import type { LeadRepository } from '../../repositories/lead.repository';
import type { OrganizationRepository } from '../../repositories/organization.repository';
import type { ConsentTextRepository } from '../../repositories/consent-text.repository';
import type { UserRepository } from '../../repositories/user.repository';
import type { AuditService } from '../audit/audit.service';
import type { WorkflowTransitionService } from '../workflow/workflow-transition.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { withDerivedPermissions } from '../../../test/fixtures/authenticated-user';
import { WORKFLOW_TRANSITIONS } from '../workflow/workflow-transitions.config';
import { LEAD_OPEN_STATUSES, LEAD_TERMINAL_STATUSES } from './lead.constants';

/**
 * THE LEADS PIPELINE — owner decision 166, built in message 66 by decision 184 ruling 1.
 *
 * `lead.service.spec.ts` beside this file keeps Process 1's original behaviour. This covers what
 * decision 166 added, and every case here is one where the obvious implementation is wrong:
 *
 *   * the «راكد» boundary, on BOTH sides of it and at two different office thresholds
 *   * a TERMINAL lead, which is old and must never be marked
 *   * days-in-stage with a history and without one (the second is 81 of 81 real rows)
 *   * the owner filter's own availability, which is a wrong answer rather than a refusal
 *   * the exclusion reason's WRITE ORDER, which decides what a half-failure leaves behind
 */

function makeUser(overrides?: Partial<AuthenticatedUser>): AuthenticatedUser {
  return withDerivedPermissions({
    id: 'sales-1',
    organizationId: 'org-1',
    email: 'sales@ibms.test',
    roles: ['SALES_RELATIONSHIP_OFFICER'],
    roleIds: [],
    sessionId: 'session-1',
    ...overrides,
  });
}

const DAY = 24 * 60 * 60 * 1000;

function lead(overrides?: Record<string, unknown>) {
  return {
    id: 'lead-1',
    fullName: 'Ahmad Test',
    source: 'referral',
    status: 'NEW' as const,
    ownerUserId: 'sales-1',
    updatedAt: new Date(),
    disqualificationReason: null,
    ...overrides,
  };
}

function makeDeps(overrides?: { leadStaleAfterDays?: number }) {
  const create = vi.fn();
  const findById = vi.fn();
  const findMany = vi.fn().mockResolvedValue([]);
  const countMany = vi.fn().mockResolvedValue(0);
  const countByStage = vi.fn().mockResolvedValue({});
  const latestTransitionByLead = vi.fn().mockResolvedValue([]);
  const historyFor = vi.fn().mockResolvedValue([]);
  const recordTransition = vi.fn().mockResolvedValue(undefined);
  const setDisqualificationReason = vi.fn().mockResolvedValue(1);
  const leads = {
    create,
    findById,
    findMany,
    countMany,
    countByStage,
    latestTransitionByLead,
    historyFor,
    recordTransition,
    setDisqualificationReason,
  } as unknown as LeadRepository;

  const displayNamesForUserIds = vi.fn().mockResolvedValue(new Map());
  /*
   * ⚠️ THE SINGULAR TOO — `getById` resolves «الموظف المسؤول» for the detail read (decisions
   * 183/1 and 185/187's panel), and the plural is the LIST's one-query-per-page helper. Two
   * methods, and a stub carrying only the plural made `getById` throw
   * «displayNameForUserId is not a function», which reads as a product defect.
   */
  const displayNameForUserId = vi.fn().mockResolvedValue('Sara Khaled');
  const users = {
    displayNamesForUserIds,
    displayNameForUserId,
  } as unknown as UserRepository;

  const findOrg = vi.fn().mockResolvedValue({
    id: 'org-1',
    leadStaleAfterDays: overrides?.leadStaleAfterDays ?? 10,
  });
  const organizations = {
    findById: findOrg,
  } as unknown as OrganizationRepository;

  const record = vi.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;

  /*
   * ⚠️ THE MOCK RUNS THE `sideEffect`, which is what makes the stage-history row testable at all.
   * A mock that merely resolved would leave every assertion about `recordTransition` green
   * against a service that never passed a side effect — the recorded "a pin cannot see a call
   * site" shape, one layer in.
   */
  const transition = vi
    .fn()
    .mockImplementation(
      async (params: { sideEffect?: () => Promise<void> }) => {
        await params.sideEffect?.();
        return { id: 'lead-1', status: 'CONTACTED' };
      },
    );
  const workflow = { transition } as unknown as WorkflowTransitionService;

  return {
    service: new LeadService(leads, users, organizations, audit, workflow, {
      findInForce: vi.fn(),
    } as unknown as ConsentTextRepository),
    mocks: {
      create,
      findById,
      findMany,
      countMany,
      countByStage,
      latestTransitionByLead,
      historyFor,
      recordTransition,
      setDisqualificationReason,
      displayNamesForUserIds,
      displayNameForUserId,
      findOrg,
      record,
      transition,
    },
  };
}

describe('«كل المفتوحين» is DERIVED, never written out', () => {
  it('defaults to the open set and asks for it as a set of statuses', async () => {
    const { service, mocks } = makeDeps();

    await service.list({}, makeUser());

    const [[filter]] = mocks.findMany.mock.calls as [
      [{ statusIn?: string[]; status?: string }],
    ];
    expect(filter.statusIn).toEqual(['NEW', 'CONTACTED', 'QUALIFIED']);
    expect(filter.status).toBeUndefined();
  });

  it('⛔ the open set is WORKFLOW_TRANSITIONS.Lead minus the statuses with no outgoing edge', () => {
    // Message 57 §31's `OPEN_INVOICE_STATUSES` defect: literals standing in for «all but these»,
    // where a status added later is treated as closed by default and its rows vanish from a
    // screen somebody works all day. This asserts the constant and the transition map AGREE —
    // the check the rule is actually about, since a copy nobody compares is the problem.
    const terminalInMap = Object.entries(WORKFLOW_TRANSITIONS.Lead)
      .filter(([, next]) => next.length === 0)
      .map(([status]) => status)
      .sort();

    expect(terminalInMap.length).toBeGreaterThan(0);
    expect([...LEAD_TERMINAL_STATUSES].sort()).toEqual(terminalInMap);
    expect([...LEAD_OPEN_STATUSES].sort()).toEqual(
      Object.keys(WORKFLOW_TRANSITIONS.Lead)
        .filter((s) => !terminalInMap.includes(s))
        .sort(),
    );
  });

  it('a NAMED stage asks for that one status and not the set', async () => {
    const { service, mocks } = makeDeps();

    await service.list({ stage: 'QUALIFIED' }, makeUser());

    const [[filter]] = mocks.findMany.mock.calls as [
      [{ statusIn?: string[]; status?: string }],
    ];
    expect(filter.status).toBe('QUALIFIED');
    expect(filter.statusIn).toBeUndefined();
  });
});

describe('«راكد» — owner decision 167/15', () => {
  it('marks a row AT the threshold and not one day short of it', async () => {
    // Both sides of the boundary in one test, because an off-by-one here is the difference
    // between a mark that fires a day early for every lead in the office and one that never
    // fires. Her «١٠ أيام» is the day the mark APPEARS — the approved mockup's own legend reads
    // «10 أيام أو أكثر».
    const { service, mocks } = makeDeps({ leadStaleAfterDays: 10 });
    mocks.findMany.mockResolvedValue([
      lead({ id: 'nine', updatedAt: new Date(Date.now() - 9 * DAY - 1000) }),
      lead({ id: 'ten', updatedAt: new Date(Date.now() - 10 * DAY - 1000) }),
    ]);

    const page = await service.list({}, makeUser());

    expect(page.items.find((r) => r.id === 'nine')?.daysInStage).toBe(9);
    expect(page.items.find((r) => r.id === 'nine')?.stale).toBe(false);
    expect(page.items.find((r) => r.id === 'ten')?.daysInStage).toBe(10);
    expect(page.items.find((r) => r.id === 'ten')?.stale).toBe(true);
  });

  it('follows the OFFICE, so one row is stale under one threshold and fresh under another', async () => {
    // The threshold is a column on `Organization`, so this is the assertion that proves it is
    // READ rather than a constant somebody wrote next to a 10.
    const sevenDaysOld = [
      lead({ updatedAt: new Date(Date.now() - 7 * DAY - 1000) }),
    ];

    const strict = makeDeps({ leadStaleAfterDays: 5 });
    strict.mocks.findMany.mockResolvedValue(sevenDaysOld);
    const relaxed = makeDeps({ leadStaleAfterDays: 30 });
    relaxed.mocks.findMany.mockResolvedValue(sevenDaysOld);

    expect((await strict.service.list({}, makeUser())).items[0].stale).toBe(
      true,
    );
    expect((await relaxed.service.list({}, makeUser())).items[0].stale).toBe(
      false,
    );
  });

  it('⛔ never marks a TERMINAL lead, however old it is', async () => {
    // A converted or excluded lead is not waiting for anybody — it has finished. Marking it would
    // put the word on every closed row in the office and make it mean nothing.
    const { service, mocks } = makeDeps({ leadStaleAfterDays: 10 });
    mocks.findMany.mockResolvedValue([
      lead({
        id: 'converted',
        status: 'CONVERTED_TO_PROSPECT',
        updatedAt: new Date(Date.now() - 400 * DAY),
      }),
      lead({
        id: 'excluded',
        status: 'DISQUALIFIED',
        updatedAt: new Date(Date.now() - 400 * DAY),
      }),
    ]);

    const page = await service.list(
      { stage: 'CONVERTED_TO_PROSPECT' },
      makeUser(),
    );

    expect(page.items).toHaveLength(2);
    expect(page.items.every((r) => r.stale === false)).toBe(true);
    // Non-vacuity: they really are old, so the `false` above is the terminal rule rather than
    // the age rule quietly agreeing.
    expect(page.items.every((r) => r.daysInStage > 300)).toBe(true);
  });

  it('reports the threshold WITH the page, so the screen never holds its own copy', async () => {
    const { service } = makeDeps({ leadStaleAfterDays: 21 });
    expect((await service.list({}, makeUser())).staleAfterDays).toBe(21);
  });
});

describe('days in stage', () => {
  it('measures from the LATEST stage change when the lead has a history', async () => {
    const { service, mocks } = makeDeps();
    mocks.findMany.mockResolvedValue([
      lead({ updatedAt: new Date(Date.now() - 100 * DAY) }),
    ]);
    mocks.latestTransitionByLead.mockResolvedValue([
      { leadId: 'lead-1', at: new Date(Date.now() - 3 * DAY - 1000) },
    ]);

    // ⚠️ 3 and not 100: the row was EDITED a hundred days ago and MOVED three days ago, and
    // «في هذه المرحلة منذ» asks about the move. Without the history this reads 100.
    expect((await service.list({}, makeUser())).items[0].daysInStage).toBe(3);
  });

  it('falls back to updatedAt when it has none — 81 of 81 leads on the owner’s own database', async () => {
    const { service, mocks } = makeDeps();
    mocks.findMany.mockResolvedValue([
      lead({ updatedAt: new Date(Date.now() - 4 * DAY - 1000) }),
    ]);
    mocks.latestTransitionByLead.mockResolvedValue([]);

    expect((await service.list({}, makeUser())).items[0].daysInStage).toBe(4);
  });

  it('never reports a negative age, so a clock skew cannot produce «منذ -1 يوم»', async () => {
    const { service, mocks } = makeDeps();
    mocks.findMany.mockResolvedValue([
      lead({ updatedAt: new Date(Date.now() + 60 * 60 * 1000) }),
    ]);

    expect((await service.list({}, makeUser())).items[0].daysInStage).toBe(0);
  });

  it('resolves owner names in ONE query for the whole page, never one per row', async () => {
    // Decision 183 ruling 8: `Lead.ownerUserId` is a BARE COLUMN, so the name is a second read —
    // one per page. A per-row resolve is the `deriveInvoiceView` defect.
    const { service, mocks } = makeDeps();
    mocks.findMany.mockResolvedValue([
      lead({ id: 'a', ownerUserId: 'sales-1' }),
      lead({ id: 'b', ownerUserId: 'sales-2' }),
      lead({ id: 'c', ownerUserId: 'sales-1' }),
    ]);
    mocks.displayNamesForUserIds.mockResolvedValue(
      new Map([
        ['sales-1', 'Sara Khaled'],
        ['sales-2', 'Mohammad Yousef'],
      ]),
    );

    const page = await service.list({}, makeUser());

    expect(mocks.displayNamesForUserIds).toHaveBeenCalledTimes(1);
    expect(mocks.displayNamesForUserIds).toHaveBeenCalledWith([
      'sales-1',
      'sales-2',
    ]);
    expect(page.items.map((r) => r.ownerName)).toEqual([
      'Sara Khaled',
      'Mohammad Yousef',
      'Sara Khaled',
    ]);
  });

  it('renders no owner name rather than an id when the user is gone', async () => {
    // A `User` can be deactivated while the leads they captured keep their `ownerUserId`. An id
    // would be noise, and a placeholder would assert something untrue about who is responsible.
    const { service, mocks } = makeDeps();
    mocks.findMany.mockResolvedValue([lead()]);
    mocks.displayNamesForUserIds.mockResolvedValue(new Map());

    expect((await service.list({}, makeUser())).items[0].ownerName).toBeNull();
  });
});

describe('canFilterByOwner — decision 183 ruling 9’s rule, on leads', () => {
  it('is false for an officer the server forces to their own pipeline', async () => {
    // ⚠️ NOT TIDINESS. Without `lead.all-owners.read` the filter is forced to the caller's own
    // id, so an owner select rendered for that reader would return their OWN leads whoever they
    // picked — a wrong answer rather than a refusal.
    const { service } = makeDeps();
    expect((await service.list({}, makeUser())).canFilterByOwner).toBe(false);
  });

  it('is true for a manager, who really can pick', async () => {
    const { service } = makeDeps();
    const manager = makeUser({
      id: 'manager-1',
      roles: ['BRANCH_DEPARTMENT_MANAGER'],
    });
    expect((await service.list({}, manager)).canFilterByOwner).toBe(true);
  });
});

describe('the stage counts', () => {
  it('drop the stage filter so the strip can show every stage, and KEEP the others', async () => {
    // Keeping the stage filter would leave the other stages reading zero and the reader with no
    // way back to them. ⛔ The owner and search filters are KEPT, because a strip counting the
    // whole office beside a table showing one officer is two different questions under one
    // heading.
    const { service, mocks } = makeDeps();
    mocks.countByStage.mockResolvedValue({ NEW: 14, CONTACTED: 10 });

    const page = await service.list(
      { stage: 'NEW', search: 'ahmad', ownerUserId: 'sales-1' },
      makeUser(),
    );

    expect(page.stageCounts).toEqual({ NEW: 14, CONTACTED: 10 });
    const [[filter]] = mocks.countByStage.mock.calls as [
      [Record<string, unknown>],
    ];
    expect(filter.search).toBe('ahmad');
    expect(filter.ownerUserId).toBe('sales-1');
  });
});

describe('«سجلّ التنقّلات» — the side panel’s log', () => {
  it('reads the lead’s own history and names who moved it', async () => {
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead());
    mocks.historyFor.mockResolvedValue([
      {
        fromStatus: null,
        toStatus: 'NEW',
        at: new Date('2026-11-01'),
        movedByUserId: 'sales-1',
      },
      {
        fromStatus: 'NEW',
        toStatus: 'CONTACTED',
        at: new Date('2026-11-05'),
        movedByUserId: 'sales-1',
      },
    ]);
    mocks.displayNamesForUserIds.mockResolvedValue(
      new Map([['sales-1', 'Sara Khaled']]),
    );

    const log = await service.history('lead-1', makeUser());

    expect(log).toHaveLength(2);
    // ⛔ The first entry's `fromStatus` is NULL — there was no previous stage, and the panel's
    // first line is «أضافه» rather than «نقله».
    expect(log[0].fromStatus).toBeNull();
    expect(log[0].toStatus).toBe('NEW');
    expect(log[1].fromStatus).toBe('NEW');
    expect(log.every((e) => e.movedByName === 'Sara Khaled')).toBe(true);
  });

  it("refuses another officer's lead with the same NotFoundException the detail read uses", async () => {
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead({ ownerUserId: 'sales-2' }));

    await expect(service.history('lead-1', makeUser())).rejects.toThrow(
      NotFoundException,
    );
    expect(mocks.historyFor).not.toHaveBeenCalled();
  });
});

describe('getById — the ownership rule the list enforces', () => {
  it("🔴 refuses another officer's lead, which a hard-coded `true` used to let through", async () => {
    // The previous version read `const canViewAllOwners = true; // For now, allow viewing; will
    // be enhanced in Phase 2`, so ANY holder of `lead.list.read` could open ANY officer's lead by
    // id while the LIST hid it from them. Hiding a row in a list is not authorization.
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead({ ownerUserId: 'sales-2' }));

    await expect(service.getById('lead-1', makeUser())).rejects.toThrow(
      NotFoundException,
    );
  });

  it('lets a manager open any officer’s lead, because they may read every owner', async () => {
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead({ ownerUserId: 'sales-2' }));
    const manager = makeUser({
      id: 'manager-1',
      roles: ['BRANCH_DEPARTMENT_MANAGER'],
    });

    await expect(service.getById('lead-1', manager)).resolves.toMatchObject({
      id: 'lead-1',
    });
  });
});

describe('«استبعاد» needs a reason — owner decision 166', () => {
  it('⛔ the generic transition route REFUSES DISQUALIFIED, naming the door that takes a reason', async () => {
    // That route carries no body beyond the target status, so letting it through is the one way
    // to produce an excluded lead with no reason — the state the schema reserves for leads
    // excluded before the column existed, which this must not add to.
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead());

    await expect(
      service.transition('lead-1', 'DISQUALIFIED', { id: 'sales-1' }),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(mocks.transition).not.toHaveBeenCalled();
  });

  it('moves the status FIRST and writes the reason SECOND', async () => {
    // The order is load-bearing: the reason belongs on a DISQUALIFIED lead, so writing it first
    // would leave a lead carrying an exclusion reason while still sitting in an open stage if
    // the transition were then refused.
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead({ status: 'QUALIFIED' }));
    const order: string[] = [];
    mocks.transition.mockImplementation(
      async (params: { sideEffect?: () => Promise<void> }) => {
        order.push('transition');
        await params.sideEffect?.();
        return { id: 'lead-1', status: 'DISQUALIFIED' };
      },
    );
    mocks.setDisqualificationReason.mockImplementation(() => {
      order.push('reason');
      return Promise.resolve(1);
    });

    await service.disqualify('lead-1', 'CHOSE_ANOTHER_BROKER', {
      id: 'sales-1',
    });

    expect(order).toEqual(['transition', 'reason']);
    expect(mocks.setDisqualificationReason).toHaveBeenCalledWith(
      'lead-1',
      'CHOSE_ANOTHER_BROKER',
    );
  });

  it('refuses when the reason write lands on nothing, because the lead moved on', async () => {
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead({ status: 'QUALIFIED' }));
    mocks.setDisqualificationReason.mockResolvedValue(0);

    await expect(
      service.disqualify('lead-1', 'OTHER', { id: 'sales-1' }),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it("refuses another officer's lead", async () => {
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead({ ownerUserId: 'sales-2' }));

    await expect(
      service.disqualify('lead-1', 'OTHER', { id: 'sales-1' }),
    ).rejects.toThrow(NotFoundException);
    expect(mocks.transition).not.toHaveBeenCalled();
  });

  it('writes an audit row naming the reason', async () => {
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead({ status: 'QUALIFIED' }));

    await service.disqualify('lead-1', 'OUTSIDE_OFFICE_LICENCE', {
      id: 'sales-1',
    });

    expect(mocks.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'UPDATE',
        entityType: 'Lead',
        entityId: 'lead-1',
        afterValue: { disqualificationReason: 'OUTSIDE_OFFICE_LICENCE' },
      }),
    );
  });
});

describe('every stage change writes its history row', () => {
  it('records the move through the transition service’s own sideEffect hook', async () => {
    // ⚠️ A `sideEffect` rather than a write inside the transaction, deliberately: a history row
    // missing for a transition that happened is a gap in a log, where a status change rolled back
    // because a log write failed is a LOST ACT.
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead({ status: 'NEW' }));

    await service.transition('lead-1', 'CONTACTED', { id: 'sales-1' });

    expect(mocks.recordTransition).toHaveBeenCalledWith({
      leadId: 'lead-1',
      fromStatus: 'NEW',
      toStatus: 'CONTACTED',
      movedByUserId: 'sales-1',
    });
  });

  it('records the FROM status the lead actually had, not the one the caller guessed', async () => {
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead({ status: 'CONTACTED' }));

    await service.transition('lead-1', 'QUALIFIED', { id: 'sales-1' });

    expect(mocks.recordTransition).toHaveBeenCalledWith(
      expect.objectContaining({
        fromStatus: 'CONTACTED',
        toStatus: 'QUALIFIED',
      }),
    );
  });

  it('records the exclusion as a move too, so the log shows where the lead left from', async () => {
    const { service, mocks } = makeDeps();
    mocks.findById.mockResolvedValue(lead({ status: 'QUALIFIED' }));

    await service.disqualify('lead-1', 'COULD_NOT_REACH', { id: 'sales-1' });

    expect(mocks.recordTransition).toHaveBeenCalledWith(
      expect.objectContaining({
        fromStatus: 'QUALIFIED',
        toStatus: 'DISQUALIFIED',
      }),
    );
  });
});
