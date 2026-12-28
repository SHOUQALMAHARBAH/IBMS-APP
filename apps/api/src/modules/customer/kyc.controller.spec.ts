import { describe, expect, it, vi } from 'vitest';
import { KycController } from './kyc.controller';
import type { KycService } from './kyc.service';
import type { ScreeningHoldService } from './screening-hold.service';
import type { AuthenticatedUser } from '../auth/auth.types';

/** The stored act, as Prisma returns it. */
const RAW_ACT = {
  id: 'act-1',
  organizationId: 'org-1',
  entity: 'KYCRecord',
  entityId: 'kyc-1',
  constraintName: 'KYCRecord_maker_checker_distinct',
  actorUserId: 'user-1',
  reason: 'one person did both halves',
  actedAt: new Date('2026-12-27T06:00:00Z'),
  actorRoleIds: ['role-1'],
  grantingRoleIds: ['role-1'],
  grantingRoleNames: ['MANAGER'],
  multipleGrantingRoles: false,
};

/** What `CombinedDutyOnRecord` reads on the screen. */
const ON_THE_WIRE = {
  id: 'act-1',
  at: RAW_ACT.actedAt,
  actorUserId: 'user-1',
  reason: 'one person did both halves',
  pair: 'KYCRecord_maker_checker_distinct',
  roles: ['MANAGER'],
  hatAmbiguous: false,
};

describe('KycController — the combined-duty act on the wire', () => {
  const user = { id: 'user-1' } as AuthenticatedUser;
  const approved = { id: 'kyc-1', combinedDutyAct: RAW_ACT };
  const ordinary = { id: 'kyc-2', combinedDutyAct: null };
  const service = {
    get: vi.fn().mockResolvedValue(approved),
    list: vi.fn().mockResolvedValue({
      items: [approved, ordinary],
      total: 2,
      page: 0,
      pageSize: 25,
    }),
    // Module 12 leftovers — the controller names whoever refused a file; nobody refused these.
    rejecterNames: vi.fn().mockResolvedValue(new Map<string, string>()),
  };
  const controller = new KycController(
    service as unknown as KycService,
    {} as ScreeningHoldService,
    {} as never,
  );

  it('one file carries the projected act', async () => {
    expect((await controller.get('kyc-1', user)).combinedDutyAct).toEqual(
      ON_THE_WIRE,
    );
  });

  it('the LIST carries the same projected act, and keeps its page', async () => {
    const page = await controller.list({}, user);
    expect(page.items.map((i) => i.combinedDutyAct)).toEqual([
      ON_THE_WIRE,
      null,
    ]);
    expect({ total: page.total, page: page.page, size: page.pageSize }).toEqual(
      { total: 2, page: 0, size: 25 },
    );
  });
});
