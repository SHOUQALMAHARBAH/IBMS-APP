import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { Injectable, Logger } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types';
import { AuditService } from '../audit/audit.service';
import {
  buildPlainWorkbook,
  XLSX_CONTENT_TYPE,
  type PlainCell,
} from '../../common/plain-workbook';
import { FinancialReportRepository } from '../../repositories/financial-report.repository';
import { ComplaintRepository } from '../../repositories/complaint.repository';
import { RegulatoryReturnsRepository } from '../../repositories/regulatory-returns.repository';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import {
  DOCUMENT_BASE_CSS,
  escapeHtml,
  formatDocumentDate,
} from '../document-generation/document-html.util';
import type { CommissionRollupEntryRow } from '../finance/finance.config';
import {
  buildStatement,
  statementContract,
  statementRecords,
  type StatementContract,
  type StatementFilter,
} from './brokerage-statement.config';
import type {
  SaveConcentrationThresholdDto,
  WriteConcentrationReasonDto,
} from './dto/regulatory-returns.dto';
import { todayInJordan, yearInRange } from './regulatory-shared';

const lineName = (row: { lineNameAr: string | null; line: string }) =>
  row.lineNameAr ?? row.line;
const insurerName = (row: {
  insurerNameAr: string | null;
  insurerName: string;
}) => row.insurerNameAr?.trim() || row.insurerName;

/**
 * MODULE 12 items 9 and 10 — the yearly statement, the records behind each of its figures,
 * its two files, and what art. 15/م asks about the insurers the office dealt with.
 */
@Injectable()
export class BrokerageStatementService {
  private readonly logger = new Logger(BrokerageStatementService.name);

  constructor(
    private readonly repo: RegulatoryReturnsRepository,
    private readonly financial: FinancialReportRepository,
    private readonly offices: ComplaintRepository,
    private readonly legalValues: LegalValueRepository,
    private readonly pdf: PdfRendererService,
    private readonly audit: AuditService,
  ) {}

  /** Every contract of the book, each with the commission rows the financial report counts. */
  private async book(): Promise<StatementContract[]> {
    const [policies, entries] = await Promise.all([
      this.repo.statementPolicies(),
      this.financial.loadCommissionRollupEntries(),
    ]);
    const entryById = new Map(entries.map((e) => [e.entryId, e]));
    const entriesByPolicy = new Map<string, CommissionRollupEntryRow[]>();
    const byId = new Map(policies.map((p) => [p.id, p]));
    const ids = [...entryById.keys()];
    for (let at = 0; at < ids.length; at += 2000) {
      const found = await this.repo.commissionEntries(ids.slice(at, at + 2000));
      for (const row of found) {
        const list = entriesByPolicy.get(row.policy.id) ?? [];
        list.push(entryById.get(row.id)!);
        entriesByPolicy.set(row.policy.id, list);
        // A policy with commission and no issued premium is in the book for its commission.
        if (!byId.has(row.policy.id)) byId.set(row.policy.id, row.policy);
      }
    }
    return [...byId.values()].map((policy) =>
      statementContract(policy, entriesByPolicy.get(policy.id) ?? []),
    );
  }

  private async threshold(): Promise<number | null> {
    const setting = await this.repo.setting();
    return setting?.insurerConcentrationSharePercent?.toNumber() ?? null;
  }

  /** Art. 15/م's three, from the legal-values register; null while no row is in force. */
  private async minInsurers(): Promise<number | null> {
    const row = await this.legalValues.findInForce(
      'MIN_INSURERS_PER_YEAR',
      todayInJordan(),
    );
    return row?.numericValue?.toNumber() ?? null;
  }

  private yearOrThis(year: number | undefined): number {
    const today = todayInJordan();
    const chosen = year ?? today.getUTCFullYear();
    yearInRange(chosen, today);
    return chosen;
  }

  async statement(yearAsked: number | undefined) {
    const year = this.yearOrThis(yearAsked);
    const [book, threshold, minInsurers] = await Promise.all([
      this.book(),
      this.threshold(),
      this.minInsurers(),
    ]);
    return buildStatement(book, year, threshold, minInsurers);
  }

  async records(year: number, filter: StatementFilter) {
    return statementRecords(await this.book(), this.yearOrThis(year), filter);
  }

  // ── item 10 — fewer than three insurers, or concentration ──────────────────────────────

