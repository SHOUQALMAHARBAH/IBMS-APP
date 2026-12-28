import {
  ConflictException,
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
import { insurerNamePair } from '../../repositories/insurer-identity';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { RegulatoryReturnsRepository } from '../../repositories/regulatory-returns.repository';
import type {
  RecordViolationDto,
  RecordViolationReportDto,
} from './dto/regulatory-returns.dto';
import {
  dayFromIso,
  daysBetween,
  isoDay,
  renewalNoticeDaysBeforeEnd,
} from './regulatory-returns.config';
import {
  legalFigure,
  notAfterToday,
  servedPaper,
  todayInJordan,
} from './regulatory-shared';

/**
 * MODULE 12 item 12 — telling the Central Bank of an insurer's violation (art. 15/ص:
 * «إعلام البنك المركزي بأي مخالفة ترتكبها أي من شركات التأمين فور علمه بذلك»), including a
 * renewal notice that came later than art. 19/أ/6's days before the contract ended.
 *
 * What is kept: the event, the day the office came to know, the day it told the Central Bank,
 * and the paper. ⛔ Nothing is sent from here and nothing is blocked: a violation not yet
 * reported is DECLARED, with how many days it has been known.
 */
@Injectable()
export class InsurerViolationService {
  private readonly logger = new Logger(InsurerViolationService.name);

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
        `Insurer violations: audit row for ${input.entityId} failed: ${(err as Error).message}`,
      );
    }
  }

  async list(now: Date = new Date()) {
    const today = todayInJordan(now);
    const [rows, noticeRow] = await Promise.all([
      this.repo.violations(),
      this.legalValues.findInForce('INSURER_RENEWAL_NOTICE_MIN_DAYS', today),
    ]);
    const names = await this.repo.userNames(
      rows.flatMap((r) => [r.recordedByUserId, r.reportRecordedByUserId]),
    );
    const views = rows.map((r) => {
      const insurer = insurerNamePair(r.insurer);
      return {
        id: r.id,
        insurerId: r.insurerId,
        insurerName: insurer.legalName,
        insurerNameAr: insurer.legalNameAr,
        kind: r.kind,
        event: r.event,
        contractEndsOn: r.contractEndsOn ? isoDay(r.contractEndsOn) : null,
        noticeReceivedOn: r.noticeReceivedOn
          ? isoDay(r.noticeReceivedOn)
          : null,
        noticeDaysBeforeEnd:
          r.contractEndsOn && r.noticeReceivedOn
            ? renewalNoticeDaysBeforeEnd(r.contractEndsOn, r.noticeReceivedOn)
            : null,
        knownOn: isoDay(r.knownOn),
        reportedOn: r.reportedOn ? isoDay(r.reportedOn) : null,
        /** Not yet told to the Central Bank: how many days it has been known. */
        daysKnownUnreported:
          r.reportedOn === null ? daysBetween(r.knownOn, today) : null,
        hasPaper: r.documentId !== null,
        recordedByName: names.get(r.recordedByUserId) ?? null,
        recordedAt: r.recordedAt.toISOString(),
        reportRecordedByName:
          r.reportRecordedByUserId === null
            ? null
            : (names.get(r.reportRecordedByUserId) ?? null),
      };
    });
    return {
      today: isoDay(today),
      noticeFigure: legalFigure(noticeRow),
      violations: views,
      unreported: views.filter((v) => v.reportedOn === null).length,
    };
  }

  /** The insurers a violation can be recorded against — the office's own list, by name. */
  async insurers() {
    return (await this.repo.insurers())
      .map((insurer) => {
        const pair = insurerNamePair(insurer);
        return {
          id: insurer.id,
          name: pair.legalName,
          nameAr: pair.legalNameAr,
        };
      })
      .sort((a, b) =>
        (a.nameAr ?? a.name).localeCompare(b.nameAr ?? b.name, 'ar'),
      );
  }

  async unreportedCount(): Promise<number> {
    return (await this.list()).unreported;
  }

  async record(
    dto: RecordViolationDto,
    file: Express.Multer.File | undefined,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const today = todayInJordan(now);
    const knownOn = dayFromIso(dto.knownOn);
    const reportedOn = dto.reportedOn ? dayFromIso(dto.reportedOn) : null;
    notAfterToday(knownOn, today);
    if (reportedOn !== null) {
      notAfterToday(reportedOn, today);
      this.reportedAfterKnown(reportedOn, knownOn);
    }
    if ((await this.repo.findInsurer(dto.insurerId)) === null) {
      throw new UnprocessableEntityException(
        refusal(
          'INSURER_VIOLATION_INSURER_UNKNOWN',
          'The chosen insurer is not on this office’s list of insurers.',
        ),
      );
    }

    let contractEndsOn: Date | null = null;
    let noticeReceivedOn: Date | null = null;
    if (dto.kind === 'LATE_RENEWAL_NOTICE') {
      if (!dto.contractEndsOn || !dto.noticeReceivedOn) {
        throw new UnprocessableEntityException(
          refusal(
            'INSURER_VIOLATION_NOTICE_DATES_REQUIRED',
            'A late renewal notice needs two dates: the day the contract ends and the day the notice arrived.',
          ),
        );
      }
      contractEndsOn = dayFromIso(dto.contractEndsOn);
      noticeReceivedOn = dayFromIso(dto.noticeReceivedOn);
      notAfterToday(noticeReceivedOn, today);
      const figure = legalFigure(
        await this.legalValues.findInForce(
          'INSURER_RENEWAL_NOTICE_MIN_DAYS',
          noticeReceivedOn,
        ),
      );
      const before = renewalNoticeDaysBeforeEnd(
        contractEndsOn,
        noticeReceivedOn,
      );
      // An on-time notice is not a violation to report to anybody. Where the figure is not in
      // the register for that day, the office's own judgement stands and the row is accepted.
      if (figure !== null && before >= figure.value) {
        throw new UnprocessableEntityException(
          refusal(
            'INSURER_VIOLATION_NOTICE_NOT_LATE',
            `The notice arrived ${before} days before the contract ends, which is within the ${figure.value} days the instructions give. It is not a late notice.`,
            { days: before, min: figure.value },
          ),
        );
      }
    }

    const paper = recordPaperFrom(file, 'insurer-violation');
    const row = await this.repo.createViolation({
      insurerId: dto.insurerId,
      kind: dto.kind,
      event: dto.event,
      policyId: null,
      contractEndsOn,
      noticeReceivedOn,
      knownOn,
      reportedOn,
      paper,
      actorUserId,
    });
    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'InsurerViolationReport',
      entityId: row.id,
      afterValue: {
        insurerId: dto.insurerId,
        kind: dto.kind,
        knownOn: dto.knownOn,
        reportedOn: dto.reportedOn ?? null,
      },
    });
    return this.list(now);
  }

  private reportedAfterKnown(reportedOn: Date, knownOn: Date): void {
    if (reportedOn.getTime() < knownOn.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'INSURER_VIOLATION_REPORTED_BEFORE_KNOWN',
          'The Central Bank cannot have been told before the office came to know of the violation.',
        ),
      );
    }
  }

  /** The day the Central Bank was told — recorded once. */
  async recordReport(
    id: string,
    dto: RecordViolationReportDto,
    file: Express.Multer.File | undefined,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const row = await this.repo.findViolation(id);
    if (row === null) throw new NotFoundException('Violation not found.');
    const today = todayInJordan(now);
    const reportedOn = dayFromIso(dto.reportedOn);
    notAfterToday(reportedOn, today);
    this.reportedAfterKnown(reportedOn, row.knownOn);
    const paper = recordPaperFrom(file, 'insurer-violation-report');
    const done = await this.repo.recordViolationReport({
      id,
      reportedOn,
      paper,
      actorUserId,
    });
    if (!done) {
      throw new ConflictException(
        refusal(
          'INSURER_VIOLATION_ALREADY_REPORTED',
          'The day the Central Bank was told is already recorded for this violation. Nothing was changed.',
        ),
      );
    }
    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'InsurerViolationReport',
      entityId: id,
      afterValue: { reportedOn: dto.reportedOn, hasPaper: paper !== null },
    });
    return this.list(now);
  }

  async paper(id: string, actorUserId: string): Promise<ServedPaper> {
    const row = await this.repo.findViolation(id);
    if (row === null) throw new NotFoundException('Violation not found.');
    const paper = await servedPaper(this.documents, row.documentId);
    await this.audit.record({
      userId: actorUserId,
      action: 'READ',
      entityType: 'InsurerViolationReport',
      entityId: id,
      afterValue: { paper: 'report' },
    });
    return paper;
  }
}
