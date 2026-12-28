import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { refusal } from '../../common/domain-refusal-codes';
import {
  recordPaperFrom,
  type ServedPaper,
} from '../../common/record-paper.util';
import { DocumentRepository } from '../../repositories/document.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { RegulatoryReturnsRepository } from '../../repositories/regulatory-returns.repository';
import type {
  RecordSubmissionDto,
  SaveYearEndDto,
} from './dto/regulatory-returns.dto';
import {
  contractDay,
  dayFromIso,
  finalAccountsDueOn,
  financialYearEnd,
  idleLineStanding,
  IDLE_LINE_ALERT_FROM_MONTHS,
  isoDay,
  SUBMISSION_ARTICLE,
  SUBMISSION_KINDS,
  submissionStatus,
} from './regulatory-returns.config';
import {
  legalFigure,
  notAfterToday,
  servedPaper,
  todayInJordan,
  yearInRange,
} from './regulatory-shared';

/**
 * MODULE 12 items 8 and 11 — what art. 18/أ asks the office to give the Central Bank each year,
 * and the licensed lines that have had no business (art. 21/أ/10).
 *
 * ⚠️ `ComplianceCalendarItem` was measured and does NOT fit item 8: it is a line of text with a
 * date — no file, no year, no «sent on», no history of what was sent. So the five items are
 * their own table, and each sending is a row that is never rewritten.
 *
 * ⛔ ONLY THE FINAL ACCOUNTS HAVE A DATE IN THE TEXT («خلال مدة لا تتجاوز أربع أشهر من نهاية السنة
 * المالية»). The other four are due «وفقاً للمواعيد … المحددة بقرار من البنك المركزي», and that
 * decision is not among the papers held — so they are never called late here.
 */
@Injectable()
export class RegulatorSubmissionService {
  private readonly logger = new Logger(RegulatorSubmissionService.name);

  constructor(
    private readonly repo: RegulatoryReturnsRepository,
    private readonly legalValues: LegalValueRepository,
    private readonly documents: DocumentRepository,
    private readonly audit: AuditService,
  ) {}

