import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { AuditService } from '../audit/audit.service';
import { RenewalCaseRepository } from '../../repositories/renewal-case.repository';
import {
  addDays,
  insurerNoticeStanding,
  isInsurerNoticeFault,
  countedInsurerNotice,
} from '../renewal/renewal-rules.config';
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
    /* MODULE 18 item 4 — the renewals whose notice is late or never came. LAST, so a spec that
     * builds this service by hand keeps its positions. */
    private readonly renewals: RenewalCaseRepository,
  ) {}

  /**
   * MODULE 18 ITEM 4 — what the renewals found: an insurer's notice that came late, or never
   * came, for a policy no violation is recorded for yet. Offered, never recorded by itself: a
   * violation is somebody's written record with the day he came to know of it.
   */
  private async fromRenewals(today: Date, figure: { value: number } | null) {
    if (figure === null) return [];
    const [cases, recorded] = await Promise.all([
      // A year back is as far as a notice that never came is still worth offering.
      this.renewals.findForNoticeFaults(addDays(today, -365)),
      this.repo.violationPolicyIds(),
    ]);
    const found: {
      renewalCaseId: string;
      policyId: string;
      policyNumber: string | null;
      insurerId: string;
      insurerName: string;
      insurerNameAr: string | null;
      kind: 'LATE_RENEWAL_NOTICE' | 'NO_RENEWAL_NOTICE';
      contractEndsOn: string;
      noticeReceivedOn: string | null;
      noticeDaysBeforeEnd: number | null;
    }[] = [];
    for (const row of cases) {
      const endsOn = row.policy.expiryDate;
      if (endsOn === null || recorded.has(row.policyId)) continue;
      const newest = countedInsurerNotice(row.insurerNotices);
      const standing = insurerNoticeStanding(
        newest,
        isoDay(addDays(endsOn, -figure.value)),
        today,
      );
      if (!isInsurerNoticeFault(standing.state)) continue;
      const insurer = insurerNamePair(row.policy.insurer);
      found.push({
        renewalCaseId: row.id,
        policyId: row.policyId,
        policyNumber: row.policy.policyNumber,
        insurerId: row.policy.insurerId,
        insurerName: insurer.legalName,
        insurerNameAr: insurer.legalNameAr,
        kind:
          standing.state === 'LATE'
            ? 'LATE_RENEWAL_NOTICE'
            : 'NO_RENEWAL_NOTICE',
        contractEndsOn: isoDay(endsOn),
        noticeReceivedOn: newest ? isoDay(newest.receivedOn) : null,
        noticeDaysBeforeEnd: newest
          ? renewalNoticeDaysBeforeEnd(endsOn, newest.receivedOn)
          : null,
      });
    }
    return found;
  }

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
        policyId: r.policyId,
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
    const noticeFigure = legalFigure(noticeRow);
    return {
      today: isoDay(today),
      noticeFigure,
      fromRenewals: await this.fromRenewals(today, noticeFigure),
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
    if (dto.policyId !== undefined) {
      // The policy is this office's and is this insurer's, or the record names the wrong one.
      const policy = await this.repo.findPolicyForViolation(dto.policyId);
      if (policy === null || policy.insurerId !== dto.insurerId) {
        throw new UnprocessableEntityException(
          refusal(
            'INSURER_VIOLATION_POLICY_NOT_THIS_INSURERS',
            'The policy named is not a policy of this office with the chosen insurer.',
          ),
        );
      }
    }
    if (dto.kind === 'NO_RENEWAL_NOTICE') {
      if (!dto.contractEndsOn) {
        throw new UnprocessableEntityException(
          refusal(
            'INSURER_VIOLATION_NOTICE_DATES_REQUIRED',
            'A renewal notice that never came needs the day the contract ends.',
          ),
        );
      }
      contractEndsOn = dayFromIso(dto.contractEndsOn);
      const figure = legalFigure(
        await this.legalValues.findInForce(
          'INSURER_RENEWAL_NOTICE_MIN_DAYS',
          today,
        ),
      );
      // The last day the notice could still have come on time has to have passed.
      if (
        figure !== null &&
        today.getTime() <= addDays(contractEndsOn, -figure.value).getTime()
      ) {
        throw new UnprocessableEntityException(
          refusal(
            'INSURER_VIOLATION_NOTICE_NOT_DUE_YET',
            `The insurer still has until ${figure.value} days before the contract ends to send its notice. That day has not passed.`,
            { min: figure.value },
          ),
        );
      }
    }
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
    const row = await this.createOnce({
      insurerId: dto.insurerId,
      kind: dto.kind,
      event: dto.event,
      policyId: dto.policyId ?? null,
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

  /** One renewal-notice violation per policy: the database refuses a second, and it is said. */
  private async createOnce(
    input: Parameters<RegulatoryReturnsRepository['createViolation']>[0],
  ) {
    try {
      return await this.repo.createViolation(input);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          refusal(
            'INSURER_VIOLATION_ALREADY_RECORDED_FOR_POLICY',
            'A renewal-notice violation is already recorded for this policy. Nothing was recorded again.',
          ),
        );
      }
      throw err;
    }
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
