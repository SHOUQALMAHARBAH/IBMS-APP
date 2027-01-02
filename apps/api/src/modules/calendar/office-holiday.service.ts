import {
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';

import { Prisma } from '@ibms/db';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { refusal } from '../../common/domain-refusal-codes';
import { utcDateKey } from '../../common/business-days.util';
import type { AuthenticatedUser } from '../auth/auth.types';
import type {
  DeclareOfficeHolidayDto,
  EndOfficeHolidayDto,
} from './dto/office-holiday.dto';

/** One day nobody works, as a screen reads it. */
export interface HolidayView {
  id: string;
  startsOn: string;
  /** The last day, inclusive. Equal to `startsOn` for a single day. */
  endsOn: string;
  nameAr: string;
  nameEn: string | null;
  /** NULL for an official holiday, which nobody in an office declared. */
  declaredByName: string | null;
  endedAt: string | null;
}

/**
 * THE TWO HOLIDAY CALENDARS — OWNER DECISION 200 RULINGS 3 AND 4, message 73 row 11.
 *
 * *«العُطل الرسمية الثابتة نضعها نحن مرة واحدة للجميع، والمتحرّكة والخاصّة يُدخلها كلُّ مكتب.»*
 *
 * ## 🔴 TWO TABLES BECAUSE THEY ARE TWO DIFFERENT KINDS OF FACT
 *
 * `OfficialHoliday` is ONE ROW PER DATE for the whole platform: 25 December is 25 December for
 * every office in the country, and before the migration it was four dates duplicated across every
 * organisation and every year — twenty-four rows saying four things, whose only possible future
 * was drift.
 *
 * `SlaHoliday` is this office's own: the Islamic occasions, whose dates are set by announcement
 * each year and genuinely differ by a day between offices reading different announcements, and
 * private closures nobody else shares.
 *
 * ⛔ AND THE OFFICE CANNOT EDIT THE OFFICIAL ONES. They are ours, entered once; an office that
 * could edit them would be editing them for itself alone, which is the duplication the migration
 * removed arriving by a different door.
 */
@Injectable()
export class OfficeHolidayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Both calendars for one year.
   *
   * ⚠️ A YEAR AND NOT «ALL», because this is a screen's read and a calendar grows forever. ⛔ But
   * the ARITHMETIC never windows by year — `WorkingCalendarService.officialHolidayKeys` reads the
   * whole table, because a deadline computed in December lands in January and a year boundary is
   * the worst place for a holiday to silently stop counting.
   */
  async forYear(year: number): Promise<{
    year: number;
    official: HolidayView[];
    office: HolidayView[];
  }> {
    const from = new Date(Date.UTC(year, 0, 1));
    const to = new Date(Date.UTC(year + 1, 0, 1));

    const [official, office] = await Promise.all([
      this.prisma.client.officialHoliday.findMany({
        where: { observedOn: { gte: from, lt: to } },
        orderBy: { observedOn: 'asc' },
      }),
      this.prisma.client.slaHoliday.findMany({
        where: { observedOn: { gte: from, lt: to } },
        orderBy: { observedOn: 'asc' },
      }),
    ]);

    const declarers = [
      ...new Set(
        office
          .map((h) => h.declaredByUserId)
          .filter((id): id is string => id !== null && id !== 'system'),
      ),
    ];
    const users = declarers.length
      ? await this.prisma.client.user.findMany({
          where: { id: { in: declarers } },
          select: { id: true, fullName: true },
        })
      : [];
    const nameOf = new Map(users.map((u) => [u.id, u.fullName]));

    return {
      year,
      official: official.map((h) => ({
        id: h.id,
        startsOn: utcDateKey(h.observedOn),
        endsOn: utcDateKey(h.observedOn),
        nameAr: h.nameAr,
        nameEn: h.nameEn,
        declaredByName: null,
        endedAt: null,
      })),
      office: office.map((h) => ({
        id: h.id,
        startsOn: utcDateKey(h.observedOn),
        endsOn: utcDateKey(h.endsOn ?? h.observedOn),
        /*
         * ⚠️ `name` IS THE FALLBACK, which is decision 49's own shape rather than a convenience:
         * the 24 inherited rows carry an English `name` and no Arabic, and back-filling one would
         * have been inventing a word. A stored value shown raw says «this has no Arabic yet»;
         * an empty cell says «this holiday has no name».
         */
        nameAr: h.nameAr ?? h.name,
        nameEn: h.nameAr === null ? null : h.name,
        declaredByName: h.declaredByUserId
          ? (nameOf.get(h.declaredByUserId) ?? null)
          : null,
        endedAt: h.endedAt?.toISOString() ?? null,
      })),
    };
  }

  /**
   * The office declares one of its own.
   *
   * ⛔ THE REFUSALS, AND WHY EACH ONE IS NOT A TASTE:
   *
   * **An end before the start** is a range that covers no days — a holiday that does nothing while
   * reading as one. The database CHECK refuses it too; this names it in a sentence first.
   *
   * **A date that is already an OFFICIAL holiday** is refused, because declaring it again would
   * make the office's own calendar claim a day everybody already has — and the ledger beside an
   * extended deadline would then name the office for a day the country took.
   */
  async declare(dto: DeclareOfficeHolidayDto, user: AuthenticatedUser) {
    const startsOn = new Date(`${dto.startsOn}T00:00:00.000Z`);
    const endsOn = dto.endsOn
      ? new Date(`${dto.endsOn}T00:00:00.000Z`)
      : startsOn;

    if (endsOn.getTime() < startsOn.getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'HOLIDAY_ENDS_BEFORE_IT_STARTS',
          'A holiday cannot end before the day it starts.',
        ),
      );
    }

    const clash = await this.prisma.client.officialHoliday.findFirst({
      where: { observedOn: { gte: startsOn, lte: endsOn } },
      select: { nameAr: true },
    });
    if (clash) {
      throw new UnprocessableEntityException(
        refusal(
          'HOLIDAY_ALREADY_OFFICIAL',
          'That day is already an official holiday for every office.',
        ),
      );
    }

    const created = await this.prisma.client.slaHoliday
      .create({
        data: {
          observedOn: startsOn,
          endsOn: dto.endsOn ? endsOn : null,
          name: dto.nameEn ?? dto.nameAr,
          nameAr: dto.nameAr,
          /*
           * ⛔ `calendarType: null` — EVERY calendar. The column scopes a holiday to one SLA calendar
           * type and nothing in the product has ever used it; an office closure closes the office
           * for every deadline it holds, not for one family of them.
           */
          calendarType: null,
          declaredByUserId: user.id,
          createdByUserId: user.id,
        },
      })
      .catch((err: unknown) => {
        // One that was ended holds no day; one that stands does.
        if (
          !(err instanceof Prisma.PrismaClientKnownRequestError) ||
          err.code !== 'P2002'
        ) {
          throw err;
        }
        throw new ConflictException(
          refusal(
            'HOLIDAY_ALREADY_DECLARED',
            'The office already has a holiday that begins on this day.',
          ),
        );
      });

    await this.audit.record({
      userId: user.id,
      action: 'CREATE',
      entityType: 'SlaHoliday',
      entityId: created.id,
      afterValue: {
        startsOn: dto.startsOn,
        endsOn: dto.endsOn ?? dto.startsOn,
        nameAr: dto.nameAr,
      },
    });

    return created;
  }

  /**
   * THE INSPECTION BOOK — OWNER DECISION 200 RULING 5, message 73 row 14.
   *
   * *«كل عطلة يضيفها المكتب تُسجَّل (من ومتى) وتظهر في دفتر التفتيش»*. Every deadline an office
   * holiday actually moved, with what it would have been and which occasion moved it.
   *
   * ## ⛔ AND THE WORD «VIOLATION» APPEARS NOWHERE IN IT
   *
   * Ruling 5 replaced «لا يطوّل ولا يقصّر» with «ينبّه ويسجّل ولا يمنع». An extension is a RECORD,
   * not a finding: the office declared a day off, the system counted it, and the book says so. A
   * column or a label calling it a breach would be the struck limit coming back as a judgement,
   * and `check:no-violation-word` refuses the word anywhere near this feature.
   *
   * ⚠️ IT READS WHAT WAS WRITTEN AT THE TIME, not what today's calendar would say. A holiday that
   * has since been ended still appears here against the deadlines it moved — which is the whole
   * reason the names are COPIED onto the timer rather than joined.
   */
  async inspectionBook(limit = 200): Promise<{
    entries: {
      timerId: string;
      entityType: string;
      entityId: string;
      workflowName: string;
      dueAt: string;
      dueAtWithoutOfficeHolidays: string | null;
      extendedByOfficeHolidays: string[];
    }[];
  }> {
    const rows = await this.prisma.client.slaTimer.findMany({
      where: { NOT: { extendedByOfficeHolidays: { isEmpty: true } } },
      orderBy: { dueAt: 'desc' },
      take: limit,
      select: {
        id: true,
        entityType: true,
        entityId: true,
        workflowName: true,
        dueAt: true,
        dueAtWithoutOfficeHolidays: true,
        extendedByOfficeHolidays: true,
      },
    });
    return {
      entries: rows.map((r) => ({
        timerId: r.id,
        entityType: r.entityType,
        entityId: r.entityId,
        workflowName: r.workflowName,
        dueAt: r.dueAt.toISOString(),
        dueAtWithoutOfficeHolidays:
          r.dueAtWithoutOfficeHolidays?.toISOString() ?? null,
        extendedByOfficeHolidays: r.extendedByOfficeHolidays,
      })),
    };
  }

  /**
   * End one — ⛔ never delete it.
   *
   * Decision 200 ruling 5: a holiday that has already extended a deadline may never vanish, or
   * that date sits there with nothing accounting for it. Ending one stops it applying from this
   * moment on, and `officeHolidayWindows` reads `endedAt > at`, so a deadline computed before this
   * instant still sees it.
   *
   * ⚠️ AND THE REASON LIVES IN THE AUDIT ROW rather than in a column, because that is the
   * inspection book — the same place the declaration itself is recorded, so the two halves of one
   * story are read together rather than from two tables.
   */
  async end(id: string, dto: EndOfficeHolidayDto, user: AuthenticatedUser) {
    const row = await this.prisma.client.slaHoliday.findUnique({
      where: { id },
      select: { id: true, endedAt: true, observedOn: true, nameAr: true },
    });
    if (!row) {
      throw new UnprocessableEntityException(
        refusal('HOLIDAY_NOT_FOUND', 'That holiday is not on this calendar.'),
      );
    }
    if (row.endedAt !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'HOLIDAY_ALREADY_ENDED',
          'That holiday has already been ended.',
        ),
      );
    }

    const endedAt = new Date();
    const updated = await this.prisma.client.slaHoliday.update({
      where: { id },
      data: { endedAt, endedByUserId: user.id },
    });

    await this.audit.record({
      userId: user.id,
      action: 'UPDATE',
      entityType: 'SlaHoliday',
      entityId: id,
      beforeValue: { endedAt: null },
      afterValue: { endedAt: endedAt.toISOString(), reason: dto.reason },
    });

    return updated;
  }
}
