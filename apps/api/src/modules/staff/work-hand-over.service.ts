import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { HANDED_KINDS, type HandedKind } from '../../common/work-cover';
import {
  EmployeeLeavingRepository,
  type OpenWork,
  type OpenWorkItem,
} from '../../repositories/employee-leaving.repository';
import { UserRepository } from '../../repositories/user.repository';
import {
  type HandOverRow,
  WorkHandOverRepository,
} from '../../repositories/work-hand-over.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type { CreateWorkHandOverDto } from './dto/work-hand-over.dto';

/** Whoever moves a leaver's work hands over for a colleague who could not do it himself. */
const FOR_ANOTHER = 'employee.hand-over';
const LIST_TAKE = 200;

const text = (day: Date) => day.toISOString().slice(0, 10);

/**
 * ط١٧٨ (owner decision 253) — work handed to a colleague for an absence, from one day to another.
 *
 * ⛔ Nothing moves and no permission is given: for those days the colleague reads and works on these records as he does on
 * his own, by his own permissions and in his own name (`common/work-cover.ts`). When the last day passes, or whoever
 * handed it over is back, it is as it was. Whoever approves is still a different person from whoever asked, because both
 * are read from who acted.
 */
@Injectable()
export class WorkHandOverService {
  constructor(
    private readonly repo: WorkHandOverRepository,
    private readonly work: EmployeeLeavingRepository,
    private readonly users: UserRepository,
    private readonly audit: AuditService,
  ) {}

  async list(actor: AuthenticatedUser) {
    const mayForAnother = actor.permissions.has(FOR_ANOTHER);
    const rows = await this.repo.list(
      mayForAnother ? null : actor.id,
      LIST_TAKE,
    );
    const views = await this.views(rows, actor);
    return {
      today: text(todayInJordan()),
      mayForAnother,
      given: views.filter((v) => v.mine),
      received: views.filter((v) => v.toMe),
      others: views.filter((v) => !v.mine && !v.toMe),
    };
  }

  /** What may be handed over, and to whom. */
  async options(userId: string | undefined, actor: AuthenticatedUser) {
    const from = this.whose(userId, actor);
    if (!(await this.repo.exists(from))) {
      throw new NotFoundException('Employee not found.');
    }
    const [open, people] = await Promise.all([
      this.work.openWork(from),
      this.repo.colleagues(),
    ]);
    return {
      fromUserId: from,
      work: handed(open),
      colleagues: people.filter((p) => p.id !== from),
      people: actor.permissions.has(FOR_ANOTHER)
        ? people.map(({ id, name }) => ({ id, name }))
        : [],
    };
  }

  /** The records of one: read by who handed them over, by who has them in hand, and by who may hand over for others. */
  async records(id: string, actor: AuthenticatedUser) {
    const row = await this.reachable(id, actor);
    const open = handed(await this.work.openWork(row.fromUserId));
    const [view] = await this.views([row], actor);
    if (row.everything) return { ...view, work: open };
    const chosen = new Set(row.records.map((r) => `${r.kind}:${r.recordId}`));
    return {
      ...view,
      work: Object.fromEntries(
        HANDED_KINDS.map((kind) => [
          kind,
          open[kind].filter((i) => chosen.has(`${kind}:${i.id}`)),
        ]),
      ) as Record<HandedKind, OpenWorkItem[]>,
    };
  }

