import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import type { InvoiceSeries } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { formatMoney } from '../../common/money.util';
import { pageWindow } from '../../common/pagination';
import { LedgerPeriodRepository } from '../../repositories/ledger-period.repository';
import { LedgerPostingRepository } from '../../repositories/ledger-posting.repository';
import {
  LedgerReportRepository,
  type LedgerLineRow,
  type ReportRange,
} from '../../repositories/ledger-report.repository';
import { LedgerSetupRepository } from '../../repositories/ledger-setup.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { formatDocumentDate } from '../document-generation/document-html.util';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { calendarDay, isoDay } from '../finance/money-day';
import {
  legalFigure,
  todayInJordan,
} from '../regulatory-returns/regulatory-shared';
import { treeOf, type AccountView } from './chart.service';
import type {
  AccountLedgerQueryDto,
  ReportFileQueryDto,
  ReportQueryDto,
} from './dto/ledger.dto';
import { SERIES_WORD } from './insurer-statement.service';
import { LedgerPartiesService } from './ledger-parties.service';
import { isClosed } from './ledger-period.service';
import { eventWords, PART_WORD } from './posting-words';
import { accountRef } from './posting-rule.service';
import {
  balanceSheet,
  incomeStatement,
  TRIAL_FIGURES,
  trialBalance,
  type AmountRow,
} from './statements';
import {
  statementFile,
  type StatementPaper,
  type StatementTable,
} from './table-paper';

/** A file of an account's ledger holds this many lines at most. */
const FILE_LINES = 20_000;

/**
 * MODULE 14 items 6, 7 and 8 — the trial balance, the income statement, the balance sheet, the ledger of one
 * account and the net equity. ⛔ Each is added up from the entries when it is asked for; no total is stored.
 */
@Injectable()
export class LedgerReportService {
  constructor(
    private readonly repo: LedgerReportRepository,
    private readonly setup: LedgerSetupRepository,
    private readonly posting: LedgerPostingRepository,
    private readonly periods: LedgerPeriodRepository,
    private readonly parties: LedgerPartiesService,
    private readonly legalValues: LegalValueRepository,
    private readonly organizations: OrganizationRepository,
    private readonly pdf: PdfRendererService,
    private readonly audit: AuditService,
  ) {}

  async trialBalance(q: ReportQueryDto) {
    const read = await this.read(q);
    return {
      ...read.head,
      ...inWords(trialBalance(read.accounts, read.sums)),
    };
  }

  async incomeStatement(q: ReportQueryDto) {
    const read = await this.read({ ...q, afterClosing: false });
    const s = incomeStatement(read.accounts, read.sums);
    return {
      ...read.head,
      income: sectionView(s.income),
      expense: sectionView(s.expense),
      result: formatMoney(s.result),
      /** Which of the two the commission's income is, for each financial year these days fall in. */
      commission: read.years,
    };
  }

  async balanceSheet(q: ReportQueryDto) {
    const read = await this.read({ ...q, afterClosing: true });
    const s = balanceSheet(read.accounts, read.sums);
    return {
      ...read.head,
      assets: sectionView(s.assets),
      liabilities: sectionView(s.liabilities),
      equity: sectionView(s.equity),
      openResult: formatMoney(s.openResult),
      netEquity: formatMoney(s.netEquity),
      balances: s.balances,
      commission: read.years,
    };
  }

  /** The entries of one account, or of all the accounts it gathers, with the balance after each. */
  async account(id: string, q: AccountLedgerQueryDto, take?: number) {
    await this.posting.catchUp();
    const accounts = treeOf(await this.setup.accounts());
    const at = accounts.findIndex((a) => a.id === id);
    if (at < 0) {
      throw new UnprocessableEntityException(
        refusal('LEDGER_ACCOUNT_UNKNOWN', 'This account is not in the chart.'),
      );
    }
    const account = accounts[at];
    // What stands under it follows it in the tree, deeper than it is.
    const ends = accounts.findIndex(
      (a, i) => i > at && a.depth <= account.depth,
    );
    const own = accounts.slice(at, ends < 0 ? undefined : ends);
    const range = rangeOf(q);
    const window = pageWindow(q.page, q.pageSize);
    const { rows, total } = await this.repo.lines(
      own.map((a) => a.id),
      { ...range, customerId: q.customerId, insurerId: q.insurerId },
      take ? { skip: 0, take } : { skip: window.skip, take: window.take },
    );
    const [parties, sums] = await Promise.all([
      this.parties.of(rows),
      this.repo.lines(
        own.map((a) => a.id),
        { ...range, customerId: q.customerId, insurerId: q.insurerId },
        { skip: Math.max(0, total - 1), take: 1 },
      ),
    ]);
    const first = rows[0];
    const byId = new Map(own.map((a) => [a.id, a]));
    return {
      account,
      from: range.from && isoDay(range.from),
      to: isoDay(range.to),
      series: range.series,
      /** Before the first line shown: what came before the range, and the pages before this one. */
      opening: first
        ? formatMoney(first.running.minus(first.debit).plus(first.credit))
        : null,
      closing: sums.rows[0] ? formatMoney(sums.rows[0].running) : null,
      items: rows.map((r) => ({
        ...lineRowView(r, byId),
        ...parties(r),
      })),
      total,
      page: window.page,
      pageSize: window.pageSize,
    };
  }

