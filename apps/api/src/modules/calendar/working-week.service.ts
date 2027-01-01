import { Injectable, UnprocessableEntityException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { refusal } from '../../common/domain-refusal-codes';
import type { AuthenticatedUser } from '../auth/auth.types';
import { WorkingCalendarService } from './working-calendar.service';
import { WEEKDAY_COUNT } from './working-calendar.config';
import type { DeclareWorkingWeekDto } from './dto/working-week.dto';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';

/**
 * DECLARING THE OFFICE'S OWN WEEKLY REST DAYS — OWNER DECISION 200 RULING 1, message 73 row 9.
 *
 * *«كلُّ مكتبٍ يحدّد أيامَ عطلتِه الأسبوعية»*, and module 2 §6 item 1 decides the shape of the
 * change: *«التعديلُ سلسلةٌ لا محو»*.
 *
 * ## 🔴 A CHAIN AND NOT AN OVERWRITE, WHICH IS THE WHOLE POINT OF THE ROW
 *
 * `OrganizationWorkingWeek` is append-only here: declaring a new week INSERTS a link carrying its
 * own `effectiveFrom`, who declared it and when. Nothing is updated and nothing is deleted.
 *
 * ⛔ An `update` would be the defect decision 137 ruling 3 names by its consequence: a deadline
 * computed last month on Friday+Saturday would silently re-read on whatever the office chose
 * today, so an inspector asking «why is this dated the 12th» would be shown a week that did not
 * exist when the date was produced. The old dates do not move because the old LINK does not move.
 *
 * ⚠️ AND NOTHING IS RECOMPUTED when a week changes. Deadlines already stamped keep their stamps;
 * the new week governs what is computed after it takes effect. That is not laziness — recomputing
 * would move dates an office has already told customers and regulators about.
 */
@Injectable()
export class WorkingWeekService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly calendars: WorkingCalendarService,
  ) {}

  /**
   * The chain, newest first, plus which link is in force right now.
   *
   * ⚠️ `inForceId` IS COMPUTED HERE rather than left to the screen. «Which of these is the one
   * running» is a question about `effectiveFrom` against the clock, and a screen deriving it
   * would be a second arithmetic free to disagree with the one every deadline uses.
   */
  async readChain(): Promise<{
    inForceId: string | null;
    restDaysInForce: readonly number[];
    links: Array<{
      id: string;
      restDays: number[];
      effectiveFrom: Date;
      declaredAt: Date;
      declaredByUserId: string | null;
      declaredByName: string | null;
      reason: string | null;
    }>;
  }> {
    const now = new Date();
    const [rows, restDaysInForce] = await Promise.all([
      this.calendars.findWeekChain(),
      this.calendars.findWeekInForce(now),
    ]);

    /*
     * The names, in ONE read rather than per row. ⛔ And a LEFT join rather than an inner one: the
     * first link of every chain was written by the migration and carries no user at all, and a
     * join that dropped it would hide the beginning of the chain — the one link that explains why
     * every date before today reads Friday+Saturday.
     */
    const userIds = [
      ...new Set(
        rows
          .map((r) => r.declaredByUserId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const users = userIds.length
      ? await this.prisma.client.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, fullName: true },
        })
      : [];
    const nameOf = new Map(users.map((u) => [u.id, u.fullName]));

    const inForce =
      rows.find((r) => r.effectiveFrom.getTime() <= now.getTime()) ?? null;

    return {
      inForceId: inForce?.id ?? null,
      restDaysInForce,
      links: rows.map((r) => ({
        id: r.id,
        restDays: r.restDays,
        effectiveFrom: r.effectiveFrom,
        declaredAt: r.declaredAt,
        declaredByUserId: r.declaredByUserId,
        declaredByName: r.declaredByUserId
          ? (nameOf.get(r.declaredByUserId) ?? null)
          : null,
        reason: r.reason,
      })),
    };
  }

  /**
   * Add a link to the chain.
   *
   * ## ⛔ THE REFUSALS, AND WHY EACH ONE IS NOT A TASTE
   *
   * **Seven rest days** is refused: an office that never works has no working days, so every
   * business-day deadline it holds would run forever and no SLA could ever be late. The DTO bounds
   * the SET (0..6, no duplicates); this bounds the COUNT, because «how many days may an office
   * rest» is not a fact about the array's shape.
   *
   * ⚠️ **ZERO rest days is ALLOWED.** An office that opens seven days a week is a real office, and
   * decision 200 ruling 1 says each one declares its own days rather than choosing from a list we
   * approve. ⛔ So the floor is not «at least one».
   *
   * **A backdated `effectiveFrom`** is refused. Decision 200 ruling 5 is «announce and record and
   * do not prevent», and that governs an office's HOLIDAY extending a deadline — a date moving
   * forward, announced beside itself. A backdated WEEK is the opposite: it would change what
   * «three working days» meant in the past, silently re-dating deadlines already computed,
   * reported and relied upon, with nothing on any screen to say so. ⟶ A week takes effect from
   * today or later.
   */
  async declare(dto: DeclareWorkingWeekDto, user: AuthenticatedUser) {
    const restDays = [...new Set(dto.restDays)].sort((a, b) => a - b);
    if (restDays.length >= WEEKDAY_COUNT) {
      throw new UnprocessableEntityException(
        refusal(
          'WORKING_WEEK_HAS_NO_WORKING_DAY',
          'An office must have at least one working day in its week.',
        ),
      );
    }

    const effectiveFrom = startOfUtcDay(new Date(dto.effectiveFrom));
    if (effectiveFrom.getTime() < todayInJordan().getTime()) {
      throw new UnprocessableEntityException(
        refusal(
          'WORKING_WEEK_EFFECTIVE_FROM_IN_PAST',
          'A working week takes effect from today onwards, never from a past date.',
        ),
      );
    }

    const previous = await this.calendars.findWeekInForce(effectiveFrom);

    const created = await this.prisma.client.organizationWorkingWeek.create({
      data: {
        restDays,
        effectiveFrom,
        /*
         * ⚠️ THROUGH THE RELATION rather than a bare `organizationId`. Prisma's checked create
         * wants the relation when the model declares one, and the tenant extension sets the
         * scope — `tsc` named this, which is the point of the checked input.
         */
        organization: { connect: { id: user.organizationId } },
        declaredByUserId: user.id,
        reason: dto.reason ?? null,
      },
    });

    /*
     * 🔴 THE AUDIT ROW CARRIES BOTH WEEKS — module 2 §6 item 2's «من ومتى», and the before half is
     * what makes it readable. «Rest days are now Thursday and Friday» answers nothing on its own;
     * «they were Friday and Saturday and from the 20th they are Thursday and Friday» is the fact an
     * inspector is actually asking for.
     *
     * ⚠️ `CREATE` and not `UPDATE`, because that is what happened: a link was added. An `UPDATE`
     * action on an append-only chain would describe the record wrongly in the one place built to
     * be read literally.
     */
    await this.audit.record({
      userId: user.id,
      action: 'CREATE',
      entityType: 'OrganizationWorkingWeek',
      entityId: created.id,
      beforeValue: { restDays: [...previous] },
      afterValue: {
        restDays,
        effectiveFrom: effectiveFrom.toISOString(),
        reason: dto.reason ?? null,
      },
    });

    return created;
  }
}

/**
 * Midnight UTC on the same calendar day.
 *
 * ⚠️ The whole calendar is UTC-keyed (`utcDateKey`, `isBusinessDay`), so a comparison that kept a
 * time of day would make «effective from today» depend on the hour a declaration was saved.
 */
function startOfUtcDay(at: Date): Date {
  return new Date(
    Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()),
  );
}
