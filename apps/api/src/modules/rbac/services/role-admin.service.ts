import {
  isCodeOfAnInsuranceCompany,
  isCodeOfTheProvider,
} from '../company-permission-set';
import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma, type Role, type RoleStatus } from '@ibms/db';
import { UserRepository } from '../../../repositories/user.repository';
import { MAKER_CHECKER_REGISTRY } from '../../../common/maker-checker-pairs.config';
import { RoleRepository } from '../../../repositories/role.repository';
import { PermissionRepository } from '../../../repositories/permission.repository';
import { OrgContextService } from '../../../common/org-context/org-context.service';
import { AuditService } from '../../audit/audit.service';
import type { RecordAuditEntryInput } from '../../audit/audit.service';
import { opensNothing } from '../codes-that-open-nothing.config';
import { refuseToOutlastIt } from '../lasting-access';
import { PermissionsService } from './permissions.service';
import type {
  CreateRoleDto,
  RoleSecurityAttributesDto,
  UpdateRoleDto,
} from '../dto/role-crud.dto';
import type { SetRoleScopeDto } from '../dto/role-scope.dto';
import { InsuranceLineRepository } from '../../../repositories/insurance-line.repository';
import type { InsuranceLineCategory } from '@ibms/db';
import { OrganizationRepository } from '../../../repositories/organization.repository';
import { refusal } from '../../../common/domain-refusal-codes';

/** What the Role screen renders for one row. */
export interface RoleAdminView {
  id: string;
  name: string;
  nameAr: string;
  nameEn: string;
  description: string | null;
  status: RoleStatus;
  isSystem: boolean;
  requiresMfaAlways: boolean;
  requiresHardwareToken: boolean;
  /** How many people lose access if this role is retired. Revoked grants are
   *  history, not access, and are excluded. */
  holderCount: number;
  permissionCount: number;
  /**
   * MODULE 0 ITEM (h) — the insurance-line scope, on the LIST view as well as the detail one.
   *
   * On the list because a scope an administrator cannot see while comparing roles is a scope
   * they will not notice is missing — § 5 of `docs/decision-role-scope.md` names an unscoped
   * role that somebody MEANT to scope as the cost of NULL-means-everything, and this is the
   * half that makes it visible.
   */
  insuranceLineCategory: InsuranceLineCategory | null;
  scopeBranchCount: number;
}

/** One role with everything the matrix screen renders — the grants AND the scope's branch ids. */
export interface RoleDetailView extends RoleAdminView {
  permissionCodes: string[];
  scopeLineIds: string[];
  scopeOfficeLineIds: string[];
}

/**
 * The capability that makes an administrator an administrator: it is what grants
 * roles back, so losing every holder of it is unrecoverable short of direct
 * database access.
 *
 * Kept identical to `UserAdminService`'s constant on purpose — the two services
 * guard the same invariant by different routes and must agree on what
 * "administrator" means. `AccessRecertificationService.getAdminAccessItems`
 * resolves the same capability for the same reason.
 */
const USER_ADMIN_PERMISSION = 'user.manage';

/**
 * Role lifecycle — the office's own roles, administered by the office.
 *
 * ## The third route to the administrator lockout
 *
 * `UserAdminService` already refuses to remove the last holder of `user.manage`
 * two ways: revoking the last grant, and deactivating the last holder.
 * `Role.status` adds a THIRD, and it is the least obvious of the three, because
 * nothing about "retire a role we no longer use" looks like removing anybody's
 * access.
 *
 * All three ask one question — "what still holds `user.manage` after this
 * write?" — and differ only in what they subtract:
 *
 *   revokeRole   one ASSIGNMENT  (this user, this role)
 *   setActive    one USER        (every role they hold)
 *   setStatus    one ROLE        (every user who holds it)
 *
 * All three take the same transaction-scoped advisory lock on
 * (organizationId, `user.manage`), so two of them racing each other — retiring
 * one administrator role while another request revokes the last grant on a
 * different one — serialise rather than both observing a survivor.
 */
/**
 * One row of the readiness list: an operation that needs two people, and whether this office has them.
 *
 * `constraint` is carried so the row can be tied back to what actually refuses — the CHECK constraint —
 * rather than only to a label somebody might rename.
 */
export interface DutySegregationReadiness {
  entityType: string;
  pairLabel: string;
  constraint: string | null;
  checkerPermission: string;
  /**
   * 🔴 OWNER DECISION 163 RULING 4 — WHAT TELLS TWO ROWS WITH ONE PERMISSION NAME APART.
   *
   * `NeedsAssessment` carries TWO pairs — reviewer and approver — and both name
   * `needs-assessment.approve`, so the table printed «يعتمد تقييم حاجات العميل» twice. Her
   * ruling qualifies each with the word the needs-assessment screen already uses.
   *
   * ⛔ The screen must not split `pairLabel` to find this. That label is prose
   * (`'createdByUserId / reviewedByUserId'`), decision 157 ruling 11 took it off the table for
   * being programmatic, and a screen parsing it would break the day somebody rewords it. The
   * CHECKER FIELD is the thing the two pairs actually differ by — it is one escape column per
   * constraint, which is the distinction `maker-checker-pairs.config.ts` calls load-bearing.
   */
  checkerField: string;
  /** Distinct ACTIVE users holding the checker permission. */
  holderCount: number;
  status: 'NOBODY' | 'SINGLE_HOLDER' | 'READY';
}

