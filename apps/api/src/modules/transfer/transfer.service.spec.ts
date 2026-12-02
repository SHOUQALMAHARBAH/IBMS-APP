import { describe, expect, it, vi } from 'vitest';
import {
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { OwnerTransferRecordKind } from '@ibms/db';

import { TransferService } from './transfer.service';
import { OWNER_COLUMN } from './transfer.config';
import type { AuditService } from '../audit/audit.service';
import type { OwnerTransferRepository } from '../../repositories/owner-transfer.repository';
import type { UserRepository } from '../../repositories/user.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { withDerivedPermissions } from '../../../test/fixtures/authenticated-user';

/**
 * «نقل العميل لموظف آخر» — OWNER DECISIONS 185 AND 187.
 *
 * The four refusals and the audit row are what this file is about. The permission is the
 * controller's decorator and is proved by `route-role-reach.spec.ts` and by the e2e; what cannot
 * be seen from either is that the service refuses the four cases in the right ORDER and records
 * the right thing when it does not.
 */

const ACTOR_ID = 'actor-1';
const OLD_OWNER = 'old-owner-1';
const NEW_OWNER = 'new-owner-1';
const RECORD = 'rec-1';

function makeService(
  over: {
    owner?: { recordId: string; ownerUserId: string | null } | null;
    target?: { id: string; isActive: boolean } | null;
    moved?: { id: string; at: Date } | null;
  } = {},
) {
  const currentOwner = vi
    .fn()
    .mockResolvedValue(
      over.owner === undefined
        ? { recordId: RECORD, ownerUserId: OLD_OWNER }
        : over.owner,
    );
  const target = vi
    .fn()
    .mockResolvedValue(
      over.target === undefined
        ? { id: NEW_OWNER, isActive: true }
        : over.target,
    );
  const move = vi
    .fn()
    .mockResolvedValue(
      over.moved === undefined
        ? { id: 'xfer-1', at: new Date('2026-12-02T09:00:00Z') }
        : over.moved,
    );
  const historyFor = vi.fn().mockResolvedValue([]);
  const acknowledgeAllFor = vi.fn().mockResolvedValue(2);
  const transfers = {
    currentOwner,
    target,
    move,
    historyFor,
    acknowledgeAllFor,
  } as unknown as OwnerTransferRepository;

  const record = vi.fn().mockResolvedValue(undefined);
  const audit = { record } as unknown as AuditService;

  /* «الموظف المسؤول» by NAME in the history — see `TransferService.history`. */
  const displayNamesForUserIds = vi
    .fn()
    .mockResolvedValue(new Map([[OLD_OWNER, 'Sara Khaled']]));
  const users = { displayNamesForUserIds } as unknown as UserRepository;

  return {
    service: new TransferService(transfers, audit, users),
    mocks: {
      currentOwner,
      target,
      move,
      record,
      historyFor,
      acknowledgeAllFor,
      displayNamesForUserIds,
    },
  };
}

const actor: AuthenticatedUser = withDerivedPermissions({
  id: ACTOR_ID,
  organizationId: 'org-1',
  email: 'manager@example.test',
  roleIds: ['role-1'],
  roles: ['BRANCH_DEPARTMENT_MANAGER'],
  roleScopes: [],
  sessionId: 'session-1',
  permissions: new Set(['customer.owner.transfer']),
});

const input = { toUserId: NEW_OWNER, reason: 'Officer left the branch' };

describe('a transfer that is allowed', () => {
  it('moves the owner and records the transfer', async () => {
    const { service, mocks } = makeService();

    const result = await service.transfer(
      actor,
      OwnerTransferRecordKind.CUSTOMER,
      RECORD,
      input,
    );

    expect(result.fromUserId).toBe(OLD_OWNER);
    expect(result.toUserId).toBe(NEW_OWNER);
    // ⚠️ THE OLD OWNER IS THE ONE THE REPOSITORY READ, never one the caller supplied — the DTO
    // carries no `fromUserId`, and that is what makes the repository's `where` the race guard.
    expect(mocks.move).toHaveBeenCalledWith(
      expect.objectContaining({
        fromUserId: OLD_OWNER,
        toUserId: NEW_OWNER,
        transferredByUserId: ACTOR_ID,
        reason: input.reason,
      }),
    );
  });

  it('writes a TRANSFER audit row naming the column, both owners and the reason', async () => {
    const { service, mocks } = makeService();

    await service.transfer(
      actor,
      OwnerTransferRecordKind.PROSPECT,
      RECORD,
      input,
    );

    expect(mocks.record).toHaveBeenCalledTimes(1);
    /*
     * ⚠️ TYPED AT THE READ, which is this repository's own pattern for a mock argument
     * (`audit.service.spec.ts` does the same) — a `vi.fn()` call argument is `any`, and
     * `@typescript-eslint/no-unsafe-member-access` is an ERROR here. CI step 7 named every
     * property access below.
     *
     * ⛔ `beforeValue`/`afterValue` are `Record<string, unknown>` and NOT a narrower shape: the
     * column NAME is computed per record kind, so a typed field would be the very thing this test
     * is checking written down twice.
     */
    const entry = mocks.record.mock.calls[0][0] as {
      userId: string;
      action: string;
      entityType: string;
      entityId: string;
      beforeValue: Record<string, unknown>;
      afterValue: Record<string, unknown>;
    };
    /*
     * ⛔ NOT `UPDATE`, which is the whole reason the enum value was added: «to whom did this
     * customer belong, and why did they move» is a question asked by FILTERING an audit trail, and
     * an update cannot be told apart from a change of address.
     */
    expect(entry.action).toBe('TRANSFER');
    expect(entry.entityType).toBe('Prospect');
    expect(entry.entityId).toBe(RECORD);
    expect(entry.userId).toBe(ACTOR_ID);
    /*
     * ⚠️ THE PROSPECT'S COLUMN IS `salesOwnerUserId`, not `ownerUserId`. A row naming the wrong
     * column would read as a change to a field the model does not have — the quietest kind of
     * wrong record, because the ids beside it are right.
     */
    const column = OWNER_COLUMN[OwnerTransferRecordKind.PROSPECT];
    expect(column).toBe('salesOwnerUserId');
    expect(entry.beforeValue[column]).toBe(OLD_OWNER);
    expect(entry.afterValue[column]).toBe(NEW_OWNER);
    expect(entry.afterValue.reason).toBe(input.reason);

    // ⛔ AND NOT ONE PERSONAL DETAIL BEYOND THE IDS — this table can never be edited or deleted,
    // so a name quoted here is one no erasure request can ever remove.
    const serialised = JSON.stringify(entry);
    expect(serialised).not.toContain('@example.test');
  });
});

describe('the four refusals, each a different remedy', () => {
  it('a record this office cannot see is a 404, before any employee is named', async () => {
    const { service, mocks } = makeService({ owner: null });

    await expect(
      service.transfer(actor, OwnerTransferRecordKind.LEAD, RECORD, input),
    ).rejects.toBeInstanceOf(NotFoundException);

    /*
     * 🔴 THE ORDER IS THE ASSERTION. The record is read FIRST, so this route cannot be used to
     * probe which user ids exist: a caller aiming at a record they cannot see learns nothing about
     * the employee they named.
     */
    expect(mocks.target).not.toHaveBeenCalled();
    expect(mocks.move).not.toHaveBeenCalled();
  });

  it('a record with no responsible employee is refused with its own code', async () => {
    const { service, mocks } = makeService({
      owner: { recordId: RECORD, ownerUserId: null },
    });

    await expect(
      service.transfer(actor, OwnerTransferRecordKind.CUSTOMER, RECORD, input),
    ).rejects.toMatchObject({
      response: { code: 'TRANSFER_RECORD_HAS_NO_OWNER' },
    });
    expect(mocks.move).not.toHaveBeenCalled();
  });

  it('an employee of another office is refused — and so is one that does not exist', async () => {
    const { service, mocks } = makeService({ target: null });

    const thrown = await service
      .transfer(actor, OwnerTransferRecordKind.CUSTOMER, RECORD, input)
      .catch((e: unknown) => e);

    expect(thrown).toBeInstanceOf(UnprocessableEntityException);
    expect(thrown).toMatchObject({
      response: { code: 'TRANSFER_TARGET_IS_ANOTHER_OFFICE' },
    });
    /*
     * ⚠️ THE TWO CASES ARE ONE ANSWER ON PURPOSE. `target()` reads through the TENANT-SCOPED
     * client, so a foreign user is simply absent — and telling «another office» apart from «no
     * such employee» would be an existence oracle for user ids in other offices (§4.10.4).
     */
    expect(mocks.move).not.toHaveBeenCalled();
  });

  it('a deactivated employee is refused', async () => {
    const { service, mocks } = makeService({
      target: { id: NEW_OWNER, isActive: false },
    });

    await expect(
      service.transfer(actor, OwnerTransferRecordKind.CUSTOMER, RECORD, input),
    ).rejects.toMatchObject({
      response: { code: 'TRANSFER_TARGET_IS_INACTIVE' },
    });
    expect(mocks.move).not.toHaveBeenCalled();
  });

  it('the employee who already owns it is refused rather than written twice', async () => {
    const { service, mocks } = makeService({
      target: { id: OLD_OWNER, isActive: true },
    });

    await expect(
      service.transfer(actor, OwnerTransferRecordKind.CUSTOMER, RECORD, {
        ...input,
        toUserId: OLD_OWNER,
      }),
    ).rejects.toMatchObject({
      response: { code: 'TRANSFER_TARGET_ALREADY_OWNS_IT' },
    });
    // ⛔ No audit row and no notification for an act that changes nothing.
    expect(mocks.move).not.toHaveBeenCalled();
    expect(mocks.record).not.toHaveBeenCalled();
  });

  it('a lost race is a refusal, not a silent overwrite of somebody else’s transfer', async () => {
    const { service, mocks } = makeService({ moved: null });

    await expect(
      service.transfer(actor, OwnerTransferRecordKind.CUSTOMER, RECORD, input),
    ).rejects.toBeInstanceOf(ConflictException);

    /*
     * 🔴 AND NO AUDIT ROW. The repository returned `null` because its `where` re-asserted the owner
     * it had read and matched nothing — so the column did NOT move, and a row saying it did would
     * be the worst of the possible records: a transfer in the trail that never happened.
     */
    expect(mocks.record).not.toHaveBeenCalled();
  });
});

describe('the acknowledgement', () => {
  it('is scoped to the caller’s own id, with no argument of its own', async () => {
    const { service, mocks } = makeService();

    const n = await service.acknowledge(actor);

    expect(n).toBe(2);
    expect(mocks.acknowledgeAllFor).toHaveBeenCalledWith(ACTOR_ID);
    // ⚠️ ONE argument, and it is the actor. That is what makes the ungated route safe: there is no
    // shape of call by which one person acknowledges another's notification.
    expect(mocks.acknowledgeAllFor.mock.calls[0]).toHaveLength(1);
  });
});

describe('the history', () => {
  it('names every actor, and resolves them in ONE query', async () => {
    const { service, mocks } = makeService();
    mocks.historyFor.mockResolvedValue([
      {
        id: 'xfer-1',
        fromUserId: OLD_OWNER,
        toUserId: NEW_OWNER,
        transferredByUserId: ACTOR_ID,
        reason: 'Officer left the branch',
        at: new Date('2026-12-02T09:00:00Z'),
      },
      {
        id: 'xfer-2',
        fromUserId: NEW_OWNER,
        toUserId: OLD_OWNER,
        transferredByUserId: ACTOR_ID,
        reason: 'Moved back after cover ended',
        at: new Date('2026-12-01T09:00:00Z'),
      },
    ]);

    const rows = await service.history(
      OwnerTransferRecordKind.CUSTOMER,
      RECORD,
    );

    expect(rows).toHaveLength(2);
    /*
     * 🔴 ONE QUERY FOR THE WHOLE HISTORY, not one per row — `record-file.service.ts`'s rule.
     * Two rows naming three distinct people must still be a single call.
     */
    expect(mocks.displayNamesForUserIds).toHaveBeenCalledTimes(1);
    expect(
      [...(mocks.displayNamesForUserIds.mock.calls[0][0] as string[])].sort(),
    ).toEqual([ACTOR_ID, NEW_OWNER, OLD_OWNER].sort());

    /*
     * ⚠️ AND AN UNRESOLVED NAME IS `null`, NEVER THE ID. The stub knows only the old owner, so
     * the other two come back null — which is what lets the screen render plain text rather than
     * printing `owner-1` (decision 182 ruling 6). A fallback to the id would have satisfied
     * «names every actor» and broken the rule.
     */
    expect(rows[0].fromName).toBe('Sara Khaled');
    expect(rows[0].toName).toBeNull();
    expect(rows[0].transferredByName).toBeNull();
  });

  it('asks for no names at all when there is no history', async () => {
    const { service, mocks } = makeService();
    mocks.historyFor.mockResolvedValue([]);

    expect(await service.history(OwnerTransferRecordKind.LEAD, RECORD)).toEqual(
      [],
    );
    // ⛔ An empty list must not become a query for an empty set of ids.
    expect(mocks.displayNamesForUserIds).not.toHaveBeenCalled();
  });
});
