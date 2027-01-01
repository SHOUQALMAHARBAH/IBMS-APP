import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import type { PrivacyRoundKind, PrivacyRoundResult } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { type Paginated, pageWindow } from '../../common/pagination';
import { PrivacyProgramRepository } from '../../repositories/privacy-program.repository';
import { UserRepository } from '../../repositories/user.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  dayFromIso,
  isoDay,
} from '../regulatory-returns/regulatory-returns.config';
import {
  notAfterToday,
  todayInJordan,
} from '../regulatory-returns/regulatory-shared';
import { SlaTimerService } from '../sla/sla-timer.service';
import type { RecordRoundDto } from './dto/privacy-program.dto';
import {
  type DueState,
  dueState,
  PRIVACY_ROUNDS,
  type RoundUnit,
} from './privacy-program.config';

interface Named {
  id: string;
  name: string | null;
  nameAr: string | null;
}

type Place = Named & { createdAt?: Date };

export interface RoundPlaceView {
  /** The branch or the department; null when the office does it once. */
  id: string | null;
  name: string | null;
  last: {
    doneOn: string;
    result: PrivacyRoundResult;
    by: string | null;
  } | null;
  dueOn: string | null;
  state: DueState;
}

export interface RoundView {
  kind: PrivacyRoundKind;
  unit: RoundUnit;
  /** The nearest day among its places, and its state. */
  dueOn: string | null;
  state: DueState;
  places: RoundPlaceView[];
}

const SOONEST: Record<DueState, number> = {
  LATE: 0,
  TODAY: 1,
  COMING: 2,
  NO_PERIOD: 3,
};

const bySoonest = (
  a: { state: DueState; dueOn: string | null },
  b: { state: DueState; dueOn: string | null },
): number =>
  SOONEST[a.state] - SOONEST[b.state] ||
  (a.dueOn ?? '').localeCompare(b.dueOn ?? '');

const nameOf = (one: Named): string | null => one.nameAr ?? one.name;

