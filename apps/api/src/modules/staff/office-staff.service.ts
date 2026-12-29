import { UserRepository } from '../../repositories/user.repository';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import type { ServedPaper } from '../../common/record-paper.util';
import { BrokerLicenseRepository } from '../../repositories/broker-license.repository';
import {
  BrokerLicenseScopeRepository,
  type ScopeLineRow,
} from '../../repositories/broker-license-scope.repository';
import { DocumentRepository } from '../../repositories/document.repository';
import {
  StaffRepository,
  type VacancyRow,
} from '../../repositories/staff.repository';
import { AuditService } from '../audit/audit.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import { pickCurrentTerm } from '../compliance-risk/broker-license.config';
import {
  notAfterToday,
  servedPaper,
  todayInJordan,
} from '../regulatory-returns/regulatory-shared';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import type {
  FillVacancyDto,
  OpenVacancyDto,
  SubstituteDto,
  VacancyExtensionDto,
  VacancyStepDto,
  WithdrawVacancyDto,
} from './dto/staff.dto';
import { ARTICLE_22_C, ARTICLE_22_D } from './fitness-ladder.config';
import {
  addDays,
  expiryState,
  hasEnded,
  isoDay,
  lineKey,
  staffStanding,
  vacancyClocks,
  type VacancyClock,
  type VacancyFigures,
} from './staff.config';
import {
  claimPapers,
  isoOrNull,
  lineIds,
  lineView,
  safeAudit,
  storeStaffPaper,
  staffAlertDays,
} from './staff-shared';
import { StaffVacancyGateService } from './staff-vacancy-gate.service';

const PAPERS = 'REGULATORY_RECORD_PAPER' as const;
/** How far back a leaver may still be named as a vacant post's former holder. A list's length, not a legal term. */
const FORMER_HOLDER_DAYS = 366;

const clockView = (clock: VacancyClock | null) =>
  clock === null ? null : { dueOn: isoDay(clock.dueOn), state: clock.state };

/**
 * MODULE 16 items 8, 9 and 11 — the office's vacant posts, their three clocks, and whether the
 * office has the people the instrument asks for. Everything here is DECLARED; nothing is held.
 */
@Injectable()
export class OfficeStaffService {
  private readonly logger = new Logger(OfficeStaffService.name);

  constructor(
    private readonly repo: StaffRepository,
    private readonly gate: StaffVacancyGateService,
    private readonly licenses: BrokerLicenseRepository,
    private readonly scope: BrokerLicenseScopeRepository,
    private readonly documents: DocumentRepository,
    private readonly audit: AuditService,
    private readonly users: UserRepository,
    private readonly durations: SlaTimerService,
  ) {}

  private async licensedLines(): Promise<ScopeLineRow[]> {
    const term = pickCurrentTerm(await this.licenses.findTerms());
    return term === null ? [] : this.scope.findForTerm(term.id);
  }

  async view(now: Date = new Date()) {
    const today = todayInJordan(now);
    const [people, leavers, branches, lines, vacancies, figures, expiring] =
      await Promise.all([
        this.repo.people(),
        this.repo.recentLeavers(addDays(today, -FORMER_HOLDER_DAYS)),
        this.repo.countBranches(),
        this.licensedLines(),
        this.repo.vacancies(),
        this.gate.figures(today),
        this.expiring(now),
      ]);
    const names = await this.repo.userNames(
      vacancies.map((v) => v.recordedByUserId),
    );
    const standing = staffStanding(
      new Set(lines.map((l) => l.category)).size,
      branches,
      people.map((p) => ({
        capacity: p.regulatedCapacity,
        approvalStatus: p.cbjApprovalStatus,
        left: p.terminationDate !== null,
      })),
    );
    return {
      today: isoDay(today),
      figures,
      articles: { clocks: ARTICLE_22_C, acts: ARTICLE_22_D },
      staff: {
        ...standing,
        capacityNotRecorded: people.filter(
          (p) =>
            p.cbjApprovalStatus === 'CURRENT' && p.regulatedCapacity === null,
        ).length,
      },
      lines: lines.map((l) => ({
        key: lineKey(l),
        nameAr: l.nameAr,
        nameEn: l.nameEn,
        category: l.category,
      })),
      people: people.map((p) => ({
        id: p.id,
        fullName: p.fullName,
        position: p.position,
        capacity: p.regulatedCapacity,
        approvalStatus: p.cbjApprovalStatus,
        lineKeys: p.cbjApprovalBranches
          .filter((b) => !hasEnded(b.expiresOn, today))
          .map(lineKey),
      })),
      /** Who may be named as the post's FORMER holder: the post is usually vacant because he left. */
      leavers,
      vacancies: vacancies.map((v) =>
        this.vacancyView(v, figures, today, names),
      ),
      expiring,
    };
  }

