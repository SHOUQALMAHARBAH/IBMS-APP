import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { AccessRequestState } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { type Paginated, pageWindow } from '../../common/pagination';
import {
  AccessGrantRepository,
  type AccessRequestRow,
} from '../../repositories/access-grant.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PermissionsService } from '../rbac/services/permissions.service';
import { UserAdminService } from '../rbac/services/user-admin.service';
import {
  dayFromIso,
  isoDay,
} from '../regulatory-returns/regulatory-returns.config';
import { STAFF_ACCESS_LOOK } from './access-request.config';
import type {
  AccessRequestsQueryDto,
  AskForAccessDto,
} from './dto/access-request.dto';
import {
  alreadyHeld,
  TemporaryPermissionService,
} from './temporary-permission.service';

/** Whoever holds it answers a request, and only the sender sees his own without it. */
export const ANSWERS_REQUESTS = 'user.manage';

interface RoleName {
  nameAr: string | null;
  nameEn: string | null;
  name: string;
}

export interface AccessRequestView {
  id: string;
  employeeId: string;
  employeeName: string;
  position: string | null;
  department: string | null;
  /** He is given nothing until somebody opens an account for him. */
  hasAccount: boolean;
  roles: RoleName[];
  permissionCodes: string[];
  untilDay: string | null;
  reason: string;
  state: AccessRequestState;
  askedBy: string | null;
  askedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  /** It waits, and this reader may answer it. */
  mayAnswer: boolean;
}

/** PRIV-SOP-02 step 4, PRIV-SOP-03 steps 1, 2 and 4 — a manager asks, somebody else gives or refuses. */
@Injectable()
export class AccessRequestService {
  constructor(
    private readonly grants: AccessGrantRepository,
    private readonly temporary: TemporaryPermissionService,
    private readonly users: UserRepository,
    private readonly permissions: PermissionsService,
    private readonly userAdmin: UserAdminService,
    private readonly audit: AuditService,
  ) {}

  async choices(actor: AuthenticatedUser) {
    const { employeeId, department } = await this.grants.departmentOf(actor.id);
    const [employees, roles, codes, lastDay] = await Promise.all([
      department
        ? this.grants.employeesOf(department.id, employeeId)
        : undefined,
      this.grants.activeRoles(),
      this.grants.officePermissions(),
      this.temporary.lastDayAllowed(),
    ]);
    return {
      department: department?.nameAr ?? department?.name ?? null,
      employees:
        employees?.map((e) => ({
          id: e.id,
          name: e.fullName,
          position: e.position,
          hasAccount: e.user?.isActive === true,
        })) ?? [],
      roles,
      codes: codes.map((c) => c.code),
      lastDay,
    };
  }