/** What an office does again and again for its privacy programme: what was done, and when the next is due. */
@Injectable()
export class PrivacyRoundService {
  constructor(
    private readonly program: PrivacyProgramRepository,
    private readonly users: UserRepository,
    private readonly sla: SlaTimerService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<{
    rounds: RoundView[];
    due: number;
    branches: { id: string; name: string | null }[];
    departments: { id: string; name: string | null }[];
  }> {
    const today = todayInJordan();
    const todayText = isoDay(today);
    const [branches, departments, lasts, since] = await Promise.all([
      this.program.branches(),
      this.program.departments(),
      this.program.lastRounds(),
      this.program.askedSince(PRIVACY_ROUNDS.map((r) => r.workflow)),
    ]);
    const names = await this.users.displayNamesForUserIds(
      lasts.map((l) => l.recordedByUserId),
    );
    const open: Record<RoundUnit, Place[]> = {
      BRANCH: branches.filter((b) => b.deactivatedAt === null),
      DEPARTMENT: departments.filter((d) => d.deactivatedAt === null),
      OFFICE: [],
    };

    const rounds = await Promise.all(
      PRIVACY_ROUNDS.map(async ({ kind, workflow, unit }) => {
        const next = await this.sla.officeDuration(workflow);
        const asked = since.get(workflow) ?? new Date();
        const ofKind = lasts.filter((l) => l.kind === kind);
        const places: (Place | null)[] =
          open[unit].length > 0 ? open[unit] : [null];
        const views = places.map((place): RoundPlaceView => {
          const last = ofKind
            .filter((l) =>
              place === null
                ? true
                : (unit === 'BRANCH' ? l.place : l.departmentId) === place.id,
            )
            .sort((a, b) => b.doneOn.getTime() - a.doneOn.getTime())[0];
          // Never done: counted from the day it was first asked of this place, so that an office is
          // not late on the day it opens.
          const started =
            place?.createdAt && place.createdAt > asked
              ? place.createdAt
              : asked;
          const dueOn = next
            ? isoDay(
                todayInJordan(next(last?.doneOn ?? todayInJordan(started))),
              )
            : null;
          return {
            id: place?.id ?? null,
            name: place ? nameOf(place) : null,
            last: last
              ? {
                  doneOn: isoDay(last.doneOn),
                  result: last.result,
                  by: names.get(last.recordedByUserId) ?? null,
                }
              : null,
            dueOn,
            state: dueState(dueOn, todayText),
          };
        });
        views.sort(bySoonest);
        return {
          kind,
          unit,
          dueOn: views[0].dueOn,
          state: views[0].state,
          places: views,
        };
      }),
    );
    rounds.sort(bySoonest);
    return {
      rounds,
      due: dueIn(rounds),
      branches: open.BRANCH.map((b) => ({ id: b.id, name: nameOf(b) })),
      departments: open.DEPARTMENT.map((d) => ({ id: d.id, name: nameOf(d) })),
    };
  }

  async countDue(): Promise<number> {
    return (await this.list()).due;
  }

  async history(
    kind: PrivacyRoundKind,
    page?: number,
  ): Promise<
    Paginated<{
      id: string;
      doneOn: string;
      place: string | null;
      result: PrivacyRoundResult;
      findings: string | null;
      actionTaken: string | null;
      by: string | null;
    }>
  > {
    const window = pageWindow(page, 10);
    const [{ rows, total }, branches, departments] = await Promise.all([
      this.program.rounds(kind, window),
      this.program.branches(),
      this.program.departments(),
    ]);
    const names = await this.users.displayNamesForUserIds(
      rows.map((r) => r.recordedByUserId),
    );
    const placeName = new Map(
      [...branches, ...departments].map((one) => [one.id, nameOf(one)]),
    );
    return {
      items: rows.map((r) => ({
        id: r.id,
        doneOn: isoDay(r.doneOn),
        place: placeName.get(r.departmentId ?? r.place ?? '') ?? null,
        result: r.result,
        findings: r.findings,
        actionTaken: r.actionTaken,
        by: names.get(r.recordedByUserId) ?? null,
      })),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  async record(
    dto: RecordRoundDto,
    actor: AuthenticatedUser,
  ): Promise<{ id: string }> {
    const doneOn = dayFromIso(dto.doneOn);
    notAfterToday(doneOn, todayInJordan());
    if (dto.result === 'FAULT_FOUND' && !dto.findings) {
      throw new UnprocessableEntityException(
        refusal(
          'PRIVACY_ROUND_FAULT_NEEDS_FINDINGS',
          'A fault was found: write what it is.',
        ),
      );
    }
    const unit = PRIVACY_ROUNDS.find((r) => r.kind === dto.kind)!.unit;
    const departmentId =
      unit === 'DEPARTMENT'
        ? chosen(await this.program.departments(), dto.departmentId)
        : null;
    if (departmentId === undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'PRIVACY_ROUND_NEEDS_A_DEPARTMENT',
          'Choose the department whose records were reviewed.',
        ),
      );
    }
    // The branch's id, so that a branch renamed later keeps its rounds.
    const place =
      unit === 'BRANCH'
        ? chosen(await this.program.branches(), dto.branchId)
        : null;
    if (place === undefined) {
      throw new UnprocessableEntityException(
        refusal(
          'PRIVACY_ROUND_NEEDS_A_BRANCH',
          'Choose the branch that was inspected.',
        ),
      );
    }
    const row = await this.program.recordRound({
      kind: dto.kind,
      doneOn,
      departmentId,
      place,
      result: dto.result,
      findings: dto.findings ?? null,
      actionTaken: dto.actionTaken ?? null,
      recordedByUserId: actor.id,
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'PrivacyRound',
      entityId: row.id,
      afterValue: { kind: dto.kind, doneOn: dto.doneOn, result: dto.result },
    });
    return row;
  }
}

/**
 * The place that was chosen, or `undefined` when none was. An office with no branches, or no departments,
 * does the round once for the whole office: `null`.
 */
function chosen(
  all: { id: string; deactivatedAt: Date | null }[],
  id: string | undefined,
): string | null | undefined {
  const open = all.filter((one) => one.deactivatedAt === null);
  if (open.length === 0) return null;
  return open.find((one) => one.id === id)?.id;
}

/** How many places wait for a round that is late or due today. */
function dueIn(rounds: readonly RoundView[]): number {
  return rounds
    .flatMap((r) => r.places)
    .filter((p) => p.state === 'LATE' || p.state === 'TODAY').length;
}