  private async safeAudit(
    input: Parameters<AuditService['record']>[0],
  ): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Regulator submissions: audit row for ${input.entityType} failed: ${(err as Error).message}`,
      );
    }
  }

  async overview(yearAsked: number | undefined, now: Date = new Date()) {
    const today = todayInJordan(now);
    const year = yearAsked ?? today.getUTCFullYear() - 1;
    yearInRange(year, today);
    const [setting, rows, monthsRow] = await Promise.all([
      this.repo.setting(),
      this.repo.submissions(year),
      this.legalValues.findInForce(
        'FINAL_ACCOUNTS_DUE_MONTHS_AFTER_YEAR_END',
        today,
      ),
    ]);
    const months = legalFigure(monthsRow);
    const [names, files] = await Promise.all([
      this.repo.userNames(rows.map((r) => r.recordedByUserId)),
      this.repo.documentNames(rows.map((r) => r.documentId)),
    ]);
    const yearEndSet =
      setting?.financialYearEndMonth != null &&
      setting?.financialYearEndDay != null;
    const yearEnd = yearEndSet
      ? financialYearEnd(
          year,
          setting.financialYearEndMonth!,
          setting.financialYearEndDay!,
        )
      : null;

    const items = SUBMISSION_KINDS.map((kind) => {
      const sent = rows.filter((r) => r.kind === kind);
      const dueOn =
        kind === 'FINAL_ACCOUNTS' && yearEnd !== null && months !== null
          ? finalAccountsDueOn(yearEnd, months.value)
          : null;
      const first = sent.length > 0 ? sent[0].sentOn : null;
      return {
        kind,
        article: SUBMISSION_ARTICLE[kind],
        /** The text gives this item a date. False: nothing we hold says when it is due. */
        hasLegalDate: kind === 'FINAL_ACCOUNTS',
        dueOn: dueOn === null ? null : isoDay(dueOn),
        /** The final accounts have a date in the text and the office has not said its year end. */
        yearEndMissing: kind === 'FINAL_ACCOUNTS' && yearEnd === null,
        status: submissionStatus(first, dueOn, today),
        submissions: sent.map((r) => ({
          id: r.id,
          sentOn: isoDay(r.sentOn),
          fileName: files.get(r.documentId) ?? null,
          note: r.note,
          recordedByName: names.get(r.recordedByUserId) ?? null,
          recordedAt: r.recordedAt.toISOString(),
        })),
      };
    });

    return {
      year,
      today: isoDay(today),
      yearEnd: yearEndSet
        ? {
            month: setting.financialYearEndMonth!,
            day: setting.financialYearEndDay!,
            endsOn: isoDay(yearEnd!),
          }
        : null,
      finalAccountsMonths: months,
      items,
      overdue: items.filter((item) => item.status === 'OVERDUE').length,
    };
  }

  /** How many yearly items are overdue for last year — the day home's line. */
  async overdueCount(now: Date = new Date()): Promise<number> {
    return (await this.overview(undefined, now)).overdue;
  }

  async record(
    dto: RecordSubmissionDto,
    file: Express.Multer.File | undefined,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const today = todayInJordan(now);
    yearInRange(dto.year, today);
    const sentOn = dayFromIso(dto.sentOn);
    notAfterToday(sentOn, today);
    const paper = recordPaperFrom(file, 'regulator-submission');
    if (paper === null) {
      throw new UnprocessableEntityException(
        refusal(
          'REGULATOR_SUBMISSION_PAPER_REQUIRED',
          'Attach the file that was sent. A submission is recorded with what was sent.',
        ),
      );
    }
    const row = await this.repo.createSubmission({
      kind: dto.kind,
      year: dto.year,
      sentOn,
      note: dto.note ?? null,
      paper,
      actorUserId,
    });
    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'RegulatorSubmission',
      entityId: row.id,
      afterValue: { kind: row.kind, year: row.year, sentOn: dto.sentOn },
    });
    return this.overview(dto.year, now);
  }

  async paper(id: string, actorUserId: string): Promise<ServedPaper> {
    const row = await this.repo.findSubmission(id);
    if (row === null) throw new NotFoundException('Submission not found.');
    const paper = await servedPaper(this.documents, row.documentId);
    await this.audit.record({
      userId: actorUserId,
      action: 'READ',
      entityType: 'RegulatorSubmission',
      entityId: id,
      afterValue: { paper: 'sent-file' },
    });
    return paper;
  }

  /** The office's own financial year end — the day art. 18/أ/1's four months are counted from. */
  async saveYearEnd(dto: SaveYearEndDto, actorUserId: string) {
    // 29 February is a real year end; 31 April is not a day of any year.
    const longest = new Date(Date.UTC(2028, dto.month, 0)).getUTCDate();
    if (dto.day > longest) {
      throw new UnprocessableEntityException(
        refusal(
          'REGULATOR_YEAR_END_NOT_A_DAY',
          'That month does not have that day. Choose the last day of your financial year.',
        ),
      );
    }
    const before = await this.repo.setting();
    await this.repo.saveSetting(
      { financialYearEndMonth: dto.month, financialYearEndDay: dto.day },
      actorUserId,
    );
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'OfficeRegulatorySetting',
      entityId: actorUserId,
      beforeValue: {
        financialYearEndMonth: before?.financialYearEndMonth ?? null,
        financialYearEndDay: before?.financialYearEndDay ?? null,
      },
      afterValue: {
        financialYearEndMonth: dto.month,
        financialYearEndDay: dto.day,
      },
    });
    return { month: dto.month, day: dto.day };
  }

  // ── item 11 — a licensed line with no business (art. 21/أ/10) ──────────────────────────

  /**
   * «فرع» in the article is a licensed INSURANCE LINE — the lines the licence in force names.
   * The office's geographic branches are listed under them as information only: nothing in the
   * article is about them, so they carry a date and no alert.
   */
  async idleLines(now: Date = new Date()) {
    const today = todayInJordan(now);
    const [licence, policies, branches, monthsRow] = await Promise.all([
      this.repo.currentLicence(),
      this.repo.policyLineDays(),
      this.repo.branches(),
      this.legalValues.findInForce('LICENSED_LINE_IDLE_MONTHS', today),
    ]);
    const months = legalFigure(monthsRow);

    const lastByLine = new Map<string, Date>();
    const lastByBranch = new Map<string, Date>();
    const later = (map: Map<string, Date>, key: string | null, at: Date) => {
      if (key === null) return;
      const known = map.get(key);
      if (known === undefined || known.getTime() < at.getTime()) {
        map.set(key, at);
      }
    };
    for (const policy of policies) {
      const at = contractDay(policy.inceptionDate, policy.createdAt);
      // A contract that has not begun yet is not «business done».
      if (at.getTime() > today.getTime()) continue;
      later(lastByLine, policy.officeInsuranceLineId, at);
      later(lastByLine, policy.insuranceLineId, at);
      later(lastByBranch, policy.branchId, at);
    }

    const lines = (licence?.scopeLines ?? [])
      .map((scope) => {
        const source = scope.officeInsuranceLine ?? scope.insuranceLine;
        const key = scope.officeInsuranceLineId ?? scope.insuranceLineId;
        const last = key === null ? null : (lastByLine.get(key) ?? null);
        const licensedOn = contractDay(
          licence?.issuedAt ?? null,
          scope.createdAt,
        );
        const standing =
          months === null
            ? null
            : idleLineStanding(last, licensedOn, today, months.value);
        return {
          scopeLineId: scope.id,
          nameAr: source?.nameAr ?? null,
          nameEn: source?.nameEn ?? null,
          category: source?.category ?? null,
          lastContractOn: last === null ? null : isoDay(last),
          countedFrom: standing === null ? null : isoDay(standing.countedFrom),
          monthsIdle: standing?.monthsIdle ?? null,
          alert: standing?.alert ?? false,
          reachedLegalPeriod: standing?.reachedLegalPeriod ?? false,
        };
      })
      .sort(
        (a, b) =>
          (b.monthsIdle ?? -1) - (a.monthsIdle ?? -1) ||
          (a.nameAr ?? '').localeCompare(b.nameAr ?? ''),
      );

    return {
      today: isoDay(today),
      figure: months,
      alertFromMonths: IDLE_LINE_ALERT_FROM_MONTHS,
      licence:
        licence === null
          ? null
          : {
              licenseNumber: licence.licenseNumber,
              expiresOn: isoDay(licence.expiresAt),
            },
      lines,
      alerting: lines.filter((line) => line.alert).length,
      branches: branches.map((branch) => {
        const last = lastByBranch.get(branch.id) ?? null;
        return {
          branchId: branch.id,
          name: branch.nameAr?.trim() || branch.name || null,
          lastContractOn: last === null ? null : isoDay(last),
        };
      }),
    };
  }

  async idleLineAlertCount(now: Date = new Date()): Promise<number> {
    return (await this.idleLines(now)).alerting;
  }
}
