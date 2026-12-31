import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { combinedDutyActView } from '../../common/duty-segregation.view';
import { compareMoney, formatMoney, sumMoney } from '../../common/money.util';
import { pageWindow } from '../../common/pagination';
import {
  JournalRepository,
  type EntryRow,
  type RequestRow,
  type WhyNotReversed,
} from '../../repositories/journal.repository';
import { LedgerPostingRepository } from '../../repositories/ledger-posting.repository';
import { LedgerSetupRepository } from '../../repositories/ledger-setup.repository';
import { StaffRepository } from '../../repositories/staff.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { calendarDay, isoDay, moneyDay } from '../finance/money-day';
import type {
  AskEntryDto,
  AskReversalDto,
  DecideRequestDto,
  EntriesQueryDto,
  RequestsQueryDto,
} from './dto/ledger.dto';
import { LedgerPartiesService } from './ledger-parties.service';
import { accountRef } from './posting-rule.service';

export const entryNumber = (e: {
  id: string;
  series: 'GENERAL' | 'LIFE';
  year: number;
  number: number;
}) => ({ id: e.id, series: e.series, year: e.year, sequence: e.number });

/** «2026/14» or «14». */
const ENTRY_NUMBER = /^(?:(\d{4})\/)?(\d{1,9})$/;

/** MODULE 14 items 3 and 4 — the journal, and what a person writes into it with a second person's word. */
@Injectable()
export class JournalService {
  constructor(
    private readonly repo: JournalRepository,
    private readonly posting: LedgerPostingRepository,
    private readonly setup: LedgerSetupRepository,
    private readonly parties: LedgerPartiesService,
    private readonly dutySegregation: DutySegregationService,
    private readonly staff: StaffRepository,
    private readonly audit: AuditService,
  ) {}

