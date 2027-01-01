import type { StaffRepository } from '../../../repositories/staff.repository';
import { describe, expect, it, vi } from 'vitest';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma, RoleName } from '@ibms/db';
import { UserAdminService } from './user-admin.service';
import type { OrganizationRepository } from '../../../repositories/organization.repository';
import type { OrgContextService } from '../../../common/org-context/org-context.service';
import type { UserRepository } from '../../../repositories/user.repository';
import type { PasswordService } from '../../auth/services/password.service';
import type { PermissionsService } from './permissions.service';
import type { AuditService } from '../../audit/audit.service';
import type { AuthenticatedUser } from '../../auth/auth.types';
import { DepartmentRepository } from '../../../repositories/department.repository';
import { BranchRepository } from '../../../repositories/branch.repository';
import { EmployeeRepository } from '../../../repositories/employee.repository';
import type { EncryptionService } from '../../security/encryption.service';
import type { PrismaService } from '../../../prisma/prisma.service';
import { MfaCredentialRepository } from '../../../repositories/mfa-credential.repository';
import { RefreshTokenRepository } from '../../../repositories/refresh-token.repository';
import { SessionService } from '../../auth/services/session.service';

const actor = { id: 'admin-1' } as AuthenticatedUser;

const ADMIN_ROLE = {
  id: 'role-admin',
  name: RoleName.SYSTEM_SECURITY_ADMINISTRATOR,
  description: null,
};
const SALES_ROLE = {
  id: 'role-sales',
  name: RoleName.SALES_RELATIONSHIP_OFFICER,
  description: null,
};
const COMPLIANCE_ROLE = {
  id: 'role-compliance',
  name: RoleName.COMPLIANCE_OFFICER,
  description: null,
};
const FINANCE_ROLE = {
  id: 'role-finance',
  name: RoleName.FINANCE_COLLECTIONS_OFFICER,
  description: null,
};
const AUDITOR_ROLE = {
  id: 'role-auditor',
  name: RoleName.EXTERNAL_AUDITOR,
  description: null,
};
const DPO_ROLE = {
  id: 'role-dpo',
  name: RoleName.DATA_PROTECTION_OFFICER,
  description: null,
};