  async create(dto: CreateWorkHandOverDto, actor: AuthenticatedUser) {
    const fromUserId = this.whose(dto.fromUserId, actor);
    const startsOn = new Date(dto.startsOn);
    const endsOn = new Date(dto.endsOn);
    if (endsOn < startsOn) {
      throw new UnprocessableEntityException(
        refusal(
          'HAND_OVER_ENDS_BEFORE_IT_BEGINS',
          'The last day comes before the first.',
        ),
      );
    }
    if (endsOn < todayInJordan()) {
      throw new UnprocessableEntityException(
        refusal('HAND_OVER_IS_OVER', 'The last day has passed already.'),
      );
    }
    if (endsOn.getTime() - startsOn.getTime() > 366 * 86_400_000) {
      throw new UnprocessableEntityException(
        refusal(
          'HAND_OVER_TOO_LONG',
          'An absence is a year at the most. Whoever leaves hands his work over for good.',
        ),
      );
    }
    const people = await this.repo.colleagues();
    if (
      dto.toUserId === fromUserId ||
      !people.some((p) => p.id === dto.toUserId)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'HAND_OVER_NEEDS_A_COLLEAGUE',
          'Work is handed to a colleague whose account works today.',
        ),
      );
    }
    if (await this.repo.isAwayDuring(dto.toUserId, startsOn, endsOn)) {
      throw new UnprocessableEntityException(
        refusal(
          'HAND_OVER_COLLEAGUE_IS_AWAY',
          'The colleague handed all his own work over for some of these days.',
        ),
      );
    }
    const records = dto.everything
      ? []
      : await this.chosen(fromUserId, dto.records ?? []);
    const id = await this.repo.create(
      {
        fromUserId,
        toUserId: dto.toUserId,
        startsOn,
        endsOn,
        everything: dto.everything,
        note: dto.note || null,
        createdByUserId: actor.id,
      },
      records,
    );
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'WorkHandOver',
      entityId: id,
      afterValue: {
        fromUserId,
        toUserId: dto.toUserId,
        startsOn: dto.startsOn,
        endsOn: dto.endsOn,
        everything: dto.everything,
        records: records.length,
      },
    });
    return this.list(actor);
  }

  /** He is back before the last day. */
  async end(id: string, actor: AuthenticatedUser) {
    const row = await this.reachable(id, actor);
    if (row.fromUserId !== actor.id && !actor.permissions.has(FOR_ANOTHER)) {
      throw new ForbiddenException(
        refusal(
          'HAND_OVER_IS_ENDED_BY_ITS_OWNER',
          'Whoever handed the work over takes it back.',
        ),
      );
    }
    if (
      row.endsOn < todayInJordan() ||
      !(await this.repo.end(id, actor.id, new Date()))
    ) {
      throw new ConflictException(
        refusal('HAND_OVER_ALREADY_ENDED', 'It has ended already.'),
      );
    }
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'WorkHandOver',
      entityId: id,
      afterValue: { endedAt: new Date() },
    });
    return this.list(actor);
  }

  // ---- shared ---------------------------------------------------------------

  private whose(userId: string | undefined, actor: AuthenticatedUser): string {
    if (userId === undefined || userId === actor.id) return actor.id;
    if (actor.permissions.has(FOR_ANOTHER)) return userId;
    throw new ForbiddenException(
      refusal(
        'PERMISSION_IS_NOT_HELD',
        'Work of another employee is handed over by whoever may do it for him.',
      ),
    );
  }

  private async reachable(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<HandOverRow> {
    const row = await this.repo.find(id);
    if (
      row === null ||
      (row.fromUserId !== actor.id &&
        row.toUserId !== actor.id &&
        !actor.permissions.has(FOR_ANOTHER))
    ) {
      throw new NotFoundException('Hand-over not found.');
    }
    return row;
  }

  /** Each is his own open work; and the file of his own customer goes with a claim, a complaint or a request. */
  private async chosen(
    fromUserId: string,
    records: readonly { kind: HandedKind; recordId: string }[],
  ) {
    const open = handed(await this.work.openWork(fromUserId));
    const ids: Partial<Record<HandedKind, string[]>> = {};
    for (const { kind, recordId } of records) {
      if (!open[kind].some((i) => i.id === recordId)) {
        throw new UnprocessableEntityException(
          refusal(
            'HAND_OVER_RECORD_IS_NOT_HIS',
            'One of the chosen records is not open in his name any more.',
          ),
        );
      }
      (ids[kind] ??= []).push(recordId);
    }
    ids.customers = [
      ...(ids.customers ?? []),
      ...(await this.repo.customersOf(fromUserId, ids)),
    ];
    return HANDED_KINDS.flatMap((kind) =>
      [...new Set(ids[kind])].map((recordId) => ({ kind, recordId })),
    );
  }

  private async views(rows: readonly HandOverRow[], actor: AuthenticatedUser) {
    const today = todayInJordan();
    const names = await this.users.displayNamesForUserIds(
      rows.flatMap((r) => [
        r.fromUserId,
        r.toUserId,
        r.createdByUserId,
        r.endedByUserId,
      ]),
    );
    const name = (id: string | null) =>
      id === null ? null : (names.get(id) ?? null);
    return rows.map((r) => ({
      id: r.id,
      fromName: name(r.fromUserId),
      toName: name(r.toUserId),
      startsOn: text(r.startsOn),
      endsOn: text(r.endsOn),
      everything: r.everything,
      counts: Object.fromEntries(
        HANDED_KINDS.map((kind) => [
          kind,
          r.records.filter((x) => x.kind === kind).length,
        ]),
      ) as Record<HandedKind, number>,
      note: r.note,
      state:
        r.endedAt !== null || r.endsOn < today
          ? ('ENDED' as const)
          : r.startsOn > today
            ? ('TO_COME' as const)
            : ('RUNNING' as const),
      endedAt: r.endedAt?.toISOString() ?? null,
      endedByName: name(r.endedByUserId),
      // Said only where it was not himself.
      writtenByName:
        r.createdByUserId === r.fromUserId ? null : name(r.createdByUserId),
      mine: r.fromUserId === actor.id,
      toMe: r.toUserId === actor.id,
    }));
  }
}

const handed = (open: OpenWork): Record<HandedKind, OpenWorkItem[]> =>
  Object.fromEntries(HANDED_KINDS.map((kind) => [kind, open[kind]])) as Record<
    HandedKind,
    OpenWorkItem[]
  >;