  async entries(q: EntriesQueryDto) {
    await this.posting.catchUp();
    const window = pageWindow(q.page, q.pageSize);
    const asked = q.search ? ENTRY_NUMBER.exec(q.search) : null;
    if (q.search && !asked) {
      return { items: [], total: 0, page: 0, pageSize: window.pageSize };
    }
    const { rows, total } = await this.repo.entries(
      {
        from: q.from ? calendarDay(q.from) : undefined,
        to: q.to ? calendarDay(q.to) : undefined,
        series: q.series,
        kind: q.kind,
        eventKind: q.eventKind,
        accountId: q.accountId,
        customerId: q.customerId,
        insurerId: q.insurerId,
        sourceId: q.sourceId,
        number: asked
          ? {
              number: Number(asked[2]),
              ...(asked[1] ? { year: Number(asked[1]) } : {}),
            }
          : undefined,
      },
      { skip: window.skip, take: window.take },
    );
    return {
      items: await this.entryViews(rows),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  async entry(id: string) {
    const row = await this.repo.entry(id);
    if (!row) throw new NotFoundException('Entry not found.');
    const [view] = await this.entryViews([row]);
    return view;
  }

  async requests(q: RequestsQueryDto) {
    const window = pageWindow(q.page, q.pageSize);
    const waiting = q.state !== 'answered';
    const { rows, counts } = await this.repo.requests({
      waiting,
      only: q.only,
      skip: window.skip,
      take: window.take,
    });
    return {
      items: await this.requestViews(rows),
      total: q.only ? rows.length : waiting ? counts.waiting : counts.answered,
      page: window.page,
      pageSize: window.pageSize,
      counts,
    };
  }

  /** An entry for what the system does not record: rent, salaries. It is posted when a second person agrees. */
  async ask(dto: AskEntryDto, actor: AuthenticatedUser) {
    const entryDate = moneyDay(dto.entryDate);
    await this.isOpen(entryDate);
    const sides = dto.lines.map((l) => ({
      accountId: l.accountId,
      debit: l.debit ?? '0',
      credit: l.credit ?? '0',
    }));
    for (const l of sides) {
      const filled = [l.debit, l.credit].filter(
        (x) => compareMoney(x, '0') > 0,
      );
      if (filled.length !== 1) {
        throw new UnprocessableEntityException(
          refusal(
            'LEDGER_LINE_HAS_ONE_SIDE',
            'Each line has an amount on one side: debit or credit.',
          ),
        );
      }
    }
    const debit = sumMoney(sides.map((l) => l.debit));
    const credit = sumMoney(sides.map((l) => l.credit));
    if (compareMoney(debit, credit) !== 0) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_ENTRY_DOES_NOT_BALANCE',
          `The debit side is ${formatMoney(debit)} and the credit side is ${formatMoney(credit)}.`,
          { المدين: formatMoney(debit), الدائن: formatMoney(credit) },
        ),
      );
    }
    const accounts = await this.setup.accounts();
    for (const { accountId } of sides) {
      const account = accounts.find((a) => a.id === accountId);
      if (!account) throw new NotFoundException('Account not found.');
      if (
        account.retiredAt ||
        accounts.some((a) => a.parentId === account.id)
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'LEDGER_ACCOUNT_TAKES_NO_ENTRIES',
            'This account is retired, or it only gathers the accounts under it.',
            { الحساب: `${account.code} ${account.nameAr}` },
          ),
        );
      }
    }
    const row = await this.repo.askManual({
      series: dto.series,
      entryDate,
      description: dto.description,
      requestedByUserId: actor.id,
      lines: sides,
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'JournalRequest',
      entityId: row.id,
      afterValue: {
        kind: 'MANUAL',
        entryDate: dto.entryDate,
        amount: formatMoney(debit),
        description: dto.description,
      },
    });
    return this.requestView(row.id);
  }

  async askReversal(
    entryId: string,
    dto: AskReversalDto,
    actor: AuthenticatedUser,
  ) {
    const entry = await this.repo.entry(entryId);
    if (!entry) throw new NotFoundException('Entry not found.');
    const entryDate = moneyDay(dto.entryDate);
    if (entryDate.getTime() < entry.entryDate.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_REVERSAL_BEFORE_ITS_ENTRY',
          'A reversal is dated on the day of its entry or after it.',
          { التاريخ: isoDay(entry.entryDate) },
        ),
      );
    }
    await this.isOpen(entryDate);
    let done: Awaited<ReturnType<JournalRepository['askReversal']>>;
    try {
      done = await this.repo.askReversal({
        entryId,
        entryDate,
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
            'LEDGER_REVERSAL_ALREADY_ASKED',
            'Reversing this entry was asked for already and waits for an answer.',
          ),
        );
      }
      throw err;
    }
    if (done.outcome === 'refused') throw notReversed(done.why);
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'JournalRequest',
      entityId: done.row.id,
      customerId: entry.customerId ?? undefined,
      afterValue: { kind: 'REVERSAL', entryId, description: dto.reason },
    });
    return this.requestView(done.row.id);
  }

  async decide(id: string, dto: DecideRequestDto, actor: AuthenticatedUser) {
    const row = await this.repo.request(id);
    if (!row) throw new NotFoundException('Request not found.');
    if (row.decision !== null) throw alreadyAnswered();
    if (dto.decision === 'REFUSED' && !dto.decisionReason) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_REFUSAL_NEEDS_A_REASON',
          'A refusal says why, or whoever asked does not know what to do next.',
        ),
      );
    }
    if (dto.decision === 'APPROVED') {
      await this.isOpen(row.entryDate);
      const retired = row.lines.find((l) => l.account.retiredAt !== null);
      if (retired) {
        throw new UnprocessableEntityException(
          refusal(
            'LEDGER_ACCOUNT_TAKES_NO_ENTRIES',
            'An account it names was retired since it was asked for.',
            { الحساب: `${retired.account.code} ${retired.account.nameAr}` },
          ),
        );
      }
    }
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'JournalRequest_maker_checker_distinct',
      makerId: row.requestedByUserId,
      checkerId: actor.id,
      entityId: id,
      context: 'JournalRequest.decide',
      actorUserId: actor.id,
      reason: dto.combinedDutyReason,
    });
    const done = await this.repo.decide({
      id,
      decision: dto.decision,
      decisionReason: dto.decisionReason ?? null,
      decidedByUserId: actor.id,
      combinedDutyActId,
    });
    if (done.outcome === 'already_decided') throw alreadyAnswered();
    if (done.outcome === 'refused') throw notReversed(done.why);
    await this.audit.record({
      userId: actor.id,
      action: dto.decision === 'APPROVED' ? 'APPROVE' : 'UPDATE',
      entityType: 'JournalRequest',
      entityId: id,
      customerId: row.reversesEntry?.customerId ?? undefined,
      afterValue: {
        decision: dto.decision,
        decisionReason: dto.decisionReason ?? null,
      },
    });
    // A movement whose entry was reversed goes to the accounts its rule names today.
    await this.posting.catchUp();
    return this.requestView(id);
  }

  private async isOpen(day: Date): Promise<void> {
    const until = await this.setup.closedThrough();
    if (until !== null && day.getTime() <= until.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_PERIOD_IS_CLOSED',
          `The ledger is closed through ${isoDay(until)}.`,
          { التاريخ: isoDay(until) },
        ),
      );
    }
  }

  private async requestView(id: string) {
    const [view] = await this.requestViews([(await this.repo.request(id))!]);
    return view;
  }

  async entryViews(rows: readonly EntryRow[]) {
    const [parties, names] = await Promise.all([
      this.parties.of(rows),
      this.staff.userNames(rows.map((r) => r.recordedByUserId)),
    ]);
    return rows.map((r) => ({
      ...entryNumber(r),
      kind: r.kind,
      eventKind: r.eventKind,
      sourceId: r.sourceId,
      entryDate: isoDay(r.entryDate),
      occurredOn: isoDay(r.occurredOn),
      description:
        r.kind === 'MANUAL' ? (r.request?.description ?? null) : null,
      reversalReason:
        r.kind === 'REVERSAL' ? (r.request?.description ?? null) : null,
      yearEndsOn: r.ledgerYear ? isoDay(r.ledgerYear.endsOn) : null,
      reverses: r.reversesEntry && entryNumber(r.reversesEntry),
      reversedBy: r.reversedBy && entryNumber(r.reversedBy),
      ...parties(r),
      total: formatMoney(sumMoney(r.lines.map((l) => l.debit))),
      lines: r.lines.map(lineView),
      recordedAt: r.recordedAt.toISOString(),
      /** Null for what the system posted by itself. */
      recordedByName: r.recordedByUserId
        ? (names.get(r.recordedByUserId) ?? null)
        : null,
    }));
  }

  private async requestViews(rows: readonly RequestRow[]) {
    const names = await this.staff.userNames(
      rows.flatMap((r) => [r.requestedByUserId, r.decidedByUserId]),
    );
    const reversed = await this.entryViews(
      rows.flatMap((r) => (r.reversesEntry ? [r.reversesEntry] : [])),
    );
    const byId = new Map(reversed.map((e) => [e.id, e]));
    const name = (id: string | null) => (id ? (names.get(id) ?? null) : null);
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      series: r.series,
      entryDate: isoDay(r.entryDate),
      description: r.description,
      lines: r.lines.map((l) => ({
        account: accountRef(l.account),
        debit: formatMoney(l.debit),
        credit: formatMoney(l.credit),
      })),
      total: formatMoney(sumMoney(r.lines.map((l) => l.debit))),
      reversesEntry: r.reversesEntryId
        ? (byId.get(r.reversesEntryId) ?? null)
        : null,
      entries: r.entries.map(entryNumber),
      requestedAt: r.requestedAt.toISOString(),
      requestedByUserId: r.requestedByUserId,
      requestedByName: name(r.requestedByUserId),
      decision: r.decision,
      decisionReason: r.decisionReason,
      decidedAt: r.decidedAt?.toISOString() ?? null,
      decidedByName: name(r.decidedByUserId),
      combinedDutyAct: combinedDutyActView(r.combinedDutyAct),
    }));
  }
}

