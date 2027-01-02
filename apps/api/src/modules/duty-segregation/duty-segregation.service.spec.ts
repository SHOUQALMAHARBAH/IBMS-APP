import { describe, expect, it, vi } from 'vitest';
import {
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DutySegregationService } from './duty-segregation.service';

/**
 * PART 4 — the engine, in the two modes and on the path that pays nothing.
 *
 * Unit tests rather than only e2e because three of these states are hard to construct against a real
 * database without leaving an office in COMBINED mode: "the office does not exist", "the actor's roles grant
 * the checker code twice", and "no role grants it at all". Each is constructed here directly.
 */

const ORG = 'org-1';
const ACTOR = 'user-1';

function makeDeps(
  opts: {
    mode?: 'SEGREGATED' | 'COMBINED' | null;
    granting?: { id: string; name: string }[];
    /** The roles the actor holds, as the session read would return them. */
    held?: { id: string; name: string }[];
  } = {},
) {
  const findById = vi
    .fn()
    .mockResolvedValue(
      opts.mode === null
        ? null
        : { id: ORG, dutySegregationMode: opts.mode ?? 'SEGREGATED' },
    );
  const findRolesGrantingCode = vi.fn().mockResolvedValue(opts.granting ?? []);
  const create = vi
    .fn()
    .mockImplementation((data: Record<string, unknown>) =>
      Promise.resolve({ id: 'act-1', ...data }),
    );

  // The user read the engine does for itself, rather than being handed a session object — see the note on
  // `ResolveDutySegregationInput.actorUserId`.
  const findUserById = vi
    .fn()
    .mockResolvedValue({ id: ACTOR, organizationId: ORG });
  const getRoleRefs = vi
    .fn()
    .mockResolvedValue(opts.held ?? [{ id: 'role-a', name: 'ROLE_A' }]);

  const assertMayDecide = vi.fn().mockResolvedValue(undefined);
  const service = new DutySegregationService(
    { findById } as never,
    { findRolesGrantingCode } as never,
    { create } as never,
    { findById: findUserById, getRoleRefs } as never,
    { assertMayDecide } as never,
  );
  return {
    service,
    findById,
    findRolesGrantingCode,
    create,
    findUserById,
    getRoleRefs,
    assertMayDecide,
  };
}

const BASE = {
  constraint: 'Refund_maker_checker_distinct',
  entityId: 'ref-1',
  context: 'Refund.approve',
} as const;

