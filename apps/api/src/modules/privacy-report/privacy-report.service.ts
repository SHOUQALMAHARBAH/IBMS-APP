import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { PrivacyReportRepository } from '../../repositories/privacy-report.repository';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ltrIsolate } from '../document-generation/document-html.util';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { isoDay } from '../finance/money-day';
import { statementFile } from '../ledger/table-paper';
import { OFFICE_STANDARDS } from '../office-standard/standards.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type { IssuePrivacyReportDto } from './dto';
import { PrivacyIndicatorService } from './privacy-indicator.service';
import {
  figureInWords,
  PRIVACY_INDICATORS,
  type IndicatorKey,
  type ReportFigure,
} from './privacy-indicators.config';
import { privacyReportDue } from './privacy-report.config';

const figuresOf = (figures: Prisma.JsonValue): ReportFigure[] =>
  figures as unknown as ReportFigure[];
/** With the paper's title, and the screen that lists what was counted. */
const shown = (figure: ReportFigure) => ({
  ...figure,
  paperTitle: OFFICE_STANDARDS[figure.paper].title,
  opens: PRIVACY_INDICATORS[figure.key as IndicatorKey]?.opens ?? null,
});

/** PRIV-STD-01, 6.7 — the state of privacy in the office, twice a year, from its own records. */
@Injectable()
export class PrivacyReportService {
  constructor(
    private readonly reports: PrivacyReportRepository,
    private readonly indicators: PrivacyIndicatorService,
    private readonly policies: SlaPolicyRepository,
    private readonly organizations: OrganizationRepository,
    private readonly audit: AuditService,
    private readonly pdf: PdfRendererService,
  ) {}

  private async next(actor: AuthenticatedUser) {
    const { startsOn, dueOn } = await privacyReportDue(
      this.reports,
      this.policies,
      actor.organizationId,
    );
    return { startsOn, dueOn, endsOn: todayInJordan() };
  }

  async overview(actor: AuthenticatedUser) {
    const [{ startsOn, endsOn, dueOn }, issued] = await Promise.all([
      this.next(actor),
      this.reports.list(),
    ]);
    const names = await this.reports.namesOf(
      issued.map((r) => r.issuedByUserId),
    );
    const mayIssue = startsOn.getTime() <= endsOn.getTime();
    return {
      dueOn: dueOn ? isoDay(dueOn) : null,
      late: dueOn !== null && dueOn.getTime() < endsOn.getTime(),
      /** Nothing to count yet on the very day a report was issued. */
      current: mayIssue
        ? {
            periodStart: isoDay(startsOn),
            periodEnd: isoDay(endsOn),
            figures: (await this.indicators.figures(startsOn, endsOn)).map(
              shown,
            ),
          }
        : null,
      reports: issued.map((r) => ({
        id: r.id,
        periodStart: isoDay(r.periodStart),
        periodEnd: isoDay(r.periodEnd),
        issuedAt: r.issuedAt,
        issuedByName: names.get(r.issuedByUserId) ?? null,
      })),
    };
  }

  async issue(dto: IssuePrivacyReportDto, actor: AuthenticatedUser) {
    const { startsOn, endsOn } = await this.next(actor);
    if (startsOn.getTime() > endsOn.getTime()) throw this.issuedToday();
    const figures = await this.indicators.figures(startsOn, endsOn);
    try {
      const { id } = await this.reports.create({
        periodStart: startsOn,
        periodEnd: endsOn,
        figures: figures as unknown as Prisma.InputJsonValue,
        note: dto.note || null,
        issuedByUserId: actor.id,
      });
      await this.audit.record({
        userId: actor.id,
        action: 'CREATE',
        entityType: 'PrivacyStatusReport',
        entityId: id,
        afterValue: {
          periodStart: isoDay(startsOn),
          periodEnd: isoDay(endsOn),
        },
      });
      return { id };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      )
        throw this.issuedToday();
      throw err;
    }
  }

  private issuedToday() {
    return new ConflictException(
      refusal(
        'PRIVACY_REPORT_ISSUED_TODAY',
        'A report that ends today was issued already; the next begins tomorrow.',
      ),
    );
  }

  private async issued(id: string) {
    const report = await this.reports.find(id);
    if (!report) throw new NotFoundException('There is no such report.');
    const names = await this.reports.namesOf([report.issuedByUserId]);
    return {
      id: report.id,
      periodStart: isoDay(report.periodStart),
      periodEnd: isoDay(report.periodEnd),
      issuedAt: report.issuedAt,
      issuedByName: names.get(report.issuedByUserId) ?? null,
      note: report.note,
      figures: figuresOf(report.figures),
    };
  }

  async one(id: string) {
    const report = await this.issued(id);
    return { ...report, figures: report.figures.map(shown) };
  }

  async file(id: string, actor: AuthenticatedUser) {
    const [report, office] = await Promise.all([
      this.issued(id),
      this.organizations.findById(actor.organizationId),
    ]);
    const title = `تقرير حالة الخصوصية من ${report.periodStart} إلى ${report.periodEnd}`;
    const file = await statementFile(
      {
        officeName: office?.legalNameAr?.trim() || office?.legalName || '',
        title,
        notes: [
          `أعدّه مسؤول حماية البيانات: ${report.issuedByName ?? ''}، يوم ${isoDay(todayInJordan(report.issuedAt))}`,
          ...(report.note ? [report.note] : []),
        ],
        tables: [...new Set(report.figures.map((f) => f.paper))].map(
          (paper) => ({
            name: OFFICE_STANDARDS[paper].title,
            header: ['المؤشر', 'المستهدف', 'الرقم'],
            rows: report.figures
              .filter((f) => f.paper === paper)
              .map((f) => ({
                cells: [
                  f.how ? `${f.text}. ${f.how}` : f.text,
                  // The sign and its number are read the way they are written, or «≤» turns into «≥» in a right-to-left line.
                  f.target.replace(/^[≤≥](\s*\d+%?)?/, ltrIsolate),
                  figureInWords(f),
                ],
              })),
          }),
        ),
      },
      'pdf',
      this.pdf,
      'PRIVACY_REPORT',
    );
    return { ...file, fileName: `${title}.pdf` };
  }
}
