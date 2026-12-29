import { describe, expect, it, vi } from 'vitest';
import { RoleAdminService } from './role-admin.service';
import { MAKER_CHECKER_REGISTRY } from '../../../common/maker-checker-pairs.config';
import { opensNothing } from '../codes-that-open-nothing.config';
import type { UserRepository } from '../../../repositories/user.repository';
import type { RoleRepository } from '../../../repositories/role.repository';
import type { PermissionRepository } from '../../../repositories/permission.repository';
import type { OrgContextService } from '../../../common/org-context/org-context.service';
import type { AuditService } from '../../audit/audit.service';
import type { PermissionsService } from './permissions.service';
import type { InsuranceLineRepository } from '../../../repositories/insurance-line.repository';
import type { OrganizationRepository } from '../../../repositories/organization.repository';

const OPEN_PAIRS = MAKER_CHECKER_REGISTRY.filter(
  (p) => !opensNothing(p.checkerPermission),
);

/**
 * THE THREE STATES, CONSTRUCTED — because the seeded office cannot produce one of them.
 *
 * The e2e for this endpoint asserts the gate and the shape against db-test, and it holds a conditional
 * assertion for the zero-holder case that NEVER RUNS there: every checker permission in the seeded office
 * is held by somebody. Planting `holderCount === 0 ? NOBODY` out of the service left the whole e2e green
 * (IMPROVEMENTS § 1.51(d), third occurrence), because the fixture cannot reach the branch.
 *
 * So the mapping is proven here, where the holder counts are the test's own input: 0, 1 and 2 all appear,
 * and each has to produce its own status.
 */
function makeService(holdersByCode: Record<string, number>) {
  const users = {
    findActiveHoldersOfPermission: vi.fn((code: string) => {
      const n = holdersByCode[code] ?? 0;
      // The repository returns one row per (user, role) GRANT, so the service has to count distinct users.
      // Two rows for one user is the case that would otherwise inflate the count.
      return Promise.resolve(
        Array.from({ length: n }, (_, i) => ({
          userId: `u-${code}-${i}`,
          roleId: `r-${i}`,
        })),
      );
    }),
  };
  const service = new RoleAdminService(
    users as unknown as UserRepository,
    {} as unknown as RoleRepository,
    {} as unknown as PermissionRepository,
    {} as unknown as OrgContextService,
    {} as unknown as AuditService,
    {} as unknown as PermissionsService,
    // Module 0 item (h). Readiness never touches the line catalogue, so an empty double is honest
    // here — unlike the policy spec, where the scope check actually runs.
    {} as unknown as InsuranceLineRepository,
    // Module 0 item (j)'s gap closure: the PLATFORM-scope refusal reads the office's TYPE.
    // Readiness never reaches it, so an empty double is honest here.
    {} as unknown as OrganizationRepository,
  );
  return { service, users };
}

describe('duty-segregation readiness', () => {
  it('maps 0 holders to NOBODY, 1 to SINGLE_HOLDER and 2+ to READY', async () => {
    const { service } = makeService({
      'refund.approve': 0,
      'policy.check': 1,
      'kyc.approve': 5,
    });
    const rows = await service.dutySegregationReadiness();

    const byPermission = new Map(rows.map((r) => [r.checkerPermission, r]));
    expect(byPermission.get('refund.approve')?.status).toBe('NOBODY');
    expect(byPermission.get('policy.check')?.status).toBe('SINGLE_HOLDER');
    expect(byPermission.get('kyc.approve')?.status).toBe('READY');
    // A permission nobody was configured for reads as NOBODY rather than being omitted: a missing row
    // would be an operation nobody is told about.
    expect(byPermission.get('dpa.approve')?.status).toBe('NOBODY');
  });

  it('returns one row per PAIR, not per entity or per permission', async () => {
    const { service } = makeService({});
    const rows = await service.dutySegregationReadiness();
    expect(rows).toHaveLength(OPEN_PAIRS.length);
    /*
     * NeedsAssessment contributes THREE rows sharing one permission — collapsing them would hide
     * a pair, which is the whole claim this test makes.
     *
     * 🔴 2 -> 3 ON 2026-12-06, OWNER DECISION 193 RULING 1. The two it had were both against
     * `createdByUserId`; the third is `reviewedByUserId / approvedByUserId`, and before it there
     * was nothing separating the two MANAGER halves — one manager could record a review and then
     * approve their own review. ⚠️ All three still share `needs-assessment.approve` as the
     * checker permission, so the test below about asking each DISTINCT permission once is
     * strengthened by this rather than disturbed: three pairs, one lookup.
     */
    const needsAssessment = rows.filter(
      (r) => r.entityType === 'NeedsAssessment',
    );
    expect(needsAssessment).toHaveLength(3);
    expect(new Set(needsAssessment.map((r) => r.constraint)).size).toBe(3);
  });

  it('does not list the settlement pair, which nobody can do since module 10 (239/23)', async () => {
    const { service, users } = makeService({
      'claim.settle.second-approve': 2,
    });
    const rows = await service.dutySegregationReadiness();
    expect(rows.map((r) => r.entityType)).not.toContain('Settlement');
    expect(users.findActiveHoldersOfPermission).not.toHaveBeenCalledWith(
      'claim.settle.second-approve',
    );
    // It is the only one missing, and it is still a registered pair: the database rule stands.
    const missing = MAKER_CHECKER_REGISTRY.filter(
      (p) => !rows.some((r) => r.constraint === p.dbCheckConstraint),
    );
    expect(missing.map((p) => p.dbCheckConstraint)).toEqual([
      'Settlement_maker_checker_distinct',
    ]);
  });

  it('asks each DISTINCT permission once, not once per pair', async () => {
    // Two NeedsAssessment pairs share `needs-assessment.approve`. Asking twice would be two identical
    // queries, and the count of lookups is the only thing that says so.
    const { service, users } = makeService({});
    await service.dutySegregationReadiness();
    const distinct = new Set(OPEN_PAIRS.map((p) => p.checkerPermission)).size;
    expect(users.findActiveHoldersOfPermission).toHaveBeenCalledTimes(distinct);
    expect(distinct).toBeLessThan(OPEN_PAIRS.length);
  });

  it('counts a person once even when two of their roles grant the code', async () => {
    const users = {
      findActiveHoldersOfPermission: vi.fn(() =>
        Promise.resolve([
          { userId: 'same-person', roleId: 'role-a' },
          { userId: 'same-person', roleId: 'role-b' },
        ]),
      ),
    };
    const service = new RoleAdminService(
      users as unknown as UserRepository,
      {} as unknown as RoleRepository,
      {} as unknown as PermissionRepository,
      {} as unknown as OrgContextService,
      {} as unknown as AuditService,
      {} as unknown as PermissionsService,
      // Item (h), same as the helper above — readiness never touches the catalogue.
      {} as unknown as InsuranceLineRepository,
      // Module 0 item (j)'s gap closure: the PLATFORM-scope refusal reads the office's TYPE.
      // Readiness never reaches it, so an empty double is honest here.
      {} as unknown as OrganizationRepository,
    );
    const rows = await service.dutySegregationReadiness();
    // One person holding it through two roles is ONE person, and the office is not ready.
    for (const row of rows) {
      expect(row.holderCount).toBe(1);
      expect(row.status).toBe('SINGLE_HOLDER');
    }
  });
});
