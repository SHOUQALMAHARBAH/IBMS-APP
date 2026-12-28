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
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import {
  RegulatoryReturnsRepository,
  type CourseRow,
} from '../../repositories/regulatory-returns.repository';
import type {
  RecordCourseDto,
  WithdrawCourseDto,
} from './dto/regulatory-returns.dto';
import {
  day,
  dayFromIso,
  isoDay,
  trainingStanding,
  type TrainingStanding,
} from './regulatory-returns.config';
import {
  legalFigure,
  servedPaper,
  todayInJordan,
  yearInRange,
} from './regulatory-shared';

/**
 * MODULE 12 part 2 — ONE training register (art. 15/ل).
 *
 * Every course of every person, of the three kinds — professional, anti-money-laundering,
 * security awareness — in one table. The security-awareness rows that existed were moved here by
 * migration, and module 15's AML training is a course of this register, not a second one.
 *
 * ⛔ THE COUNTER BLOCKS NOTHING. Fifteen hours not reached is declared on the register, on the
 * person and on the day home; no act of the office is refused because of it.
 */

export interface CourseView {
  id: string;
  employeeId: string;
  kind: string;
  title: string;
  provider: string | null;
  startsOn: string | null;
  endsOn: string | null;
  hours: string | null;
  content: string | null;
  hasCertificate: boolean;
  /** Came from the old security-awareness table: it has no hours and is counted nowhere. */
  movedFromOldRegister: boolean;
  dueAt: string | null;
  recordedByName: string | null;
  recordedAt: string;
  withdrawn: { at: string; reason: string; byName: string | null } | null;
}

const dayOrNull = (value: Date | null) =>
  value === null ? null : isoDay(value);

