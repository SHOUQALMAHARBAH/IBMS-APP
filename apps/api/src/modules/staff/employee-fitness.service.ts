import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { InsuranceLineCategory, Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import type { ServedPaper } from '../../common/record-paper.util';
import { DocumentRepository } from '../../repositories/document.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import {
  StaffRepository,
  type EmployeeFileRow,
  type EntryPaperPlace,
} from '../../repositories/staff.repository';
import { AuditService } from '../audit/audit.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import {
  notAfterToday,
  servedPaper,
  todayInJordan,
} from '../regulatory-returns/regulatory-shared';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import type {
  AddEntryPaperDto,
  ExamDto,
  ExperienceDto,
  FitnessStandingDto,
  QualificationDto,
  WithdrawFitnessEntryDto,
  YearlyDeclarationDto,
} from './dto/staff.dto';
import { ARTICLE_22_E, ARTICLE_22_F, ladderFor } from './fitness-ladder.config';
import {
  examStanding,
  expiryState,
  interruptedTooLong,
  isoDay,
  ladderStanding,
  REGULATED_CAPACITIES,
  SPECIAL_LINE_CODES,
} from './staff.config';
import {
  claimPapers,
  dayOrNull,
  figuresInForce,
  inOrder,
  isoOrNull,
  lineView,
  safeAudit,
  storeStaffPaper,
  staffAlertDays,
} from './staff-shared';

const PAPERS = 'EMPLOYEE_FILE_PAPER' as const;

const FIGURES = [
  'FITNESS_MANAGER_TECHNICAL_YEARS_DEGREE',
  'FITNESS_MANAGER_DEPUTY_YEARS_DEGREE',
  'FITNESS_MANAGER_TECHNICAL_YEARS_POSTGRADUATE',
  'FITNESS_MANAGER_TECHNICAL_YEARS_SECONDARY',
  'FITNESS_MANAGER_DEPUTY_YEARS_SECONDARY',
  'FITNESS_PRACTITIONER_TECHNICAL_YEARS_DEGREE',
  'FITNESS_PRACTITIONER_TECHNICAL_YEARS_POSTGRADUATE',
  'FITNESS_PRACTITIONER_TECHNICAL_YEARS_SECONDARY',
  'FITNESS_INTERRUPTION_YEARS',
  'FITNESS_RETRAINING_HOURS_MIN',
  'EXAM_RETAKES_MAX',
  'EXAM_RETAKE_WINDOW_MONTHS',
  'EXAM_REAPPLY_WAIT_MONTHS',
  'EXAM_REAPPLY_COURSE_HOURS_MIN',
] as const;

const ENTRY_TABLE = {
  QUALIFICATION: 'EmployeeQualification',
  EXPERIENCE: 'EmployeeExperience',
  EXAM: 'EmployeeExamRecord',
  DECLARATION: 'EmployeeYearlyDeclaration',
} as const;

/** The paper each entry was saved with, or was given first. */
function firstPapers(file: EmployeeFileRow): string[] {
  return [
    ...file.qualifications.map((q) => q.documentId),
    ...file.experiences.flatMap((e) => [
      e.certifiedLetterDocumentId,
      e.jobDescriptionDocumentId,
      e.socialSecurityDocumentId,
    ]),
    ...file.examRecords.map((e) => e.documentId),
    ...file.yearlyDeclarations.map((d) => d.documentId),
  ].filter((id): id is string => id !== null);
}

const EXPERIENCE_PLACE = {
  CERTIFIED_LETTER: 'certifiedLetterDocumentId',
  JOB_DESCRIPTION: 'jobDescriptionDocumentId',
  SOCIAL_SECURITY: 'socialSecurityDocumentId',
} as const;

/** The entry a late paper goes to: its place, and the paper already there. NULL: not open here. */
function openEntry(
  file: EmployeeFileRow,
  dto: AddEntryPaperDto,
): { place: EntryPaperPlace | null; first: string | null } | null {
  const isIt = (row: { id: string; withdrawnAt?: Date | null }) =>
    row.id === dto.id && (row.withdrawnAt ?? null) === null;
  if (dto.kind === 'EXPERIENCE') {
    const row = file.experiences.find(isIt);
    if (row === undefined) return null;
    const place = EXPERIENCE_PLACE[dto.place!];
    return { place, first: row[place] };
  }
  const row = (
    dto.kind === 'QUALIFICATION'
      ? file.qualifications
      : dto.kind === 'EXAM'
        ? file.examRecords
        : file.yearlyDeclarations
  ).find(isIt);
  return row === undefined
    ? null
    : {
        place: dto.kind === 'DECLARATION' ? null : dto.kind,
        first: row.documentId,
      };
}

