import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { type Paginated, pageWindow } from '../../common/pagination';
import {
  AccessGrantRepository,
  type TemporaryGrant,
  type TemporaryPermissionRow,
} from '../../repositories/access-grant.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { refuseToOutlastIt } from '../rbac/lasting-access';
import { PermissionsService } from '../rbac/services/permissions.service';
import { UserAdminService } from '../rbac/services/user-admin.service';
import {
  addDays,
  dayFromIso,
  isoDay,
} from '../regulatory-returns/regulatory-returns.config';
import {
  jordanDayBounds,
  todayInJordan,
} from '../regulatory-returns/regulatory-shared';
import { SlaTimerService } from '../sla/sla-timer.service';
import {
  LONGEST_TEMPORARY_DAYS,
  LONGEST_TEMPORARY_WORKFLOW,
} from './access-request.config';
import { lastDayOf } from './temporary-day';
import type { GiveTemporaryPermissionDto } from './dto/access-request.dto';

export interface TemporaryPermissionView {
  id: string;
  code: string;
  personName: string;
  startsAt: string;
  /** The last day it counts. */
  untilDay: string;
  reason: string;
  givenBy: string | null;
  endedAt: string | null;
  endedBy: string | null;
  onRequest: boolean;
}

/** PRIV-SOP-03 — a permission given to a person for a time. It ends by its own date, with no job. */
const GIVE = 'access.temporary.grant';

@Injectable()
export class TemporaryPermissionService {
  constructor(
    private readonly grants: AccessGrantRepository,
    private readonly users: UserRepository,
    private readonly permissions: PermissionsService,
    private readonly userAdmin: UserAdminService,
    private readonly sla: SlaTimerService,
    private readonly audit: AuditService,
  ) {}

  async list(page?: number): Promise<{
    running: TemporaryPermissionView[];
    ended: Paginated<TemporaryPermissionView>;
  }> {
    const now = new Date();
    const window = pageWindow(page, 10);
    const [running, ended] = await Promise.all([
      this.grants.temporaryNow(now),
      this.grants.temporaryEnded(now, window),
    ]);
    const names = await this.users.displayNamesForUserIds(
      [...running, ...ended.rows].flatMap((r) => [
        r.grantedByUserId,
        r.endedByUserId,
      ]),
    );
    const view = (row: TemporaryPermissionRow) => this.view(row, names);
    return {
      running: running.map(view),
      ended: {
        items: ended.rows.map(view),
        total: ended.total,
        page: window.page,
        pageSize: window.pageSize,
      },
    };
  }

  async choices(actorUserId: string) {
    const [people, lastDay] = await Promise.all([
      this.grants.people(),
      this.lastDayAllowed(),
    ]);
    return {
      lastDay,
      people: people
        .filter((p) => p.id !== actorUserId)
        .map((p) => ({
          id: p.id,
          name: p.employee?.fullName ?? p.fullName,
          position: p.employee?.position ?? null,
          department:
            p.employee?.department?.nameAr ??
            p.employee?.department?.name ??
            null,
        })),
    };
  }

  /** What may still be given to this person: every code of an office that he does not hold. */
  async codesFor(userId: string): Promise<{ codes: string[] }> {
    const [held, office] = await Promise.all([
      this.heldBy(userId),
      this.grants.officePermissions(),
    ]);
    return { codes: office.map((p) => p.code).filter((c) => !held.has(c)) };
  }

  async give(
    dto: GiveTemporaryPermissionDto,
    actor: AuthenticatedUser,
  ): Promise<{ given: number }> {
    const grant = await this.prepare({
      userId: dto.userId,
      codes: dto.permissionCodes,
      untilDay: dto.untilDay,
      reason: dto.reason,
      actorUserId: actor.id,
      accessRequestId: null,
    });
    const { alreadyRunning } = await this.grants.give(grant);
    if (alreadyRunning.length > 0) throw alreadyHeld();
    await this.recordGiven(grant, dto.permissionCodes, 'temporary-permission');
    return { given: dto.permissionCodes.length };
  }