  async concentration(yearAsked: number | undefined) {
    const statement = await this.statement(yearAsked);
    const reasons = await this.repo.concentrationReasons(statement.year);
    const names = await this.repo.userNames(
      reasons.map((r) => r.writtenByUserId),
    );
    return {
      year: statement.year,
      years: statement.years,
      ...statement.concentration,
      insurers: statement.byInsurer
        .filter((row) => row.contracts > 0)
        .map((row) => ({
          insurerId: row.insurerId,
          insurerName: row.insurerName,
          insurerNameAr: row.insurerNameAr,
          contracts: row.contracts,
          premium: row.premium,
          sharePercent: row.sharePercent,
        })),
      reasons: reasons.map((r) => ({
        id: r.id,
        reason: r.reason,
        insurerCountAtWriting: r.insurerCountAtWriting,
        topSharePercentAtWriting:
          r.topSharePercentAtWriting?.toNumber() ?? null,
        thresholdPercentAtWriting:
          r.thresholdPercentAtWriting?.toNumber() ?? null,
        writtenByName: names.get(r.writtenByUserId) ?? null,
        writtenAt: r.writtenAt.toISOString(),
      })),
    };
  }

  /** A reason is ADDED; the earlier ones stay, each with the figures it was written against. */
  async writeReason(dto: WriteConcentrationReasonDto, actorUserId: string) {
    const statement = await this.statement(dto.year);
    const row = await this.repo.createConcentrationReason({
      year: statement.year,
      reason: dto.reason,
      insurerCountAtWriting: statement.concentration.insurerCount,
      topSharePercentAtWriting:
        statement.concentration.topSharePercent?.toFixed(2) ?? null,
      thresholdPercentAtWriting:
        statement.concentration.thresholdPercent?.toFixed(2) ?? null,
      actorUserId,
    });
    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'InsurerConcentrationReason',
      entityId: row.id,
      afterValue: {
        year: row.year,
        insurerCount: row.insurerCountAtWriting,
        topSharePercent: statement.concentration.topSharePercent,
      },
    });
    return this.concentration(statement.year);
  }

  /** The percentage is the OFFICE's own — the article gives none. Null clears it. */
  async saveThreshold(dto: SaveConcentrationThresholdDto, actorUserId: string) {
    const before = await this.threshold();
    const percent =
      dto.percent === null ? null : Math.min(100, Number(dto.percent));
    await this.repo.saveSetting(
      {
        insurerConcentrationSharePercent:
          percent === null ? null : percent.toFixed(2),
      },
      actorUserId,
    );
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'OfficeRegulatorySetting',
      entityId: actorUserId,
      beforeValue: { insurerConcentrationSharePercent: before },
      afterValue: { insurerConcentrationSharePercent: percent },
    });
    return { thresholdPercent: percent };
  }

  // ── the two files ──────────────────────────────────────────────────────────────────────

  async file(year: number, format: 'xlsx' | 'pdf', actor: AuthenticatedUser) {
    const book = await this.book();
    const statement = buildStatement(
      book,
      this.yearOrThis(year),
      await this.threshold(),
      await this.minInsurers(),
    );
    const contracts = statementRecords(book, statement.year, {});
    const { office } = await this.offices.officeForMechanism(
      actor.organizationId,
    );
    const officeName = office?.legalNameAr?.trim() || office?.legalName || '';
    const title = `كشف أعمال وساطة التأمين لسنة ${statement.year}`;
    const share = (value: number | null) =>
      value === null ? '' : `${value.toFixed(2)}%`;

    let bytes: Buffer;
    if (format === 'xlsx') {
      const num = (value: string | null): PlainCell =>
        value === null ? '' : { number: value };
      bytes = buildPlainWorkbook(
        [
          {
            name: 'الملخّص',
            notes: [
              officeName,
              title,
              statement.layoutNotice,
              statement.basisNotice,
            ],
            header: ['البند', 'القيمة'],
            widths: [36, 22],
            rows: [
              ['عدد العقود', { number: String(statement.totals.contracts) }],
              ['مجموع الأقساط (دينار)', num(statement.totals.premium)],
              [
                'العمولة المحسوبة (دينار)',
                num(statement.totals.commissionEarned),
              ],
              [
                'العمولة بعد المردود (دينار)',
                num(statement.totals.commissionNetEarned),
              ],
              [
                'عدد شركات التأمين',
                { number: String(statement.totals.insurers) },
              ],
            ],
          },
          {
            name: 'حسب شركة التأمين',
            header: [
              'شركة التأمين',
              'عدد العقود',
              'الأقساط (دينار)',
              'الحصّة من الأقساط',
              'العمولة المحسوبة (دينار)',
            ],
            widths: [40, 14, 20, 18, 24],
            rows: statement.byInsurer.map((row) => [
              insurerName(row),
              { number: String(row.contracts) },
              num(row.premium),
              share(row.sharePercent),
              num(row.commissionEarned),
            ]),
          },
          {
            name: 'حسب فرع التأمين',
            header: [
              'فرع التأمين',
              'عدد العقود',
              'الأقساط (دينار)',
              'العمولة المحسوبة (دينار)',
            ],
            widths: [36, 14, 20, 24],
            rows: statement.byLine.map((row) => [
              lineName(row),
              { number: String(row.contracts) },
              num(row.premium),
              num(row.commissionEarned),
            ]),
          },
          {
            name: 'حسب نوع التأمين',
            header: [
              'نوع التأمين',
              'عدد العقود',
              'الأقساط (دينار)',
              'العمولة المحسوبة (دينار)',
            ],
            widths: [28, 14, 20, 24],
            rows: statement.byType.map((row) => [
              row.typeAr,
              { number: String(row.contracts) },
              num(row.premium),
              num(row.commissionEarned),
            ]),
          },
          {
            name: 'العقود',
            header: [
              'رقم الوثيقة',
              'العميل',
              'شركة التأمين',
              'فرع التأمين',
              'تاريخ بداية التغطية',
              'القسط (دينار)',
              'العمولة المحسوبة (دينار)',
            ],
            widths: [22, 34, 34, 26, 20, 18, 24],
            rows: contracts.records.map((row) => [
              row.policyNumber ?? '',
              row.customerName,
              insurerName(row),
              lineName(row),
              row.day,
              num(row.premium),
              num(row.commissionEarned),
            ]),
          },
        ],
        'BROKERAGE_STATEMENT',
      );
    } else {
      const table = (
        head: readonly string[],
        rows: readonly (readonly string[])[],
      ) =>
        `<table><thead><tr>${head.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`,
          )
          .join('')}</tbody></table>`;
      const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>${DOCUMENT_BASE_CSS}
  h2 { font-size: 15px; margin: 22px 0 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #c9d1da; padding: 5px 8px; text-align: start; }
  th { background: #eef2f6; }
  .notice { border: 1px solid #c9d1da; padding: 8px 10px; margin: 10px 0; font-size: 12px; }
</style>
</head>
<body>
<section dir="rtl" lang="ar">
  <h1>${escapeHtml(officeName)}</h1>
  <p class="meta">${escapeHtml(title)} — ${formatDocumentDate(new Date(), 'ar')}</p>
  <p class="notice">${escapeHtml(statement.layoutNotice)}<br>${escapeHtml(statement.basisNotice)}</p>
  <h2>الملخّص</h2>
  ${table(
    ['البند', 'القيمة'],
    [
      ['عدد العقود', String(statement.totals.contracts)],
      ['مجموع الأقساط (دينار)', statement.totals.premium],
      ['العمولة المحسوبة (دينار)', statement.totals.commissionEarned],
      ['العمولة بعد المردود (دينار)', statement.totals.commissionNetEarned],
      ['عدد شركات التأمين', String(statement.totals.insurers)],
    ],
  )}
  <h2>حسب شركة التأمين</h2>
  ${table(
    [
      'شركة التأمين',
      'عدد العقود',
      'الأقساط (دينار)',
      'الحصّة من الأقساط',
      'العمولة المحسوبة (دينار)',
    ],
    statement.byInsurer.map((row) => [
      insurerName(row),
      String(row.contracts),
      row.premium,
      share(row.sharePercent),
      row.commissionEarned,
    ]),
  )}
  <h2>حسب فرع التأمين</h2>
  ${table(
    [
      'فرع التأمين',
      'عدد العقود',
      'الأقساط (دينار)',
      'العمولة المحسوبة (دينار)',
    ],
    statement.byLine.map((row) => [
      lineName(row),
      String(row.contracts),
      row.premium,
      row.commissionEarned,
    ]),
  )}
  <h2>حسب نوع التأمين</h2>
  ${table(
    [
      'نوع التأمين',
      'عدد العقود',
      'الأقساط (دينار)',
      'العمولة المحسوبة (دينار)',
    ],
    statement.byType.map((row) => [
      row.typeAr,
      String(row.contracts),
      row.premium,
      row.commissionEarned,
    ]),
  )}
</section>
</body>
</html>`;
      bytes = await this.pdf.renderHtmlToPdf(html, 'BROKERAGE_STATEMENT');
    }

    // The export is recorded BEFORE the file leaves.
    await this.audit.record({
      userId: actor.id,
      action: 'EXPORT',
      entityType: 'BrokerageStatement',
      entityId: actor.organizationId,
      afterValue: {
        year: statement.year,
        format,
        contracts: statement.totals.contracts,
      },
    });
    return {
      bytes,
      contentType: format === 'xlsx' ? XLSX_CONTENT_TYPE : 'application/pdf',
      fileName: `كشف-أعمال-الوساطة-${statement.year}.${format}`,
    };
  }

  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Brokerage statement: audit row for ${input.entityType} failed: ${(err as Error).message}`,
      );
    }
  }
}