  /**
   * Item 8 — art. 21/أ/12 speaks of net equity in the last AUDITED accounts against the required capital. The
   * capital is the figure the office enters (owner decision 20 is unresolved), and no verdict is drawn.
   */
  async netEquity() {
    await this.posting.catchUp();
    const today = todayInJordan();
    const [years, until, closedByEntry, capital, figure] = await Promise.all([
      this.setup.years(),
      this.setup.closedThrough(),
      this.periods.yearsClosedByAnEntry(),
      this.setup.requiredCapital(),
      this.legalValues.findInForce('NET_EQUITY_FALL_SANCTION_PERCENT', today),
    ]);
    const year = years.find((y) => isClosed(y, until, closedByEntry)) ?? null;
    let last: {
      endsOn: string;
      netEquity: string;
      /** The day the audited accounts of that year were given to the Central Bank, or null. */
      sentOn: string | null;
      percentOfRequired: string | null;
    } | null = null;
    if (year) {
      const [accounts, sums, sent] = await Promise.all([
        this.setup.accounts(),
        this.repo.sums({
          from: null,
          to: year.endsOn,
          series: null,
          beforeClosing: false,
        }),
        this.repo.finalAccountsSent(year.endsOn.getUTCFullYear()),
      ]);
      const { netEquity } = balanceSheet(treeOf(accounts), sums);
      last = {
        endsOn: isoDay(year.endsOn),
        netEquity: formatMoney(netEquity),
        sentOn: sent && isoDay(sent.sentOn),
        percentOfRequired: capital
          ? netEquity.div(capital.amount).times(100).toFixed(2)
          : null,
      };
    }
    return {
      figure: legalFigure(figure),
      required: capital && {
        amount: formatMoney(capital.amount),
        recordedAt: capital.recordedAt.toISOString(),
      },
      last,
    };
  }

