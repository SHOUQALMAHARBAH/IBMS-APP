import { Injectable, NotFoundException } from '@nestjs/common';
import type { InvoiceSeries, Prisma } from '@ibms/db';
import {
  buildPlainWorkbook,
  XLSX_CONTENT_TYPE,
  type PlainCell,
} from '../../common/plain-workbook';
import { formatMoney, subtractMoney, sumMoney } from '../../common/money.util';
import { pageWindow } from '../../common/pagination';
import {
  CommissionSettlementRepository,
  type LedgerMovement,
} from '../../repositories/commission-settlement.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import {
  escapeHtml,
  formatDocumentDate,
} from '../document-generation/document-html.util';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { printedInvoiceNumber } from '../finance/finance.config';
import { isoDay } from '../finance/money-day';
import { officePaper } from '../finance/office-paper';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { CommissionDueService } from './commission-due.service';
import {
  dueLineOf,
  dueView,
  insurerView,
  movementView,
  standingsOf,
  type DueView,
  type MovementView,
} from './commission-lines';
import { partnerShareOfRows } from './partner-share.config';
import {
  netReceived,
  statementRows,
  statementTotals,
  type StatementRow,
  type StatementState,
} from './commission-settlement.config';
import type {
  CommissionBookQueryDto,
  CommissionStatementQueryDto,
} from './dto/commission-settlement.dto';

interface Computed {
  row: StatementRow;
  movement: LedgerMovement;
  due: DueView;
  /** The partner's share of it, and what of it is this office's own: before tax, as the commission is shared. */
  partnerShare: Prisma.Decimal;
  officeNet: Prisma.Decimal;
}

const SERIES_WORD: Record<InvoiceSeries, string> = {
  GENERAL: 'التأمينات العامة',
  LIFE: 'تأمينات الحياة',
};
const STATE_WORD: Record<StatementState, string> = {
  DUE: 'لم يحن موعدها',
  LATE: 'متأخرة',
  RECEIVED: 'قُبضت',
  TO_RETURN: 'تُردّ لشركة التأمين',
  REVERSED: 'أُلغيت قبل قبضها',
  CLOSED: 'أُقفل باقيها بسبب مكتوب',
  NO_DATE: 'بلا موعد',
};

/**
 * MODULE 9 items 6 and 7 — the ledger as it was written, and what each insurer owes of it: due, received, late
 * and by how many days. ⛔ Every figure is computed from the movements when it is asked for; none is stored, and
 * general and life never stand in one total (art. 17/د).
 */
@Injectable()
export class CommissionStatementService {
  constructor(
    private readonly repo: CommissionSettlementRepository,
    private readonly due: CommissionDueService,
    private readonly organizations: OrganizationRepository,
    private readonly pdf: PdfRendererService,
    private readonly audit: AuditService,
  ) {}

  async ledger(q: CommissionBookQueryDto) {
    const window = pageWindow(q.page, q.pageSize);
    const { items, total, sums } = await this.repo.page({
      series: q.series,
      insurerId: q.insurerId,
      search: q.search,
      skip: window.skip,
      take: window.take,
    });
    const due = await this.due.of(items.map(dueLineOf));
    return {
      items: items.map((m) => ({
        ...movementView(m),
        due: dueView(due.get(m.id)),
      })),
      total,
      page: window.page,
      pageSize: window.pageSize,
      totals: {
        net: formatMoney(sums.amount ?? '0'),
        tax: formatMoney(sums.taxAmount ?? '0'),
      },
    };
  }