@Injectable()
export class RoleAdminService {
  private readonly logger = new Logger(RoleAdminService.name);

  constructor(
    private readonly users: UserRepository,
    private readonly roles: RoleRepository,
    private readonly catalogue: PermissionRepository,
    private readonly orgContext: OrgContextService,
    private readonly audit: AuditService,
    private readonly permissions: PermissionsService,
    // Module 0 item (h): the branch-within-the-type rule reads the catalogue's own
    // `category`. A shared REPOSITORY across the module boundary, never a service.
    private readonly lines: InsuranceLineRepository,
    // Module 0 item (j)'s gap closure: the PLATFORM refusal needs the granting office's TYPE. A
    // shared repository across the module boundary — the established shape — and provided in the
    // SAME commit as the dependency, because a missing provider is a runtime DI failure `tsc`
    // cannot see and item (e) shipped exactly that.
    private readonly organizations: OrganizationRepository,
  ) {}

  /** Every role the office has, retired ones included — a screen that hid them
   *  would leave an office unable to reactivate one. */
  async list(): Promise<RoleAdminView[]> {
    const roles = await this.roles.findAllForAdmin();
    return roles.map((role) => ({
      id: role.id,
      name: role.name,
      nameAr: role.nameAr,
      nameEn: role.nameEn,
      description: role.description,
      status: role.status,
      isSystem: role.isSystem,
      requiresMfaAlways: role.requiresMfaAlways,
      requiresHardwareToken: role.requiresHardwareToken,
      holderCount: role.holderCount,
      permissionCount: role.permissionCount,
      insuranceLineCategory: role.insuranceLineCategory,
      scopeBranchCount: role.scopeBranchCount,
    }));
  }

  /** One role plus the codes it grants — what the matrix loads to render a row's
   *  checkboxes. Another office's id reads as absent, not forbidden. */
  async get(roleId: string): Promise<RoleDetailView> {
    const role = await this.roles.findByIdWithPermissionCodes(roleId);
    if (!role) throw new NotFoundException(`Role ${roleId} not found.`);
    const counts = await this.roles.findAllForAdmin();
    const withCounts = counts.find((r) => r.id === role.id);
    const scope = await this.roles.findScope(roleId);
    return {
      id: role.id,
      name: role.name,
      nameAr: role.nameAr,
      nameEn: role.nameEn,
      description: role.description,
      status: role.status,
      isSystem: role.isSystem,
      requiresMfaAlways: role.requiresMfaAlways,
      requiresHardwareToken: role.requiresHardwareToken,
      holderCount: withCounts?.holderCount ?? 0,
      permissionCount: role.permissionCodes.length,
      // Module 0 item (h). From the role row itself, not from `withCounts`: the count is only
      // needed when the branches are not being listed, and this view is what the matrix screen
      // loads to render one role's scope controls.
      insuranceLineCategory: role.insuranceLineCategory,
      scopeBranchCount: withCounts?.scopeBranchCount ?? 0,
      // Module 0 item (h). The IDS, not just the count: the matrix screen has to pre-tick
      // the branches already in scope, and a count cannot do that. On the DETAIL read
      // only — the list renders every role and would be N+1 for ids nothing shows.
      scopeLineIds: scope?.insuranceLineIds ?? [],
      scopeOfficeLineIds: scope?.officeInsuranceLineIds ?? [],
      permissionCodes: role.permissionCodes,
    };
  }