  async recordRequiredCapital(amount: string, actor: AuthenticatedUser) {
    const before = await this.setup.requiredCapital();
    const row = await this.setup.recordRequiredCapital(amount, actor.id);
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'RequiredCapital',
      entityId: row.id,
      beforeValue: before ? { amount: formatMoney(before.amount) } : undefined,
      afterValue: { amount: formatMoney(row.amount) },
    });
    return this.netEquity();
  }

  /** Any of the statements, or the year's three together for the auditor, as Excel or PDF. */
  async file(q: ReportFileQueryDto, actor: AuthenticatedUser) {
    const office = await this.organizations.findById(actor.organizationId);
    const officeName = office?.legalNameAr?.trim() || office?.legalName || '';
    const read = await this.read({
      ...q,
      afterClosing:
        q.report === 'balance-sheet' ||
        (q.report === 'trial-balance' && q.afterClosing),
    });
    const tables: StatementTable[] = [];
    if (q.report === 'trial-balance' || q.report === 'final-accounts') {
      tables.push(trialTable(read.accounts, read.sums));
    }
    if (q.report === 'income-statement' || q.report === 'final-accounts') {
      tables.push(incomeTable(read.accounts, read.sums));
    }
    if (q.report === 'balance-sheet') {
      tables.push(balanceTable(read.accounts, read.sums));
    }
    if (q.report === 'final-accounts') {
      const whole = await this.read({ ...q, afterClosing: true });
      tables.push(balanceTable(whole.accounts, whole.sums));
    }
    const { from, to, series, waiting } = read.head;
    const day = (iso: string) => formatDocumentDate(calendarDay(iso), 'ar');
    const paper: StatementPaper = {
      officeName,
      title: REPORT_WORD[q.report],
      notes: [
        q.report === 'balance-sheet'
          ? `كما هي يوم ${day(to)}`
          : from
            ? `من ${day(from)} إلى ${day(to)}`
            : `حتى يوم ${day(to)}`,
        series ? SERIES_WORD[series] : 'التأمينات العامة وتأمينات الحياة معاً',
        ...read.years.map(
          (y) =>
            `أساس إيراد العمولة للسنة المالية المنتهية في ${day(y.endsOn)}: ${BASIS_WORD[y.commissionBasis]}`,
        ),
        ...(waiting > 0
          ? [
              `عدد الحركات التي لم تُقيَّد بعد، ولا تدخل في هذه الأرقام: ${waiting}`,
            ]
          : []),
        ...(q.report === 'final-accounts'
          ? ['أعدّها النظام من قيود الدفتر، ولم تُدقَّق بعد.']
          : []),
      ],
      tables,
    };
    // The export is recorded BEFORE the file leaves.
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'LedgerReport',
      entityId: actor.organizationId,
      afterValue: { report: q.report, format: q.format, from, to, series },
    });
    return {
      ...(await statementFile(paper, q.format, this.pdf)),
      fileName: `${REPORT_WORD[q.report].replaceAll(' ', '-')}-${to}.${q.format}`,
    };
  }

  async accountFile(
    id: string,
    q: AccountLedgerQueryDto,
    format: 'xlsx' | 'pdf',
    actor: AuthenticatedUser,
  ) {
    const [office, ledger] = await Promise.all([
      this.organizations.findById(actor.organizationId),
      this.account(id, q, FILE_LINES),
    ]);
    const { account } = ledger;
    const day = (iso: string) => formatDocumentDate(calendarDay(iso), 'ar');
    const paper: StatementPaper = {
      officeName: office?.legalNameAr?.trim() || office?.legalName || '',
      title: `دفتر الحساب ${account.code} ${account.nameAr}`,
      notes: [
        ledger.from
          ? `من ${day(ledger.from)} إلى ${day(ledger.to)}`
          : `حتى يوم ${day(ledger.to)}`,
        ledger.series
          ? SERIES_WORD[ledger.series]
          : 'التأمينات العامة وتأمينات الحياة معاً',
      ],
      tables: [
        {
          name: 'القيود',
          header: ['القيد', 'التاريخ', 'البيان', 'مدين', 'دائن', 'الرصيد'],
          widths: [16, 14, 44, 16, 16, 16],
          rows: [
            ...(ledger.opening === null
              ? []
              : [
                  {
                    strong: true,
                    cells: [
                      '',
                      '',
                      'الرصيد قبلها',
                      '',
                      '',
                      { money: ledger.opening },
                    ],
                  },
                ]),
            ...ledger.items.map((r) => ({
              cells: [
                printedEntryNumber(r.entry),
                r.entryDate,
                r.description ??
                  [
                    eventWords(r.eventKind, r.entryKind),
                    r.part && PART_WORD[r.part],
                  ]
                    .filter(Boolean)
                    .join('، '),
                { money: r.debit },
                { money: r.credit },
                { money: r.running },
              ],
            })),
          ],
        },
      ],
    };
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'LedgerAccount',
      entityId: id,
      afterValue: { format, lines: ledger.items.length },
    });
    return {
      ...(await statementFile(paper, format, this.pdf)),
      fileName: `دفتر-الحساب-${account.code}-${ledger.to}.${format}`,
    };
  }

  private async read(q: ReportQueryDto) {
    await this.posting.catchUp();
    const range = rangeOf(q);
    const [accounts, sums, { waiting, noEntry }, years] = await Promise.all([
      this.setup.accounts(),
      this.repo.sums(range),
      this.posting.waiting(),
      this.setup.years(),
    ]);
    return {
      accounts: treeOf(accounts),
      sums,
      years: years
        .filter(
          (y) =>
            y.startsOn.getTime() <= range.to.getTime() &&
            (range.from === null || y.endsOn.getTime() >= range.from.getTime()),
        )
        .map((y) => ({
          startsOn: isoDay(y.startsOn),
          endsOn: isoDay(y.endsOn),
          commissionBasis: y.commissionBasis,
        })),
      head: {
        from: range.from && isoDay(range.from),
        to: isoDay(range.to),
        series: range.series,
        /** Movements up to this day that no account was named for, and so in none of these figures. */
        waiting: waiting.filter(
          (w) => w.parts[0].occurredOn.getTime() <= range.to.getTime(),
        ).length,
        noEntry,
      },
    };
  }
}

function rangeOf(q: ReportQueryDto): ReportRange {
  const from = q.from ? calendarDay(q.from) : null;
  const to = q.to ? calendarDay(q.to) : todayInJordan();
  if (from && from.getTime() > to.getTime()) {
    throw new UnprocessableEntityException(
      refusal(
        'LEDGER_RANGE_ENDS_BEFORE_IT_BEGINS',
        'The last day is before the first.',
      ),
    );
  }
  return {
    from,
    to,
    series: q.series ?? null,
    beforeClosing: !q.afterClosing,
  };
}

const accountView = (a: AccountView) => ({
  ...accountRef(a),
  kind: a.kind,
  depth: a.depth,
  gathers: a.gathers,
});
const sectionView = (s: {
  rows: AmountRow[];
  total: Parameters<typeof formatMoney>[0];
}) => ({
  rows: s.rows.map((r) => ({
    account: accountView(r.account),
    amount: formatMoney(r.amount),
  })),
  total: formatMoney(s.total),
});