  private async compute(
    series: InvoiceSeries,
    insurerId?: string,
  ): Promise<Computed[]> {
    const [movements, shared] = await Promise.all([
      this.repo.movements({ series, insurerId }),
      this.repo.shared(),
    ]);
    const due = await this.due.of(movements.map(dueLineOf));
    const standing = standingsOf(movements);
    const byId = new Map(movements.map((m) => [m.id, m]));
    const rows = statementRows(
      movements.map((m) => ({
        id: m.id,
        amount: m.amount,
        taxAmount: m.taxAmount,
        occurredOn: m.occurredOn,
        number: m.number,
        originalId: m.originalId,
        standing: standing.get(m.id) ?? null,
        dueOn: due.get(m.id)?.dueOn ?? null,
      })),
      todayInJordan(),
    );
    const partnerOf = new Map<string, Prisma.Decimal>();
    const ofPolicy = new Map<string, StatementRow[]>();
    for (const row of rows) {
      const { policyId } = byId.get(row.id)!;
      if (!shared.has(policyId)) continue;
      ofPolicy.set(policyId, [...(ofPolicy.get(policyId) ?? []), row]);
    }
    for (const [policyId, mine] of ofPolicy) {
      const parts = partnerShareOfRows(
        mine.map((row) => ({
          id: row.id,
          rootId: byId.get(row.id)!.originalId ?? row.id,
          netReceived: netOfRow(row, row.received),
          netLeft: netOfRow(row, row.left),
        })),
        shared.get(policyId)!,
        todayInJordan(),
      );
      for (const [id, part] of parts) partnerOf.set(id, part);
    }
    return rows.map((row) => {
      const partnerShare = partnerOf.get(row.id) ?? sumMoney([]);
      return {
        row,
        movement: byId.get(row.id)!,
        due: dueView(due.get(row.id)),
        partnerShare,
        officeNet: subtractMoney(
          subtractMoney(row.net, netOfRow(row, row.closed)),
          partnerShare,
        ),
      };
    });
  }

  /** One card per insurer of one ledger, the latest first. */
  async insurers(series: InvoiceSeries) {
    const all = await this.compute(series);
    const byInsurer = new Map<string, Computed[]>();
    for (const c of all) {
      const id = c.movement.insurerId;
      byInsurer.set(id, [...(byInsurer.get(id) ?? []), c]);
    }
    return {
      series,
      asOf: isoDay(todayInJordan()),
      totals: totalsOf(all),
      items: [...byInsurer.values()]
        .map((rows) => ({
          insurer: insurerView(rows[0].movement.insurer),
          totals: totalsOf(rows),
          policies: new Set(rows.map((c) => c.movement.policyId)).size,
        }))
        .sort(
          (a, b) =>
            b.totals.mostDaysLate - a.totals.mostDaysLate ||
            (a.insurer.nameAr ?? a.insurer.name).localeCompare(
              b.insurer.nameAr ?? b.insurer.name,
              'ar',
            ),
        ),
    };
  }

  /** How many insurers owe something late in one ledger: what the bell counts. */
  async lateInsurers(series: InvoiceSeries): Promise<number> {
    const rows = await this.compute(series);
    return new Set(
      rows
        .filter((c) => c.row.state === 'LATE')
        .map((c) => c.movement.insurerId),
    ).size;
  }

  async statement(insurerId: string, q: CommissionStatementQueryDto) {
    const insurer = await this.insurerOr404(insurerId);
    const all = await this.compute(q.series, insurerId);
    const open = (c: Computed) =>
      ['DUE', 'LATE', 'NO_DATE'].includes(c.row.state);
    const only = {
      open,
      late: (c: Computed) => c.row.state === 'LATE',
      received: (c: Computed) => c.row.state === 'RECEIVED',
    };
    const needle = q.search?.toLowerCase();
    const rows = all.filter(
      (c) =>
        (!q.only || only[q.only](c)) &&
        (!needle ||
          c.movement.policy.policyNumber?.toLowerCase().includes(needle)),
    );
    // What waits first, by its day; then what came.
    rows.sort(
      (a, b) =>
        Number(open(b)) - Number(open(a)) ||
        (a.row.dueOn?.getTime() ?? Infinity) -
          (b.row.dueOn?.getTime() ?? Infinity) ||
        a.movement.number - b.movement.number,
    );
    const window = pageWindow(q.page, q.pageSize);
    return {
      insurer: { ...insurerView(insurer), taxNumber: insurer.taxNumber },
      series: q.series,
      asOf: isoDay(todayInJordan()),
      totals: totalsOf(all),
      items: rows
        .slice(window.skip, window.skip + window.take)
        .map((c) => this.view(c)),
      total: rows.length,
      page: window.page,
      pageSize: window.pageSize,
      counts: {
        all: all.length,
        open: all.filter(only.open).length,
        late: all.filter(only.late).length,
        received: all.filter(only.received).length,
      },
    };
  }

