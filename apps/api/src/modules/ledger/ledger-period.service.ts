import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { JournalRequest, LedgerYear } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { JournalRepository } from '../../repositories/journal.repository';
import {
  dayBefore,
  lastDayOf,
  LedgerPeriodRepository,
  monthOf,
  type Closed,
} from '../../repositories/ledger-period.repository';
import { LedgerPostingRepository } from '../../repositories/ledger-posting.repository';
import { LedgerReportRepository } from '../../repositories/ledger-report.repository';
import { LedgerSetupRepository } from '../../repositories/ledger-setup.repository';
import { StaffRepository } from '../../repositories/staff.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { calendarDay, isoDay } from '../finance/money-day';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type {
  CloseMonthDto,
  CloseYearDto,
  DeclareYearDto,
  ReopenDto,
} from './dto/ledger.dto';

const monthText = (day: Date) => isoDay(day).slice(0, 7);
const after = (a: Date, b: Date) => a.getTime() > b.getTime();

/** MODULE 14 items 5 and 7 — periods open and closed, and the financial years the office declares. */
@Injectable()
export class LedgerPeriodService {
  constructor(
    private readonly repo: LedgerPeriodRepository,
    private readonly journal: JournalRepository,
    private readonly setup: LedgerSetupRepository,
    private readonly posting: LedgerPostingRepository,
    private readonly reports: LedgerReportRepository,
    private readonly staff: StaffRepository,
    private readonly audit: AuditService,
  ) {}

  async overview() {
    const { waiting } = await this.posting.catchUp();
    const today = todayInJordan();
    const [years, events, byMonth, closedByEntry, asked] = await Promise.all([
      this.setup.years(),
      this.setup.periodEvents(),
      this.setup.entriesByMonth(),
      this.repo.yearsClosedByAnEntry(),
      this.journal.reopeningThatWaits(),
    ]);
    const until = events[0]?.closedThrough ?? null;
    const names = await this.staff.userNames([
      ...events.flatMap((e) => [
        e.actedByUserId,
        e.request?.requestedByUserId ?? null,
      ]),
      asked?.requestedByUserId ?? null,
      ...years.map((y) => y.declaredByUserId),
    ]);
    const waitingIn = new Map<string, number>();
    for (const w of waiting) {
      const month = monthText(w.parts[0].occurredOn);
      waitingIn.set(month, (waitingIn.get(month) ?? 0) + 1);
    }
    const entriesIn = new Map(
      byMonth.map((m) => [monthText(m.month), m.entries]),
    );
    const first = [
      ...years.map((y) => y.startsOn),
      ...byMonth.map((m) => m.month),
      ...waiting.map((w) => w.parts[0].occurredOn),
      today,
    ].reduce((a, b) => (after(a, b) ? b : a));
    const months: {
      month: string;
      closed: boolean;
      ended: boolean;
      entries: number;
      waiting: number;
      /** The last month of a financial year is closed with the year. */
      closesYearId: string | null;
    }[] = [];
    for (
      let m = monthOf(today);
      !after(monthOf(first), m);
      m = monthOf(dayBefore(m))
    ) {
      const month = monthText(m);
      const last = lastDayOf(m);
      months.push({
        month,
        closed: until !== null && !after(last, until),
        ended: after(today, last),
        entries: entriesIn.get(month) ?? 0,
        waiting: waitingIn.get(month) ?? 0,
        closesYearId:
          years.find((y) => y.endsOn.getTime() === last.getTime())?.id ?? null,
      });
    }
    return {
      closedThrough: until && isoDay(until),
      years: await Promise.all(
        years.map(async (y) => ({
          id: y.id,
          startsOn: isoDay(y.startsOn),
          endsOn: isoDay(y.endsOn),
          commissionBasis: y.commissionBasis,
          declaredByName: names.get(y.declaredByUserId) ?? null,
          ended: after(today, y.endsOn),
          closed: isClosed(y, until, closedByEntry),
          /** Nothing is written in it yet, so a mistake in its days or its basis can be taken back. */
          canBeWithdrawn: !(await this.setup.yearHasEntries(y)),
        })),
      ),
      months,
      history: events.map((e) => ({
        id: e.id,
        action: e.action,
        month: monthText(e.month),
        reason: e.reason,
        actedAt: e.actedAt.toISOString(),
        actedByName: names.get(e.actedByUserId) ?? null,
        /** Who asked for it, where a second person agreed. */
        askedByName: e.request
          ? (names.get(e.request.requestedByUserId) ?? null)
          : null,
      })),
      /** A reopening that waits for its second person. */
      reopening: asked && {
        id: asked.id,
        month: monthText(asked.entryDate),
        reason: asked.description,
        askedAt: asked.requestedAt.toISOString(),
        askedByName: names.get(asked.requestedByUserId) ?? null,
      },
    };
  }