  private vacancyView(
    v: VacancyRow,
    figures: VacancyFigures,
    today: Date,
    names: Map<string, string>,
  ) {
    const clocks = vacancyClocks(v, figures, today);
    const standing = this.gate.standing(v, today);
    const lineName = new Map(
      v.lines.map((l) => [lineView(l).key, lineView(l).nameAr] as const),
    );
    return {
      id: v.id,
      post: v.post,
      vacantSince: isoDay(v.vacantSince),
      reason: v.reason,
      former: v.formerEmployee,
      lines: v.lines.map(lineView),
      substitute:
        v.substitute === null
          ? null
          : {
              id: v.substitute.id,
              fullName: v.substitute.fullName,
              since: isoOrNull(v.substituteSince),
              documentId: v.substituteDocumentId,
            },
      /** Said for the two posts art. 22/د names; another employee's post holds no act. */
      covers: v.post === 'STAFF_MEMBER' ? null : standing.covers,
      gap: v.post === 'STAFF_MEMBER' ? null : standing.gap,
      missingLines: standing.missing.map((key) => lineName.get(key) ?? ''),
      notice: {
        clock: clockView(clocks.notice)!,
        on: isoOrNull(v.cbjNotifiedOn),
        documentId: v.cbjNoticeDocumentId,
      },
      fill: clockView(clocks.fill),
      lastDay: isoDay(clocks.lastDay),
      afterLastDay: v.post === 'STAFF_MEMBER' ? false : clocks.afterLastDay,
      extension:
        v.extensionApprovedOn === null
          ? null
          : {
              on: isoDay(v.extensionApprovedOn),
              days: v.extensionDays,
              documentId: v.extensionDocumentId,
            },
      filled:
        v.filledOn === null
          ? null
          : {
              on: isoDay(v.filledOn),
              by: v.filledBy,
              documentId: v.filledDocumentId,
            },
      recordedByName: names.get(v.recordedByUserId) ?? null,
      recordedAt: v.recordedAt.toISOString(),
    };
  }

  uploadPaper(file: Express.Multer.File | undefined, actorUserId: string) {
    return storeStaffPaper(this.repo, PAPERS, file, actorUserId);
  }

  async paper(
    id: string,
    documentId: string,
    actorUserId: string,
  ): Promise<ServedPaper> {
    const v = await this.find(id);
    if (
      ![
        v.substituteDocumentId,
        v.cbjNoticeDocumentId,
        v.extensionDocumentId,
        v.filledDocumentId,
      ].includes(documentId)
    ) {
      throw new NotFoundException('Paper not found');
    }
    const paper = await servedPaper(this.documents, documentId);
    await this.audit.record({
      userId: actorUserId,
      action: 'READ',
      entityType: 'OfficeVacancy',
      entityId: id,
      afterValue: { documentId },
    });
    return paper;
  }

  private async find(id: string): Promise<VacancyRow> {
    const v = await this.repo.findVacancy(id);
    if (v === null) throw new NotFoundException('Vacancy not found');
    return v;
  }

