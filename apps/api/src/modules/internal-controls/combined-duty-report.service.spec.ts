import { describe, expect, it, vi } from 'vitest';
import { CombinedDutyReportService } from './combined-duty-report.service';
import { MAKER_CHECKER_REGISTRY } from '../../common/maker-checker-pairs.config';
import { DPIA_SECOND_ROW_ACT } from '../pdpl/dpia-assessment.config';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * OWNER DECISION 242 — the register of declared acts sends what a screen needs in order to say, in
 * words, WHICH two halves one person did and under WHICH role — and nothing a reader would have to
 * be shown raw. The constraint's name and the role's machine name stay on the row for the record;
 * the pair's own key and the role's own names travel beside them.
 */
const ACTOR = {
  id: 'user-1',
  organizationId: 'org-1',
} as unknown as AuthenticatedUser;

interface StoredAct {
  id: string;
  actorUserId: string;
  actedAt: Date;
  entity: string;
  entityId: string;
  constraintName: string;
  reason: string;
  grantingRoleIds: string[];
  grantingRoleNames: string[];
  multipleGrantingRoles: boolean;
}

function act(over: Partial<StoredAct>): StoredAct {
  return {
    id: 'act-1',
    actorUserId: 'user-9',
    actedAt: new Date('2026-12-01T09:00:00.000Z'),
    entity: 'KYCRecord',
    entityId: 'kyc-1',
    constraintName: 'KYCRecord_maker_checker_distinct',
    reason: 'The office has one compliance officer.',
    grantingRoleIds: ['role-1'],
    grantingRoleNames: ['COMPLIANCE_OFFICER'],
    multipleGrantingRoles: false,
    ...over,
  };
}

function reportOf(acts: StoredAct[]) {
  const roles = {
    findDisplayNamesByIds: vi.fn((ids: readonly string[]) =>
      Promise.resolve(
        [
          {
            id: 'role-1',
            name: 'COMPLIANCE_OFFICER',
            nameAr: 'مسؤول الامتثال',
            nameEn: 'Compliance Officer',
          },
          {
            id: 'role-2',
            name: 'office-manager-2',
            nameAr: 'مديرة المكتب',
            nameEn: 'Office manager',
          },
        ].filter((role) => ids.includes(role.id)),
      ),
    ),
  };
  const service = new CombinedDutyReportService(
    { findManyForOffice: vi.fn(() => Promise.resolve(acts)) } as never,
    {
      findById: vi.fn(() =>
        Promise.resolve({ dutySegregationMode: 'COMBINED' }),
      ),
    } as never,
    {
      displayNamesForUserIds: vi.fn(() =>
        Promise.resolve(new Map([['user-9', 'سامر الحوراني']])),
      ),
      displayNameForUserId: vi.fn(() => Promise.resolve(null)),
    } as never,
    { record: vi.fn(() => Promise.resolve()) } as never,
    { findArrangementActIds: vi.fn(() => Promise.resolve([])) } as never,
    roles as never,
  );
  return { run: () => service.run(ACTOR), roles };
}

describe('the register of declared acts names the pair and the roles (owner decision 242)', () => {
  it('EVERY pair the registry enforces is sent with its own pair key, by its constraint', async () => {
    const enforced = MAKER_CHECKER_REGISTRY.filter(
      (pair) => pair.dbCheckConstraint !== null,
    );
    // A clean nothing here would make the loop below vacuous.
    expect(enforced.length).toBeGreaterThanOrEqual(19);

    const { run } = reportOf(
      enforced.map((pair, index) =>
        act({
          id: `act-${index}`,
          entity: pair.entityType,
          constraintName: pair.dbCheckConstraint,
        }),
      ),
    );
    const { rows } = await run();

    for (const pair of enforced) {
      const row = rows.find((r) => r.pair === pair.dbCheckConstraint);
      expect(row?.entity, pair.dbCheckConstraint).toBe(pair.entityType);
      expect(row?.pairLabel, pair.dbCheckConstraint).toBe(pair.pairLabel);
    }
  });

  it('the three pairs of one entity are told apart', async () => {
    const { run } = reportOf([
      act({
        id: 'a',
        entity: 'NeedsAssessment',
        constraintName: 'NeedsAssessment_reviewer_maker_checker_distinct',
      }),
      act({
        id: 'b',
        entity: 'NeedsAssessment',
        constraintName: 'NeedsAssessment_approver_maker_checker_distinct',
      }),
    ]);
    const { rows } = await run();
    expect(rows.map((r) => r.pairLabel).sort()).toEqual([
      'createdByUserId / approvedByUserId',
      'createdByUserId / reviewedByUserId',
    ]);
  });

  it('an act that is no maker/checker pair carries no pair key, and keeps its own name', async () => {
    const { run } = reportOf([
      act({ entity: 'DpiaAssessment', constraintName: DPIA_SECOND_ROW_ACT }),
    ]);
    const [row] = (await run()).rows;
    expect(row?.pairLabel).toBeNull();
    expect(row?.pair).toBe(DPIA_SECOND_ROW_ACT);
  });

  it('each granting role is sent with the names the office gave it, in the order it was stored', async () => {
    const { run, roles } = reportOf([
      act({
        grantingRoleIds: ['role-2', 'role-1'],
        grantingRoleNames: ['office-manager-2', 'COMPLIANCE_OFFICER'],
        multipleGrantingRoles: true,
      }),
    ]);
    const [row] = (await run()).rows;
    expect(row?.roleNames).toEqual([
      {
        name: 'office-manager-2',
        nameAr: 'مديرة المكتب',
        nameEn: 'Office manager',
      },
      {
        name: 'COMPLIANCE_OFFICER',
        nameAr: 'مسؤول الامتثال',
        nameEn: 'Compliance Officer',
      },
    ]);
    // One read for the page, not one per act.
    expect(roles.findDisplayNamesByIds).toHaveBeenCalledTimes(1);
  });

  it('a role whose row cannot be read keeps its stored name and claims no other', async () => {
    const { run } = reportOf([
      act({ grantingRoleIds: ['role-gone'], grantingRoleNames: ['old-role'] }),
    ]);
    const [row] = (await run()).rows;
    expect(row?.roleNames).toEqual([
      { name: 'old-role', nameAr: null, nameEn: null },
    ]);
  });
});
