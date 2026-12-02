import { OwnerTransferRecordKind } from '@ibms/db';

/**
 * «نقل العميل لموظف آخر» — OWNER DECISIONS 185 AND 187.
 *
 * ## THE ONE PERMISSION CODE MESSAGE 66 MINTS
 *
 * Her ruling 2: «تسري على الثلاثة … صلاحية واحدة وزرّ واحد بالشكل نفسه». ⛔ One code for all
 * three records, because three would make «who may reassign a book» three different answers an
 * office has to keep in step. The name and the Arabic line are both HERS (ruling 1), sliced from
 * her paper at test time by `permission-names.test.ts`.
 */
export const TRANSFER_PERMISSION = 'customer.owner.transfer';

/**
 * Which column each record keeps its responsible employee in — owner decision 187 ruling 2.
 *
 * ⚠️ THE THREE NAMES ARE NOT THE SAME, which is the whole reason this map exists rather than a
 * `${kind}.ownerUserId` built at the call site: the prospect's is `salesOwnerUserId`. A string
 * built from the kind would compile, find no column, and Prisma would refuse at runtime on one of
 * three paths — the quietest of the three failures, because the other two would look fine.
 *
 * A TOTAL `Record` over the enum, so a fourth record kind is a compile error here rather than a
 * transfer that silently does nothing.
 */
export const OWNER_COLUMN: Record<OwnerTransferRecordKind, string> = {
  [OwnerTransferRecordKind.CUSTOMER]: 'ownerUserId',
  [OwnerTransferRecordKind.LEAD]: 'ownerUserId',
  [OwnerTransferRecordKind.PROSPECT]: 'salesOwnerUserId',
};

/**
 * The reason's floor, in characters.
 *
 * ⚠️ THE SAME FIGURE AS `MODE_DECLARATION_REASON_MIN_LENGTH`, deliberately: that is the floor this
 * product already uses for a reason that stays on a record permanently, and a second number would
 * mean two ideas of «written» in one system. ⛔ It is stated in the DTO, in this constant and in
 * the database CHECK — the DTO so the refusal reaches a reader as one of HER field sentences
 * (decision 172), the CHECK so no other writer can get past it.
 */
export const TRANSFER_REASON_MIN_LENGTH = 10;