  async declareYear(dto: DeclareYearDto, actor: AuthenticatedUser) {
    const startsOn = calendarDay(dto.startsOn);
    const endsOn = calendarDay(dto.endsOn);
    const longest = new Date(
      Date.UTC(
        startsOn.getUTCFullYear() + 2,
        startsOn.getUTCMonth(),
        startsOn.getUTCDate(),
      ),
    );
    if (
      !after(endsOn, startsOn) ||
      !after(longest, endsOn) ||
      // A month is closed whole, and the last one is closed with its year.
      endsOn.getTime() !== lastDayOf(endsOn).getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_YEAR_DAYS_ARE_WRONG',
          'A financial year ends on the last day of a month, after it begins and less than two years after it.',
        ),
      );
    }
    const years = await this.setup.years();
    if (
      years.some(
        (y) => !after(y.startsOn, endsOn) && !after(startsOn, y.endsOn),
      )
    ) {
      throw new ConflictException(
        refusal(
          'LEDGER_YEAR_OVERLAPS',
          'Another declared financial year has some of these days.',
        ),
      );
    }
    const row = await this.setup.declareYear({
      startsOn,
      endsOn,
      commissionBasis: dto.commissionBasis,
      declaredByUserId: actor.id,
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'LedgerYear',
      entityId: row.id,
      afterValue: { ...dto },
    });
    await this.posting.catchUp();
    return this.overview();
  }

  async withdrawYear(id: string, actor: AuthenticatedUser) {
    const year = await this.year(id);
    if (await this.setup.yearHasEntries(year)) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_YEAR_HAS_ENTRIES',
          'Entries are written in this year: its days and the basis of its commission stay.',
        ),
      );
    }
    await this.setup.withdrawYear(id);
    await this.audit.record({
      userId: actor.id,
      action: 'DELETE',
      entityType: 'LedgerYear',
      entityId: id,
      beforeValue: {
        startsOn: isoDay(year.startsOn),
        endsOn: isoDay(year.endsOn),
        commissionBasis: year.commissionBasis,
      },
    });
    return this.overview();
  }

  async closeMonth(dto: CloseMonthDto, actor: AuthenticatedUser) {
    await this.posting.catchUp();
    const month = calendarDay(`${dto.month}-01`);
    const last = lastDayOf(month);
    if (!after(todayInJordan(), last)) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_MONTH_HAS_NOT_ENDED',
          'A month is closed once it has ended.',
        ),
      );
    }
    const until = await this.setup.closedThrough();
    if (until !== null && !after(last, until)) {
      throw new ConflictException(
        refusal('LEDGER_MONTH_IS_CLOSED', 'This month is closed already.'),
      );
    }
    if (until !== null && dayBefore(month).getTime() !== until.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_MONTHS_CLOSE_IN_ORDER',
          'Months are closed one after the other. Close the earlier one first.',
        ),
      );
    }
    const years = await this.setup.years();
    // A month closes everything before it, so a year that ended by then is closed first, by its own act.
    const closed = await this.repo.yearsClosedByAnEntry();
    if (
      years.some((y) => !after(y.endsOn, last) && !isClosed(y, until, closed))
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_MONTH_CLOSES_WITH_ITS_YEAR',
          'A financial year ends in this month or before it. Close the year, and this month closes with it.',
        ),
      );
    }
    this.done(
      await this.repo.closeMonth({
        month,
        closedThrough: until,
        reason: dto.reason ?? null,
        byUserId: actor.id,
      }),
    );
    await this.record(actor, 'CLOSE', dto.month, dto.reason);
    return this.overview();
  }

  async closeYear(id: string, dto: CloseYearDto, actor: AuthenticatedUser) {
    await this.posting.catchUp();
    const year = await this.year(id);
    const [until, years, closed] = await Promise.all([
      this.setup.closedThrough(),
      this.setup.years(),
      this.repo.yearsClosedByAnEntry(),
    ]);
    if (isClosed(year, until, closed)) {
      throw new ConflictException(
        refusal('LEDGER_YEAR_IS_CLOSED', 'This year is closed already.'),
      );
    }
    if (!after(todayInJordan(), year.endsOn)) {
      throw new UnprocessableEntityException(
        refusal('LEDGER_YEAR_HAS_NOT_ENDED', 'This year has not ended yet.'),
      );
    }
    if (
      years.some(
        (y) => after(year.endsOn, y.endsOn) && !isClosed(y, until, closed),
      )
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_EARLIER_YEAR_IS_OPEN',
          'An earlier financial year is still open. Close it first.',
        ),
      );
    }
    if (
      until !== null &&
      dayBefore(monthOf(year.endsOn)).getTime() !== until.getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_MONTHS_CLOSE_IN_ORDER',
          'Close the earlier months of the year first.',
        ),
      );
    }
    const accounts = await this.setup.accounts();
    const equity = accounts.find((a) => a.id === dto.equityAccountId);
    if (
      !equity ||
      equity.kind !== 'EQUITY' ||
      equity.retiredAt !== null ||
      accounts.some((a) => a.parentId === equity.id)
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_YEAR_CLOSES_TO_EQUITY',
          'The result of a year goes to an equity account in force that takes entries.',
        ),
      );
    }
    this.done(
      await this.repo.closeYear({
        year,
        equityAccountId: equity.id,
        closedThrough: until,
        reason: dto.reason ?? null,
        byUserId: actor.id,
      }),
    );
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'LedgerYear',
      entityId: id,
      afterValue: {
        closed: true,
        equityAccountId: equity.id,
        reason: dto.reason ?? null,
      },
    });
    return this.overview();
  }

  /** Owner decision 252/14-أ — one person asks with a reason, and the month opens when a second one agrees. */
  async askReopening(dto: ReopenDto, actor: AuthenticatedUser) {
    const until = await this.setup.closedThrough();
    if (until === null || monthText(until) !== dto.month) throw onlyTheLast();
    let asked: JournalRequest;
    try {
      asked = await this.journal.askReopening({
        entryDate: until,
        description: dto.reason,
        requestedByUserId: actor.id,
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          refusal(
            'LEDGER_REOPENING_ALREADY_ASKED',
            'Reopening a month was asked for already and waits for an answer.',
          ),
        );
      }
      throw err;
    }
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'JournalRequest',
      entityId: asked.id,
      afterValue: { kind: 'REOPEN', month: dto.month, description: dto.reason },
    });
    return this.overview();
  }

  /** The second person agreed. What it does to the year and the month is one transaction with the answer. */
  async reopen(
    asked: Pick<JournalRequest, 'id' | 'entryDate' | 'description'>,
    answer: { decisionReason: string | null; combinedDutyActId: string | null },
    actor: AuthenticatedUser,
  ): Promise<'reopened' | 'already_decided'> {
    const done = await this.repo.reopen({
      requestId: asked.id,
      closedThrough: asked.entryDate,
      reason: asked.description,
      byUserId: actor.id,
      ...answer,
    });
    // Another month was closed since, or this one was opened: the request asks for something that is no more.
    if (done === 'changed') throw onlyTheLast();
    if (done === 'reopened') {
      await this.record(
        actor,
        'REOPEN',
        monthText(asked.entryDate),
        asked.description,
      );
    }
    return done;
  }

  private done(result: Closed): void {
    if (result.outcome === 'changed') throw changedMeanwhile();
    if (result.outcome === 'waiting') {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_CLOSING_WITH_WAITING_NEEDS_A_REASON',
          `${result.count} movements of this period have no entry yet. Say why it is closed all the same.`,
          { العدد: result.count },
        ),
      );
    }
  }

  private async year(id: string): Promise<LedgerYear> {
    const year = (await this.setup.years()).find((y) => y.id === id);
    if (!year) throw new NotFoundException('Financial year not found.');
    return year;
  }

  private record(
    actor: AuthenticatedUser,
    action: 'CLOSE' | 'REOPEN',
    month: string,
    reason?: string,
  ) {
    return this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'LedgerPeriodEvent',
      entityId: actor.organizationId,
      afterValue: { act: action, month, reason: reason ?? null },
    });
  }
}

/** Closed by its own entry; or, where it had neither income nor expense, by the closing of its last month. */
export const isClosed = (
  y: Pick<LedgerYear, 'id' | 'endsOn'>,
  closedThrough: Date | null,
  closedByEntry: ReadonlySet<string>,
) =>
  closedByEntry.has(y.id) ||
  (closedThrough !== null && !after(y.endsOn, closedThrough));

const onlyTheLast = () =>
  new UnprocessableEntityException(
    refusal(
      'LEDGER_ONLY_LAST_MONTH_REOPENS',
      'Only the last closed month is reopened.',
    ),
  );

const changedMeanwhile = () =>
  new ConflictException(
    refusal(
      'LEDGER_PERIOD_CHANGED_MEANWHILE',
      'Somebody closed or reopened a month since this was read. Read it again.',
    ),
  );
