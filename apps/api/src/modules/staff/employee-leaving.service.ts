import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { whileAnotherAdministratorRemains } from '../../common/last-administrator';
import {
  EmployeeLeavingRepository,
  HAND_OVER_TIMEOUT_MS,
  OPEN_WORK_KINDS,
  OPEN_WORK_READ_LIMIT,
} from '../../repositories/employee-leaving.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import { SessionService } from '../auth/services/session.service';
import type { HandOverDto } from './dto/staff.dto';
import { safeAudit } from './staff-shared';

/** How many of each kind moved. The row keeps the ids; the screen says a number. */
function movedCounts(moved: unknown): Record<string, number> {
  return Object.fromEntries(
    Object.entries((moved ?? {}) as Record<string, unknown>).map(
      ([kind, ids]) => [
        kind,
        Array.isArray(ids) ? ids.length : Number(ids) || 0,
      ],
    ),
  );
}

/**
 * MODULE 16 item 15 — an employee leaves: everything open in his name is listed, passes to one
 * colleague in one act with one record, and his account may be closed in the same act.
 */
@Injectable()
export class EmployeeLeavingService {
  private readonly logger = new Logger(EmployeeLeavingService.name);

  constructor(
    private readonly repo: EmployeeLeavingRepository,
    private readonly users: UserRepository,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
  ) {}

  private async find(employeeId: string) {
    const employee = await this.repo.findEmployee(employeeId);
    if (employee === null) throw new NotFoundException('Employee not found');
    return employee;
  }

  /** Names of customers from seven registers at once: each reading is written down, with counts only. */
  async view(employeeId: string, actorUserId: string) {
    const view = await this.read(employeeId);
    if (view.work !== null) {
      await safeAudit(this.audit, this.logger, {
        userId: actorUserId,
        action: 'READ',
        entityType: 'Employee',
        entityId: employeeId,
        afterValue: {
          openWork: Object.fromEntries(
            OPEN_WORK_KINDS.map((kind) => [kind, view.work[kind].length]),
          ),
        },
        isSensitiveDataAccess: view.total > 0,
      });
    }
    return view;
  }

  private async read(employeeId: string) {
    const employee = await this.find(employeeId);
    const account = employee.user;
    if (account === null) {
      return {
        employeeId,
        fullName: employee.fullName,
        account: null,
        work: null,
        elsewhere: null,
        total: 0,
        recipients: [],
        history: [],
      };
    }
    const [work, elsewhere, recipients, history] = await Promise.all([
      this.repo.openWork(account.id),
      this.repo.workElsewhere(account.id),
      this.repo.recipients(account.id),
      this.repo.history(account.id),
    ]);
    return {
      employeeId,
      fullName: employee.fullName,
      account: { id: account.id, isActive: account.isActive },
      work,
      elsewhere,
      total: OPEN_WORK_KINDS.reduce((sum, kind) => sum + work[kind].length, 0),
      recipients,
      history: history.map((h) => ({
        id: h.id,
        toName: h.toNameShown,
        reason: h.reason,
        moved: movedCounts(h.moved),
        accountClosed: h.accountClosed,
        at: h.handedOverAt.toISOString(),
      })),
    };
  }

  async handOver(employeeId: string, dto: HandOverDto, actorUserId: string) {
    const employee = await this.find(employeeId);
    const account = employee.user;
    if (account === null) {
      throw new UnprocessableEntityException(
        refusal('LEAVING_NO_ACCOUNT', 'This employee has no account.'),
      );
    }
    const closing = dto.closeAccount === true && account.isActive;
    if (closing && account.id === actorUserId) {
      throw new UnprocessableEntityException(
        refusal(
          'CANNOT_DEACTIVATE_YOUR_OWN_ACCOUNT',
          'Refusing to deactivate your own administrator account.',
        ),
      );
    }
    const recipient = (await this.repo.recipients(account.id)).find(
      (u) => u.id === dto.toUserId,
    );
    if (recipient === undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'LEAVING_RECIPIENT_NOT_ACTIVE',
          'Choose another colleague whose account is active.',
        ),
      );
    }

    const move = async () => {
      const work = await this.repo.openWork(account.id);
      const sizes = OPEN_WORK_KINDS.map((kind) => work[kind].length);
      if (sizes.every((n) => n === 0)) {
        throw new UnprocessableEntityException(
          refusal(
            'LEAVING_NOTHING_OPEN',
            'Nothing is open in this employee’s name.',
          ),
        );
      }
      if (sizes.some((n) => n >= OPEN_WORK_READ_LIMIT)) {
        throw new UnprocessableEntityException(
          refusal(
            'LEAVING_TOO_MUCH_WORK',
            'More records of one kind than one act moves.',
            { الأقصى: OPEN_WORK_READ_LIMIT },
          ),
        );
      }
      return this.repo.handOver({
        employeeId,
        fromUserId: account.id,
        toUserId: recipient.id,
        fromNameShown: employee.fullName,
        toNameShown: recipient.fullName,
        reason: dto.reason,
        work,
        actorUserId,
        closeAccount: closing,
      });
    };
    const done = closing
      ? await whileAnotherAdministratorRemains(
          this.users,
          account.id,
          move,
          // The lock outlives the move it protects.
          HAND_OVER_TIMEOUT_MS + 15_000,
        )
      : await move();

    if (closing) {
      await safeAudit(this.audit, this.logger, {
        userId: actorUserId,
        action: 'UPDATE',
        entityType: 'User',
        entityId: account.id,
        beforeValue: { isActive: true },
        afterValue: { isActive: false },
      });
    }
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'EmployeeHandOver',
      entityId: done.id,
      afterValue: {
        employeeId,
        fromUserId: account.id,
        toUserId: recipient.id,
        moved: done.moved,
        accountClosed: closing,
        reason: dto.reason,
      },
    });
    // The other five kinds keep a history row of their own; these two have only the trail.
    for (const [entityType, ids] of [
      ['Complaint', done.moved.complaints],
      ['RFQ', done.moved.quoteRequests],
    ] as const) {
      for (const entityId of ids) {
        await safeAudit(this.audit, this.logger, {
          userId: actorUserId,
          action: 'UPDATE',
          entityType,
          entityId,
          beforeValue: { responsibleUserId: account.id },
          afterValue: {
            responsibleUserId: recipient.id,
            employeeHandOverId: done.id,
          },
        });
      }
    }
    if (closing) {
      await this.sessions.revokeAllForUser(account.id, 'admin_revoked');
    }
    return this.view(employeeId, actorUserId);
  }
}