function lineView(l: EntryRow['lines'][number]) {
  return {
    account: accountRef(l.account),
    part: l.part,
    debit: formatMoney(l.debit),
    credit: formatMoney(l.credit),
    currency: l.currency,
    foreignAmount: l.foreignAmount && formatMoney(l.foreignAmount),
    exchangeRate: l.exchangeRate?.toString() ?? null,
  };
}

const alreadyAnswered = () =>
  new ConflictException(
    refusal(
      'LEDGER_REQUEST_ALREADY_ANSWERED',
      'This request was answered already.',
    ),
  );

function notReversed(why: WhyNotReversed): Error {
  switch (why) {
    case 'reversed_already':
      return new ConflictException(
        refusal(
          'LEDGER_ENTRY_ALREADY_REVERSED',
          'This entry was reversed already.',
        ),
      );
    case 'not_reversible':
      return new UnprocessableEntityException(
        refusal(
          'LEDGER_ENTRY_IS_NOT_REVERSED',
          'A reversal is not reversed, and the closing of a year is undone by reopening its last month.',
        ),
      );
    case 'follows_another':
      return new UnprocessableEntityException(
        refusal(
          'LEDGER_ENTRY_FOLLOWS_ANOTHER',
          'This entry takes back another one. Reverse that one, and this goes with it.',
        ),
      );
    case 'would_repeat':
      return new UnprocessableEntityException(
        refusal(
          'LEDGER_REVERSAL_WOULD_REPEAT',
          'Its posting rule has not changed, so it would be posted again to the same accounts. Correct the rule first.',
        ),
      );
  }
}