  async create(dto: CreateRoleDto, actorUserId: string): Promise<Role> {
    const organizationId = this.requireOrganization();
    const permissionIds = await this.resolveCodes(dto.permissionCodes);
    await this.assertCodesFitTheOrganization(organizationId, [
      ...new Set(dto.permissionCodes),
    ]);
    let role: Role;
    try {
      role = await this.roles.createWithPermissions({
        organizationId,
        name: dto.name,
        nameAr: dto.nameAr,
        nameEn: dto.nameEn,
        description: dto.description ?? null,
        permissionIds,
      });
    } catch (err) {
      throw this.asNameCollision(err, dto.name);
    }

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'Role',
      entityId: role.id,
      afterValue: {
        name: role.name,
        nameAr: role.nameAr,
        nameEn: role.nameEn,
        // The codes, not a count: this row is the only record of what the office
        // decided a new role may do.
        permissionCodes: [...dto.permissionCodes].sort(),
      },
    });
    // A brand-new role grants nothing to anybody yet, but the cache is keyed on
    // sorted role ids and invalidating is free — doing it here keeps one rule
    // ("every Role write invalidates") rather than a list of exceptions.
    this.permissions.invalidateCache();
    return role;
  }

  async update(
    roleId: string,
    dto: UpdateRoleDto,
    actorUserId: string,
  ): Promise<Role> {
    const role = await this.users.findRoleById(roleId);
    if (!role) throw new NotFoundException(`Role ${roleId} not found.`);
    this.assertNotSystem(role, 'renamed or edited');

    let updated: Role;
    try {
      updated = await this.roles.update(roleId, {
        name: dto.name,
        nameAr: dto.nameAr,
        nameEn: dto.nameEn,
        description: dto.description,
      });
    } catch (err) {
      throw this.asNameCollision(err, dto.name ?? role.name);
    }

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Role',
      entityId: roleId,
      beforeValue: {
        name: role.name,
        nameAr: role.nameAr,
        nameEn: role.nameEn,
        description: role.description,
      },
      afterValue: {
        name: updated.name,
        nameAr: updated.nameAr,
        nameEn: updated.nameEn,
        description: updated.description,
      },
    });
    // Renaming grants nothing new, but `/auth/me` returns role NAMES for display
    // and those are resolved alongside the cached codes.
    this.permissions.invalidateCache();
    return updated;
  }

  /**
   * Replace a role's grants with exactly this set.
   *
   * The audit row names which codes MOVED, not that "permissions changed": that
   * diff is the only record of when an office widened a role, and it is the first
   * thing an auditor asks for.
   *
   * ## AN ADMINISTRATOR CAN GRANT THEMSELVES ANYTHING, AND THAT IS THE DECISION
   *
   * IMPROVEMENTS § 1.53, decided by the owner 2026-09-28: **this permission is NOT split
   * and there is NO self-grant check.** An office administrator editing this screen can
   * add any capability in the catalogue to their own role. If you have arrived here
   * intending to close that, read all three of the following — the first two alone read
   * like an excuse, and it is the third that makes the decision acceptable rather than
   * merely necessary.
   *
   * **1. Blocking a self-grant breaks the screen's actual job.** Configuring a Finance
   * role with capabilities the administrator will never hold is precisely what this screen
   * is for. A rule of "you may not grant what you do not hold" makes the common,
   * legitimate case impossible while stopping nothing an administrator could not achieve
   * by creating a second role and assigning it to themselves.
   *
   * **2. A second approver cannot exist in a one-person office**, which is the size of
   * office this product is built for. Requiring one would mean such an office could never
   * change a permission at all — the shape Part 4's declared duty-segregation mode exists
   * to avoid.
   *
   * **3. The change is already recorded, and recorded usefully.** Measured, not assumed:
   * the audit row below carries `beforeValue.permissionCodes`, `afterValue.permissionCodes`
   * and an explicit `added` / `removed` diff. So "who widened which role, when, and by
   * exactly which capabilities" is answerable from the audit trail without reconstructing
   * it from two snapshots. **That is what makes prevention unnecessary here: the control is
   * detective rather than preventive, and it is a real one.**
   *
   * ## THIS DECISION'S BASIS IS THE CONTENT OF THAT ROW
   *
   * If the audit row ever stops naming the capabilities — if it degrades to "permissions
   * changed", or drops the diff — then point 3 is no longer true and § 1.53 loses its
   * basis. `role-admin.service.spec.ts` therefore asserts the row's CONTENT, not its
   * existence: the before set, the after set, and the added/removed diff by name. A test
   * that only checked an audit row was written would pass on the degraded version.
   *
   * And what is NOT at stake, so nobody re-derives it: the money controls are unreachable
   * by any grant. `assertDifferentActors` plus fifteen database CHECK constraints refuse a
   * self-approval regardless of what permissions the actor holds, so this is a segregation
   * boundary question and not an open exploit.
   */
  async setPermissions(
    roleId: string,
    permissionCodes: string[],
    actorUserId: string,
  ): Promise<{ permissionCodes: string[] }> {
    const organizationId = this.requireOrganization();
    const role = await this.roles.findByIdWithPermissionCodes(roleId);
    if (!role) throw new NotFoundException(`Role ${roleId} not found.`);
    this.assertNotSystem(role, 're-granted');

    const requested = [...new Set(permissionCodes)];
    const permissionIds = await this.resolveCodes(requested);

    await this.assertCodesFitTheOrganization(organizationId, requested);
    const before = new Set(role.permissionCodes);
    const after = new Set(requested);
    await this.mayChange(
      roleId,
      actorUserId,
      'role.update',
      requested.filter((code) => !before.has(code)),
    );

    // THE FOURTH ROUTE to the administrator lockout, and the one the matrix
    // screen opens.
    //
    // The other three are revoking a user's grant and deactivating the user
    // (both Phase 2) and retiring the role. This one is quieter: unchecking
    // `user.manage` on the last role whose holders actually have it leaves the
    // office with nobody who can administer users — and unlike a revoke, nothing
    // about the action looks like it is about access at all.
    //
    // Reachable despite every office having an isSystem `OFFICE_ADMINISTRATOR`
    // that `assertNotSystem` protects: an office with a second, CUSTOM
    // administrator role can have every `OFFICE_ADMINISTRATOR` grant revoked
    // one at a time (each allowed, because the custom role's holders survive
    // each check), and then have the capability removed from that custom role
    // here. The administrator role still GRANTS it; nobody HOLDS it, and nobody
    // can be given it.
    //
    // Guarded exactly like `setStatus`: only when this write actually takes the
    // capability away, under the same per-office advisory lock, asking what
    // survives THIS change rather than what exists now.
    const removesUserAdmin =
      before.has(USER_ADMIN_PERMISSION) && !after.has(USER_ADMIN_PERMISSION);
    if (!removesUserAdmin) {
      return this.applyPermissions(
        roleId,
        organizationId,
        permissionIds,
        before,
        after,
        actorUserId,
      );
    }

    return this.users.withCapabilityLocked(USER_ADMIN_PERMISSION, async () => {
      const holders = await this.users.findActiveHoldersOfPermission(
        USER_ADMIN_PERMISSION,
      );
      const remaining = new Set(
        holders.filter((h) => h.roleId !== roleId).map((h) => h.userId),
      );
      if (remaining.size === 0) {
        throw new UnprocessableEntityException(
          refusal(
            'LAST_ROLE_WITH_USER_ADMIN',
            'Refusing to remove user administration from the last role whose holders have it — nobody would be able to grant it back. Give another role that permission, and somebody that role, first.',
          ),
        );
      }
      return this.applyPermissions(
        roleId,
        organizationId,
        permissionIds,
        before,
        after,
        actorUserId,
      );
    });
  }

  private mayChange(
    roleId: string,
    actorUserId: string,
    by: string,
    gives: readonly string[] = [],
  ): Promise<void> {
    return refuseToOutlastIt(
      { users: this.users, permissions: this.permissions },
      { actorUserId, by, gives, changesRole: roleId },
    );
  }

  /** The write half of `setPermissions`, called from both sides of its lockout
   *  guard so the guarded and unguarded paths cannot drift. */
  private async applyPermissions(
    roleId: string,
    organizationId: string,
    permissionIds: string[],
    before: Set<string>,
    after: Set<string>,
    actorUserId: string,
  ): Promise<{ permissionCodes: string[] }> {
    await this.roles.replacePermissions(roleId, organizationId, permissionIds);

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'RolePermission',
      entityId: roleId,
      beforeValue: { permissionCodes: [...before].sort() },
      afterValue: {
        permissionCodes: [...after].sort(),
        added: [...after].filter((c) => !before.has(c)).sort(),
        removed: [...before].filter((c) => !after.has(c)).sort(),
      },
    });
    // The one place this is not optional: without it a permission the office just
    // removed keeps working for up to the cache's 60-second TTL, because the
    // role ids a session resolves are unchanged.
    this.permissions.invalidateCache();
    return { permissionCodes: [...after].sort() };
  }

  /**
   * The two security attributes, behind a fresh step-up challenge at the route.
   *
   * Both default to the STRICT value on `Role`, so a role nobody classified is
   * strict — relaxing one is a deliberate act that weakens a control, and the
   * audit row names who did it, to which role, and in which direction.
   */
  async setSecurityAttributes(
    roleId: string,
    dto: RoleSecurityAttributesDto,
    actorUserId: string,
  ): Promise<Role> {
    const role = await this.users.findRoleById(roleId);
    if (!role) throw new NotFoundException(`Role ${roleId} not found.`);
    this.assertNotSystem(role, 'changed');
    await this.mayChange(roleId, actorUserId, 'role.update');

    const updated = await this.roles.setSecurityAttributes(roleId, {
      requiresMfaAlways: dto.requiresMfaAlways,
      requiresHardwareToken: dto.requiresHardwareToken,
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'RoleSecurityAttributes',
      entityId: roleId,
      beforeValue: {
        requiresMfaAlways: role.requiresMfaAlways,
        requiresHardwareToken: role.requiresHardwareToken,
      },
      afterValue: {
        name: role.name,
        requiresMfaAlways: updated.requiresMfaAlways,
        requiresHardwareToken: updated.requiresHardwareToken,
        // Named explicitly so an alert can key on it rather than diffing the two
        // objects: a RELAXATION is the direction worth noticing.
        relaxed:
          (role.requiresMfaAlways && !updated.requiresMfaAlways) ||
          (role.requiresHardwareToken && !updated.requiresHardwareToken),
      },
    });
    this.permissions.invalidateCache();
    return updated;
  }

  /**
   * What a role of this kind of organization may hold. Asked wherever codes are given to a role: when one is
   * created as well as when its codes change. Until the closing stage only the second asked, so a role could
   * be CREATED with a code of another kind of organization, the platform's own included.
   */
  private async assertCodesFitTheOrganization(
    organizationId: string,
    requested: string[],
  ): Promise<void> {
    if (requested.length === 0) return;
    /*
     * MODULE 0 ITEM (j)'s GAP CLOSURE — A PLATFORM CODE IS REFUSED FOR A NON-PROVIDER OFFICE.
     *
     * `permissions.ts`'s header states the invariant this enforces ("no code in this grid may have
     * an effect outside the granting office") and records this exact design as the deferred cure:
     * "a `Permission.scope` column with a server-side refusal and a matrix filter... if a genuinely
     * platform-wide capability is ever needed, the column is the same work then, with a real case to
     * test against."
     *
     * THE MATRIX ALSO HIDES THESE CODES, AND THAT IS NOT THE BOUNDARY. A hidden control the API
     * still honours is not a boundary — `PATCH /rbac/roles/:id/permissions` takes a list of codes
     * from the client, so hiding one on screen stops nobody who can write a request. The screen
     * spares an administrator a refusal they cannot act on; this is what makes it true.
     */
    const platformCodes =
      await this.catalogue.findPlatformScopedCodes(requested);
    if (platformCodes.length > 0) {
      const org = await this.organizations.findById(organizationId);
      if (org?.type !== 'PROVIDER') {
        throw new UnprocessableEntityException(
          refusal(
            'PLATFORM_SCOPED_CODE_CANNOT_BE_GRANTED',
            `${platformCodes.join(', ')} ${platformCodes.length === 1 ? 'is a PLATFORM-scoped permission' : 'are PLATFORM-scoped permissions'}: ` +
              'the effect reaches across offices, so it may only be granted to a role of the platform ' +
              'operator organization. This office cannot grant it to itself, and no permission grant ' +
              'will change that — it is a property of the code, not of your role. ' +
              'See the header of packages/db/prisma/seed-data/permissions.ts.',
          ),
        );
      }
    }
    /*
     * 🔴 MODULE 19 — «قرارات ٩ تشرين الأول» رقم ٣٣: «ولكل نوع منظّمة مجموعة صلاحيات خاصة».
     *
     * Until this branch a company's role screen offered the WHOLE broker catalogue and this method
     * accepted any of it, so a company's administrator could grant a role `customer.read` — a code
     * that names another kind of organization's records. Tenancy made it harmless (the company has
     * no customers), and harmless is not the rule she gave.
     *
     * BOTH DIRECTIONS, each by name:
     *   * a company may hold a company-scoped code or one of the eight administration codes its
     *     administrator is born with — nothing else;
     *   * a brokerage office (and the provider) may hold no company-scoped code.
     *
     * The matrix filters the same way (`GET /rbac/permissions`), and as above, the filter is a
     * courtesy: this is the boundary.
     */
    const scopes = await this.catalogue.findScopesOf(requested);
    const organization = await this.organizations.findById(organizationId);
    if (organization?.type === 'INSURANCE_COMPANY') {
      const notForACompany = scopes
        .filter((row) => !isCodeOfAnInsuranceCompany(row))
        .map((row) => row.code);
      if (notForACompany.length > 0) {
        throw new UnprocessableEntityException(
          refusal(
            'CODE_NOT_FOR_AN_INSURANCE_COMPANY',
            `${notForACompany.join(', ')} ${notForACompany.length === 1 ? 'is not a permission' : 'are not permissions'} of an insurance company, so no role in this company can hold ${notForACompany.length === 1 ? 'it' : 'them'}.`,
          ),
        );
      }
    } else {
      const companyOnly = scopes
        .filter((row) => row.scope === 'INSURANCE_COMPANY')
        .map((row) => row.code);
      if (companyOnly.length > 0) {
        throw new UnprocessableEntityException(
          refusal(
            'INSURANCE_COMPANY_CODE_CANNOT_BE_GRANTED',
            `${companyOnly.join(', ')} ${companyOnly.length === 1 ? 'belongs' : 'belong'} to insurance companies, so no role in this organization can hold ${companyOnly.length === 1 ? 'it' : 'them'}.`,
          ),
        );
      }
    }
    if (organization?.type === 'PROVIDER') {
      const notOurs = scopes
        .filter((row) => !isCodeOfTheProvider(row))
        .map((row) => row.code);
      if (notOurs.length > 0) {
        throw new UnprocessableEntityException(
          refusal(
            'CODE_NOT_FOR_THE_PROVIDER',
            `${notOurs.join(', ')} ${notOurs.length === 1 ? 'belongs' : 'belong'} to the work of a brokerage office, so no role of the provider can hold ${notOurs.length === 1 ? 'it' : 'them'}.`,
          ),
        );
      }
    }
  }

  /** Codes -> ids, refusing the whole request if any code is unknown. A silently
   *  dropped code would grant a role less than the screen showed. */
  private async resolveCodes(codes: string[]): Promise<string[]> {
    if (codes.length === 0) return [];
    const wanted = [...new Set(codes)];
    const found = await this.catalogue.findByCodes(wanted);
    if (found.length !== wanted.length) {
      const known = new Set(found.map((p) => p.code));
      throw new UnprocessableEntityException(
        refusal(
          'UNKNOWN_PERMISSION_CODES',
          `Unknown permission code(s): ${wanted.filter((c) => !known.has(c)).join(', ')}.`,
        ),
      );
    }
    return found.map((p) => p.id);
  }

  /** The Role screen always runs inside a request, so this is a real invariant
   *  rather than padding: without an Organization a create would fall back to the
   *  column default, which is NULL outside a scoped request. */
  private requireOrganization(): string {
    const organizationId = this.orgContext.currentOrNull();
    if (!organizationId) {
      throw new Error('Role administration requires an Organization context.');
    }
    return organizationId;
  }

  /** `@@unique([organizationId, name])` — two offices may both have a "Manager",
   *  one office may not. Without this the collision surfaces as a Prisma P2002 and
   *  the caller sees a 500 for what is an ordinary, correctable mistake. */
  private asNameCollision(err: unknown, name: string): unknown {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      return new UnprocessableEntityException(
        `This office already has a role named ${name}.`,
      );
    }
    return err;
  }

  /**
   * Delete one of the office's own roles.
   *
   * The owner's decision, verbatim in its parts: the role and its effect go immediately, there is no
   * "reassign the users first" gate, and a user left with zero roles and zero permissions is an
   * accepted outcome rather than something to prevent. Permissions resolve from the role at request
   * time, so nothing is copied onto a user that could survive this.
   *
   * It is a SOFT delete — see `RoleRepository.softDelete` and the migration for why the FK makes a
   * hard one impossible without discarding the history she asked to keep.
   *
   * ONE refusal is kept, and it is deliberately NOT a reassignment gate: deleting the last role that
   * grants user administration would leave the office with nobody able to grant it back, and there
   * is no route into the application that repairs that. It is the same guard the other three write
   * paths already carry (retiring a role, unchecking `user.manage` in the matrix, revoking the last
   * grant), under the same per-office lock, so delete cannot slip past a control the other three
   * respect. Losing every permission is recoverable by an administrator; losing every administrator
   * is not.
   */
  /**
   * MODULE 0 ITEM (h) — set a role's insurance-line scope.
   *
   * ## The rule the database cannot hold
   *
   * A branch must lie WITHIN the role's own type. Deciding that needs `Role.insuranceLineCategory`
   * plus the branch's catalogue row — two tables — and a Postgres CHECK compares columns of one row
   * of one table. So it lives here, is recorded as service-grain rather than left for a reader to
   * assume a database guarantee, and is proven over real HTTP because this service is the only
   * thing holding it.
   *
   * ## Refusing branches with NO type is the sharper half
   *
   * A role with no `insuranceLineCategory` is unrestricted, so a branch list on it would describe a
   * narrowing that nothing enforces — the screen would show four branches and the decision would
   * permit every line. Refused by name rather than silently ignored, because a scope that is
   * displayed and not applied is worse than no scope at all.
   *
   * ## An `isSystem` role may still be scoped
   *
   * `isSystem` refuses rename/retire/re-grant, and scope is none of those: an office that defines
   * its own Manager role beside the seeded one must be able to scope the seeded one too, or the flag
   * becomes a reason it cannot configure its own access. Stated because the three neighbouring
   * methods all refuse an `isSystem` role and a reader would reasonably expect this one to as well.
   */
  async setScope(
    roleId: string,
    dto: SetRoleScopeDto,
    actorUserId: string,
  ): Promise<RoleDetailView> {
    const role = await this.roles.findByIdWithPermissionCodes(roleId);
    if (!role) throw new NotFoundException('Role not found');
    await this.mayChange(roleId, actorUserId, 'role.update');

    const existing = await this.roles.findScope(roleId);
    const category =
      dto.insuranceLineCategory === undefined
        ? (existing?.insuranceLineCategory ?? null)
        : dto.insuranceLineCategory;
    const insuranceLineIds =
      dto.insuranceLineIds ?? existing?.insuranceLineIds ?? [];
    const officeInsuranceLineIds =
      dto.officeInsuranceLineIds ?? existing?.officeInsuranceLineIds ?? [];

    if (
      category === null &&
      insuranceLineIds.length + officeInsuranceLineIds.length > 0
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'ROLE_BRANCHES_NEED_AN_INSURANCE_TYPE',
          'A role with no insurance type is unrestricted, so a branch list on it would describe a ' +
            'narrowing that nothing enforces. Give the role an insurance type, or clear its branches.',
        ),
      );
    }

    // Every branch must be in the role's own type. Checked BEFORE the write, against the catalogue
    // rather than against anything the caller sent, so a branch cannot assert its own category.
    for (const id of insuranceLineIds) {
      const actual = await this.lines.findCategory(id, null);
      if (actual === null) {
        throw new NotFoundException(`Insurance line ${id} was not found.`);
      }
      if (actual !== category) {
        throw new UnprocessableEntityException(
          refusal(
            'ROLE_BRANCH_OUTSIDE_ITS_TYPE',
            `Insurance line ${id} is ${actual}, but this role is scoped to ${category}. A branch ` +
              'outside the role’s own insurance type would be a scope that contradicts itself.',
          ),
        );
      }
    }
    for (const id of officeInsuranceLineIds) {
      const actual = await this.lines.findCategory(null, id);
      if (actual === null) {
        throw new NotFoundException(
          `Insurance line ${id} was not found in this office.`,
        );
      }
      if (actual !== category) {
        throw new UnprocessableEntityException(
          refusal(
            'ROLE_BRANCH_OUTSIDE_ITS_TYPE',
            `Insurance line ${id} is ${actual}, but this role is scoped to ${category}. A branch ` +
              'outside the role’s own insurance type would be a scope that contradicts itself.',
          ),
        );
      }
    }

    await this.roles.replaceScope(roleId, role.organizationId, {
      insuranceLineCategory: category,
      insuranceLineIds,
      officeInsuranceLineIds,
    });

    // The scope decides what the role's grants reach, so a stale cache would leave a widened role
    // refused — or worse, a narrowed one still permitted — for up to the TTL.
    this.permissions.invalidateCache();

    await this.audit.record({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Role',
      entityId: roleId,
      beforeValue: {
        insuranceLineCategory: existing?.insuranceLineCategory ?? null,
        branchCount:
          (existing?.insuranceLineIds.length ?? 0) +
          (existing?.officeInsuranceLineIds.length ?? 0),
      },
      afterValue: {
        insuranceLineCategory: category,
        branchCount: insuranceLineIds.length + officeInsuranceLineIds.length,
      },
    });

    const refreshed = await this.get(roleId);
    return refreshed;
  }

  async remove(roleId: string, actorUserId: string): Promise<void> {
    const role = await this.users.findRoleById(roleId);
    if (!role) throw new NotFoundException(`Role ${roleId} not found.`);
    if (role.deletedAt) {
      throw new UnprocessableEntityException(
        refusal(
          'ROLE_ALREADY_DELETED',
          `Role ${role.name} is already deleted.`,
        ),
      );
    }
    this.assertNotSystem(role, 'deleted');

    const guarded = await this.users.roleGrantsPermission(
      role.id,
      USER_ADMIN_PERMISSION,
    );
    if (!guarded) {
      await this.applyRemoval(role, actorUserId);
      return;
    }

    await this.users.withCapabilityLocked(USER_ADMIN_PERMISSION, async () => {
      const holders = await this.users.findActiveHoldersOfPermission(
        USER_ADMIN_PERMISSION,
      );
      const remaining = new Set(
        holders.filter((h) => h.roleId !== role.id).map((h) => h.userId),
      );
      if (remaining.size === 0) {
        throw new UnprocessableEntityException(
          refusal(
            'LAST_ROLE_WITH_USER_ADMIN_DELETE',
            'Refusing to delete the last role that grants user administration — nobody would be able to grant it back. Give another role that permission first.',
          ),
        );
      }
      await this.applyRemoval(role, actorUserId);
    });
  }

  /** The write half, called from both sides of the lockout guard so the guarded and unguarded paths
   *  cannot drift — the same shape `setStatus` uses. */
  private async applyRemoval(role: Role, actorUserId: string): Promise<void> {
    const { permissionCodes, assignmentsRevoked } = await this.roles.softDelete(
      role.id,
    );

    await this.safeAudit({
      userId: actorUserId,
      action: 'DELETE',
      entityType: 'Role',
      entityId: role.id,
      // The codes go in the BEFORE value because the grants no longer exist anywhere else: this row
      // is now the only record of what the role could do.
      beforeValue: { name: role.name, permissionCodes },
      afterValue: { deleted: true, assignmentsRevoked },
    });
    // Not optional. Until this runs, a session that resolved this role keeps its permissions for up
    // to the cache TTL — a deletion that takes a minute to bite is the one direction that matters.
    this.permissions.invalidateCache();
  }

  /**
   * Retire or reactivate one of the office's own roles.
   *
   * Retirement is the only removal there is — see `Role.status` in the schema for
   * why there is no delete. Reactivation is deliberately unguarded: it can only
   * add access back, and refusing it would leave an office unable to undo a
   * retirement it regrets.
   */
  async setStatus(
    roleId: string,
    status: RoleStatus,
    actorUserId: string,
  ): Promise<Role> {
    const role = await this.users.findRoleById(roleId);
    if (!role) {
      throw new NotFoundException(`Role ${roleId} not found.`);
    }
    this.assertNotSystem(role, 'retired or reactivated');

    if (status === 'ACTIVE') {
      // A role that returns gives its holders everything it gives.
      await this.mayChange(
        roleId,
        actorUserId,
        'role.deactivate',
        (await this.roles.findByIdWithPermissionCodes(roleId))
          ?.permissionCodes ?? [],
      );
      return this.applyStatus(role, status, actorUserId);
    }

    // Only roles that actually grant the capability are guarded, so retiring
    // anything else stays on the unguarded path and does not contend for the
    // office's administration lock.
    const guarded = await this.users.roleGrantsPermission(
      role.id,
      USER_ADMIN_PERMISSION,
    );
    if (!guarded) {
      return this.applyStatus(role, status, actorUserId);
    }

    return this.users.withCapabilityLocked(USER_ADMIN_PERMISSION, async () => {
      // What would still hold `user.manage` once THIS role is retired: every
      // active holder reached through some other role. `findActiveHoldersOfPermission`
      // already excludes retired roles, so subtracting this one is the whole
      // difference the pending write makes.
      const holders = await this.users.findActiveHoldersOfPermission(
        USER_ADMIN_PERMISSION,
      );
      const remaining = new Set(
        holders.filter((h) => h.roleId !== role.id).map((h) => h.userId),
      );
      if (remaining.size === 0) {
        throw new UnprocessableEntityException(
          refusal(
            'LAST_ROLE_WITH_USER_ADMIN_RETIRE',
            'Refusing to retire the last role that grants user administration — nobody would be able to grant it back. Give another role that permission first.',
          ),
        );
      }
      return this.applyStatus(role, status, actorUserId);
    });
  }

  /**
   * `isSystem` is a PROTECTION flag and nothing else.
   *
   * It says "the platform defined this row, so the office's own Role screen does
   * not get to change it" — the eleven converted legacy roles and
   * `OFFICE_ADMINISTRATOR`. It is read here and by the other CRUD guards, and by
   * NO authorization code anywhere: holding an isSystem role grants exactly the
   * permissions it was granted and not one thing more. A flag with this name is
   * where an `if (isSystem) allow` bypass would be smuggled in, so its absence
   * has its own test rather than being left to review.
   */
  private assertNotSystem(role: Role, attempted: string): void {
    if (role.isSystem) {
      throw new UnprocessableEntityException(
        refusal(
          'ROLE_IS_DEFINED_BY_THE_PLATFORM',
          `Role ${role.name} is defined by the platform and cannot be ${attempted}. Create your own role instead.`,
        ),
      );
    }
  }

  private async applyStatus(
    role: Role,
    status: RoleStatus,
    actorUserId: string,
  ): Promise<Role> {
    const updated = await this.roles.setStatus(role.id, status);
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Role',
      entityId: role.id,
      beforeValue: { status: role.status },
      afterValue: { status, name: role.name },
    });
    // Retiring a role changes what its holders can do, and nothing else
    // invalidates the permission cache: `PermissionsService` keys on sorted role
    // IDS and a retirement touches no assignment, so the ids a session resolves
    // are unchanged and the cached answer would stand for up to its 60s TTL.
    //
    // NOTE: `invalidateCache()` clears THIS process's cache. Correct today (the
    // API runs as a single instance) but worth knowing: the moment a second
    // instance exists, a role change is invisible to the other one until its own
    // entry expires.
    this.permissions.invalidateCache();
    return updated;
  }

  /** Logged, not thrown — the status change has already committed, and a signal
   *  that could not be written must not be reported as a failed write. */
  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Failed to write the audit entry for Role ${input.entityId}: ${(err as Error).message}`,
      );
    }
  }
  /**
   * WHICH OPERATIONS NEEDING TWO PEOPLE CAN THIS OFFICE ACTUALLY COMPLETE?
   *
   * Part 5's first honesty fix. Fifteen operations in this system require a second person by law and by
   * constraint, and an office found that out the way the owner did: by being refused halfway through one.
   * Nothing told anybody in advance, and nothing said which of them the office had nobody able to finish.
   *
   * For each pair this returns the checker permission and how many ACTIVE people hold it —
   * `findActiveHoldersOfPermission` already excludes retired roles and expired access windows, which is
   * the hard-won part. Distinct USERS, not grants: one person holding the code through two roles is one
   * person.
   *
   * Three states, and the middle one is the useful one:
   *
   *   NOBODY         nobody holds the checker permission — the operation cannot be completed at all
   *   SINGLE_HOLDER  exactly one person does — completable only when they are not also the maker
   *   READY          two or more
   *
   * It deliberately does NOT try to say "and therefore you are fine". Whether a specific record can be
   * checked depends on who raised it, which is a per-instance question this cannot answer. What it answers
   * is the office-level one, which is the one nobody could ask before.
   */
  async dutySegregationReadiness(): Promise<DutySegregationReadiness[]> {
    // Owner decision 239/23: a pair whose act nobody can do any more (both approvals of a claim's
    // settlement, closed by module 10) is not a row here — «nobody holds it» would read as a gap the
    // office has to fill. The pair stays in the registry: the database still holds old settlements,
    // and what an office declared on them is still in the internal-controls report by name.
    const pairs = MAKER_CHECKER_REGISTRY.filter(
      (p) => !opensNothing(p.checkerPermission),
    );
    // One lookup per DISTINCT permission, not per pair: two NeedsAssessment pairs share
    // `needs-assessment.approve`, and asking twice would be two identical queries.
    const codes = [...new Set(pairs.map((p) => p.checkerPermission))];
    const holders = new Map<string, number>();
    for (const code of codes) {
      const grants = await this.users.findActiveHoldersOfPermission(code);
      holders.set(code, new Set(grants.map((g) => g.userId)).size);
    }

    return pairs.map((pair) => {
      const holderCount = holders.get(pair.checkerPermission) ?? 0;
      return {
        entityType: pair.entityType,
        pairLabel: pair.pairLabel,
        constraint: pair.dbCheckConstraint,
        checkerPermission: pair.checkerPermission,
        checkerField: pair.checkerField,
        holderCount,
        status:
          holderCount === 0
            ? ('NOBODY' as const)
            : holderCount === 1
              ? ('SINGLE_HOLDER' as const)
              : ('READY' as const),
      };
    });
  }
}
