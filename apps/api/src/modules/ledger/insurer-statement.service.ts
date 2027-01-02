import { Injectable, NotFoundException } from '@nestjs/common';
import type { InvoiceSeries } from '@ibms/db';
import { formatMoney, sumMoney } from '../../common/money.util';
import {
  InsurerStatementRepository,
  STATEMENT_BOOKS,
  type StatementBook,
  type StatementLineRow,
} from '../../repositories/insurer-statement.repository';
import { insurerNamePair } from '../../repositories/insurer-identity';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { formatDocumentDate } from '../document-generation/document-html.util';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { calendarDay, isoDay } from '../finance/money-day';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type { InsurerStatementQueryDto } from './dto/ledger.dto';
import { LedgerPartiesService } from './ledger-parties.service';
import { EVENT_WORD } from './posting-words';
import { statementFile, type StatementCell } from './table-paper';

export const BOOK_WORD: Record<StatementBook, string> = {
  PREMIUMS: 'المستحق لشركة التأمين من الأقساط',
  TRUST: 'ما دفعه العملاء من الأقساط ولم يُورَّد بعد',
  COMMISSION: 'العمولة المستحقة على شركة التأمين',
};

/** MODULE 14 item 9 — the statement of account of one insurer, for one type of insurance. */
@Injectable()
export class InsurerStatementService {
  constructor(
    private readonly repo: InsurerStatementRepository,
    private readonly parties: LedgerPartiesService,
    private readonly organizations: OrganizationRepository,
    private readonly pdf: PdfRendererService,
    private readonly audit: AuditService,
  ) {}

  async insurers() {
    const rows = await this.repo.insurers();
    return {
      items: rows
        .map((r) => ({ id: r.id, ...insurerNamePair(r) }))
        .sort((a, b) =>
          (a.legalNameAr ?? a.legalName).localeCompare(
            b.legalNameAr ?? b.legalName,
            'ar',
          ),
        ),
    };
  }

  async statement(insurerId: string, q: InsurerStatementQueryDto) {
    const insurer = await this.repo.insurer(insurerId);
    if (!insurer) throw new NotFoundException('Insurer not found.');
    const from = q.from ? calendarDay(q.from) : null;
    const to = q.to ? calendarDay(q.to) : todayInJordan();
    const rows = await this.repo.lines(insurerId, q.series, to);
    const parties = await this.parties.of(rows);
    const books = STATEMENT_BOOKS.map((book) => {
      const all = rows.filter((r) => r.book === book);
      const shown = all.filter(
        (r) => from === null || r.occurredOn.getTime() >= from.getTime(),
      );
      const before = all.length - shown.length;
      return {
        book,
        opening: formatMoney(balanceOf(all.slice(0, before))),
        closing: formatMoney(balanceOf(all)),
        /** Money in another currency whose rate was never stored: shown, and in no balance. */
        withoutARate: all.filter((r) => r.amount === null).length,
        items: shown.map((r) => ({
          id: `${r.book}:${r.what}:${r.sourceId}`,
          eventKind: r.what,
          occurredOn: isoDay(r.occurredOn),
          amount: r.amount && formatMoney(r.amount),
          currency: r.currency,
          foreignAmount: r.foreignAmount && formatMoney(r.foreignAmount),
          running: formatMoney(r.running ?? 0),
          customer: parties(r).customer,
          policy: parties(r).policy,
        })),
      };
    });
    return {
      insurer: { id: insurer.id, ...insurerNamePair(insurer) },
      series: q.series,
      from: from && isoDay(from),
      to: isoDay(to),
      books,
    };
  }

  async file(
    insurerId: string,
    q: InsurerStatementQueryDto,
    format: 'xlsx' | 'pdf',
    actor: AuthenticatedUser,
  ) {
    const [office, s] = await Promise.all([
      this.organizations.findById(actor.organizationId),
      this.statement(insurerId, q),
    ]);
    const day = (iso: string) => formatDocumentDate(calendarDay(iso), 'ar');
    const money = (m: string | null): StatementCell =>
      m === null ? '' : { money: m };
    // The export is recorded BEFORE the file leaves.
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'InsurerStatement',
      entityId: insurerId,
      afterValue: { series: s.series, format, from: s.from, to: s.to },
    });
    const file = await statementFile(
      {
        officeName: office?.legalNameAr?.trim() || office?.legalName || '',
        title: `كشف حساب شركة التأمين — ${SERIES_WORD[s.series]}`,
        notes: [
          `شركة التأمين: ${s.insurer.legalNameAr?.trim() || s.insurer.legalName}`,
          s.from
            ? `من ${day(s.from)} إلى ${day(s.to)}`
            : `حتى يوم ${day(s.to)}`,
          ...s.books.map((b) => `${BOOK_WORD[b.book]}: ${b.closing} دينار`),
        ],
        tables: s.books.map((b) => ({
          name: BOOK_WORD[b.book],
          header: ['التاريخ', 'البيان', 'رقم الوثيقة', 'المبلغ', 'الرصيد'],
          widths: [14, 42, 24, 18, 18],
          rows: [
            ...(s.from
              ? [
                  {
                    strong: true,
                    cells: ['', 'الرصيد قبلها', '', '', money(b.opening)],
                  },
                ]
              : []),
            ...b.items.map((r) => ({
              cells: [
                r.occurredOn,
                EVENT_WORD[r.eventKind],
                r.policy?.policyNumber ?? '',
                r.amount === null
                  ? `${r.currency} ${r.foreignAmount}`
                  : money(r.amount),
                money(r.running),
              ],
            })),
            {
              strong: true,
              cells: ['', 'الرصيد', '', '', money(b.closing)],
            },
          ],
        })),
      },
      format,
      this.pdf,
      'LEDGER_STATEMENT',
    );
    return {
      ...file,
      fileName: `كشف-حساب-شركة-التأمين-${s.to}.${format}`,
    };
  }
}

export const SERIES_WORD: Record<InvoiceSeries, string> = {
  GENERAL: 'التأمينات العامة',
  LIFE: 'تأمينات الحياة',
};
const balanceOf = (rows: readonly StatementLineRow[]) =>
  sumMoney(rows.flatMap((r) => r.amount ?? []));
