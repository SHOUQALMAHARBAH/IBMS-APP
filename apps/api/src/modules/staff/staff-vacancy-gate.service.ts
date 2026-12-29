import {
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import { DeclaredActRepository } from '../../repositories/declared-act.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import {
  StaffRepository,
  type VacancyRow,
} from '../../repositories/staff.repository';
import {
  jordanDayBounds,
  todayInJordan,
} from '../regulatory-returns/regulatory-shared';
import type { DeclareStaffActDto, StaffActQueryDto } from './dto/staff.dto';
import {
  AFTER_THE_TERM,
  ARTICLE_22_D_ACT,
  STAFF_ACT_ENTITIES,
  STAFF_ACTS,
  STAFF_DECLARATION_FRESH_MINUTES,
  type StaffAct,
  type StaffActSubject,
} from './staff-act.config';
import {
  addDays,
  isoDay,
  substituteStanding,
  vacancyClocks,
  type VacancyFigures,
} from './staff.config';
import { figuresInForce, lineView } from './staff-shared';

const FIGURES = [
  'VACANCY_CBJ_NOTICE_MAX_DAYS',
  'VACANCY_FILL_MAX_DAYS',
  'VACANCY_EXTENSION_MAX_DAYS',
] as const;

/**
 * MODULE 16 items 8 and 10 — an act of the office while a post is vacant (art. 22/د).
 *
 * ⛔ THE SYSTEM DOES NOT CLOSE THE OFFICE (decision 126 and the correction of 10 November). The
 * act stops once, so that the employee reads the article, writes a reason and acknowledges; his
 * declaration is a row of the declared-acts register, and the same act then goes on.
 *
 * Asked by `LicenseGateService` AFTER the licence itself has answered, on the same six acts.
 */
@Injectable()
export class StaffVacancyGateService {
  constructor(
    private readonly repo: StaffRepository,
    private readonly legalValues: LegalValueRepository,
    private readonly acts: DeclaredActRepository,
  ) {}

  /** Art. 22/ج's three figures. A register without them is a broken installation, said loudly. */
  async figures(today: Date): Promise<VacancyFigures> {
    const found = await figuresInForce(this.legalValues, FIGURES, today);
    const read = (code: (typeof FIGURES)[number]): number => {
      const figure = found.get(code);
      if (figure === undefined) {
        throw new Error(`No legal value ${code} is in force.`);
      }
      return figure.value;
    };
    return {
      noticeDays: read('VACANCY_CBJ_NOTICE_MAX_DAYS'),
      fillDays: read('VACANCY_FILL_MAX_DAYS'),
      extensionDays: read('VACANCY_EXTENSION_MAX_DAYS'),
    };
  }

  standing(vacancy: VacancyRow, today: Date) {
    return substituteStanding(
      vacancy.lines.map((l) => lineView(l).key),
      vacancy.substitute === null
        ? null
        : {
            capacity: vacancy.substitute.regulatedCapacity,
            approvalStatus: vacancy.substitute.cbjApprovalStatus,
            left: vacancy.substitute.terminationDate !== null,
            branches: vacancy.substitute.cbjApprovalBranches,
          },
      today,
    );
  }

  /** Vacant posts nobody matching covers, today. */
  async uncovered(today: Date): Promise<VacancyRow[]> {
    const open = await this.repo.openRegulatedVacancies(today);
    return open.filter((v) => !this.standing(v, today).covers);
  }

  private async afterTheTerm(rows: VacancyRow[], today: Date) {
    if (rows.length === 0) return [];
    const figures = await this.figures(today);
    return rows
      .map((row) => ({ row, clocks: vacancyClocks(row, figures, today) }))
      .filter((v) => v.clocks.afterLastDay);
  }

  /** The gate's question. Returns when nothing is vacant, or when the act was just declared. */
  async assertDeclared(
    act: StaffAct,
    subject: StaffActSubject,
    now: Date = new Date(),
  ): Promise<void> {
    const uncovered = await this.uncovered(todayInJordan(now));
    if (uncovered.length === 0) return;
    const declared = await this.repo.recentDeclaration({
      site: ARTICLE_22_D_ACT.site,
      articleRef: ARTICLE_22_D_ACT.articleRef,
      transactionRef: STAFF_ACTS[act],
      entity: subject.entity,
      entityId: subject.entityId,
      actorUserId: subject.actorUserId,
      since: new Date(now.getTime() - STAFF_DECLARATION_FRESH_MINUTES * 60_000),
    });
    if (declared !== null) return;
    throw new ConflictException(
      refusal(
        'VACANCY_ACT_NEEDS_DECLARATION',
        'A post named by art. 22/د is vacant and no matching substitute covers it. Read the article, write the reason and acknowledge to go on.',
        { act, entity: subject.entity, entityId: subject.entityId },
      ),
    );
  }