function inWords({ rows, totals, balances }: ReturnType<typeof trialBalance>) {
  const figures = (r: typeof totals) =>
    Object.fromEntries(
      TRIAL_FIGURES.map((f) => [f, formatMoney(r[f])]),
    ) as Record<(typeof TRIAL_FIGURES)[number], string>;
  return {
    rows: rows.map((r) => ({ account: accountView(r.account), ...figures(r) })),
    totals: figures(totals),
    balances,
  };
}

function lineRowView(r: LedgerLineRow, accounts: Map<string, AccountView>) {
  return {
    entry: {
      id: r.entryId,
      series: r.series,
      year: r.year,
      sequence: r.number,
    },
    entryKind: r.kind,
    eventKind: r.eventKind,
    part: r.part,
    description: r.description,
    entryDate: isoDay(r.entryDate),
    occurredOn: isoDay(r.occurredOn),
    account: accountRef(accounts.get(r.accountId)!),
    debit: formatMoney(r.debit),
    credit: formatMoney(r.credit),
    running: formatMoney(r.running),
  };
}

const printedEntryNumber = (n: {
  series: InvoiceSeries;
  year: number;
  sequence: number;
}) => `${n.series === 'LIFE' ? 'حياة' : 'عام'} ${n.year}/${n.sequence}`;

export const BASIS_WORD = {
  EARNED: 'العمولة المستحقة',
  RECEIVED: 'العمولة المقبوضة',
} as const;
const REPORT_WORD: Record<ReportFileQueryDto['report'], string> = {
  'trial-balance': 'ميزان المراجعة',
  'income-statement': 'قائمة الدخل',
  'balance-sheet': 'الميزانية العمومية',
  'final-accounts': 'الحسابات الختامية',
};

// ── the three tables of a file ──────────────────────────────────────────────────────────────────

type Sums = Parameters<typeof trialBalance>[1];

function trialTable(accounts: AccountView[], sums: Sums): StatementTable {
  const { rows, totals } = trialBalance(accounts, sums);
  const figures = (r: typeof totals) =>
    TRIAL_FIGURES.map((f) => ({ money: formatMoney(r[f]) }));
  return {
    name: 'ميزان المراجعة',
    header: [
      'رقم الحساب',
      'الحساب',
      'رصيد أول المدة: مدين',
      'رصيد أول المدة: دائن',
      'حركة المدة: مدين',
      'حركة المدة: دائن',
      'رصيد آخر المدة: مدين',
      'رصيد آخر المدة: دائن',
    ],
    widths: [14, 36, 18, 18, 18, 18, 18, 18],
    rows: [
      ...rows.map((r) => ({
        strong: r.account.gathers,
        depth: r.account.depth,
        cells: [r.account.code, r.account.nameAr, ...figures(r)],
      })),
      { strong: true, cells: ['', 'المجموع', ...figures(totals)] },
    ],
  };
}

const amountRows = (s: { rows: AmountRow[] }) =>
  s.rows.map((r) => ({
    strong: r.account.gathers,
    depth: r.account.depth,
    cells: [r.account.code, r.account.nameAr, { money: formatMoney(r.amount) }],
  }));
const totalRow = (word: string, amount: Parameters<typeof formatMoney>[0]) => ({
  strong: true,
  cells: ['', word, { money: formatMoney(amount) }],
});
const AMOUNTS = {
  header: ['رقم الحساب', 'الحساب', 'المبلغ (دينار)'],
  widths: [14, 44, 20],
};

function incomeTable(accounts: AccountView[], sums: Sums): StatementTable {
  const s = incomeStatement(accounts, sums);
  return {
    name: 'قائمة الدخل',
    ...AMOUNTS,
    rows: [
      ...amountRows(s.income),
      totalRow('مجموع الإيرادات', s.income.total),
      ...amountRows(s.expense),
      totalRow('مجموع المصروفات', s.expense.total),
      totalRow('نتيجة المدة', s.result),
    ],
  };
}

function balanceTable(accounts: AccountView[], sums: Sums): StatementTable {
  const s = balanceSheet(accounts, sums);
  return {
    name: 'الميزانية العمومية',
    ...AMOUNTS,
    rows: [
      ...amountRows(s.assets),
      totalRow('مجموع الأصول', s.assets.total),
      ...amountRows(s.liabilities),
      totalRow('مجموع الالتزامات', s.liabilities.total),
      ...amountRows(s.equity),
      totalRow('نتيجة لم تُقفل بعد', s.openResult),
      totalRow('صافي حقوق الملكية', s.netEquity),
      totalRow(
        'مجموع الالتزامات وحقوق الملكية',
        s.liabilities.total.plus(s.netEquity),
      ),
    ],
  };
}