describe('DutySegregationService', () => {
  it('two different people: no act, and nothing asked but whether a chain of approvals stands on it', async () => {
    const { service, findById, create, assertMayDecide } = makeDeps({
      mode: 'COMBINED',
    });

    const result = await service.resolve({
      ...BASE,
      makerId: 'maker-1',
      checkerId: 'checker-2',
      actorUserId: ACTOR,
    });

    expect(result).toBeNull();
    // The cost assertion, not a style one: this is the path every approval in the system takes, and it is
    // why the design reads the mode here rather than in fifteen triggers. If this ever starts reading the
    // office, a COMBINED-mode feature nobody uses has added a query to every approval in the product.
    expect(findById).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(assertMayDecide).toHaveBeenCalledWith({
      constraint: BASE.constraint,
      entityId: BASE.entityId,
      actorUserId: ACTOR,
    });
  });

  it('a refusal waits for no stage of a chain', async () => {
    const { service, assertMayDecide } = makeDeps();
    await service.resolve({
      ...BASE,
      makerId: 'maker-1',
      checkerId: 'checker-2',
      actorUserId: ACTOR,
      refusing: true,
    });
    expect(assertMayDecide).not.toHaveBeenCalled();
  });

  it('no checker yet: not a violation and not an act', async () => {
    const { service, findById } = makeDeps({ mode: 'COMBINED' });
    expect(
      await service.resolve({
        ...BASE,
        makerId: 'maker-1',
        checkerId: null,
        actorUserId: ACTOR,
      }),
    ).toBeNull();
    expect(findById).not.toHaveBeenCalled();
  });

  it('SEGREGATED: the same person is refused, with the remedy naming the checker permission', async () => {
    const { service, create } = makeDeps({ mode: 'SEGREGATED' });

    await expect(
      service.resolve({
        ...BASE,
        makerId: 'user-1',
        checkerId: 'user-1',
        actorUserId: ACTOR,
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(create).not.toHaveBeenCalled();

    // The message is the Part 5 honesty fix, and it has to survive being routed through this service.
    await service
      .resolve({
        ...BASE,
        makerId: 'user-1',
        checkerId: 'user-1',
        actorUserId: ACTOR,
      })
      .catch((err: Error) => {
        expect(err.message).toContain('refund.approve');
        expect(err.message).toContain('Roles & permissions');
      });
  });

  it('an office that cannot be read is treated as SEGREGATED', async () => {
    // Fails CLOSED. A missing office is a bug, and the safe reading of "I do not know this office's mode" is
    // the mode that refuses.
    const { service, create } = makeDeps({ mode: null });
    await expect(
      service.resolve({
        ...BASE,
        makerId: 'user-1',
        checkerId: 'user-1',
        actorUserId: ACTOR,
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(create).not.toHaveBeenCalled();
  });

  it('COMBINED with no reason: refused, and nothing is recorded', async () => {
    const { service, create } = makeDeps({ mode: 'COMBINED' });
    await expect(
      service.resolve({
        ...BASE,
        makerId: 'user-1',
        checkerId: 'user-1',
        actorUserId: ACTOR,
      }),
    ).rejects.toThrow(UnprocessableEntityException);
    await expect(
      service.resolve({
        ...BASE,
        makerId: 'user-1',
        checkerId: 'user-1',
        actorUserId: ACTOR,
        reason: '   short   ',
      }),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(create).not.toHaveBeenCalled();
  });

  it('COMBINED with a reason: records the act, the pair, the actor and the HAT', async () => {
    const { service, create, findRolesGrantingCode } = makeDeps({
      mode: 'COMBINED',
      held: [
        { id: 'role-a', name: 'OFFICE_ADMINISTRATOR' },
        { id: 'role-b', name: 'PLACEMENT_TECHNICAL_OFFICER' },
      ],
      granting: [{ id: 'role-a', name: 'OFFICE_ADMINISTRATOR' }],
    });

    const id = await service.resolve({
      ...BASE,
      makerId: 'user-1',
      checkerId: 'user-1',
      actorUserId: ACTOR,
      reason: '  The owner is the only person in this office.  ',
    });

    expect(id).toBe('act-1');
    // The hat is resolved against the CHECKER permission for this pair, from `maker-checker-pairs.config.ts`.
    // A wrong code here would record a hat nobody was wearing.
    expect(findRolesGrantingCode).toHaveBeenCalledWith(
      ['role-a', 'role-b'],
      'refund.approve',
    );
    expect(create).toHaveBeenCalledWith({
      entity: 'Refund',
      entityId: 'ref-1',
      constraintName: 'Refund_maker_checker_distinct',
      actorUserId: 'user-1',
      // Trimmed, so the stored reason and the length the floor measured are the same string.
      reason: 'The owner is the only person in this office.',
      actorRoleIds: ['role-a', 'role-b'],
      grantingRoleIds: ['role-a'],
      grantingRoleNames: ['OFFICE_ADMINISTRATOR'],
      multipleGrantingRoles: false,
    });
  });

  it('two roles granting the same code: the act says the hat is ambiguous', async () => {
    const { service, create } = makeDeps({
      mode: 'COMBINED',
      held: [
        { id: 'role-a', name: 'OFFICE_ADMINISTRATOR' },
        { id: 'role-b', name: 'FINANCE_COLLECTIONS_OFFICER' },
      ],
      granting: [
        { id: 'role-a', name: 'OFFICE_ADMINISTRATOR' },
        { id: 'role-b', name: 'FINANCE_COLLECTIONS_OFFICER' },
      ],
    });

    await service.resolve({
      ...BASE,
      makerId: 'user-1',
      checkerId: 'user-1',
      actorUserId: ACTOR,
      reason: 'One person, two roles that both allow this.',
    });

    const written = create.mock.calls[0][0] as {
      multipleGrantingRoles: boolean;
      grantingRoleNames: string[];
    };
    // "We cannot tell which hat" recorded as a fact, rather than the first row picked and presented as
    // certain. Both names are kept so a reader can see the ambiguity rather than being told about it.
    expect(written.multipleGrantingRoles).toBe(true);
    expect(written.grantingRoleNames).toEqual([
      'OFFICE_ADMINISTRATOR',
      'FINANCE_COLLECTIONS_OFFICER',
    ]);
  });

  it('no role grants the checker code: the act is still written, with an EMPTY hat', async () => {
    // Deliberate. The route guard is what refuses a caller without the permission — Rule 2, and plant 4 in
    // the plan asserts it stays a 403 in a COMBINED office. If execution reaches here with nobody granting
    // the code, something upstream is wrong, and recording "declared, hat unknown" is more useful than either
    // guessing a role or throwing an error that hides the act entirely.
    const { service, create } = makeDeps({ mode: 'COMBINED', granting: [] });

    await service.resolve({
      ...BASE,
      makerId: 'user-1',
      checkerId: 'user-1',
      actorUserId: ACTOR,
      reason: 'Recorded even though the hat could not be resolved.',
    });

    const written = create.mock.calls[0][0] as {
      grantingRoleIds: string[];
      multipleGrantingRoles: boolean;
    };
    expect(written.grantingRoleIds).toEqual([]);
    expect(written.multipleGrantingRoles).toBe(false);
  });
});