  /** What the window shows for one act on one record. */
  async window(query: StaffActQueryDto, now: Date = new Date()) {
    await this.assertSubject(query);
    const today = todayInJordan(now);
    const uncovered = await this.uncovered(today);
    const late = new Set(
      (await this.afterTheTerm(uncovered, today)).map((v) => v.row.id),
    );
    return {
      act: query.act,
      actNameAr: STAFF_ACTS[query.act],
      needed: uncovered.length > 0,
      afterTheTerm: late.size > 0,
      afterTheTermNotice: late.size > 0 ? AFTER_THE_TERM : null,
      articleRef: ARTICLE_22_D_ACT.articleRef,
      articleText: ARTICLE_22_D_ACT.articleText,
      acknowledgementText: ARTICLE_22_D_ACT.acknowledgementText,
      vacancies: uncovered.map((v) => {
        const standing = this.standing(v, today);
        return {
          id: v.id,
          post: v.post,
          vacantSince: isoDay(v.vacantSince),
          formerName: v.formerEmployee?.fullName ?? null,
          substituteName: v.substitute?.fullName ?? null,
          gap: standing.gap,
          afterTheTerm: late.has(v.id),
        };
      }),
    };
  }

  private async assertSubject(query: StaffActQueryDto): Promise<void> {
    if (
      !STAFF_ACT_ENTITIES[query.act].includes(query.entity) ||
      !(await this.repo.recordExists(query.entity, query.entityId))
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'VACANCY_DECLARATION_RECORD_UNKNOWN',
          'The record this declaration is about was not found in this office.',
        ),
      );
    }
  }

  /** The declaration itself: the article as shown, the reason, who, when and from where. */
  async declare(
    dto: DeclareStaffActDto,
    actor: { id: string },
    networkAddress: string | null,
    now: Date = new Date(),
  ): Promise<{ id: string }> {
    const window = await this.window(dto, now);
    if (!window.needed) {
      throw new ConflictException(
        refusal(
          'VACANCY_DECLARATION_NOT_NEEDED',
          'No post is vacant without a matching substitute any more. Do the act again; it needs no declaration.',
        ),
      );
    }
    const reason = assertDeclaration(dto.reason, dto.acknowledged);
    const names = await this.repo.userNames([actor.id]);
    const row = await this.acts.create({
      site: ARTICLE_22_D_ACT.site,
      articleRef: ARTICLE_22_D_ACT.articleRef,
      articleTextShown:
        window.afterTheTermNotice === null
          ? ARTICLE_22_D_ACT.articleText
          : `${window.afterTheTermNotice}. ${ARTICLE_22_D_ACT.articleText}`,
      acknowledgementTextShown: ARTICLE_22_D_ACT.acknowledgementText,
      responsibilitySentence: ARTICLE_22_D_ACT.responsibilitySentence,
      reason,
      permissionCode: ARTICLE_22_D_ACT.permissionCode,
      entity: dto.entity,
      entityId: dto.entityId,
      transactionRef: STAFF_ACTS[dto.act],
      actorUserId: actor.id,
      actorNameShown: names.get(actor.id) ?? '—',
      networkAddress,
    });
    return { id: row.id };
  }

  /**
   * How many acts were declared after the longest term of 22/ج had passed, while the post is
   * still vacant. The office administrator's bell (decision 141/3): it rises with every act.
   */
  async actsAfterTheTerm(now: Date = new Date()): Promise<number> {
    const today = todayInJordan(now);
    const late = await this.afterTheTerm(await this.uncovered(today), today);
    if (late.length === 0) return 0;
    const from = Math.min(...late.map((v) => v.clocks.lastDay.getTime()));
    return this.repo.countDeclarationsSince(
      ARTICLE_22_D_ACT.site,
      // An act carries an instant: the day after the term begins at Jordan's midnight, not at UTC's.
      jordanDayBounds(addDays(new Date(from), 1)).from,
    );
  }
}

/** The two halves every declaration of this module has: a ticked box and a written reason. */
export function assertDeclaration(
  reasonAsSent: string | undefined,
  acknowledged: boolean | undefined,
): string {
  if (acknowledged !== true) {
    throw new UnprocessableEntityException(
      refusal(
        'A15D_ACKNOWLEDGEMENT_NOT_TICKED',
        'The declaration was not acknowledged. The acknowledgement is ticked by hand and the act cannot be recorded without it.',
      ),
    );
  }
  const reason = (reasonAsSent ?? '').trim();
  if (reason.length < DECLARATION_REASON_MIN_LENGTH) {
    throw new UnprocessableEntityException(
      refusal(
        'DECLARED_ACT_REASON_TOO_SHORT',
        `A written reason of at least ${DECLARATION_REASON_MIN_LENGTH} characters is required.`,
        { الأدنى: DECLARATION_REASON_MIN_LENGTH },
      ),
    );
  }
  return reason;
}
