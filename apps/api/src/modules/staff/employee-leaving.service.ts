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
import {
  mayTake,
  movable,
  type CodedWork,
  type CodedWorkKind,
  type LeavingPerson,
} from './leaving-recipients.config';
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
 * Whom each of the four kinds goes to. A kind with a holder must be given one; a kind nobody may
 * take stays in his name, and is not a reason to keep the rest (owner decision 239).
 */
function codedRecipients(
  coded: readonly CodedWork[],
  chosen: Partial<Record<CodedWorkKind, string>>,
): Map<CodedWorkKind, LeavingPerson> {
  const to = new Map<CodedWorkKind, LeavingPerson>();
  for (const work of coded) {
    if (movable(work) === 0) continue;
    const id = chosen[work.kind];
    if (id === undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'LEAVING_KIND_RECIPIENT_MISSING',
          'Choose who takes each kind of work that needs a permission of its own.',
        ),
      );
    }
    const person = work.recipients.find((r) => r.id === id);
    if (person === undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'LEAVING_RECIPIENT_LACKS_CODE',
          'The colleague chosen for one kind may not take it.',
        ),
      );
    }
    to.set(work.kind, person);
  }
  return to;
}

/**
 * MODULE 16 item 15 — an employee leaves: everything open in his name is listed, passes on in one
 * act, and his account may be closed in the same act. Seven kinds go to one colleague; four go each
 * to a holder of their own permission (owner decision 239).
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
          openWork: Object.fromEntries<number>([
            ...OPEN_WORK_KINDS.map(
              (kind) => [kind, view.work[kind].length] as const,
            ),
            ...view.codedWork.map((c) => [c.kind, c.count] as const),
          ]),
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
        codedWork: [],
        total: 0,
        movable: 0,
        recipients: [],
        history: [],
      };
    }
    const [work, coded, recipients, history] = await Promise.all([
      this.repo.openWork(account.id),
      this.repo.codedWork(account.id),
      this.repo.recipients(account.id),
      this.repo.history(account.id),
    ]);
    const general = OPEN_WORK_KINDS.reduce((n, k) => n + work[k].length, 0);
    return {
      employeeId,
      fullName: employee.fullName,
      account: { id: account.id, isActive: account.isActive },
      work,
      codedWork: coded.map((c) => ({
        kind: c.kind,
        count: c.items.length,
        /** How many somebody may take today; the rest stay in his name and the screen says why. */
        movable: movable(c),
        recipients: c.recipients,
        staysBecause: c.staysBecause,
      })),
      total: coded.reduce((n, c) => n + c.items.length, general),
      movable: coded.reduce((n, c) => n + movable(c), general),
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
    const active = await this.repo.recipients(account.id);
    const general =
      dto.toUserId === undefined
        ? null
        : active.find((u) => u.id === dto.toUserId);
    const notActive = () =>
      new UnprocessableEntityException(
        refusal(
          'LEAVING_RECIPIENT_NOT_ACTIVE',
          'Choose another colleague whose account is active.',
        ),
      );
    if (general === undefined) throw notActive();

    const move = async () => {
      const [work, coded] = await Promise.all([
        this.repo.openWork(account.id),
        this.repo.codedWork(account.id),
      ]);
      const sizes = OPEN_WORK_KINDS.map((kind) => work[kind].length);
      const nothingGeneral = sizes.every((n) => n === 0);
      if (nothingGeneral && coded.every((c) => movable(c) === 0)) {
        throw new UnprocessableEntityException(
          refusal(
            'LEAVING_NOTHING_OPEN',
            'Nothing is open in this employee’s name.',
          ),
        );
      }
      if (
        [...sizes, ...coded.map((c) => c.items.length)].some(
          (n) => n >= OPEN_WORK_READ_LIMIT,
        )
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'LEAVING_TOO_MUCH_WORK',
            'More records of one kind than one act moves.',
            { الأقصى: OPEN_WORK_READ_LIMIT },
          ),
        );
      }
      if (!nothingGeneral && general === null) throw notActive();
      const to = codedRecipients(coded, dto.recipients ?? {});
      return this.repo.handOver({
        employeeId,
        fromUserId: account.id,
        fromNameShown: employee.fullName,
        general: nothingGeneral ? null : general,
        coded: to,
        reason: dto.reason,
        work,
        codedWork: coded.map((c) => ({
          ...c,
          // An access review about its own new reviewer stays where it is.
          items: c.items.filter((i) => mayTake(i, to.get(c.kind)?.id ?? '')),
        })),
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
    for (const row of done) {
      await safeAudit(this.audit, this.logger, {
        userId: actorUserId,
        action: 'CREATE',
        entityType: 'EmployeeHandOver',
        entityId: row.id,
        afterValue: {
          employeeId,
          fromUserId: account.id,
          toUserId: row.to.id,
          moved: row.moved,
          accountClosed: closing,
          reason: dto.reason,
        },
      });
      // The other five kinds keep a history row of their own; these have only the trail.
      for (const [entityType, ids] of [
        ['Complaint', row.moved.complaints],
        ['RFQ', row.moved.quoteRequests],
        ['ScreeningMatch', row.moved.screeningCases],
        ['DataSubjectRequest', row.moved.dataSubjectRequests],
        ['ComplianceCalendarItem', row.moved.calendarItems],
        ['AccessRecertificationItem', row.moved.accessReviews],
      ] as const) {
        for (const entityId of ids) {
          await safeAudit(this.audit, this.logger, {
            userId: actorUserId,
            action: 'UPDATE',
            entityType,
            entityId,
            beforeValue: { responsibleUserId: account.id },
            afterValue: {
              responsibleUserId: row.to.id,
              employeeHandOverId: row.id,
            },
          });
        }
      }
    }
    if (closing) {
      await this.sessions.revokeAllForUser(account.id, 'admin_revoked');
    }
    return this.view(employeeId, actorUserId);
  }
}