@Injectable()
export class TrainingService {
  private readonly logger = new Logger(TrainingService.name);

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
        `Training register: audit row for ${input.entityType} ${input.entityId} failed: ${(err as Error).message}`,
      );
    }
  }

  private view(course: CourseRow, names: Map<string, string>): CourseView {
    return {
      id: course.id,
      employeeId: course.employeeId,
      kind: course.kind,
      title: course.title,
      provider: course.provider,
      startsOn: dayOrNull(course.startsOn),
      endsOn: dayOrNull(course.endsOn),
      hours: course.hours === null ? null : course.hours.toString(),
      content: course.content,
      hasCertificate: course.certificateDocumentId !== null,
      movedFromOldRegister: course.movedFromSecurityAwarenessId !== null,
      dueAt: dayOrNull(course.dueAt),
      recordedByName:
        course.recordedByUserId === null
          ? null
          : (names.get(course.recordedByUserId) ?? null),
      recordedAt: course.recordedAt.toISOString(),
      withdrawn:
        course.withdrawnAt === null
          ? null
          : {
              at: course.withdrawnAt.toISOString(),
              reason: course.withdrawnReason ?? '',
              byName:
                course.withdrawnByUserId === null
                  ? null
                  : (names.get(course.withdrawnByUserId) ?? null),
            },
    };
  }

  /**
   * The register for one calendar year: every person with what he did, what is left, and
   * whether the figure of the article applies to him.
   *
   * WHO THE FIFTEEN HOURS ARE ASKED OF. The article names the natural broker, the manager of
   * the insurance business and whoever practises brokerage. This system knows that of a person
   * in two places only — a licensed role written on his file, or a Central Bank approval — so
   * those are the people counted, and the screen says so. (A question, with this as its default.)
   */
  async register(yearAsked: number | undefined, now: Date = new Date()) {
    const today = todayInJordan(now);
    const year = yearAsked ?? today.getUTCFullYear();
    yearInRange(year, today);
    // The figure in force on the last day of that year, or today for the year still running.
    const lastDay = day(year, 12, 31);
    const at = lastDay.getTime() < today.getTime() ? lastDay : today;
    const [employees, courses, figureRow] = await Promise.all([
      this.repo.employees(),
      this.repo.courses(),
      this.legalValues.findInForce('ANNUAL_TRAINING_HOURS_MIN', at),
    ]);
    const figure = legalFigure(figureRow);
    const names = await this.repo.userNames(
      courses.flatMap((c) => [c.recordedByUserId, c.withdrawnByUserId]),
    );
    const byEmployee = new Map<string, CourseRow[]>();
    for (const course of courses) {
      const list = byEmployee.get(course.employeeId) ?? [];
      list.push(course);
      byEmployee.set(course.employeeId, list);
    }

    const people = employees
      .map((employee) => {
        const own = byEmployee.get(employee.id) ?? [];
        const asked =
          (employee.licensedRole ?? '').trim() !== '' ||
          employee.cbjApprovalStatus !== null;
        const left =
          employee.terminationDate !== null &&
          employee.terminationDate.getTime() < day(year, 1, 1).getTime();
        const standing: TrainingStanding | null =
          figure === null
            ? null
            : trainingStanding(
                own.map((c) => ({
                  endsOn: c.endsOn,
                  hours: c.hours === null ? null : c.hours.toNumber(),
                  withdrawn: c.withdrawnAt !== null,
                })),
                year,
                figure.value,
                today,
              );
        const ofYear = own.filter(
          (c) =>
            (c.endsOn ?? c.completedAt ?? c.dueAt ?? c.recordedAt)
              .toISOString()
              .slice(0, 4) === String(year),
        );
        return {
          employeeId: employee.id,
          fullName: employee.fullName,
          position: employee.position,
          licensedRole: employee.licensedRole,
          hasCentralBankApproval: employee.cbjApprovalStatus !== null,
          /** The article's hours are asked of this person. */
          asked,
          leftBeforeThisYear: left,
          standing,
          courses: ofYear.map((c) => this.view(c, names)),
        };
      })
      // Someone who left before the year began is on the register only if he has a course in it.
      .filter((p) => !p.leftBeforeThisYear || p.courses.length > 0);

    const askedPeople = people.filter(
      (p) => p.asked && !p.leftBeforeThisYear && p.standing !== null,
    );
    return {
      year,
      today: isoDay(today),
      figure,
      people,
      summary: {
        asked: askedPeople.length,
        short: askedPeople.filter((p) => p.standing!.short).length,
        alerting: askedPeople.filter((p) => p.standing!.alert).length,
        yearEndedShort: askedPeople.filter((p) => p.standing!.yearEndedShort)
          .length,
      },
    };
  }

  /** How many people the day home should name: hours still owed inside the alert window. */
  async alertingCount(now: Date = new Date()): Promise<number> {
    return (await this.register(undefined, now)).summary.alerting;
  }

  async record(
    dto: RecordCourseDto,
    file: Express.Multer.File | undefined,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const today = todayInJordan(now);
    const endsOn = dayFromIso(dto.endsOn);
    const startsOn = dto.startsOn ? dayFromIso(dto.startsOn) : null;
    if (endsOn.getTime() > today.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'TRAINING_COURSE_NOT_OVER_YET',
          'A course is recorded once it is over: its hours are counted on its last day.',
        ),
      );
    }
    if (startsOn !== null && startsOn.getTime() > endsOn.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'TRAINING_COURSE_DATES_OUT_OF_ORDER',
          'The course cannot end before it begins.',
        ),
      );
    }
    if (Number(dto.hours) <= 0) {
      throw new UnprocessableEntityException(
        refusal(
          'TRAINING_COURSE_HOURS_NOT_POSITIVE',
          'Enter how many hours the course was — more than zero.',
        ),
      );
    }
    if (!(await this.repo.employeeExists(dto.employeeId))) {
      throw new UnprocessableEntityException(
        refusal(
          'TRAINING_EMPLOYEE_UNKNOWN',
          'The chosen person is not on this office’s employee register.',
        ),
      );
    }
    const certificate = recordPaperFrom(file, 'training-certificate');
    const course = await this.repo.createCourse({
      employeeId: dto.employeeId,
      kind: dto.kind,
      title: dto.title,
      provider: dto.provider ?? null,
      startsOn,
      endsOn,
      hours: dto.hours,
      content: dto.content ?? null,
      certificate,
      actorUserId,
    });
    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'TrainingCourse',
      entityId: course.id,
      afterValue: {
        employeeId: course.employeeId,
        kind: course.kind,
        title: course.title,
        endsOn: dto.endsOn,
        hours: dto.hours,
        hasCertificate: certificate !== null,
      },
    });
    const names = await this.repo.userNames([actorUserId]);
    return this.view(course, names);
  }

  async withdraw(id: string, dto: WithdrawCourseDto, actorUserId: string) {
    const course = await this.repo.findCourse(id);
    if (course === null) throw new NotFoundException('Course not found.');
    const done = await this.repo.withdrawCourse(id, dto.reason, actorUserId);
    if (!done) {
      throw new ConflictException(
        refusal(
          'TRAINING_COURSE_ALREADY_WITHDRAWN',
          'This course was already withdrawn. It stays on the register, struck, and is not counted.',
        ),
      );
    }
    await this.safeAudit({
      userId: actorUserId,
      action: 'DISCARD',
      entityType: 'TrainingCourse',
      entityId: id,
      afterValue: { reason: dto.reason },
    });
    const after = await this.repo.findCourse(id);
    const names = await this.repo.userNames([
      after!.recordedByUserId,
      after!.withdrawnByUserId,
    ]);
    return this.view(after!, names);
  }

  /** The certificate's bytes. Audited before they leave. */
  async certificate(id: string, actorUserId: string): Promise<ServedPaper> {
    const course = await this.repo.findCourse(id);
    if (course === null) throw new NotFoundException('Course not found.');
    const paper = await servedPaper(
      this.documents,
      course.certificateDocumentId,
    );
    await this.audit.record({
      userId: actorUserId,
      action: 'READ',
      entityType: 'TrainingCourse',
      entityId: id,
      afterValue: { paper: 'certificate' },
    });
    return paper;
  }
}