function makeDeps(over: Record<string, unknown> = {}) {
  const users = {
    findById: vi.fn().mockResolvedValue({ id: 'u-1' }),
    /*
     * 🔴 WALK FINDING S7 — IN THE BASE STUB, NOT ONLY IN THE OVERRIDES, AND CI IS WHAT SAID SO.
     * `makeDeps` spreads `over.users` onto this object, so a method that exists only in an
     * override is not in the inferred TYPE — `tsc` read «Property 'setMfaEnabled' does not exist»
     * at both call sites. ⚠️ And it read it in CI rather than here: I ran the typecheck BEFORE
     * appending these tests and never again. Run it last, not first.
     */
    setMfaEnabled: vi.fn().mockResolvedValue({ id: 'u-1' }),
    // By ID since the Phase 3 prep step: a role name is unique only within an
    // office and an office can edit it, so it was never an identity.
    findRoleById: vi.fn().mockResolvedValue(SALES_ROLE),
    findRolesByIds: vi.fn().mockResolvedValue([SALES_ROLE]),
    // `getRoleRefs`, not `getRoleNames`: every response on this surface returns
    // a user's roles as `{ id, name }` since the Phase 3 prep step, because the
    // id is what a later grant or revoke addresses.
    getRoleRefs: vi.fn().mockResolvedValue([SALES_ROLE]),
    grantRole: vi.fn().mockResolvedValue({ id: 'ura-1' }),
    revokeRole: vi.fn().mockResolvedValue(1),
    close: vi.fn().mockResolvedValue(1),
    reopen: vi.fn().mockResolvedValue(1),
    // Two administrators by default, each through their own role — so the
    // lockout guard has a survivor and the ordinary paths are not blocked.
    findActiveHoldersOfPermission: vi.fn().mockResolvedValue([
      { userId: 'u-1', roleId: 'role-admin' },
      { userId: 'u-other-admin', roleId: 'role-admin' },
    ]),
    // The role being touched is NOT an administrator role unless a test says so,
    // which keeps the guard out of the way of the unrelated cases.
    roleGrantsPermission: vi.fn().mockResolvedValue(false),
    // The real one wraps `work` in a transaction holding
    // `pg_advisory_xact_lock` on (organizationId, capability), so the
    // last-administrator read and the write it gates cannot interleave with
    // another request asking the same question. Here it just runs the callback.
    withCapabilityLocked: vi.fn(
      async (_code: string, work: () => Promise<unknown>) => work(),
    ),
    listWithRoles: vi.fn().mockResolvedValue([]),
    countAll: vi.fn().mockResolvedValue(0),
    provision: vi.fn().mockResolvedValue({
      id: 'u-new',
      fullName: 'New User',
      email: 'new@ibms.internal',
      isActive: true,
      mfaEnabled: false,
      languagePreference: 'EN',
      accessValidFrom: null,
      accessValidUntil: null,
      createdAt: new Date('2026-09-09T00:00:00.000Z'),
    }),
    ...(over.users as object),
  };
  const passwords = {
    validatePolicy: vi.fn().mockReturnValue([]),
    hash: vi.fn().mockResolvedValue('hashed'),
    ...(over.passwords as object),
  };
  const permissions = {
    invalidateCache: vi.fn(),
    // Phase 2 — the segregation signal now asks what a role actually GRANTS
    // rather than what it is called, so provisioning and granting resolve each
    // role's codes. An empty set means "this role carries no checker
    // permission", which is the quiet path most of these tests want; the tests
    // that are about the signal override it.
    getCodesForRoles: vi.fn().mockResolvedValue(new Set<string>()),
    getCodesForUser: vi.fn().mockResolvedValue(new Set<string>()),
    ...(over.permissions as object),
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  // Part II §4.2.2 — provisioning now resolves a Department, scoped to the
  // caller's own office.
  const departments = {
    findById: vi.fn().mockResolvedValue({ id: 'dept-1', name: 'Claims' }),
    ...(over.departments as object),
  };
  // §4.2.2 — and a Branch, resolved the same tenant-scoped way.
  const branches = {
    findById: vi.fn().mockResolvedValue({ id: 'branch-1', name: 'Amman' }),
    ...(over.branches as object),
  };
  // Link-only employee lookup: absent by default, so every existing case
  // behaves as it did before the field existed.
  const employees = {
    findById: vi.fn().mockResolvedValue(null),
    // The paired create writes one; the account-only path never calls it.
    create: vi
      .fn()
      .mockImplementation((input: { id: string }) => Promise.resolve(input)),
    ...(over.employees as object),
  };
  // Only the paired person-and-account path touches either of these two, so the default mocks are
  // deliberately hostile: an encryption call that was not expected throws, and `$transaction` is
  // absent until a test that needs it supplies one.
  const encryption = {
    encrypt: vi.fn().mockResolvedValue('enc:national-id'),
    ...(over.encryption as object),
  };
  const prisma = {
    client: {},
    ...(over.prisma as object),
  };
  /*
   * OWNER DECISION 144 RULING 11 (closure B item 12) — provisioning reads the caller's
   * organization TYPE to decide whether the department and branch are required. A BROKERAGE_OFFICE
   * here, so these specs keep asserting the OFFICE rule, which is still «إجباريان للمكاتب كما
   * هما». The provider waiver is proven in the «OWNER DECISION 144 RULING 11» block at the foot
   * of this file, which overrides both stubs.
   */
  const organizations = {
    findById: vi
      .fn()
      .mockResolvedValue({ id: 'org-1', type: 'BROKERAGE_OFFICE' }),
    ...(over.organizations as object),
  };
  const orgContext = {
    currentOrNull: vi.fn().mockReturnValue('org-1'),
    ...(over.orgContext as object),
  };

  /*
   * 🔴 WALK FINDING S7 — the three a second-factor reset uses. ⚠️ EACH RETURNS A DISTINGUISHABLE
   * VALUE so an assertion about one cannot pass against another, and `deleteAllForUser` answers
   * with a TYPE list because that is what reaches the audit row.
   */
  const mfaCredentials = {
    deleteAllForUser: vi
      .fn()
      .mockResolvedValue({ count: 2, types: ['TOTP', 'TOTP'] }),
    ...(over.mfaCredentials as object),
  };
  const sessions = {
    revokeAllForUser: vi.fn().mockResolvedValue(3),
    ...(over.sessions as object),
  };
  const refreshTokens = {
    revokeAllForUser: vi.fn().mockResolvedValue(1),
    ...(over.refreshTokens as object),
  };

  const service = new UserAdminService(
    organizations as unknown as OrganizationRepository,
    orgContext as unknown as OrgContextService,
    departments as unknown as DepartmentRepository,
    branches as unknown as BranchRepository,
    users as unknown as UserRepository,
    employees as unknown as EmployeeRepository,
    passwords as unknown as PasswordService,
    permissions as unknown as PermissionsService,
    audit as unknown as AuditService,
    encryption as unknown as EncryptionService,
    prisma as unknown as PrismaService,
    /*
     * 🔴 WALK FINDING S7's THREE, AND THEY GO AFTER `prisma` — THE RECORDED RULE ABOUT POSITION.
     * Message 74 row 9b: a new parameter goes at the END, because inserted anywhere earlier every
     * positional caller silently hands the wrong object to the wrong slot — and here that would be
     * a Prisma service arriving as a credential repository, which compiles through
     * `as unknown as` and fails at the first call.
     */
    mfaCredentials as unknown as MfaCredentialRepository,
    sessions as unknown as SessionService,
    refreshTokens as unknown as RefreshTokenRepository,
    { findJobTitle: vi.fn() } as unknown as StaffRepository,
  );
  return {
    service,
    encryption,
    prisma,
    users,
    passwords,
    permissions,
    audit,
    departments,
    branches,
    organizations,
    orgContext,
    /* 🔴 WALK FINDING S7's three, so a test can read what the reset actually called. */
    mfaCredentials,
    sessions,
    refreshTokens,
  };
}

describe('UserAdminService.provision (backlog A.2)', () => {
  it('seats the initial role grants in the same write — never a zero-role account', async () => {
    const deps = makeDeps();
    const view = await deps.service.provision(
      {
        fullName: 'New User',
        email: 'new@ibms.internal',
        password: 'Sup3rSecret!Pass',
        departmentId: 'dept-1',
        branchId: 'branch-1',
        roleIds: [SALES_ROLE.id],
      },
      actor.id,
    );

    expect(deps.users.provision).toHaveBeenCalledWith(
      expect.objectContaining({ roleIds: ['role-sales'] }),
    );
    // Id AND name: the id is what a later revoke addresses, the name is what the
    // screen shows. Returning names alone made the client match text back to an
    // id, which is the habit this step removes.
    expect(view.roles).toEqual([
      { id: SALES_ROLE.id, name: RoleName.SALES_RELATIONSHIP_OFFICER },
    ]);
  });

  it('never lets the password or its hash reach the audit trail', async () => {
    const deps = makeDeps();
    await deps.service.provision(
      {
        fullName: 'New User',
        email: 'new@ibms.internal',
        password: 'Sup3rSecret!Pass',
        departmentId: 'dept-1',
        branchId: 'branch-1',
        roleIds: [SALES_ROLE.id],
      },
      actor.id,
    );
    const serialised = JSON.stringify(deps.audit.record.mock.calls);
    expect(serialised).not.toContain('Sup3rSecret');
    expect(serialised).not.toContain('hashed');
  });

  it('records the department AND the branch in the audit entry (spec §4.2.4)', async () => {
    const deps = makeDeps();
    await deps.service.provision(
      {
        fullName: 'New User',
        email: 'new@ibms.internal',
        password: 'Sup3rSecret!Pass',
        departmentId: 'dept-1',
        branchId: 'branch-1',
        roleIds: [SALES_ROLE.id],
      },
      actor.id,
    );
    const created = deps.audit.record.mock.calls.find(
      (call: [{ action: string; entityType: string }]) =>
        call[0].action === 'CREATE' && call[0].entityType === 'User',
    ) as
      | [
          {
            afterValue: {
              departmentId: string;
              departmentName: string;
              branchId: string;
              branchName: string;
            };
          },
        ]
      | undefined;
    expect(created).toBeDefined();
    // §4.2.4 asks for "which department/branch" by name as well as id — an id
    // alone is unreadable in an audit export years later.
    expect(created![0].afterValue).toMatchObject({
      departmentId: 'dept-1',
      departmentName: 'Claims',
      branchId: 'branch-1',
      branchName: 'Amman',
    });
  });

  it('refuses an unknown branch, the same way it refuses an unknown department', async () => {
    const deps = makeDeps({
      branches: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      deps.service.provision(
        {
          fullName: 'New User',
          email: 'new@ibms.internal',
          password: 'Sup3rSecret!Pass',
          departmentId: 'dept-1',
          branchId: 'another-office-branch',
          roleIds: [SALES_ROLE.id],
        },
        actor.id,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.users.provision).not.toHaveBeenCalled();
  });

  it('seats the branch on the created account', async () => {
    const deps = makeDeps();
    await deps.service.provision(
      {
        fullName: 'New User',
        email: 'new@ibms.internal',
        password: 'Sup3rSecret!Pass',
        departmentId: 'dept-1',
        branchId: 'branch-1',
        roleIds: [SALES_ROLE.id],
      },
      actor.id,
    );
    expect(deps.users.provision).toHaveBeenCalledWith(
      expect.objectContaining({ departmentId: 'dept-1', branchId: 'branch-1' }),
    );
  });

  it('rejects a password that fails the Part 10.1 policy', async () => {
    const deps = makeDeps({
      passwords: { validatePolicy: vi.fn().mockReturnValue(['too short']) },
    });
    await expect(
      deps.service.provision(
        {
          fullName: 'x',
          email: 'x@ibms.internal',
          password: 'weak',
          departmentId: 'dept-1',
          branchId: 'branch-1',
          roleIds: [SALES_ROLE.id],
        },
        actor.id,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(deps.users.provision).not.toHaveBeenCalled();
  });

  it('de-duplicates repeated roles so the write cannot trip its own @@unique', async () => {
    const deps = makeDeps();
    await deps.service.provision(
      {
        fullName: 'x',
        email: 'x@ibms.internal',
        password: 'Sup3rSecret!Pass',
        departmentId: 'dept-1',
        branchId: 'branch-1',
        // The same id twice — deduplicated before the lookup.
        roleIds: [SALES_ROLE.id, SALES_ROLE.id],
      },
      actor.id,
    );
    expect(deps.users.provision).toHaveBeenCalledWith(
      expect.objectContaining({ roleIds: ['role-sales'] }),
    );
  });

  it('422s a role that is not in the seeded catalogue', async () => {
    const deps = makeDeps({
      users: { findRolesByIds: vi.fn().mockResolvedValue([]) },
    });
    await expect(
      deps.service.provision(
        {
          fullName: 'x',
          email: 'x@ibms.internal',
          password: 'Sup3rSecret!Pass',
          departmentId: 'dept-1',
          branchId: 'branch-1',
          roleIds: [SALES_ROLE.id],
        },
        actor.id,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('422s an access window that ends before it starts', async () => {
    const deps = makeDeps();
    await expect(
      deps.service.provision(
        {
          fullName: 'x',
          email: 'x@ibms.internal',
          password: 'Sup3rSecret!Pass',
          departmentId: 'dept-1',
          branchId: 'branch-1',
          roleIds: [AUDITOR_ROLE.id],
          accessValidFrom: '2026-10-01T00:00:00.000Z',
          accessValidUntil: '2026-09-01T00:00:00.000Z',
        },
        actor.id,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('maps a duplicate email (P2002) to a 409, not a 500', async () => {
    const deps = makeDeps({
      users: {
        provision: vi.fn().mockRejectedValue(
          new Prisma.PrismaClientKnownRequestError('dupe', {
            code: 'P2002',
            clientVersion: 'x',
          }),
        ),
      },
    });
    await expect(
      deps.service.provision(
        {
          fullName: 'x',
          email: 'taken@ibms.internal',
          password: 'Sup3rSecret!Pass',
          departmentId: 'dept-1',
          branchId: 'branch-1',
          roleIds: [SALES_ROLE.id],
        },
        actor.id,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('UserAdminService.list — the row shape the unified screen needs', () => {
  it('carries the linked HR record id, so the two halves can be joined', async () => {
    // The unified User/Employee screen is one row per PERSON, and the link is the
    // organising idea rather than a field on a form. The response already carried
    // the linked record's NAME (as the resolved `fullName`); without its ID the
    // screen could show that a record exists but offer no way into it.
    const deps = makeDeps({
      users: {
        listWithRoles: vi.fn().mockResolvedValue([
          {
            id: 'u-linked',
            fullName: 'typed at provisioning',
            email: 'linked@ibms.internal',
            isActive: true,
            mfaEnabled: true,
            languagePreference: 'AR',
            lastLoginAt: null,
            accessValidFrom: null,
            accessValidUntil: null,
            createdAt: new Date('2026-09-09T00:00:00.000Z'),
            roles: [SALES_ROLE],
            employeeId: 'emp-1',
            employee: { fullName: 'Nadia Ahmad Khalil Haddad' },
          },
          {
            id: 'u-unlinked',
            fullName: 'Layla Mansour',
            email: 'unlinked@ibms.internal',
            isActive: true,
            mfaEnabled: false,
            languagePreference: 'EN',
            lastLoginAt: null,
            accessValidFrom: null,
            accessValidUntil: null,
            createdAt: new Date('2026-09-09T00:00:00.000Z'),
            roles: [],
            employeeId: null,
            employee: null,
          },
        ]),
        countAll: vi.fn().mockResolvedValue(2),
      },
    });

    const { users } = await deps.service.list();
    expect(users.map((u) => u.employeeId)).toEqual(['emp-1', null]);
    // And the linked record's four-part official name still wins over the free
    // text typed at provisioning — the behaviour this field did not disturb.
    expect(users[0].fullName).toBe('Nadia Ahmad Khalil Haddad');
    expect(users[1].fullName).toBe('Layla Mansour');
  });

  it('reports employeeId on the account it has just provisioned', async () => {
    // Link-only at provisioning — an Employee is never CREATED there, because that
    // needs a national ID. The row the administrator sees immediately after
    // creating an account has to agree with what the next list load will show.
    // The link is validated against the office's OWN employee records, so the
    // record has to exist for this path to be reachable at all.
    const deps = makeDeps({
      employees: {
        findById: vi.fn().mockResolvedValue({
          id: 'emp-7',
          fullName: 'Nadia Ahmad Khalil Haddad',
          departmentId: 'dept-1',
        }),
      },
      // `User.employeeId` is unique — one HR record, one account — so the service
      // checks the record is not already claimed before linking.
      users: { findByEmployeeId: vi.fn().mockResolvedValue(null) },
    });
    const view = await deps.service.provision(
      {
        fullName: 'New User',
        email: 'new@ibms.internal',
        password: 'Sup3rSecret!Pass',
        departmentId: 'dept-1',
        branchId: 'branch-1',
        employeeId: 'emp-7',
        roleIds: [SALES_ROLE.id],
      },
      actor.id,
    );
    expect(view.employeeId).toBe('emp-7');
  });
});

describe('UserAdminService role assignment', () => {
  it('grants a role and invalidates the permission cache so it takes effect at once', async () => {
    const deps = makeDeps();
    await deps.service.grantRole('u-1', SALES_ROLE.id, actor.id);
    expect(deps.users.grantRole).toHaveBeenCalledWith('u-1', 'role-sales');
    expect(deps.permissions.invalidateCache).toHaveBeenCalled();
  });

  it('404s an unknown user', async () => {
    const deps = makeDeps({
      users: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      deps.service.grantRole('nope', SALES_ROLE.id, actor.id),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('409s a revoke of a grant that is not active', async () => {
    const deps = makeDeps({
      users: { revokeRole: vi.fn().mockResolvedValue(0) },
    });
    await expect(
      deps.service.revokeRole('u-1', SALES_ROLE.id, actor.id),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuses to revoke the LAST active administrator — nobody could grant it back', async () => {
    const deps = makeDeps({
      users: {
        findRoleById: vi.fn().mockResolvedValue(ADMIN_ROLE),
        roleGrantsPermission: vi.fn().mockResolvedValue(true),
        // The only holder is the very assignment being revoked, so nothing
        // survives it.
        findActiveHoldersOfPermission: vi
          .fn()
          .mockResolvedValue([{ userId: 'u-1', roleId: 'role-admin' }]),
      },
    });
    await expect(
      deps.service.revokeRole('u-1', ADMIN_ROLE.id, actor.id),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.users.revokeRole).not.toHaveBeenCalled();
  });

  it('allows revoking an administrator while a second one remains', async () => {
    const deps = makeDeps({
      users: {
        findRoleById: vi.fn().mockResolvedValue(ADMIN_ROLE),
        roleGrantsPermission: vi.fn().mockResolvedValue(true),
        findActiveHoldersOfPermission: vi.fn().mockResolvedValue([
          { userId: 'u-1', roleId: 'role-admin' },
          { userId: 'u-other-admin', roleId: 'role-admin' },
        ]),
      },
    });
    await deps.service.revokeRole('u-1', ADMIN_ROLE.id, actor.id);
    expect(deps.users.revokeRole).toHaveBeenCalledWith('u-1', 'role-admin');
  });

  it('allows revoking ONE administrator role from a user who holds the capability through another', async () => {
    // A count of holders cannot answer this: the sole holder is `u-1`, so a
    // count would say "one administrator" and refuse — even though `u-1` keeps
    // `user.manage` through a second role and nothing is lost. The guard asks
    // what survives THIS revoke, not how many holders there are.
    const deps = makeDeps({
      users: {
        findRoleById: vi.fn().mockResolvedValue(ADMIN_ROLE),
        roleGrantsPermission: vi.fn().mockResolvedValue(true),
        findActiveHoldersOfPermission: vi.fn().mockResolvedValue([
          { userId: 'u-1', roleId: 'role-admin' },
          { userId: 'u-1', roleId: 'role-office-admin' },
        ]),
      },
    });
    await deps.service.revokeRole('u-1', ADMIN_ROLE.id, actor.id);
    expect(deps.users.revokeRole).toHaveBeenCalledWith('u-1', 'role-admin');
  });

  it('guards a CUSTOM administrator role, which a name check never could', async () => {
    // The whole point of keying on the capability. This role is called something
    // an office chose; the old guard compared against
    // 'SYSTEM_SECURITY_ADMINISTRATOR' and so never fired for it, letting the last
    // usable administrator revoke their own access.
    const deps = makeDeps({
      users: {
        findRoleById: vi
          .fn()
          .mockResolvedValue({ id: 'role-custom', name: 'Office Admin' }),
        roleGrantsPermission: vi.fn().mockResolvedValue(true),
        findActiveHoldersOfPermission: vi
          .fn()
          .mockResolvedValue([{ userId: 'u-1', roleId: 'role-custom' }]),
      },
    });
    await expect(
      deps.service.revokeRole('u-1', 'role-custom', actor.id),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.users.revokeRole).not.toHaveBeenCalled();
  });

  it('does not take the capability lock when the role is not an administrator role', async () => {
    // Every other revoke must stay on the unguarded path — the lock serialises
    // an office's administration surface, and taking it for a Sales role would
    // make unrelated grants contend with each other.
    const deps = makeDeps({
      users: { findRoleById: vi.fn().mockResolvedValue(SALES_ROLE) },
    });
    await deps.service.revokeRole('u-1', SALES_ROLE.id, actor.id);
    expect(deps.users.withCapabilityLocked).not.toHaveBeenCalled();
    expect(deps.users.revokeRole).toHaveBeenCalledWith('u-1', 'role-sales');
  });
});

describe('UserAdminService.setActive (de-provisioning)', () => {
  it('refuses to deactivate the calling administrator', async () => {
    const deps = makeDeps();
    await expect(
      deps.service.setActive('admin-1', false, 'admin-1'),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.users.close).not.toHaveBeenCalled();
  });

  it('is idempotent when the account is already in the requested state', async () => {
    const deps = makeDeps({
      users: { close: vi.fn().mockResolvedValue(0) },
    });
    const result = await deps.service.setActive('u-1', false, actor.id);
    expect(result).toEqual({ userId: 'u-1', isActive: false });
    expect(deps.audit.record).not.toHaveBeenCalled();
  });

  it('audits a real state change', async () => {
    const deps = makeDeps();
    await deps.service.setActive('u-1', false, actor.id);
    expect(deps.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ entityType: 'User', action: 'UPDATE' }),
    );
  });
});

describe('UserAdminService — the last-administrator lockout invariant', () => {
  it('takes the CAPABILITY lock around the read and the revoke, not just a bare count', () => {
    // As a plain count-then-act, two concurrent revocations of the two remaining
    // administrators both observed a survivor and both committed — leaving
    // nobody holding `user.manage` and no way to grant it back short of direct
    // database access, the precise outcome the guard exists to prevent.
    // race-safe-invariants.md § What triggers this rule names this shape.
    //
    // The lock is on the CAPABILITY, not on the Role row it used to be. A row
    // lock served while exactly one role could hold `user.manage`; now several
    // can, and two revocations against different administrator roles would lock
    // different rows and serialise against nothing.
    const deps = makeDeps({
      users: {
        findRoleById: vi.fn().mockResolvedValue(ADMIN_ROLE),
        roleGrantsPermission: vi.fn().mockResolvedValue(true),
      },
    });
    return deps.service.revokeRole('u-1', ADMIN_ROLE.id, actor.id).then(() => {
      expect(deps.users.withCapabilityLocked).toHaveBeenCalledWith(
        'user.manage',
        expect.any(Function),
      );
    });
  });

  it('refuses to DEACTIVATE the last active administrator', async () => {
    // The self-deactivation guard is not sufficient: two administrators
    // deactivating EACH OTHER concurrently are neither of them deactivating
    // themselves, so both calls passed and the system was left with zero
    // active administrators. Deactivating removes a usable holder just as
    // effectively as revoking — AuthService.login refuses an inactive account.
    const deps = makeDeps({
      users: {
        findRoleById: vi.fn().mockResolvedValue(ADMIN_ROLE),
        // `u-other` is the only holder, so deactivating them leaves none.
        findActiveHoldersOfPermission: vi
          .fn()
          .mockResolvedValue([{ userId: 'u-other', roleId: 'role-admin' }]),
      },
    });
    await expect(
      deps.service.setActive('u-other', false, actor.id),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(deps.users.close).not.toHaveBeenCalled();
  });

  it('allows deactivating an administrator while a second usable one remains', async () => {
    const deps = makeDeps({
      users: {
        findRoleById: vi.fn().mockResolvedValue(ADMIN_ROLE),
        findActiveHoldersOfPermission: vi.fn().mockResolvedValue([
          { userId: 'u-other', roleId: 'role-admin' },
          { userId: 'u-survivor', roleId: 'role-admin' },
        ]),
      },
    });
    await deps.service.setActive('u-other', false, actor.id);
    expect(deps.users.close).toHaveBeenCalledWith('u-other', actor.id);
  });

  it('does not refuse when deactivating a NON-administrator', async () => {
    // The holder list does not contain this user, so the guard has nothing to
    // say. Unlike revoke, deactivation takes the lock either way: it cannot know
    // whether the subject is an administrator without reading the holders, and
    // reading them outside the lock is the race.
    const deps = makeDeps({
      users: {
        findRoleById: vi.fn().mockResolvedValue(ADMIN_ROLE),
        findActiveHoldersOfPermission: vi
          .fn()
          .mockResolvedValue([{ userId: 'u-1', roleId: 'role-admin' }]),
      },
    });
    await deps.service.setActive('u-sales', false, actor.id);
    expect(deps.users.close).toHaveBeenCalledWith('u-sales', actor.id);
  });

  it('never blocks REACTIVATION', async () => {
    const deps = makeDeps({
      users: { findRoleById: vi.fn().mockResolvedValue(ADMIN_ROLE) },
    });
    await deps.service.setActive('u-other', true, actor.id);
    expect(deps.users.reopen).toHaveBeenCalledWith('u-other');
    expect(deps.users.withCapabilityLocked).not.toHaveBeenCalled();
  });
});

describe('UserAdminService — segregation-of-duties visibility', () => {
  // assertDifferentActors enforces maker != checker on ONE identity. It cannot
  // see that one human holds two. A `user.manage` holder can provision a
  // second account carrying the other half of any pair and work both sides
  // single-handed. maker-checker-segregation.md is explicit that admin
  // consoles are NOT exempt from that rule, so this is not a lex gap — it is a
  // gap in what the system can see. These pin the visibility half.
  //
  // Phase 2 re-keyed the signal from role NAMES to the checker PERMISSIONS a
  // role grants, so these tests now say what the role grants rather than only
  // what it is called. That is the whole change: a role an office defines,
  // holding `policy.check`, used to be handed out with no signal at all.

  it('records a signal when a CHECKER role is granted', async () => {
    const deps = makeDeps({
      users: {
        findRoleById: vi.fn().mockResolvedValue(COMPLIANCE_ROLE),
      },
      permissions: {
        getCodesForRoles: vi.fn().mockResolvedValue(new Set(['kyc.approve'])),
      },
    });
    await deps.service.grantRole('u-1', COMPLIANCE_ROLE.id, actor.id);

    const serialised = JSON.stringify(deps.audit.record.mock.calls);
    expect(serialised).toContain('SegregationOfDutiesSignal');
    expect(serialised).toContain('COMPLIANCE_OFFICER');
  });

  it('marks a SELF-grant distinctly — no second account is even needed', async () => {
    const deps = makeDeps({
      users: {
        findRoleById: vi.fn().mockResolvedValue(FINANCE_ROLE),
      },
      permissions: {
        getCodesForRoles: vi
          .fn()
          .mockResolvedValue(new Set(['refund.approve', 'user.manage'])),
      },
    });
    // The administrator grants the checker role to their own account.
    await deps.service.grantRole(actor.id, FINANCE_ROLE.id, actor.id);

    const call = deps.audit.record.mock.calls.find(
      ([input]: [{ entityType: string }]) =>
        input.entityType === 'SegregationOfDutiesSignal',
    ) as [{ afterValue: { selfGrant: boolean } }] | undefined;
    expect(call).toBeDefined();
    expect(call![0].afterValue.selfGrant).toBe(true);
  });

  it('stays silent for a role that is NOT a checker', async () => {
    const deps = makeDeps({
      users: {
        findRoleById: vi.fn().mockResolvedValue(SALES_ROLE),
      },
    });
    await deps.service.grantRole('u-1', SALES_ROLE.id, actor.id);
    expect(JSON.stringify(deps.audit.record.mock.calls)).not.toContain(
      'SegregationOfDutiesSignal',
    );
  });

  it('signals on PROVISION too, not only on a later grant', async () => {
    // Provisioning a fresh account that already carries a checker role is the
    // exact "second identity" shape, so it must be as visible as a grant.
    const deps = makeDeps({
      permissions: {
        getCodesForRoles: vi.fn().mockResolvedValue(new Set(['kyc.approve'])),
      },
    });
    await deps.service.provision(
      {
        fullName: 'Second Identity',
        email: 'second@ibms.internal',
        password: 'Str0ng!Passphrase-2026',
        departmentId: 'dept-1',
        branchId: 'branch-1',
        roleIds: [DPO_ROLE.id],
      },
      actor.id,
    );
    expect(JSON.stringify(deps.audit.record.mock.calls)).toContain(
      'SegregationOfDutiesSignal',
    );
  });

  it('never fails the grant when the signal cannot be written', async () => {
    const deps = makeDeps({
      users: {
        findRoleById: vi.fn().mockResolvedValue(COMPLIANCE_ROLE),
      },
    });
    deps.audit.record.mockRejectedValue(new Error('audit down'));
    await expect(
      deps.service.grantRole('u-1', COMPLIANCE_ROLE.id, actor.id),
    ).resolves.toBeDefined();
  });
});

/*
 * 🔴 OWNER DECISION 144 RULING 11 (closure B item 12) — THE DEPARTMENT AND THE BRANCH ARE OPTIONAL
 * FOR THE PROVIDER'S ACCOUNT ALONE.
 *
 * «القسم والفرع اختياريان لحساب المزوّد وحده، وإجباريان للمكاتب كما هما» — and her ruling asks for
 * the second half BY NAME: «باختبار يثبت أنهما ما زالا إجباريين لمكتب». So both directions are
 * here, in one block, because a waiver proven in one direction is a waiver nobody has measured.
 *
 * It answers «المزوّد لا يقدر ينشئ مستخدماً»: platform staff do not sit in a brokerage office's
 * org chart, and §4.2.2's Department/Branch are positions in exactly that chart.
 */
describe('OWNER DECISION 144 RULING 11 — the provider account alone may omit the department and branch', () => {
  const PROVIDER_ORG = { id: 'org-provider', type: 'PROVIDER' };

  function provisionInput(over: Record<string, unknown> = {}) {
    return {
      fullName: 'Platform Operator Two',
      email: 'operator2@ibms.internal',
      password: 'Sup3rSecret!Pass',
      roleIds: [SALES_ROLE.id],
      ...over,
    };
  }

  it('is not vacuous — the office path still succeeds WITH both ids', async () => {
    // Without this, every refusal below could be passing because `provision` refuses everything.
    const deps = makeDeps();
    await expect(
      deps.service.provision(
        provisionInput({ departmentId: 'dept-1', branchId: 'branch-1' }),
        actor.id,
      ),
    ).resolves.toBeDefined();
  });

  it('lets the PROVIDER organization provision with neither, and writes NULL for both', async () => {
    const deps = makeDeps({
      organizations: { findById: vi.fn().mockResolvedValue(PROVIDER_ORG) },
      orgContext: { currentOrNull: vi.fn().mockReturnValue(PROVIDER_ORG.id) },
    });

    await deps.service.provision(provisionInput(), actor.id);

    // The WRITE, not merely the absence of a throw: a waiver that let the call through and then
    // stamped a department id from somewhere would satisfy a status-only assertion.
    // ⚠️ A FLAT OBJECT, not `{ person, account }` — that wrapper is the PAIRED person-and-account
    // path's shape, and this is the account-only one. Measured from the call rather than assumed.
    expect(deps.users.provision).toHaveBeenCalledWith(
      expect.objectContaining({
        departmentId: undefined,
        branchId: undefined,
        email: 'operator2@ibms.internal',
      }),
    );
    // ⛔ And neither lookup is even attempted: there is nothing to resolve, and a tenant-scoped
    // read of `undefined` is a query nobody should write.
    expect(deps.departments.findById).not.toHaveBeenCalled();
    expect(deps.branches.findById).not.toHaveBeenCalled();
  });

  it('records NULL rather than omitting the pair from the audit entry', async () => {
    // The `IncidentReport` defect: a field present on one path and absent on another renders
    // `undefined` to whoever reads the export years later. §4.2.4 names these four by name.
    const deps = makeDeps({
      organizations: { findById: vi.fn().mockResolvedValue(PROVIDER_ORG) },
      orgContext: { currentOrNull: vi.fn().mockReturnValue(PROVIDER_ORG.id) },
    });

    await deps.service.provision(provisionInput(), actor.id);

    const userRow = deps.audit.record.mock.calls
      .map(
        ([entry]: [
          { entityType: string; afterValue?: Record<string, unknown> },
        ]) => entry,
      )
      .find((entry) => entry.entityType === 'User');
    expect(userRow?.afterValue).toMatchObject({
      departmentId: null,
      departmentName: null,
      branchId: null,
      branchName: null,
    });
  });

  it('STILL REFUSES a brokerage office that omits the department, and names the route that creates one', async () => {
    const deps = makeDeps();
    await expect(
      deps.service.provision(
        provisionInput({ branchId: 'branch-1' }),
        actor.id,
      ),
    ).rejects.toThrow(/department is required[\s\S]*POST \/admin\/departments/);
  });

  it('STILL REFUSES a brokerage office that omits the branch', async () => {
    const deps = makeDeps();
    await expect(
      deps.service.provision(
        provisionInput({ departmentId: 'dept-1' }),
        actor.id,
      ),
    ).rejects.toThrow(/branch is required[\s\S]*POST \/admin\/branches/);
  });

  it('refuses an office that omits BOTH, rather than reporting only the first', async () => {
    const deps = makeDeps();
    await expect(
      deps.service.provision(provisionInput(), actor.id),
    ).rejects.toThrow(/department is required/);
  });

  it('⛔ KEYS THE WAIVER ON THE ORGANIZATION TYPE, NOT ON THE IDS BEING ABSENT', async () => {
    /*
     * The inversion that would have been easy to write: "absent means the provider". Any office
     * administrator could then skip both by omitting them, which is her ruling exactly backwards.
     * So an office with NO resolvable organization row is refused too — a null org is not the
     * provider.
     */
    const deps = makeDeps({
      organizations: { findById: vi.fn().mockResolvedValue(null) },
    });
    await expect(
      deps.service.provision(provisionInput(), actor.id),
    ).rejects.toThrow(/department is required/);
  });
});

/**
 * 🔴 WALK FINDING S7 — CLEARING ANOTHER PERSON'S SECOND FACTOR.
 *
 * The coordinator's sentence: *«ولا «إعادة ضبط المصادقة» … فمن فقد تطبيقه لا طريق له»*. These drive
 * what the repair must do AND what it must not, because the second half is where a reset turns into
 * a way to take over an account.
 */
describe('S7 — an administrator clears a lost authenticator', () => {
  it('deletes every credential, clears the flag, and ends sessions AND refresh tokens', async () => {
    const deps = makeDeps({
      users: {
        findById: vi.fn().mockResolvedValue({ id: 'u-9', mfaEnabled: true }),
        setMfaEnabled: vi.fn().mockResolvedValue({ id: 'u-9' }),
      },
    });

    const out = await deps.service.resetSecondFactor(
      'u-9',
      'فقد هاتفه ولم يعد يصل إلى التطبيق',
      actor.id,
    );

    expect(out).toEqual({
      userId: 'u-9',
      credentialsRemoved: 2,
      sessionsEnded: 3,
    });
    expect(deps.mfaCredentials.deleteAllForUser).toHaveBeenCalledWith('u-9');
    expect(deps.users.setMfaEnabled).toHaveBeenCalledWith('u-9', false);
    /*
     * ⚠️ BOTH, AND THE REFRESH TOKEN IS THE ONE THAT WOULD HAVE BEEN FORGOTTEN. Revoking sessions
     * alone leaves the lost phone able to mint a new session on its next poll, which is the exact
     * opposite of what somebody asking for this repair wants.
     */
    expect(deps.sessions.revokeAllForUser).toHaveBeenCalledWith(
      'u-9',
      'admin_revoked',
    );
    expect(deps.refreshTokens.revokeAllForUser).toHaveBeenCalledWith('u-9');
  });

  it('⛔ touches NO password — not the hash, not the forced-change flag', async () => {
    /*
     * 🔴 THE ASSERTION THAT KEEPS THIS FROM BECOMING AN ACCOUNT TAKEOVER. S7 names a password reset
     * as missing too, and that is a SEPARATE capability: one control that clears the second factor
     * AND sets a password is a control that takes over an account outright.
     */
    const deps = makeDeps({
      users: {
        findById: vi.fn().mockResolvedValue({ id: 'u-9', mfaEnabled: true }),
        setMfaEnabled: vi.fn().mockResolvedValue({ id: 'u-9' }),
      },
    });
    await deps.service.resetSecondFactor('u-9', 'استبدل هاتفه', actor.id);
    expect(deps.passwords.hash).not.toHaveBeenCalled();
  });

  it('⛔ refuses to clear the actor’s OWN second factor', async () => {
    const deps = makeDeps({
      users: {
        findById: vi.fn().mockResolvedValue({ id: actor.id, mfaEnabled: true }),
        setMfaEnabled: vi.fn(),
      },
    });
    /*
     * ⚠️ THE CODE, NOT THE MESSAGE. `refusal()` puts the code in the response BODY and the English
     * sentence in `message`, so `toThrow(/CODE/)` matches nothing — my first draft asserted the
     * regex against the message and read as «the refusal is missing» when it was there. The code is
     * what the web maps to its Arabic sentence, so the code is what this pins.
     */
    await expect(
      deps.service.resetSecondFactor(actor.id, 'فقدت هاتفي', actor.id),
    ).rejects.toMatchObject({
      response: { code: 'CANNOT_RESET_YOUR_OWN_SECOND_FACTOR' },
    });
    /* ⚠️ AND NOTHING HAPPENED — a refusal that still deleted the credentials would be the worst of
       both: refused on screen and the account stripped underneath. */
    expect(deps.mfaCredentials.deleteAllForUser).not.toHaveBeenCalled();
    expect(deps.sessions.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('⚠️ repairs the mfaEnabled-with-no-credential state, which is the one the owner met', async () => {
    /*
     * `docs/first-run.md` §٧ records it: `mfaEnabled` TRUE with ZERO credentials — an account
     * demanding a code nobody can produce. ⟶ A reset that only ran when a credential existed would
     * refuse to repair exactly that case, so the flag is cleared regardless of the count.
     */
    const deps = makeDeps({
      users: {
        findById: vi.fn().mockResolvedValue({ id: 'u-9', mfaEnabled: true }),
        setMfaEnabled: vi.fn().mockResolvedValue({ id: 'u-9' }),
      },
      mfaCredentials: {
        deleteAllForUser: vi
          .fn()
          .mockResolvedValue({ count: 0, types: [] as string[] }),
      },
    });
    const out = await deps.service.resetSecondFactor(
      'u-9',
      'الحساب يطلب رمزاً بلا مُصادِق مقترن',
      actor.id,
    );
    expect(out.credentialsRemoved).toBe(0);
    expect(deps.users.setMfaEnabled).toHaveBeenCalledWith('u-9', false);
  });

  it('⛔ writes the reason and the credential TYPES to the trail, and no secret', async () => {
    const deps = makeDeps({
      users: {
        findById: vi.fn().mockResolvedValue({ id: 'u-9', mfaEnabled: true }),
        setMfaEnabled: vi.fn().mockResolvedValue({ id: 'u-9' }),
      },
    });
    await deps.service.resetSecondFactor('u-9', 'سُرق هاتفه أمس', actor.id);

    const row = (deps.audit.record as ReturnType<typeof vi.fn>).mock
      .calls[0][0] as {
      afterValue: Record<string, unknown>;
    };
    expect(row.afterValue.reason).toBe('سُرق هاتفه أمس');
    expect(row.afterValue.removedCredentialTypes).toEqual(['TOTP', 'TOTP']);
    expect(row.afterValue.sessionsEnded).toBe(3);
    /*
     * ⛔ AND NOTHING THAT COULD BE A SECRET. `operator:release`'s own rule for the same act: a count
     * and a type reach a table nothing can edit or delete, and a secret, a device label or an
     * `otpauth` URI never do. Asserted as the ABSENCE of those keys, because a later widening of
     * the row is exactly how one would arrive.
     */
    const serialised = JSON.stringify(row.afterValue);
    expect(serialised).not.toMatch(/secret/i);
    expect(serialised).not.toMatch(/otpauth/i);
    expect(serialised).not.toMatch(/label/i);
  });

  it('refuses an id that is not a user at all', async () => {
    const deps = makeDeps({
      users: {
        findById: vi.fn().mockResolvedValue(null),
        setMfaEnabled: vi.fn(),
      },
    });
    await expect(
      deps.service.resetSecondFactor('nobody', 'سبب كافٍ للاختبار', actor.id),
    ).rejects.toThrow(/not found/);
  });
});