  async end(id: string, actor: AuthenticatedUser): Promise<{ ended: true }> {
    const row = await this.grants.findTemporary(id);
    if (!row || !(await this.grants.endTemporary(id, actor.id))) {
      throw new UnprocessableEntityException(
        refusal(
          'TEMPORARY_PERMISSION_HAS_ENDED',
          'This temporary permission has already ended.',
        ),
      );
    }
    this.permissions.invalidateCache();
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'TemporaryPermission',
      entityId: id,
      afterValue: {
        userId: row.userId,
        permission: row.permission.code,
        granted: false,
      },
    });
    return { ended: true };
  }

  /** Everything that is asked of a temporary permission before it is written, here or by a request. */
  async prepare(input: {
    userId: string;
    codes: readonly string[];
    untilDay: string;
    reason: string;
    actorUserId: string;
    accessRequestId: string | null;
  }): Promise<TemporaryGrant> {
    if (input.userId === input.actorUserId) {
      throw new UnprocessableEntityException(
        refusal(
          'TEMPORARY_PERMISSION_TO_ONESELF',
          'Nobody gives himself a temporary permission. Ask a colleague who manages access.',
        ),
      );
    }
    await refuseToOutlastIt(
      { users: this.users, permissions: this.permissions },
      {
        actorUserId: input.actorUserId,
        by: input.accessRequestId === null ? GIVE : 'user.manage',
        gives: input.codes,
      },
    );
    const held = await this.heldBy(input.userId);
    const permissionIds = await this.officeIdsOf(input.codes);
    if (input.codes.some((code) => held.has(code))) throw alreadyHeld();
    await this.assertDay(input.untilDay);
    return {
      userId: input.userId,
      permissionIds,
      endsAt: jordanDayBounds(dayFromIso(input.untilDay)).to,
      reason: input.reason,
      grantedByUserId: input.actorUserId,
      accessRequestId: input.accessRequestId,
    };
  }

  async officeIdsOf(codes: readonly string[]): Promise<string[]> {
    const office = new Map(
      (await this.grants.officePermissions()).map((p) => [p.code, p.id]),
    );
    return codes.map((code) => {
      const id = office.get(code);
      if (!id) {
        throw new UnprocessableEntityException(
          refusal(
            'TEMPORARY_PERMISSION_NOT_OF_AN_OFFICE',
            'This permission is not one an office gives to its employees.',
          ),
        );
      }
      return id;
    });
  }

  async assertDay(untilDay: string): Promise<void> {
    if (dayFromIso(untilDay).getTime() < todayInJordan().getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'TEMPORARY_PERMISSION_DAY_HAS_PASSED',
          'The last day has already passed. Choose today or a later day.',
        ),
      );
    }
    const lastDay = await this.lastDayAllowed();
    if (lastDay === null) {
      throw new UnprocessableEntityException(
        refusal(
          'TEMPORARY_PERMISSION_HAS_NO_LONGEST',
          'The office has no duration for the longest temporary permission. Enter it among the durations first.',
        ),
      );
    }
    if (untilDay > lastDay) {
      throw new UnprocessableEntityException(
        refusal(
          'TEMPORARY_PERMISSION_TOO_LONG',
          `A temporary permission may last until ${lastDay} at most.`,
          { day: lastDay },
        ),
      );
    }
  }

  /** The last day one given today may reach: the office's own row, and never above ninety days. */
  async lastDayAllowed(): Promise<string | null> {
    const now = new Date();
    const longest = await this.sla.officeDuration(
      LONGEST_TEMPORARY_WORKFLOW,
      now,
    );
    if (longest === null) return null;
    const ends = Math.min(
      longest(now).getTime(),
      addDays(now, LONGEST_TEMPORARY_DAYS).getTime(),
    );
    const last = addDays(todayInJordan(new Date(ends)), -1);
    const today = todayInJordan(now);
    return isoDay(last.getTime() < today.getTime() ? today : last);
  }

  async heldBy(userId: string): Promise<Set<string>> {
    const person = await this.grants.person(userId);
    if (!person) {
      throw new UnprocessableEntityException(
        refusal(
          'TEMPORARY_PERMISSION_NEEDS_AN_OPEN_ACCOUNT',
          'This person has no open account in this office.',
        ),
      );
    }
    return this.permissions.getCodesForUser({
      id: person.id,
      roleIds: person.roles.map((a) => a.roleId),
    });
  }

  async recordGiven(
    grant: TemporaryGrant,
    codes: readonly string[],
    via: string,
  ): Promise<void> {
    await this.userAdmin.afterTemporaryGranted(
      grant.userId,
      codes,
      grant.grantedByUserId,
      via,
    );
    await this.audit.record({
      userId: grant.grantedByUserId,
      action: 'CREATE',
      entityType: 'TemporaryPermission',
      entityId: grant.userId,
      afterValue: {
        userId: grant.userId,
        permissions: [...codes],
        endsAt: grant.endsAt.toISOString(),
        accessRequestId: grant.accessRequestId,
      },
    });
  }

  private view(
    row: TemporaryPermissionRow,
    names: Map<string, string>,
  ): TemporaryPermissionView {
    return {
      id: row.id,
      code: row.permission.code,
      personName: row.user.employee?.fullName ?? row.user.fullName,
      startsAt: row.startsAt.toISOString(),
      untilDay: lastDayOf(row.endsAt),
      reason: row.reason,
      givenBy: names.get(row.grantedByUserId) ?? null,
      endedAt:
        (
          row.endedAt ??
          (row.endsAt.getTime() <= Date.now() ? row.endsAt : null)
        )?.toISOString() ?? null,
      endedBy: row.endedByUserId
        ? (names.get(row.endedByUserId) ?? null)
        : null,
      onRequest: row.accessRequestId !== null,
    };
  }
}

export function alreadyHeld(): UnprocessableEntityException {
  return new UnprocessableEntityException(
    refusal(
      'TEMPORARY_PERMISSION_ALREADY_HELD',
      'This person already has one of these permissions. Take it out of the list.',
    ),
  );
}