/** What an employee's file still lacks. ⛔ Never a verdict: a list of what is not recorded. */
export type FitnessGap =
  | 'CAPACITY'
  | 'QUALIFICATION'
  | 'QUALIFICATION_PAPER'
  | 'EXPERIENCE'
  | 'EXPERIENCE_CERTIFIED_LETTER'
  | 'EXPERIENCE_JOB_DESCRIPTION'
  | 'EXPERIENCE_SOCIAL_SECURITY'
  | 'NO_CLAUSE_REACHED'
  | 'SPECIAL_LINES'
  | 'COURSES_AFTER_INTERRUPTION'
  | 'EXAM'
  | 'CENTRAL_BANK_APPROVAL'
  | 'RESIDENCE_NOT_RECORDED'
  | 'YEARLY_DECLARATION';

/**
 * MODULE 16 items 2–7 — what an employee's file holds about arts. 6, 7, 9/ج and 22, which clause
 * it reaches, and what it still lacks. «الاعتماد من البنك المركزي»: the answer has no «fit».
 */
@Injectable()
export class EmployeeFitnessService {
  private readonly logger = new Logger(EmployeeFitnessService.name);

  constructor(
    private readonly repo: StaffRepository,
    private readonly legalValues: LegalValueRepository,
    private readonly documents: DocumentRepository,
    private readonly audit: AuditService,
    private readonly durations: SlaTimerService,
  ) {}

  private async file(id: string): Promise<EmployeeFileRow> {
    const file = await this.repo.employeeFile(id);
    if (file === null) throw new NotFoundException('Employee not found');
    return file;
  }