  private view(c: Computed): StatementRowView {
    return {
      ...movementView(c.movement),
      due: c.due,
      state: c.row.state,
      daysLate: c.row.daysLate,
      owedNet: formatMoney(c.row.net),
      owedTax: formatMoney(c.row.tax),
      owed: formatMoney(c.row.due),
      partnerShare: formatMoney(c.partnerShare),
      officeNet: formatMoney(c.officeNet),
      corrected: formatMoney(c.row.corrected),
      received: formatMoney(c.row.received),
      closedAmount: formatMoney(c.row.closed),
      left: formatMoney(c.row.left),
      receivedOn: c.row.receivedOn && isoDay(c.row.receivedOn),
    };
  }

  // ── the two files ────────────────────────────────────────────────────────────────────────────

  async file(
    insurerId: string,
    series: InvoiceSeries,
    format: 'xlsx' | 'pdf',
    actor: AuthenticatedUser,
  ) {
    const insurer = await this.insurerOr404(insurerId);
    const all = await this.compute(series, insurerId);
    const rows = all.map((c) => this.view(c));
    const totals = statementTotals(all.map((c) => c.row));
    const office = await this.organizations.findById(actor.organizationId);
    const officeName = office?.legalNameAr?.trim() || office?.legalName || '';
    const names = insurerView(insurer);
    const insurerWord = names.nameAr?.trim() || names.name;
    const day = todayInJordan();
    const title = `كشف العمولة المستحقة والمتأخرة — ${SERIES_WORD[series]}`;
    const notes = [
      officeName,
      title,
      `شركة التأمين: ${insurerWord}`,
      `حتى يوم ${formatDocumentDate(day, 'ar')}`,
      LEDGER_NOTICE[series],
      ...(totals.withoutADate > 0 ? [NO_DATE_NOTICE] : []),
    ];
    const summary: [string, string][] = [
      ['مجموع ما استُحق مع ضريبته (دينار)', totals.due],
      ['قُبض منه (دينار)', totals.received],
      ['أُقفل بسبب مكتوب (دينار)', totals.closed],
      ['الباقي على شركة التأمين (دينار)', totals.left],
      ['المتأخر منه (دينار)', totals.late],
      ['أكثر تأخير (أيام)', String(totals.mostDaysLate)],
      ['يُردّ لشركة التأمين (دينار)', totals.toReturn],
    ];

    const bytes =
      format === 'xlsx'
        ? buildPlainWorkbook(
            [
              {
                name: 'الملخّص',
                notes,
                header: ['البند', 'القيمة'],
                widths: [40, 22],
                rows: summary.map(([k, v]): PlainCell[] => [k, { number: v }]),
              },
              {
                name: 'الحركات',
                header: HEAD,
                widths: [16, 22, 26, 12, 16, 16, 16, 16, 16, 16, 16, 14, 22],
                rows: rows.map((r): PlainCell[] => {
                  const c = cells(r);
                  return c.map((value, i) =>
                    NUMBER_COLUMNS.has(i) && value !== ''
                      ? { number: value }
                      : value,
                  );
                }),
              },
            ],
            'COMMISSION_STATEMENT',
          )
        : await this.pdf.renderHtmlToPdf(
            officePaper(
              () => `<section dir="rtl" lang="ar">
  <h1>${escapeHtml(officeName)}</h1>
  ${notes
    .slice(1)
    .map((n) => `<p class="meta">${escapeHtml(n)}</p>`)
    .join('')}
  <table><tbody>${summary
    .map(
      ([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`,
    )
    .join('')}</tbody></table>
  <h2>الحركات</h2>
  <table class="lines"><thead><tr>${HEAD.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows
    .map(
      (r) =>
        `<tr>${cells(r)
          .map((v) => `<td>${escapeHtml(v)}</td>`)
          .join('')}</tr>`,
    )
    .join('')}</tbody></table>
</section>`,
              'AR',
              '  .lines { font-size: 8.5px; table-layout: auto; } .lines th, .lines td { padding: 3px 4px; overflow-wrap: anywhere; } .lines tr { break-inside: avoid; }\n',
            ),
            'COMMISSION_STATEMENT',
          );

    // The export is recorded BEFORE the file leaves.
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'CommissionStatement',
      entityId: insurerId,
      afterValue: { series, format, lines: rows.length, left: totals.left },
    });
    return {
      bytes,
      contentType: format === 'xlsx' ? XLSX_CONTENT_TYPE : 'application/pdf',
      fileName: `كشف-العمولة-${series === 'LIFE' ? 'حياة' : 'عام'}-${isoDay(day)}.${format}`,
    };
  }

  private async insurerOr404(insurerId: string) {
    const insurer = await this.repo.insurer(insurerId);
    if (!insurer) throw new NotFoundException('Insurer not found.');
    return insurer;
  }
}

/** The commission alone in some of a row, without its tax. */
const netOfRow = (row: StatementRow, of: Prisma.Decimal): Prisma.Decimal =>
  netReceived(
    {
      ...row,
      amount: row.net,
      taxAmount: row.tax,
      occurredOn: new Date(0),
      number: 0,
    },
    of,
  );
const totalsOf = (all: readonly Computed[]) => ({
  ...statementTotals(all.map((c) => c.row)),
  /** The commission that stands, before tax: the two below, to the fils. */
  net: formatMoney(sumMoney(all.flatMap((c) => [c.partnerShare, c.officeNet]))),
  partnerShare: formatMoney(sumMoney(all.map((c) => c.partnerShare))),
  officeNet: formatMoney(sumMoney(all.map((c) => c.officeNet))),
});

export interface StatementRowView extends MovementView {
  due: DueView;
  state: StatementState;
  daysLate: number;
  /** After what corrected it: the commission, its tax, and the two together. */
  owedNet: string;
  owedTax: string;
  owed: string;
  /** Owner decision 252/15 — of `owedNet`. ⛔ On the office's screens only: the file goes to the insurer. */
  partnerShare: string;
  officeNet: string;
  corrected: string;
  received: string;
  closedAmount: string;
  left: string;
  receivedOn: string | null;
}

const LEDGER_NOTICE: Record<InvoiceSeries, string> = {
  GENERAL: 'هذا كشف التأمينات العامة وحدها؛ لتأمينات الحياة دفتر وكشف منفصلان.',
  LIFE: 'هذا كشف تأمينات الحياة وحدها؛ للتأمينات العامة دفتر وكشف منفصلان.',
};
const NO_DATE_NOTICE =
  'بعض الحركات بلا موعد، لأن مهلة دفع العمولة لم تُدخَل بعد في سجل القيم القانونية.';

const HEAD = [
  'رقم الحركة',
  'رقم الوثيقة',
  'فرع التأمين',
  'الدفعة',
  'يوم الدفع',
  'موعد الاستحقاق',
  'العمولة',
  'الضريبة',
  'المجموع',
  'قُبض',
  'الباقي',
  'أيام التأخير',
  'الحالة',
];
const NUMBER_COLUMNS = new Set([6, 7, 8, 9, 10, 11]);
function cells(r: StatementRowView): string[] {
  return [
    printedInvoiceNumber(r.number),
    r.policy.policyNumber ?? '',
    r.policy.insuranceLineAr ?? r.policy.insuranceLine,
    r.instalment ? `${r.instalment.sequence} من ${r.instalment.count}` : '',
    r.occurredOn,
    r.due.dueOn ?? '',
    r.owedNet,
    r.owedTax,
    r.owed,
    r.received,
    r.left,
    String(r.daysLate),
    STATE_WORD[r.state],
  ];
}
