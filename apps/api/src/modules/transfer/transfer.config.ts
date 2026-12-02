import { OwnerTransferRecordKind } from '@ibms/db';

import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';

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
 * The reason's floor, in characters — **RE-EXPORTED, NEVER RE-DECLARED.**
 *
 * 🔴 THE FIRST VERSION WROTE `= 10` HERE, AND `check:declaration-floor` IS WHAT CAUGHT IT: its
 * whole purpose is that this number has ONE home, `DECLARATION_REASON_MIN_LENGTH`, and a second
 * literal is how two ideas of «written» start to exist in one system. The gate named the SQL side
 * («`OwnerTransfer.reason` enforces a length floor in SQL and is not declared in `DB_FLOORS`»);
 * reading why sent me to the TypeScript side, which was the same defect one layer over.
 *
 * ⚠️ AND IT REALLY IS THE DECLARATION REASON rather than a near-miss: her ruling 3 is
 * «بسبب مكتوب يُسجَّل» — free text a person writes to excuse an act, stored verbatim on an
 * append-only row. The same shape as `CombinedDutyAct.reason` and `DeclaredAct.reason`.
 *
 * ⛔ The figure reaches three places and is written in ONE: the DTO (so the refusal arrives as one
 * of HER field sentences, decision 172), the database CHECK (so no other writer gets past it), and
 * the web's own mirror, which `owner-transfer-wire-value.test.ts` pins against both.
 *
 * ## ✅ AND THE OWNER RULED ON IT — OWNER DECISION 188 RULING 1, 2 ك١ ٢٠٢٦
 *
 * The constraint was built in message 66 and REPORTED to her rather than assumed, because a floor
 * on a written reason is a judgement about how much a person must type before the system lets them
 * act. Her answer: «سبب نقل العميل عشرة أحرف على الأقل (قيد في قاعدة البيانات، بناه المهندس في ٦٦).
 * يبقى. الرفض بجملة عربية.»
 *
 * ⟶ SO IT STAYS, and the ruling is recorded here rather than only in a commit message: the next
 *   reader who meets this floor and wonders whether ten is somebody's guess has the answer in the
 *   one place the figure lives.
 */
export const TRANSFER_REASON_MIN_LENGTH = DECLARATION_REASON_MIN_LENGTH;