  async view(id: string, now: Date = new Date()) {
    const today = todayInJordan(now);
    const [file, figures, alertDays] = await Promise.all([
      this.file(id),
      figuresInForce(this.legalValues, FIGURES, today),
      staffAlertDays(this.durations, now),
    ]);
    const trails = await this.repo.paperTrails(firstPapers(file));
    const names = await this.repo.userNames([
      ...[...trails.values()].flat().map((p) => p.uploadedByUserId),
      file.residenceRecordedByUserId,
      ...[
        ...file.qualifications,
        ...file.experiences,
        ...file.examRecords,
      ].flatMap((r) => [r.recordedByUserId, r.withdrawnByUserId]),
      ...file.yearlyDeclarations.map((r) => r.recordedByUserId),
    ]);
    const nameOf = (userId: string | null) =>
      userId === null ? null : (names.get(userId) ?? null);
    const papers = (first: string | null) =>
      (first === null ? [] : (trails.get(first) ?? [])).map((p) => ({
        documentId: p.id,
        addedByName: nameOf(p.uploadedByUserId),
        addedAt: p.createdAt.toISOString(),
      }));
    const stamp = (row: {
      recordedByUserId: string;
      recordedAt: Date;
      withdrawnAt: Date | null;
      withdrawnReason: string | null;
      withdrawnByUserId: string | null;
    }) => ({
      recordedByName: nameOf(row.recordedByUserId),
      recordedAt: row.recordedAt.toISOString(),
      withdrawn:
        row.withdrawnAt === null
          ? null
          : {
              at: row.withdrawnAt.toISOString(),
              reason: row.withdrawnReason ?? '',
              byName: nameOf(row.withdrawnByUserId),
            },
    });

    const qualifications = file.qualifications.filter(
      (q) => q.withdrawnAt === null,
    );
    const experiences = file.experiences.filter((e) => e.withdrawnAt === null);
    const exams = file.examRecords.filter((e) => e.withdrawnAt === null);
    const figure = (code: string) => figures.get(code)?.value ?? null;
    const numbers = new Map(
      [...figures].map(([code, f]) => [code, f.value] as const),
    );

    const branches = file.cbjApprovalBranches.map((b) => ({
      ...lineView(b),
      code: b.insuranceLine?.code ?? null,
    }));
    const categories: InsuranceLineCategory[] = (
      ['GENERAL', 'LIFE'] as const
    ).filter(
      (c) =>
        branches.some((b) => b.category === c) ||
        experiences.some((e) => e.category === c),
    );
    const ladder = ladderFor(file.regulatedCapacity);
    const shown: InsuranceLineCategory[] =
      categories.length > 0 ? categories : ['GENERAL', 'LIFE'];
    const types = shown.map((category) => ({
      category,
      steps:
        ladder === null
          ? []
          : ladderStanding(
              ladder,
              qualifications.map((q) => q.level),
              experiences,
              category,
              numbers,
              today,
            ),
    }));
    const reachesAClause = types.some((t) =>
      t.steps.some((s) => s.options.some((o) => o.reached)),
    );

    const specialLines = branches.filter(
      (b) => b.code !== null && SPECIAL_LINE_CODES.includes(b.code),
    );
    const specialServed = qualifications.some((q) => q.servesSpecialLines);

    const interruptionYears = figure('FITNESS_INTERRUPTION_YEARS');
    const interrupted =
      ladder !== null &&
      interruptionYears !== null &&
      interruptedTooLong(
        experiences,
        file.cbjApprovalDate ?? today,
        interruptionYears,
      );

    const retakes = figure('EXAM_RETAKES_MAX');
    const windowMonths = figure('EXAM_RETAKE_WINDOW_MONTHS');
    const waitMonths = figure('EXAM_REAPPLY_WAIT_MONTHS');
    const exam =
      retakes === null || windowMonths === null || waitMonths === null
        ? null
        : examStanding(exams, { retakes, windowMonths, waitMonths }, today);

    const year = today.getUTCFullYear();
    const declarationAsked =
      file.regulatedCapacity !== null &&
      REGULATED_CAPACITIES.includes(file.regulatedCapacity);
    const declaredThisYear = file.yearlyDeclarations.some(
      (d) => d.year === year,
    );

    const gaps: FitnessGap[] = [];
    if (file.regulatedCapacity === null) gaps.push('CAPACITY');
    if (ladder !== null) {
      if (qualifications.length === 0) gaps.push('QUALIFICATION');
      if (experiences.length === 0) gaps.push('EXPERIENCE');
      if (
        qualifications.length > 0 &&
        experiences.length > 0 &&
        !reachesAClause
      ) {
        gaps.push('NO_CLAUSE_REACHED');
      }
      if (specialLines.length > 0 && !specialServed) gaps.push('SPECIAL_LINES');
      if (interrupted) gaps.push('COURSES_AFTER_INTERRUPTION');
      if (exam !== null && exam.state !== 'PASSED' && exam.state !== 'EXEMPT') {
        gaps.push('EXAM');
      }
      if (file.residesInJordan === null || file.worksFullTime === null) {
        gaps.push('RESIDENCE_NOT_RECORDED');
      }
    }
    if (qualifications.some((q) => q.documentId === null)) {
      gaps.push('QUALIFICATION_PAPER');
    }
    if (experiences.some((e) => e.certifiedLetterDocumentId === null)) {
      gaps.push('EXPERIENCE_CERTIFIED_LETTER');
    }
    if (experiences.some((e) => e.jobDescriptionDocumentId === null)) {
      gaps.push('EXPERIENCE_JOB_DESCRIPTION');
    }
    if (experiences.some((e) => e.socialSecurityDocumentId === null)) {
      gaps.push('EXPERIENCE_SOCIAL_SECURITY');
    }
    if (file.regulatedCapacity !== null && file.cbjApprovalStatus === null) {
      gaps.push('CENTRAL_BANK_APPROVAL');
    }
    if (declarationAsked && !declaredThisYear) gaps.push('YEARLY_DECLARATION');

    return {
      employeeId: file.id,
      fullName: file.fullName,
      today: isoDay(today),
      left: file.terminationDate !== null,
      capacity: file.regulatedCapacity,
      residence: {
        residesInJordan: file.residesInJordan,
        worksFullTime: file.worksFullTime,
        recordedByName: nameOf(file.residenceRecordedByUserId),
        recordedAt: file.residenceRecordedAt?.toISOString() ?? null,
        clause: '22/هـ',
        articleText: ARTICLE_22_E,
      },
      ladder:
        ladder === null
          ? null
          : {
              article: ladder.article,
              intro: ladder.intro,
              types,
              specialLines: {
                ...ladder.specialLines,
                asked: specialLines.map((l) => l.nameAr),
                recorded: specialServed,
              },
              interruption: {
                ...ladder.interruption,
                applies: interrupted,
                hoursAsked: figure('FITNESS_RETRAINING_HOURS_MIN'),
              },
              exam: ladder.exam,
            },
      gaps,
      qualifications: file.qualifications.map((q) => ({
        id: q.id,
        level: q.level,
        subject: q.subject,
        issuer: q.issuer,
        awardedOn: isoOrNull(q.awardedOn),
        expiresOn: isoOrNull(q.expiresOn),
        expiry: expiryState(q.expiresOn, today, alertDays),
        servesSpecialLines: q.servesSpecialLines,
        documentId: q.documentId,
        papers: papers(q.documentId),
        ...stamp(q),
      })),
      experiences: file.experiences.map((e) => ({
        id: e.id,
        kind: e.kind,
        employerName: e.employerName,
        category: e.category,
        linesNote: e.linesNote,
        startsOn: isoDay(e.startsOn),
        endsOn: isoOrNull(e.endsOn),
        certifiedLetterDocumentId: e.certifiedLetterDocumentId,
        jobDescriptionDocumentId: e.jobDescriptionDocumentId,
        socialSecurityDocumentId: e.socialSecurityDocumentId,
        certifiedLetterPapers: papers(e.certifiedLetterDocumentId),
        jobDescriptionPapers: papers(e.jobDescriptionDocumentId),
        socialSecurityPapers: papers(e.socialSecurityDocumentId),
        ...stamp(e),
      })),
      exams: file.examRecords.map((e) => ({
        id: e.id,
        outcome: e.outcome,
        applicationOn: isoOrNull(e.applicationOn),
        happenedOn: isoDay(e.happenedOn),
        exemptionGround: e.exemptionGround,
        note: e.note,
        documentId: e.documentId,
        papers: papers(e.documentId),
        ...stamp(e),
      })),
      exam:
        exam === null
          ? null
          : {
              state: exam.state,
              on: 'on' in exam ? isoDay(exam.on) : null,
              retakesLeft: 'retakesLeft' in exam ? exam.retakesLeft : null,
              until: 'until' in exam ? isoOrNull(exam.until) : null,
              from: 'from' in exam ? isoDay(exam.from) : null,
              courseHoursAsked: figure('EXAM_REAPPLY_COURSE_HOURS_MIN'),
            },
      declaration: {
        asked: declarationAsked,
        year,
        recordedThisYear: declaredThisYear,
        clause: '22/و',
        intro: ARTICLE_22_F.intro,
        executiveWork: ARTICLE_22_F.executiveWork,
        otherBroker: ARTICLE_22_F.otherBroker,
      },
      declarations: file.yearlyDeclarations.map((d) => ({
        id: d.id,
        year: d.year,
        declaredOn: isoDay(d.declaredOn),
        noExecutiveWork: d.noExecutiveWork,
        noOtherBrokerInterest: d.noOtherBrokerInterest,
        note: d.note,
        documentId: d.documentId,
        papers: papers(d.documentId),
        recordedByName: nameOf(d.recordedByUserId),
        recordedAt: d.recordedAt.toISOString(),
      })),
    };
  }

