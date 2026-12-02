import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditAction, OwnerTransferRecordKind } from '@ibms/db';

import { refusal } from '../../common/domain-refusal-codes';
import { AuditService } from '../audit/audit.service';
import {
  OwnerTransferRepository,
  type TransferTarget,
} from '../../repositories/owner-transfer.repository';
import { UserRepository } from '../../repositories/user.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { OWNER_COLUMN } from './transfer.config';

/** What a completed transfer tells the caller. ⛔ No owner NAME: the screen already has both. */
export interface TransferResult {
  recordKind: OwnerTransferRecordKind;
  recordId: string;
  fromUserId: string;
  toUserId: string;
  at: Date;
}

/**
 * One line of a record's transfer history.
 *
 * ⚠️ NAMES BESIDE THE IDS, and the FIRST VERSION HAD ONLY IDS — on the stated grounds that «the
 * screens that render this already hold a name for every employee they show». **Measured, that is
 * false of this one.** The panel's pick-list holds ACTIVE users of the office; a PAST owner may be
 * deactivated or gone, so there is no name for them to look up. ⟶ An id-only history would print
 * `owner-1` on a screen, which decision 182 ruling 6 forbids in as many words.
 */
export interface OwnerTransferView {
  id: string;
  fromUserId: string;
  fromName: string | null;
  toUserId: string;
  toName: string | null;
  transferredByUserId: string;
  transferredByName: string | null;
  reason: string;
  at: Date;
}

/** `entityType` for the audit row — the record's own model name, per kind. */
const AUDIT_ENTITY_TYPE: Record<OwnerTransferRecordKind, string> = {
  [OwnerTransferRecordKind.CUSTOMER]: 'Customer',
  [OwnerTransferRecordKind.LEAD]: 'Lead',
  [OwnerTransferRecordKind.PROSPECT]: 'Prospect',
};

/**
 * «نقل العميل لموظف آخر» — OWNER DECISIONS 185 AND 187.
 *
 * ## ⛔ NOTHING IS COPIED AND NOTHING IS DELETED, WHICH IS THE WHOLE DESIGN
 *
 * Her ruling 3: «كل ما للعميل ينتقل معه». That happens with no code here, and stating why is
 * worth more than the code would be: `rbac-visibility.util.ts` decides who may see a commercial
 * file by reading `Customer.ownerUserId`, and every record that hangs off a customer resolves its
 * own visibility through that same column. So moving the column moves the opportunities, the
 * quotations, the policies, the claims and the documents **in the same statement**.
 *
 * ⟶ A transfer that walked the tree and re-stamped each child would be the defect: it would be a
 *   SECOND answer to «whose file is this», and the day the two disagreed the record would be
 *   visible to one officer in the list and to another in the file.
 *
 * ## ⚠️ AND THE FOUR REFUSALS ARE EACH A DIFFERENT REMEDY
 *
 * A single «can't do that» would make the reader guess which of four things to change. Decision
 * 180 ruling 1: the sentences are the engineer's, per site, and each one says what to do next.
 *
 * ## ⛔ AND THE NOTIFICATION IS THE NEW OWNER'S ALONE
 *
 * §7's own instruction, and it follows from what the bell is: `OwnerTransfer.acknowledgedAt` is
 * what makes one derivable at all — the bell has no table and this is the first act in the
 * product that is an EVENT rather than a standing state. ⚠️ The OLD owner is not notified, which
 * is a stated reading of her ruling rather than an omission: she says «يُشعَر الموظف الجديد»,
 * and a book they no longer hold is a thing they discover by looking at their own screen.
 */
@Injectable()
export class TransferService {
  constructor(
    private readonly transfers: OwnerTransferRepository,
    private readonly audit: AuditService,
    /** «الموظف المسؤول» by NAME in the history — see `history()` for why the ids are not enough. */
    private readonly users: UserRepository,
  ) {}

