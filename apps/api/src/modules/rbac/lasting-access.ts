import { UnprocessableEntityException } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import type { UserRepository } from '../../repositories/user.repository';
import type { PermissionsService } from './services/permissions.service';

/** Whoever holds one of these gives access, his own included. */
const GIVES_ACCESS = ['user.manage', 'role.update', 'access.temporary.grant'];

/**
 * PRIV-SOP-03 — A TEMPORARY PERMISSION ENDS, AND WHAT WAS DONE WITH IT DOES NOT KEEP IT ALIVE.
 *
 * Whoever reaches an act by a temporary permission alone hands on none of the codes that give access,
 * and changes no role he holds himself. Whoever holds the act by his role is not asked anything here.
 */
export async function refuseToOutlastIt(
  {
    users,
    permissions,
  }: {
    users: Pick<UserRepository, 'getRoleRefs'>;
    permissions: Pick<
      PermissionsService,
      'getCodesForRoles' | 'getCodesForUser'
    >;
  },
  act: {
    actorUserId: string;
    /** The code of the act itself. */
    by: string;
    /** The codes somebody will hold after it and did not before. */
    gives: Iterable<string>;
    changesRole?: string;
  },
): Promise<void> {
  const own = (await users.getRoleRefs(act.actorUserId)).map((r) => r.id);
  if ((await permissions.getCodesForRoles(own)).has(act.by)) return;
  const now = await permissions.getCodesForUser({
    id: act.actorUserId,
    roleIds: own,
  });
  if (!now.has(act.by)) return;
  const given = new Set(act.gives);
  if (
    !GIVES_ACCESS.some((code) => given.has(code)) &&
    (act.changesRole === undefined || !own.includes(act.changesRole))
  )
    return;
  throw new UnprocessableEntityException(
    refusal(
      'TEMPORARY_PERMISSION_CANNOT_OUTLAST',
      'You do this by a temporary permission: it gives nobody the management of users, roles or temporary permissions, and changes no role of yours.',
    ),
  );
}