  async open(dto: OpenVacancyDto, actorUserId: string, now: Date = new Date()) {
    const today = todayInJordan(now);
    const vacantSince = dayFromIso(dto.vacantSince);
    notAfterToday(vacantSince, today);
    if (dto.post !== 'STAFF_MEMBER' && dto.lineKeys.length === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'VACANCY_NEEDS_LINES',
          'Choose the insurance lines the vacant post answered for: a substitute counts only for the same lines.',
        ),
      );
    }
    const licensed = new Set((await this.licensedLines()).map(lineKey));
    if (dto.lineKeys.some((key) => !licensed.has(key))) {
      throw new UnprocessableEntityException(
        refusal(
          'VACANCY_LINE_NOT_LICENSED',
          'A chosen line is not on the office’s licence.',
        ),
      );
    }
    if (dto.formerEmployeeId !== undefined) {
      await this.mustKnow(dto.formerEmployeeId);
    }
    const asked = [...dto.lineKeys].sort().join(' ');
    // Read and written under one lock: a double press may not leave two open vacancies.
    const row = await this.users.withCapabilityLocked(
      'office-vacancy',
      async () => {
        const twin = (await this.repo.vacancies()).some(
          (v) =>
            v.filledOn === null &&
            v.post === dto.post &&
            (v.formerEmployeeId ?? null) === (dto.formerEmployeeId ?? null) &&
            (dto.formerEmployeeId !== undefined ||
              v.lines
                .map((l) => lineView(l).key)
                .sort()
                .join(' ') === asked),
        );
        if (twin) {
          throw new ConflictException(
            refusal(
              'VACANCY_ALREADY_OPEN',
              'This vacancy is already recorded and still open.',
            ),
          );
        }
        return this.repo.createVacancy(
          {
            post: dto.post,
            vacantSince,
            reason: dto.reason,
            formerEmployeeId: dto.formerEmployeeId ?? null,
            recordedByUserId: actorUserId,
          },
          dto.lineKeys.map(lineIds),
        );
      },
    );
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'OfficeVacancy',
      entityId: row.id,
      afterValue: {
        post: dto.post,
        vacantSince: dto.vacantSince,
        reason: dto.reason,
        formerEmployeeId: dto.formerEmployeeId ?? null,
        lines: dto.lineKeys,
      },
    });
    return this.view(now);
  }

  private async mustKnow(employeeId: string) {
    const person = await this.repo.employeeExists(employeeId);
    if (person === null) {
      throw new UnprocessableEntityException(
        refusal(
          'TRAINING_EMPLOYEE_UNKNOWN',
          'The chosen person is not on this office’s employee register.',
        ),
      );
    }
    return person;
  }

  private changed(): ConflictException {
    return new ConflictException(
      refusal(
        'VACANCY_CHANGED_SINCE_OPENED',
        'This vacancy changed since you opened it. Read it again before you write.',
      ),
    );
  }

  private notBefore(on: Date, vacancy: VacancyRow): void {
    if (on.getTime() < vacancy.vacantSince.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'VACANCY_DATE_BEFORE_IT_BEGAN',
          'This day is before the post fell vacant.',
        ),
      );
    }
  }

  private async step(
    id: string,
    actorUserId: string,
    what: Prisma.InputJsonObject,
    now: Date,
  ) {
    await safeAudit(this.audit, this.logger, {
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'OfficeVacancy',
      entityId: id,
      afterValue: what,
    });
    return this.view(now);
  }

  /** Who covers. The person is recorded whoever he is; the view says whether he counts. */
  async setSubstitute(
    id: string,
    dto: SubstituteDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const vacancy = await this.find(id);
    if (dto.employeeId !== undefined) {
      const person = await this.mustKnow(dto.employeeId);
      if (person.terminationDate !== null) {
        throw new UnprocessableEntityException(
          refusal(
            'STAFF_PERSON_LEFT_THE_OFFICE',
            'This person has left the office. Choose somebody still working in it.',
          ),
        );
      }
      if (dto.employeeId === vacancy.formerEmployeeId) {
        throw new UnprocessableEntityException(
          refusal(
            'VACANCY_SUBSTITUTE_IS_THE_FORMER_HOLDER',
            'The person who left the post cannot cover it.',
          ),
        );
      }
    }
    const since =
      dto.since === undefined ? todayInJordan(now) : dayFromIso(dto.since);
    notAfterToday(since, todayInJordan(now));
    this.notBefore(since, vacancy);
    await claimPapers(this.repo, PAPERS, [dto.documentId], actorUserId);
    const none = dto.employeeId === undefined;
    const done = await this.repo.updateOpenVacancy(id, {
      substituteEmployeeId: dto.employeeId ?? null,
      substituteSince: none ? null : since,
      // The same person with another day keeps his paper; it was cleared when no new file came.
      substituteDocumentId: none
        ? null
        : (dto.documentId ??
          (dto.employeeId === vacancy.substituteEmployeeId
            ? vacancy.substituteDocumentId
            : null)),
    });
    if (!done) throw this.changed();
    return this.step(
      id,
      actorUserId,
      { substituteEmployeeId: dto.employeeId ?? null, since: isoDay(since) },
      now,
    );
  }

  /** The Central Bank was told: the day and the paper of the letter. */
  async recordNotice(
    id: string,
    dto: VacancyStepDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const vacancy = await this.find(id);
    const on = dayFromIso(dto.on);
    notAfterToday(on, todayInJordan(now));
    this.notBefore(on, vacancy);
    this.needsPaper(dto.documentId);
    await claimPapers(this.repo, PAPERS, [dto.documentId], actorUserId);
    const done = await this.repo.updateOpenVacancy(
      id,
      { cbjNotifiedOn: on, cbjNoticeDocumentId: dto.documentId },
      { cbjNotifiedOn: null },
    );
    if (!done) throw this.changed();
    return this.step(id, actorUserId, { cbjNotifiedOn: dto.on }, now);
  }

  private needsPaper(documentId: string | undefined): void {
    if (documentId === undefined) {
      throw new UnprocessableEntityException(
        refusal('STAFF_PAPER_FILE_REQUIRED', 'Choose the file of the paper.'),
      );
    }
  }

  /** «لمدة لا تتجاوز ثلاثين يوماً ولمرة واحدة فقط» — the length from the register, the once here. */
  async recordExtension(
    id: string,
    dto: VacancyExtensionDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const vacancy = await this.find(id);
    const today = todayInJordan(now);
    const on = dayFromIso(dto.on);
    notAfterToday(on, today);
    this.notBefore(on, vacancy);
    if (vacancy.post === 'STAFF_MEMBER') {
      throw new UnprocessableEntityException(
        refusal(
          'VACANCY_POST_HAS_NO_FILLING_TERM',
          'The article sets a term for filling the manager’s and the practitioner’s post only.',
        ),
      );
    }
    if (vacancy.extensionApprovedOn !== null) {
      throw new ConflictException(
        refusal(
          'VACANCY_EXTENDED_ONCE_ONLY',
          'The term was already extended, and the article allows one extension only.',
        ),
      );
    }
    const { extensionDays } = await this.gate.figures(today);
    if (dto.days > extensionDays) {
      throw new UnprocessableEntityException(
        refusal(
          'VACANCY_EXTENSION_TOO_LONG',
          `The extension may be ${extensionDays} days at most.`,
          { الأقصى: extensionDays },
        ),
      );
    }
    this.needsPaper(dto.documentId);
    await claimPapers(this.repo, PAPERS, [dto.documentId], actorUserId);
    const done = await this.repo.updateOpenVacancy(
      id,
      {
        extensionApprovedOn: on,
        extensionDays: dto.days,
        extensionDocumentId: dto.documentId,
      },
      { extensionApprovedOn: null },
    );
    if (!done) throw this.changed();
    return this.step(
      id,
      actorUserId,
      { extensionApprovedOn: dto.on, extensionDays: dto.days },
      now,
    );
  }

  /** Named apart from `Array.prototype.fill`, which the security scan took it for. */
  async recordFilling(
    id: string,
    dto: FillVacancyDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    const vacancy = await this.find(id);
    const on = dayFromIso(dto.on);
    notAfterToday(on, todayInJordan(now));
    this.notBefore(on, vacancy);
    if (dto.employeeId !== undefined) {
      const person = await this.mustKnow(dto.employeeId);
      if (person.terminationDate !== null) {
        throw new UnprocessableEntityException(
          refusal(
            'STAFF_PERSON_LEFT_THE_OFFICE',
            'This person has left the office. Choose somebody still working in it.',
          ),
        );
      }
    }
    await claimPapers(this.repo, PAPERS, [dto.documentId], actorUserId);
    const done = await this.repo.updateOpenVacancy(id, {
      filledOn: on,
      filledByEmployeeId: dto.employeeId ?? null,
      filledDocumentId: dto.documentId ?? null,
    });
    if (!done) throw this.changed();
    return this.step(
      id,
      actorUserId,
      { filledOn: dto.on, filledByEmployeeId: dto.employeeId ?? null },
      now,
    );
  }

  /** Recorded by mistake: it stays in the database with the reason and leaves the screen. */
  async withdraw(
    id: string,
    dto: WithdrawVacancyDto,
    actorUserId: string,
    now: Date = new Date(),
  ) {
    await this.find(id);
    const done = await this.repo.updateOpenVacancy(id, {
      withdrawnAt: now,
      withdrawnReason: dto.reason,
      withdrawnByUserId: actorUserId,
    });
    if (!done) throw this.changed();
    return this.step(
      id,
      actorUserId,
      { withdrawn: true, reason: dto.reason },
      now,
    );
  }

  /** Approvals and certificates that end soon or have ended. An alert; it holds nothing. */
  async expiring(now: Date = new Date()) {
    const today = todayInJordan(now);
    const alertDays = await staffAlertDays(this.durations, now);
    const until = addDays(today, alertDays);
    const [approvals, papers] = await Promise.all([
      this.repo.expiringApprovals(until),
      this.repo.expiringCertificates(until),
    ]);
    return [
      ...approvals.map((a) => ({
        kind: 'APPROVAL' as const,
        id: a.id,
        employeeId: a.employee.id,
        fullName: a.employee.fullName,
        what: (a.insuranceLine ?? a.officeInsuranceLine)?.nameAr ?? '',
        expiresOn: isoDay(a.expiresOn!),
        state: expiryState(a.expiresOn, today, alertDays),
      })),
      ...papers.map((c) => ({
        kind: 'CERTIFICATE' as const,
        id: c.id,
        employeeId: c.employee.id,
        fullName: c.employee.fullName,
        what: c.subject,
        expiresOn: isoDay(c.expiresOn!),
        state: expiryState(c.expiresOn, today, alertDays),
      })),
    ].sort((a, b) => a.expiresOn.localeCompare(b.expiresOn));
  }

  /** Open vacancies whose notice or filling term is near its last day, or past it. */
  async pressingVacancies(now: Date = new Date()) {
    const today = todayInJordan(now);
    const open = (await this.repo.vacancies()).filter(
      (v) => v.filledOn === null,
    );
    if (open.length === 0) return [];
    const figures = await this.gate.figures(today);
    return open
      .filter((v) => {
        const clocks = vacancyClocks(v, figures, today);
        return [clocks.notice.state, clocks.fill?.state].some(
          (state) => state === 'NEAR' || state === 'PASSED',
        );
      })
      .map((v) => ({
        id: v.id,
        formerName: v.formerEmployee?.fullName ?? null,
        vacantSince: isoDay(v.vacantSince),
      }));
  }
}