  async ask(
    dto: AskForAccessDto,
    actor: AuthenticatedUser,
  ): Promise<{ id: string }> {
    const roleIds = dto.roleIds ?? [];
    const permissionCodes = dto.permissionCodes ?? [];
    if (roleIds.length > 0 === permissionCodes.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'ACCESS_REQUEST_IS_ROLES_OR_PERMISSIONS',
          'Ask for roles, or for permissions until a day: one of the two.',
        ),
      );
    }
    const mine = await this.grants.departmentOf(actor.id);
    if (mine.department === null) {
      throw new UnprocessableEntityException(
        refusal(
          'ACCESS_REQUEST_ASKER_HAS_NO_DEPARTMENT',
          'Your own record names no department, so the employees you may ask for are not known.',
        ),
      );
    }
    if (dto.employeeId === mine.employeeId) {
      throw new UnprocessableEntityException(
        refusal(
          'ACCESS_REQUEST_FOR_ONESELF',
          'Nobody asks for himself. Your own manager asks for you.',
        ),
      );
    }
    const employee = (
      await this.grants.employeesOf(mine.department.id, mine.employeeId)
    ).find((e) => e.id === dto.employeeId);
    if (!employee) {
      throw new UnprocessableEntityException(
        refusal(
          'ACCESS_REQUEST_OF_ANOTHER_DEPARTMENT',
          'This employee is not in your department. His own manager asks for him.',
        ),
      );
    }

    if (roleIds.length > 0) {
      await this.assertRoles(roleIds);
    } else {
      await this.temporary.officeIdsOf(permissionCodes);
      if (!dto.untilDay) {
        throw new UnprocessableEntityException(
          refusal(
            'ACCESS_REQUEST_PERMISSIONS_NEED_A_DAY',
            'Permissions are asked for until a day. Enter the last day.',
          ),
        );
      }
      await this.temporary.assertDay(dto.untilDay);
    }
    if (employee.user?.isActive) {
      await this.assertNotHeld(employee.user.id, roleIds, permissionCodes);
    }
    if (
      await this.grants.sameRequestWaits({
        employeeId: employee.id,
        roleIds,
        permissionCodes,
      })
    ) {
      throw new ConflictException(
        refusal(
          'ACCESS_REQUEST_ALREADY_WAITS',
          'A request for the same thing for this employee is waiting for an answer.',
        ),
      );
    }

    const row = await this.grants.createRequest({
      employeeId: employee.id,
      roleIds,
      permissionCodes,
      untilDay:
        permissionCodes.length > 0 && dto.untilDay
          ? dayFromIso(dto.untilDay)
          : null,
      reason: dto.reason,
      requestedByUserId: actor.id,
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'AccessRequest',
      entityId: row.id,
      afterValue: { employeeId: employee.id, roleIds, permissionCodes },
    });
    return { id: row.id };
  }

  async list(
    query: AccessRequestsQueryDto,
    actor: AuthenticatedUser,
  ): Promise<
    Paginated<AccessRequestView> & {
      counts: Record<AccessRequestState, number>;
    }
  > {
    const answers = (await this.permissions.getCodesForUser(actor)).has(
      ANSWERS_REQUESTS,
    );
    const window = pageWindow(query.page, 10);
    const { rows, total, counts } = await this.grants.requests(
      {
        state: query.state,
        requestedByUserId: answers ? undefined : actor.id,
      },
      window,
    );
    const [names, roles] = await Promise.all([
      this.users.displayNamesForUserIds(
        rows.flatMap((r) => [r.requestedByUserId, r.decidedByUserId]),
      ),
      this.grants.rolesByIds([...new Set(rows.flatMap((r) => r.roleIds))]),
    ]);
    const roleOf = new Map(roles.map((r) => [r.id, r]));
    return {
      items: rows.map((row) => ({
        id: row.id,
        employeeId: row.employeeId,
        employeeName: row.employee.fullName,
        position: row.employee.position,
        department:
          row.employee.department?.nameAr ??
          row.employee.department?.name ??
          null,
        hasAccount: row.employee.user?.isActive === true,
        roles: row.roleIds.flatMap((id) => {
          const role = roleOf.get(id);
          return role
            ? [{ name: role.name, nameAr: role.nameAr, nameEn: role.nameEn }]
            : [];
        }),
        permissionCodes: row.permissionCodes,
        untilDay: row.untilDay ? isoDay(row.untilDay) : null,
        reason: row.reason,
        state: row.state,
        askedBy: names.get(row.requestedByUserId) ?? null,
        askedAt: row.requestedAt.toISOString(),
        decidedBy: row.decidedByUserId
          ? (names.get(row.decidedByUserId) ?? null)
          : null,
        decidedAt: row.decidedAt?.toISOString() ?? null,
        decisionReason: row.decisionReason,
        mayAnswer:
          answers &&
          row.state === 'WAITING' &&
          row.requestedByUserId !== actor.id &&
          row.employee.user?.id !== actor.id,
      })),
      total,
      counts,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  async grant(
    id: string,
    reason: string | undefined,
    actor: AuthenticatedUser,
  ): Promise<{ state: 'GRANTED' }> {
    const row = await this.toAnswer(id, actor.id);
    const account = row.employee.user;
    if (!account?.isActive) {
      throw new UnprocessableEntityException(
        refusal(
          'ACCESS_REQUEST_NEEDS_AN_ACCOUNT',
          'This employee has no open account yet. Open one for him, then give him what was asked.',
        ),
      );
    }
    const { roles, temporary } = await this.toGive(
      row,
      account.id,
      actor.id,
    ).catch(async (err: unknown) => {
      // A colleague who answered a moment ago gave it: that is what is said, not «he already has it».
      const now = await this.grants.findRequest(id);
      throw now?.state === 'WAITING' ? err : alreadyDecided();
    });

    const outcome = await this.grants.grant({
      id,
      actorUserId: actor.id,
      reason: reason ?? null,
      userId: account.id,
      roleIds: row.roleIds,
      temporary,
    });
    if (outcome === 'DECIDED') throw alreadyDecided();
    if (outcome === 'RUNNING') throw alreadyHeld();

    if (roles.length > 0) {
      await this.userAdmin.afterRolesGranted(
        account.id,
        roles,
        actor.id,
        'access-request',
      );
    }
    if (temporary) {
      await this.temporary.recordGiven(
        temporary,
        row.permissionCodes,
        'access-request',
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'APPROVE',
      entityType: 'AccessRequest',
      entityId: id,
      afterValue: { state: 'GRANTED', employeeId: row.employeeId },
    });
    return { state: 'GRANTED' };
  }

  private async toGive(
    row: AccessRequestRow,
    userId: string,
    actorUserId: string,
  ) {
    await this.assertNotHeld(userId, row.roleIds, row.permissionCodes);
    await this.userAdmin.mayGiveRoles(row.roleIds, actorUserId);
    return {
      roles: await this.assertRoles(row.roleIds),
      temporary:
        row.permissionCodes.length > 0 && row.untilDay
          ? await this.temporary.prepare({
              userId,
              codes: row.permissionCodes,
              untilDay: isoDay(row.untilDay),
              reason: row.reason,
              actorUserId,
              accessRequestId: row.id,
            })
          : null,
    };
  }

  async refuse(
    id: string,
    reason: string,
    actor: AuthenticatedUser,
  ): Promise<{ state: 'REFUSED' }> {
    const row = await this.toAnswer(id, actor.id);
    if (!(await this.grants.refuse(id, actor.id, reason))) {
      throw alreadyDecided();
    }
    await this.audit.record({
      userId: actor.id,
      action: 'REJECT',
      entityType: 'AccessRequest',
      entityId: id,
      afterValue: { state: 'REFUSED', employeeId: row.employeeId },
    });
    return { state: 'REFUSED' };
  }

  // ── employees recorded or moved ────────────────────────────────────────────────────────

  /** Whoever manages users reads all of them; a manager, those of his own department he did not ask for yet. */
  async staffChanges(actor: AuthenticatedUser) {
    const rows = await this.grants.staffChangesFor(
      actor.id,
      actor.permissions.has('user.manage'),
    );
    const names = await this.users.displayNamesForUserIds(
      rows.map((r) => r.byUserId),
    );
    return rows.map((r) => ({
      employeeId: r.employeeId,
      name: r.fullName,
      position: r.position,
      department: r.departmentAr ?? r.department,
      fromDepartment: r.fromDepartmentAr ?? r.fromDepartment,
      moved: r.moved,
      at: r.at.toISOString(),
      by: r.byUserId ? (names.get(r.byUserId) ?? null) : null,
      hasAccount: r.userId !== null,
    }));
  }

  /** «His permissions are as they should be»: nothing is given or taken, and it stops waiting. */
  async lookedAt(
    employeeId: string,
    actor: AuthenticatedUser,
  ): Promise<{ done: true }> {
    const waits = (await this.grants.staffChanges()).some(
      (r) => r.employeeId === employeeId,
    );
    if (!waits) {
      throw new ConflictException(
        refusal(
          'STAFF_ACCESS_ALREADY_LOOKED_AT',
          'The permissions of this employee no longer wait for anybody.',
        ),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: STAFF_ACCESS_LOOK,
      entityId: employeeId,
      afterValue: { employeeId },
    });
    return { done: true };
  }

  private async toAnswer(
    id: string,
    actorUserId: string,
  ): Promise<AccessRequestRow> {
    const row = await this.grants.findRequest(id);
    if (!row) throw new NotFoundException('This request was not found.');
    if (row.state !== 'WAITING') throw alreadyDecided();
    if (
      row.requestedByUserId === actorUserId ||
      row.employee.user?.id === actorUserId
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'ACCESS_REQUEST_ANSWERED_BY_ITS_OWN',
          'Whoever asked, and whoever it is asked for, does not answer it. Somebody else does.',
        ),
      );
    }
    return row;
  }

  private async assertRoles(
    roleIds: string[],
  ): Promise<{ id: string; name: string }[]> {
    if (roleIds.length === 0) return [];
    const roles = await this.grants.rolesByIds(roleIds);
    if (
      roles.length !== roleIds.length ||
      roles.some((r) => r.status !== 'ACTIVE')
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'ACCESS_REQUEST_ROLE_IS_NOT_IN_USE',
          'One of these roles is no longer in use in this office.',
        ),
      );
    }
    return roles;
  }

  private async assertNotHeld(
    userId: string,
    roleIds: string[],
    codes: string[],
  ): Promise<void> {
    if (codes.length > 0) {
      const held = await this.temporary.heldBy(userId);
      if (codes.some((c) => held.has(c))) throw alreadyHeld();
    }
    if (roleIds.length > 0) {
      const person = await this.grants.person(userId);
      const held = new Set(person?.roles.map((a) => a.roleId));
      if (roleIds.some((r) => held.has(r))) {
        throw new UnprocessableEntityException(
          refusal(
            'ACCESS_REQUEST_ROLE_ALREADY_HELD',
            'This employee already has one of these roles.',
          ),
        );
      }
    }
  }
}

function alreadyDecided(): ConflictException {
  return new ConflictException(
    refusal(
      'ACCESS_REQUEST_ALREADY_ANSWERED',
      'This request has already been answered.',
    ),
  );
}
