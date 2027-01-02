import {
  ConflictException,
  ForbiddenException,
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
  buildPlainWorkbook,
  XLSX_CONTENT_TYPE,
} from '../../common/plain-workbook';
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
import { latinDigits } from '../customer/import/import-template.config';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { calendarDay, isoDay, moneyDay } from '../finance/money-day';
import type {
  AskEntryDto,
  AskOpeningDto,
  AskReversalDto,
  DecideRequestDto,
  EntriesQueryDto,
  RequestsQueryDto,
} from './dto/ledger.dto';
import { treeOf } from './chart.service';
import { LedgerPartiesService } from './ledger-parties.service';
import { LedgerPeriodService } from './ledger-period.service';
import { officeSheet } from './office-sheet';
import {
  openingProblems,
  openingRows,
  openingTemplate,
} from './opening-import.config';
import { accountRef } from './posting-rule.service';
import { splitShared } from './shared-expense';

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
    private readonly periods: LedgerPeriodService,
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
    const debit = balanced(sides);
    if (!dto.series === !dto.lifePercent) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_ENTRY_ONE_TYPE_OR_SHARED',
          'An entry is of one type of insurance, or shared between the two by a percentage.',
        ),
      );
    }
    const lifePercent = dto.series ? null : dto.lifePercent!;
    if (lifePercent && !splitShared(decimals(sides), asDecimal(lifePercent))) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_SHARE_IS_NOTHING',
          'With this percentage one of the two types would have nothing to write.',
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
    return this.asked(
      {
        kind: 'MANUAL',
        series: dto.series ?? null,
        lifePercent,
        entryDate,
        description: dto.description,
        requestedByUserId: actor.id,
        lines: sides,
      },
      debit,
      actor,
    );
  }

  /** The office's own accounts with two empty columns, so nobody types a number of an account. */
  async openingTemplate() {
    const accounts = await this.openingAccounts();
    if (accounts.every((a) => a.retired || a.gathers)) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_OPENING_NEEDS_THE_CHART',
          'The office writes its chart of accounts first.',
        ),
      );
    }
    return {
      bytes: buildPlainWorkbook(
        [openingTemplate(accounts)],
        'ACCOUNTS_TEMPLATE',
      ),
      contentType: XLSX_CONTENT_TYPE,
      fileName: 'أرصدة-البداية.xlsx',
    };
  }

  /**
   * Owner decision 252/9 — the balances the office begins with. All of the file or none of it; it balances or it is
   * refused; a second person agrees; and one type of insurance has them once, unless their entry was reversed.
   */
  async askOpening(
    dto: AskOpeningDto,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ) {
    const entryDate = moneyDay(dto.entryDate);
    await this.isOpen(entryDate);
    const stands = await this.repo.openingThatStands(dto.series);
    if (stands) throw openingStands(stands);
    const rows = officeSheet(file, openingRows);
    if (rows.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_OPENING_HAS_NO_AMOUNTS',
          'No account in the file has an amount.',
        ),
      );
    }
    const accounts = await this.openingAccounts();
    const problems = openingProblems(rows, accounts);
    if (problems.size > 0) {
      return {
        read: rows.length,
        refused: rows
          .filter((r) => problems.has(r.line))
          .map((r) => ({
            line: r.line,
            code: r.code,
            name: r.name,
            reasons: problems.get(r.line)!,
          })),
        request: null,
      };
    }
    const byCode = new Map(accounts.map((a) => [latinDigits(a.code), a.id]));
    const lines = rows.map((r) => ({
      accountId: byCode.get(r.code)!,
      debit: r.debit ?? '0',
      credit: r.credit ?? '0',
    }));
    const total = balanced(lines);
    let request: Awaited<ReturnType<JournalService['asked']>>;
    try {
      request = await this.asked(
        {
          kind: 'OPENING',
          series: dto.series,
          lifePercent: null,
          entryDate,
          description: dto.description,
          requestedByUserId: actor.id,
          lines,
        },
        total,
        actor,
      );
    } catch (err) {
      // Somebody asked for them between the two: the database keeps the first.
      const now = await this.repo.openingThatStands(dto.series);
      if (now) throw openingStands(now);
      throw err;
    }
    return { read: rows.length, refused: [], request };
  }

  private async openingAccounts() {
    const accounts = await this.setup.accounts();
    return treeOf(accounts).map((a) => ({
      id: a.id,
      code: a.code,
      nameAr: a.nameAr,
      retired: a.retiredOn !== null,
      gathers: a.gathers,
    }));
  }

  private async asked(
    input: Parameters<JournalRepository['askWritten']>[0],
    total: Prisma.Decimal,
    actor: AuthenticatedUser,
  ) {
    const row = await this.repo.askWritten(input);
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'JournalRequest',
      entityId: row.id,
      afterValue: {
        kind: input.kind,
        entryDate: isoDay(input.entryDate),
        amount: formatMoney(total),
        description: input.description,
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
    const reopening = row.kind === 'REOPEN';
    const code = reopening ? 'ledger.period.reopen' : 'ledger.entry.approve';
    if (!actor.permissions.has(code)) {
      throw new ForbiddenException(
        refusal(
          'LEDGER_ANSWER_NEEDS_ITS_CODE',
          `Answering this request needs ${code}.`,
        ),
      );
    }
    if (dto.decision === 'REFUSED' && !dto.decisionReason) {
      throw new UnprocessableEntityException(
        refusal(
          'LEDGER_REFUSAL_NEEDS_A_REASON',
          'A refusal says why, or whoever asked does not know what to do next.',
        ),
      );
    }
    if (dto.decision === 'APPROVED' && !reopening) {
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
    const done =
      reopening && dto.decision === 'APPROVED'
        ? {
            outcome: await this.periods.reopen(
              row,
              {
                decisionReason: dto.decisionReason ?? null,
                combinedDutyActId,
              },
              actor,
            ),
          }
        : await this.repo.decide({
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
      /** The balances the office began with. */
      opening: r.kind === 'MANUAL' && r.request?.kind === 'OPENING',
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
      /** Null where it is shared between the two types, and where a month is reopened. */
      series: r.series,
      lifePercent: r.lifePercent?.toString() ?? null,
      /** What each type of insurance carries of a shared expense: the two entries it becomes. */
      shares: sharesOf(r),
      entryDate: isoDay(r.entryDate),
      description: r.description,
      lines: r.lines.map(sideView),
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

const sideView = (l: RequestRow['lines'][number]) => ({
  account: accountRef(l.account),
  debit: formatMoney(l.debit),
  credit: formatMoney(l.credit),
});

function sharesOf(r: RequestRow) {
  const shares = r.lifePercent && splitShared(r.lines, r.lifePercent);
  return shares
    ? (['GENERAL', 'LIFE'] as const).map((series) => ({
        series,
        total: formatMoney(sumMoney(shares[series].map((l) => l.debit))),
        lines: shares[series].map(sideView),
      }))
    : [];
}

const asDecimal = (x: string) => new Prisma.Decimal(x);
const decimals = (
  lines: readonly { accountId: string; debit: string; credit: string }[],
) =>
  lines.map((l) => ({
    accountId: l.accountId,
    debit: asDecimal(l.debit),
    credit: asDecimal(l.credit),
  }));

/** What both sides come to, or the sentence that says they are not one amount. */
function balanced(
  lines: readonly { debit: string; credit: string }[],
): Prisma.Decimal {
  const debit = sumMoney(lines.map((l) => l.debit));
  const credit = sumMoney(lines.map((l) => l.credit));
  if (compareMoney(debit, credit) !== 0) {
    throw new UnprocessableEntityException(
      refusal(
        'LEDGER_ENTRY_DOES_NOT_BALANCE',
        `The debit side is ${formatMoney(debit)} and the credit side is ${formatMoney(credit)}.`,
        { المدين: formatMoney(debit), الدائن: formatMoney(credit) },
      ),
    );
  }
  return debit;
}

const openingStands = (r: RequestRow) =>
  new ConflictException(
    r.decision === null
      ? refusal(
          'LEDGER_OPENING_ALREADY_ASKED',
          'The opening balances of this type of insurance wait for approval already.',
        )
      : refusal(
          'LEDGER_OPENING_STANDS_ALREADY',
          'The opening balances of this type of insurance are in the ledger. Reverse their entry to enter them again.',
        ),
  );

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