  uploadPaper(file: Express.Multer.File | undefined, actorUserId: string) {
    return storeStaffPaper(this.repo, PAPERS, file, actorUserId);
  }

  async paper(
    employeeId: string,
    documentId: string,
    actorUserId: string,
  ): Promise<ServedPaper> {
    const file = await this.file(employeeId);
    const trails = await this.repo.paperTrails(firstPapers(file));
    const own = new Set(
      [
        ...[...trails.values()].flat().map((p) => p.id),
        ...file.cbjApprovalBranches.map((b) => b.documentId),
      ].filter((id): id is string => id !== null),
    );
    if (!own.has(documentId)) throw new NotFoundException('Paper not found');
    const paper = await servedPaper(this.documents, documentId);
    await this.audit.record({
      userId: actorUserId,
      action: 'READ',
      entityType: 'Employee',
      entityId: employeeId,
      afterValue: { documentId },
    });
    return paper;
  }

  async setStanding(
    id: string,
    dto: FitnessStandingDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const file = await this.file(id);
    const residence =
      dto.residesInJordan !== undefined || dto.worksFullTime !== undefined;
    await this.repo.updateStanding(id, {
      ...(dto.capacity === undefined
        ? {}
        : { regulatedCapacity: dto.capacity }),
      ...(dto.residesInJordan === undefined
        ? {}
        : { residesInJordan: dto.residesInJordan }),
      ...(dto.worksFullTime === undefined
        ? {}
        : { worksFullTime: dto.worksFullTime }),
      ...(residence
        ? { residenceRecordedAt: now, residenceRecordedByUserId: actorUserId }
        : {}),
    });
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Employee',
      entityId: id,
      beforeValue: {
        regulatedCapacity: file.regulatedCapacity,
        residesInJordan: file.residesInJordan,
        worksFullTime: file.worksFullTime,
      },
      afterValue: { ...dto },
    });
    return this.view(id, now);
  }

  private created(
    entityType: string,
    entityId: string,
    employeeId: string,
    actorUserId: string,
    what: Prisma.InputJsonObject,
  ) {
    return safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'CREATE',
      entityType,
      entityId,
      afterValue: { employeeId, ...what },
    });
  }

  async addQualification(
    id: string,
    dto: QualificationDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    await this.file(id);
    const awardedOn = dayOrNull(dto.awardedOn);
    const expiresOn = dayOrNull(dto.expiresOn);
    if (awardedOn !== null) notAfterToday(awardedOn, todayInJordan(now));
    inOrder(awardedOn, expiresOn);
    await claimPapers(this.repo, PAPERS, [dto.documentId], actorUserId);
    const row = await this.repo.createQualification({
      employeeId: id,
      level: dto.level,
      subject: dto.subject,
      issuer: dto.issuer,
      awardedOn,
      expiresOn,
      servesSpecialLines: dto.servesSpecialLines ?? false,
      documentId: dto.documentId ?? null,
      recordedByUserId: actorUserId,
    });
    await this.created('EmployeeQualification', row.id, id, actorUserId, {
      level: dto.level,
      subject: dto.subject,
    });
    return this.view(id, now);
  }

  async addExperience(
    id: string,
    dto: ExperienceDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    await this.file(id);
    const today = todayInJordan(now);
    const startsOn = dayFromIso(dto.startsOn);
    const endsOn = dayOrNull(dto.endsOn);
    notAfterToday(startsOn, today);
    if (endsOn !== null) notAfterToday(endsOn, today);
    inOrder(startsOn, endsOn);
    await claimPapers(
      this.repo,
      PAPERS,
      [
        dto.certifiedLetterDocumentId,
        dto.jobDescriptionDocumentId,
        dto.socialSecurityDocumentId,
      ],
      actorUserId,
    );
    const row = await this.repo.createExperience({
      employeeId: id,
      kind: dto.kind,
      employerName: dto.employerName,
      category: dto.category,
      linesNote: dto.linesNote ?? null,
      startsOn,
      endsOn,
      certifiedLetterDocumentId: dto.certifiedLetterDocumentId ?? null,
      jobDescriptionDocumentId: dto.jobDescriptionDocumentId ?? null,
      socialSecurityDocumentId: dto.socialSecurityDocumentId ?? null,
      recordedByUserId: actorUserId,
    });
    await this.created('EmployeeExperience', row.id, id, actorUserId, {
      kind: dto.kind,
      employerName: dto.employerName,
      startsOn: dto.startsOn,
      endsOn: dto.endsOn ?? null,
    });
    return this.view(id, now);
  }

  async addExam(
    id: string,
    dto: ExamDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    await this.file(id);
    const happenedOn = dayFromIso(dto.happenedOn);
    const applicationOn = dayOrNull(dto.applicationOn);
    notAfterToday(happenedOn, todayInJordan(now));
    inOrder(applicationOn, happenedOn);
    if (dto.outcome === 'EXEMPT') {
      if (dto.exemptionGround === undefined || dto.documentId === undefined) {
        throw new UnprocessableEntityException(
          refusal(
            'EXAM_EXEMPTION_NEEDS_GROUND_AND_PAPER',
            'An exemption is recorded with its reason from the article and its paper.',
          ),
        );
      }
    } else if (applicationOn === null) {
      throw new UnprocessableEntityException(
        refusal(
          'EXAM_RESULT_NEEDS_APPLICATION_DATE',
          'Write the day the application was made: the six months for sitting again are counted from it.',
        ),
      );
    }
    await claimPapers(this.repo, PAPERS, [dto.documentId], actorUserId);
    const row = await this.repo.createExam({
      employeeId: id,
      outcome: dto.outcome,
      applicationOn,
      happenedOn,
      exemptionGround:
        dto.outcome === 'EXEMPT' ? (dto.exemptionGround ?? null) : null,
      note: dto.note ?? null,
      documentId: dto.documentId ?? null,
      recordedByUserId: actorUserId,
    });
    await this.created('EmployeeExamRecord', row.id, id, actorUserId, {
      outcome: dto.outcome,
      happenedOn: dto.happenedOn,
    });
    return this.view(id, now);
  }

  /** Item 7 — never edited afterwards: a corrected declaration is a newer row for the year. */
  async addDeclaration(
    id: string,
    dto: YearlyDeclarationDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    await this.file(id);
    const today = todayInJordan(now);
    const declaredOn = dayFromIso(dto.declaredOn);
    notAfterToday(declaredOn, today);
    if (dto.year > today.getUTCFullYear()) {
      throw new UnprocessableEntityException(
        refusal(
          'REGULATORY_YEAR_OUT_OF_RANGE',
          'The declaration is for this year or one before it.',
        ),
      );
    }
    if (
      (!dto.noExecutiveWork || !dto.noOtherBrokerInterest) &&
      dto.note === undefined
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'YEARLY_DECLARATION_NEEDS_A_NOTE',
          'Write what the work or the share is, and where.',
        ),
      );
    }
    await claimPapers(this.repo, PAPERS, [dto.documentId], actorUserId);
    const row = await this.repo.createYearlyDeclaration({
      employeeId: id,
      year: dto.year,
      declaredOn,
      noExecutiveWork: dto.noExecutiveWork,
      noOtherBrokerInterest: dto.noOtherBrokerInterest,
      note: dto.note ?? null,
      textShown: [
        ARTICLE_22_F.intro,
        ARTICLE_22_F.executiveWork,
        ARTICLE_22_F.otherBroker,
      ].join('\n'),
      documentId: dto.documentId ?? null,
      recordedByUserId: actorUserId,
    });
    await this.created('EmployeeYearlyDeclaration', row.id, id, actorUserId, {
      year: dto.year,
      noExecutiveWork: dto.noExecutiveWork,
      noOtherBrokerInterest: dto.noOtherBrokerInterest,
    });
    return this.view(id, now);
  }

  /**
   * Module 11 — a paper that arrived after its entry was saved.
   *
   * It is ADDED: an empty place takes it, and where a paper is already there it stands after that
   * one, with who added it and when. Nothing is replaced. A yearly declaration is written once, so
   * one saved with no paper takes none: a newer declaration for the year carries it.
   */
  async addEntryPaper(
    id: string,
    dto: AddEntryPaperDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const file = await this.file(id);
    const entry = openEntry(file, dto);
    if (entry === null) {
      throw new ConflictException(
        refusal(
          'STAFF_ENTRY_ALREADY_WITHDRAWN',
          'This entry was already withdrawn, or is not on this employee’s file. Open the file again.',
        ),
      );
    }
    if (entry.first === null && entry.place === null) {
      throw new UnprocessableEntityException(
        refusal(
          'DECLARATION_SAVED_WITHOUT_ITS_PAPER',
          'A yearly declaration is written once. Record a newer one for the same year with its paper.',
        ),
      );
    }
    await claimPapers(this.repo, PAPERS, [dto.documentId], actorUserId);
    let added: boolean;
    if (entry.first === null) {
      added = await this.repo.fillEmptyPaper(
        entry.place!,
        dto.id,
        id,
        dto.documentId,
      );
    } else {
      const trail = (await this.repo.paperTrails([entry.first])).get(
        entry.first,
      );
      added = await this.repo.addPaperAfter(
        trail?.at(-1)?.id ?? entry.first,
        dto.documentId,
      );
    }
    if (!added) {
      throw new ConflictException(
        refusal(
          'STAFF_ENTRY_CHANGED_SINCE_OPENED',
          'Somebody changed this entry a moment ago. Open the file again, then add the paper.',
        ),
      );
    }
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'UPDATE',
      entityType: ENTRY_TABLE[dto.kind],
      entityId: dto.id,
      afterValue: { employeeId: id, documentId: dto.documentId },
    });
    return this.view(id, now);
  }

  async withdraw(
    id: string,
    dto: WithdrawFitnessEntryDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    await this.file(id);
    const done = await this.repo.withdraw(
      dto.kind,
      dto.id,
      id,
      dto.reason,
      actorUserId,
    );
    if (!done) {
      throw new ConflictException(
        refusal(
          'STAFF_ENTRY_ALREADY_WITHDRAWN',
          'This entry was already withdrawn, or is not on this employee’s file. Open the file again.',
        ),
      );
    }
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'DISCARD',
      entityType: ENTRY_TABLE[dto.kind],
      entityId: dto.id,
      afterValue: { employeeId: id, reason: dto.reason },
    });
    return this.view(id, now);
  }
}