  /**
   * Move one record to another employee of the same office.
   *
   * The order is deliberate: the record is read FIRST (so a record this office cannot see is a
   * 404 before any employee is named and the route cannot be used to probe user ids), then the
   * target, then the three things that can be wrong with the pair, then the write.
   */
  async transfer(
    actor: AuthenticatedUser,
    kind: OwnerTransferRecordKind,
    recordId: string,
    input: { toUserId: string; reason: string },
  ): Promise<TransferResult> {
    const record = await this.transfers.currentOwner(kind, recordId);
    if (record === null) {
      throw new NotFoundException(
        `${AUDIT_ENTITY_TYPE[kind]} ${recordId} was not found`,
      );
    }
    if (record.ownerUserId === null) {
      throw new UnprocessableEntityException(
        refusal(
          'TRANSFER_RECORD_HAS_NO_OWNER',
          'This record has no responsible employee to transfer from.',
        ),
      );
    }

    const target: TransferTarget | null = await this.transfers.target(
      input.toUserId,
    );
    // ⚠️ ABSENT AND FOREIGN ARE THE SAME ANSWER HERE, by design — see the repository's own note:
    // telling them apart is an existence oracle for user ids in other offices.
    if (target === null) {
      throw new UnprocessableEntityException(
        refusal(
          'TRANSFER_TARGET_IS_ANOTHER_OFFICE',
          'That employee is not in this office.',
        ),
      );
    }
    if (!target.isActive) {
      throw new UnprocessableEntityException(
        refusal(
          'TRANSFER_TARGET_IS_INACTIVE',
          'That employee is deactivated and cannot be given records.',
        ),
      );
    }
    if (target.id === record.ownerUserId) {
      throw new ConflictException(
        refusal(
          'TRANSFER_TARGET_ALREADY_OWNS_IT',
          'That employee is already the responsible employee for this record.',
        ),
      );
    }

    const moved = await this.transfers.move({
      kind,
      recordId,
      fromUserId: record.ownerUserId,
      toUserId: target.id,
      transferredByUserId: actor.id,
      reason: input.reason,
    });
    // A lost race: somebody else transferred the same record between the read and the write. The
    // remedy is to re-read, not to retry, so it reads as the same refusal as "already owns it" —
    // whoever it belongs to now, it is no longer where the caller thought it was.
    if (moved === null) {
      throw new ConflictException(
        refusal(
          'TRANSFER_TARGET_ALREADY_OWNS_IT',
          'This record moved to another employee while you were working. Open it again.',
        ),
      );
    }

    /*
     * ⚠️ THE AUDIT ROW NAMES THE COLUMN AND THE TWO USER IDS, AND NOT ONE PERSONAL DETAIL.
     *
     * `AuditService`'s own rule: this table can never be edited or deleted, so a personal detail
     * quoted here is one no erasure request can ever remove. A user id is not erasable personal
     * data in that sense — it is the actor identity this trail is built on — and the REASON is
     * the broker's own written justification about a work assignment, which is what her ruling 3
     * asks to be recorded. ⛔ No customer name, no employee name, no contact detail.
     */
    await this.audit.record({
      userId: actor.id,
      action: AuditAction.TRANSFER,
      entityType: AUDIT_ENTITY_TYPE[kind],
      entityId: recordId,
      beforeValue: {
        [OWNER_COLUMN[kind]]: record.ownerUserId,
      },
      afterValue: {
        [OWNER_COLUMN[kind]]: target.id,
        reason: input.reason,
        ownerTransferId: moved.id,
      },
    });

    return {
      recordKind: kind,
      recordId,
      fromUserId: record.ownerUserId,
      toUserId: target.id,
      at: moved.at,
    };
  }

  /**
   * One record's transfer history, newest first.
   *
   * ## 🔴 THIS READ IS LOAD-BEARING, WHICH WAS MEASURED RATHER THAN ASSUMED
   *
   * `check:unreachable-routes-by-verb` refused the route for having a client function and no
   * control — correctly — and the measurement that answered it is the finding:
   * **BRANCH_DEPARTMENT_MANAGER, the one seeded role that can perform a transfer, holds NO
   * audit-reading code at all.** (`audit-log.read` and `workflow-history.read` are
   * COMPLIANCE_OFFICER's and EXTERNAL_AUDITOR's.) So without this, the `OwnerTransfer` rows and
   * the audit entries a manager creates are invisible to that manager through every other path —
   * and «who moved this book before, and why» is exactly the question somebody about to move it
   * again is asking.
   *
   * ## ⚠️ ONE QUERY FOR EVERY NAME IN THE HISTORY
   *
   * `displayNamesForUserIds` takes the whole set at once — the rule `record-file.service.ts`
   * records: one query per PAGE, never per row. ⛔ A past owner who has since been deactivated
   * still has a name here, which is the case the pick-list cannot cover and the reason the names
   * are resolved server-side at all.
   */
  async history(
    kind: OwnerTransferRecordKind,
    recordId: string,
  ): Promise<OwnerTransferView[]> {
    const rows = await this.transfers.historyFor(kind, recordId);
    const ids = [
      ...new Set(
        rows.flatMap((r) => [r.fromUserId, r.toUserId, r.transferredByUserId]),
      ),
    ];
    const names =
      ids.length === 0
        ? new Map<string, string>()
        : await this.users.displayNamesForUserIds(ids);
    return rows.map((r) => ({
      id: r.id,
      fromUserId: r.fromUserId,
      fromName: names.get(r.fromUserId) ?? null,
      toUserId: r.toUserId,
      toName: names.get(r.toUserId) ?? null,
      transferredByUserId: r.transferredByUserId,
      transferredByName: names.get(r.transferredByUserId) ?? null,
      reason: r.reason,
      at: r.at,
    }));
  }

  /**
   * The reader marks their own transfer notifications as seen.
   *
   * ⛔ NO PERMISSION, AND NO ARGUMENT EITHER. The reader's own id is the whole `where`, so there
   * is no shape of call by which one person can acknowledge another's notification — which is
   * what makes it one of the self-service routes rather than a hole in the gate census.
   */
  acknowledge(actor: AuthenticatedUser): Promise<number> {
    return this.transfers.acknowledgeAllFor(actor.id);
  }
}
