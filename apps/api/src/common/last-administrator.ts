import { UnprocessableEntityException } from '@nestjs/common';
import { refusal } from './domain-refusal-codes';
import type { UserRepository } from '../repositories/user.repository';

const USER_ADMIN_PERMISSION = 'user.manage';

/**
 * «لا يبقى المكتب بلا مدير نظام يستطيع الدخول» — runs `work` (which closes `userId`'s account)
 * only while somebody else active can still administer users, holding the office's own lock so
 * two closings at once cannot each see the other as the survivor.
 *
 * One function for every way an account is closed: the users screen, the leaver's checklist and
 * the hand-over of a leaver's work.
 */
export function whileAnotherAdministratorRemains<T>(
  users: Pick<
    UserRepository,
    'withCapabilityLocked' | 'findActiveHoldersOfPermission'
  >,
  userId: string,
  work: () => Promise<T>,
  timeoutMs?: number,
): Promise<T> {
  return users.withCapabilityLocked(
    USER_ADMIN_PERMISSION,
    async () => {
      const holders = await users.findActiveHoldersOfPermission(
        USER_ADMIN_PERMISSION,
      );
      if (
        holders.some((h) => h.userId === userId) &&
        holders.every((h) => h.userId === userId)
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'LAST_ACTIVE_USER_ADMINISTRATOR',
            'Refusing to deactivate the last active user administrator — nobody would be able to sign in and grant the access back. Provision a second administrator first.',
          ),
        );
      }
      return work();
    },
    timeoutMs,
  );
}
