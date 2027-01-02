import { Injectable } from '@nestjs/common';
import {
  RoleName,
  type InsuranceLineCategory,
  type Permission,
} from '@ibms/db';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PermissionRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The whole permission catalogue.
   *
   * `Permission` is deliberately GLOBAL — it describes what the software can
   * do, which is identical for every office — so this is intentionally not
   * tenant-scoped and every office's role screen reads all of it. Only the
   * GRANTS (`RolePermission`) are per-office.
   */
  findAll(): Promise<Permission[]> {
    return this.prisma.client.permission.findMany({
      orderBy: { code: 'asc' },
    });
  }

  /**
   * OWNER DECISION 131 — the three facts the «جديدة» mark needs, for THIS office.
   *
   * Returns, for every catalogue code: its arrival date (global), whether any role in the
   * caller's office holds it, and whether this office has dismissed it.
   *
   * ## WHY THE GRANT CHECK IS A `RolePermission` READ AND NOT A JOIN ON `Role`
   *
   * `RolePermission` carries `organizationId` itself — denormalised from `Role`, deliberately,
   * and the schema comment on that column says why — so `tenantScopeExtension` scopes this read
   * to the caller's own office without any join at all. A join through `Role` would work and
   * would be one more place for the office filter to be forgotten.
   *
   * ⚠️ A RETIRED role still counts as holding the code. That is deliberate and it is the
   * NON-NOISY direction: the grant row exists, the office has plainly dealt with the code, and
   * re-marking it «جديدة» because the role it was given to was later retired would tell an
   * administrator a decision they made has been forgotten. `Role.status` governs whether the
   * grant lets anybody ACT — `findCodesForRoles` is where that question belongs, and it already
   * excludes RETIRED.
   */
  async findMarkStateForOffice(officeId: string): Promise<
    {
      id: string;
      code: string;
      introducedAt: Date | null;
      grantedHere: boolean;
      dismissedHere: boolean;
    }[]
  > {
    const [permissions, grants, dismissals] = await Promise.all([
      this.prisma.client.permission.findMany({
        select: { id: true, code: true, introducedAt: true },
        orderBy: { code: 'asc' },
      }),
      // Tenant-scoped by the extension. `distinct` because a code granted to three roles in one
      // office is still one fact here.
      this.prisma.client.rolePermission.findMany({
        where: { organizationId: officeId },
        select: { permissionId: true },
        distinct: ['permissionId'],
      }),
      this.prisma.client.officePermissionDismissal.findMany({
        where: { organizationId: officeId },
        select: { permissionId: true },
      }),
    ]);

    const granted = new Set(grants.map((g) => g.permissionId));
    const dismissed = new Set(dismissals.map((d) => d.permissionId));
    return permissions.map((p) => ({
      id: p.id,
      code: p.code,
      introducedAt: p.introducedAt,
      grantedHere: granted.has(p.id),
      dismissedHere: dismissed.has(p.id),
    }));
  }

  /** Record that this office looked at a code and chose not to grant it — decision 131's second
   *  way of deciding. Idempotent on `(organizationId, permissionId)`: a second click is the same
   *  ruling, not a new one. */
  async dismissForOffice(input: {
    organizationId: string;
    permissionId: string;
    dismissedByUserId: string;
    dismissedByNameShown: string;
  }): Promise<void> {
    await this.prisma.client.officePermissionDismissal.upsert({
      where: {
        organizationId_permissionId: {
          organizationId: input.organizationId,
          permissionId: input.permissionId,
        },
      },
      update: {},
      create: input,
    });
  }

  /** The catalogue rows for a set of codes. Returns FEWER than asked for when a
   *  code is unknown, which is how `RoleAdminService` detects one without ever
   *  guessing at what the caller meant. */
  findByCodes(codes: string[]): Promise<Permission[]> {
    if (codes.length === 0) return Promise.resolve([]);
    return this.prisma.client.permission.findMany({
      where: { code: { in: codes } },
    });
  }

  /**
   * Every distinct permission code granted to any of the given roles.
   *
   * ---------------------------------------------------------------------------
   * TAKES ROLE IDS, NEVER ROLE NAMES — THIS IS A TENANT-ISOLATION BOUNDARY
   * ---------------------------------------------------------------------------
   * This used to filter `where: { role: { name: { in: roles } } }`, which was
   * safe only for as long as `Role.name` was globally unique. Office-scoped
   * custom roles removed that: the constraint is now `(organizationId, name)`,
   * so two offices can each define a role called "Manager" with completely
   * different grants.
   *
   * A name filter would have matched BOTH rows and returned the UNION of their
   * permissions — one office silently acquiring another's access, cached for up
   * to a minute by `PermissionsService`. Role ids are uuids and unique across
   * every office, so the same query can no longer cross a tenant boundary even
   * if a caller passes an id it should not have.
   *
   * Callers must source the ids from the actor's own `UserRoleAssignment` rows
   * (which are themselves tenant-scoped), never from client input.
   *
   * ---------------------------------------------------------------------------
   * A RETIRED ROLE GRANTS NOTHING, AND THIS IS WHERE THAT IS TRUE
   * ---------------------------------------------------------------------------
   * `Role.status` is not a screen affordance. This method is the authorization
   * path — every `@RequirePermissions` gate and every cross-owner visibility rule
   * resolves through it — so an INACTIVE role that still matched here would keep
   * granting everything it ever granted, and retiring a role would be a button
   * that appears to work and does nothing.
   *
   * The status filter is a NESTED relation clause, which `tenantScopeExtension`
   * does not rewrite. That is safe here rather than lucky: the top-level
   * `RolePermission` read is already org-scoped by the extension, and Phase 1's
   * composite FK `(roleId, organizationId)` -> `Role(id, organizationId)` makes it
   * impossible for a grant to point at another office's role, so the join cannot
   * reach outside the caller's own office to find an ACTIVE row.
   */
  /**
   * MODULE 0 ITEM (h) — the SCOPE of each of these roles.
   *
   * A second query rather than a widening of `findCodesForRoles`: that one returns a flat
   * `string[]` of codes and is cached as such, and a scope is a different shape (one row per role,
   * each with a list). Widening it would have made every cache entry carry both and every caller
   * destructure something it does not use.
   *
   * `status: ACTIVE` and `deletedAt: null` are repeated here deliberately rather than inherited:
   * this is an AUTHORIZATION read, and a retired role whose scope still resolved would describe a
   * scope nothing grants. The sibling query makes the same filter for the same reason.
   */
  async findScopesForRoles(roleIds: string[]): Promise<
    {
      roleId: string;
      category: InsuranceLineCategory | null;
      lineIds: string[];
    }[]
  > {
    if (roleIds.length === 0) return [];
    const roles = await this.prisma.client.role.findMany({
      where: { id: { in: roleIds }, status: 'ACTIVE', deletedAt: null },
      select: {
        id: true,
        insuranceLineCategory: true,
        scopeBranches: {
          select: { insuranceLineId: true, officeInsuranceLineId: true },
        },
      },
    });
    return roles.map((role) => ({
      roleId: role.id,
      category: role.insuranceLineCategory,
      // Either catalogue's id, flattened: the decision compares an id, and which catalogue a
      // branch came from is not part of the question. The `_exactly_one_line` CHECK is what makes
      // exactly one of the two non-null, so this filter cannot silently drop a branch.
      lineIds: role.scopeBranches
        .map((b) => b.insuranceLineId ?? b.officeInsuranceLineId)
        .filter((id): id is string => id !== null),
    }));
  }

  /**
   * MODULE 0 ITEM (j)'s GAP CLOSURE — which of these codes are PLATFORM-scoped.
   *
   * Asked of the DATABASE rather than of the seed file: the catalogue in `permissions.ts` is the
   * seed's INPUT, and a code's scope as stored is what the running system acts on. Reading the file
   * would answer a different question and would be wrong the moment the two disagreed — the same
   * reason `db:fixture:permissions` reads the seeded database rather than `permissions.ts`.
   *
   * Returns the codes, not a boolean, so the refusal can NAME them.
   */
  async findPlatformScopedCodes(codes: string[]): Promise<string[]> {
    if (codes.length === 0) return [];
    const rows = await this.prisma.client.permission.findMany({
      where: { code: { in: codes }, scope: 'PLATFORM' },
      select: { code: true },
      orderBy: { code: 'asc' },
    });
    return rows.map((r) => r.code);
  }

  /**
   * MODULE 19 («قرارات ٩ تشرين الأول» رقم ٣٣) — each requested code with its scope AS STORED, so the caller
   * can refuse a broker's code for a company and a company's code for a broker, by name.
   */
  async findScopesOf(
    codes: string[],
  ): Promise<{ code: string; scope: Permission['scope'] }[]> {
    if (codes.length === 0) return [];
    return this.prisma.client.permission.findMany({
      where: { code: { in: codes } },
      select: { code: true, scope: true },
      orderBy: { code: 'asc' },
    });
  }

  /** The temporary permissions of one person that have not ended, each with its end. */
  async findTemporaryCodes(
    userId: string,
    at: Date = new Date(),
  ): Promise<{ code: string; endsAt: Date }[]> {
    const rows = await this.prisma.client.temporaryPermission.findMany({
      where: { userId, endedAt: null, endsAt: { gt: at } },
      select: { endsAt: true, permission: { select: { code: true } } },
      orderBy: { endsAt: 'asc' },
    });
    return rows.map((r) => ({ code: r.permission.code, endsAt: r.endsAt }));
  }

  async findCodesForRoles(roleIds: string[]): Promise<string[]> {
    if (roleIds.length === 0) return [];
    const links = await this.prisma.client.rolePermission.findMany({
      where: { roleId: { in: roleIds }, role: { status: 'ACTIVE' } },
      select: { permission: { select: { code: true } } },
    });
    return [...new Set(links.map((l) => l.permission.code))];
  }
  /**
   * WHICH of these roles actually grant this code — the "hat" a combined-duty act records.
   *
   * `findCodesForRoles` above flattens: it answers "may this actor do X" and deliberately erases WHICH role
   * said yes, because authorization does not care. A declared combined-duty act does care, and cannot
   * reconstruct it from the flattened set — that is the whole reason this method exists rather than being
   * derived from the cached answer.
   *
   * Returns ids AND names. A role renamed or retired years later is unrecoverable from an id alone, which is
   * the same reason the audit row stores `actorRoleNames` beside `actorRoleIds`.
   *
   * `status: 'ACTIVE'` matches the authorization read exactly: a retired role grants nothing, so it cannot be
   * the hat either. Diverging on that would let an act record a role that could not have permitted it.
   *
   * MODULE 8: `name` is a WORD. One of the eleven original roles keeps its machine name, which every
   * screen words; a role the office made itself has a machine name the screen GENERATED, which nobody
   * chose and no screen can word, so what is kept is the name the office gave it.
   */
  async findRolesGrantingCode(
    roleIds: string[],
    code: string,
  ): Promise<{ id: string; name: string }[]> {
    if (roleIds.length === 0) return [];
    const links = await this.prisma.client.rolePermission.findMany({
      where: {
        roleId: { in: roleIds },
        role: { status: 'ACTIVE' },
        permission: { code },
      },
      select: { role: { select: { id: true, name: true, nameAr: true } } },
    });
    const byId = new Map(
      links.map(({ role }) => [
        role.id,
        role.name in RoleName ? role.name : role.nameAr || role.name,
      ]),
    );
    return [...byId].map(([id, name]) => ({ id, name }));
  }
}
