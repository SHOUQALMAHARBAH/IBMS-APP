import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import { utcDateKey } from '../../common/business-days.util';
import {
  type OfficeHolidayWindow,
  type WorkingCalendar,
} from './working-calendar.config';

/**
 * LOADS ONE ORGANISATION'S WORKING CALENDAR — OWNER DECISION 200.
 *
 * ## THE DIVISION OF LABOUR, AND WHY IT IS THIS ONE
 *
 * `working-calendar.config.ts` is pure arithmetic and does no I/O; this reads. The same split
 * `business-days.util.ts` and `sla-status.config.ts` already use, for the same stated reason: the
 * arithmetic is the part that can be silently wrong, so it has to be testable without a database.
 *
 * ## ⛔ THE WEEK IS READ AT AN INSTANT, NOT «NOW»
 *
 * Decision 137 ruling 3 and module 2 §6 item 1: *«التعديلُ سلسلةٌ لا محو — مُدّةٌ تغيَّرَت يُقرأ
 * أثرُها القديمُ بقيمتِه القديمة»*. An office that moved from Friday+Saturday to Thursday+Friday
 * last month must still be able to read a deadline computed in September on September's week —
 * so every read takes the instant it is computing FOR, and `findWeekInForce` answers with the
 * latest link whose `effectiveFrom` is at or before it.
 *
 * ⚠️ AND A MISSING WEEK IS NOT AN EMPTY ONE. The migration gave every existing organisation the
 * Friday+Saturday week every deadline in the database was already computed with, so there is
 * always a link; if there somehow is not, `JORDAN_WEEKEND_DAYS` is the honest fallback — it is
 * what the product did for every office until today, so falling back to it moves nothing.
 */
@Injectable()
export class WorkingCalendarService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The office's own calendar as at `at`.
   *
   * ⚠️ THREE READS AND NOT ONE JOIN. The working week, the official holidays and the office's own
   * are three different tables with three different scopes — one of them is not tenant-scoped at
   * all — and a join would hide that the middle one is everybody's.
   */
  async forOffice(at: Date = new Date()): Promise<WorkingCalendar> {
    const [week, official, office] = await Promise.all([
      this.findWeekInForce(at),
      this.officialHolidayKeys(),
      this.officeHolidayWindows(at),
    ]);
    return {
      restDays: week,
      officialHolidays: official,
      officeHolidays: office,
    };
  }

  /**
   * The COUNTERPARTY's calendar — decision 200 ruling 2.
   *
   * *«ولكلِّ شركةِ تأمينٍ أيامُها، ومهلةُ ردِّها تُعَدُّ على أيامِها هي لا أيامِ المكتب.»*
   *
   * ## ⚠️ AN INSURER WITH NO RECORDED WEEK FALLS BACK TO THE OFFICE'S, AND THAT IS NOT A SHRUG
   *
   * Empty `restDays` means «nobody has entered this company's week», which is the state every
   * insurer row is in the moment this ships. Falling back to the office's week is what the product
   * did for ALL of them until today — so an un-filled company behaves exactly as it always has,
   * and filling one in is what changes its answers. ⛔ The alternative, treating empty as «works
   * every day», would silently shorten every reply deadline in the book on the day this shipped.
   *
   * ## ⛔ AND THE HOLIDAYS STAY THE OFFICE'S
   *
   * A company's own feast days are not recorded anywhere and inventing them is not available. What
   * IS known is the official calendar, which applies to everyone by ruling 3 — so a counterparty
   * deadline skips public holidays and the counterparty's own weekend, and says nothing it does
   * not know. ⚠️ The office's OWN declared holidays are deliberately NOT applied to a counterparty
   * deadline: an office declaring a day off does not give the insurance company a day off, and
   * ruling 5's extension is about the OFFICE's deadlines.
   */
  async forCounterparty(
    insurerId: string | null,
    at: Date = new Date(),
  ): Promise<WorkingCalendar> {
    const [officeWeek, official] = await Promise.all([
      this.findWeekInForce(at),
      this.officialHolidayKeys(),
    ]);

    const insurer = insurerId
      ? await this.prisma.client.insurer.findUnique({
          where: { id: insurerId },
          /*
           * ⚠️ THE CATALOGUE'S COPY TOO, which is «the provider's directory entry» half of row 10.
           * `InsurerMaster` is a seeded, READ-ONLY catalogue — measured: the api reads it and never
           * writes it — so its column is a fallback the provider can fill once for everybody
           * rather than a field any office edits.
           */
          select: {
            restDays: true,
            insurerMaster: { select: { restDays: true } },
            // Owner decision 200/2 — the week the company stated itself, in its own portal.
            insuranceCompany: { select: { companyRestDays: true } },
          },
        })
      : null;

    /*
     * 🔴 WHAT THE COMPANY STATED ITSELF, THEN THE OFFICE'S OWN RECORD, THEN THE CATALOGUE, THEN THIS
     * OFFICE'S WEEK. (Module 19, part 2: a company on the portal knows its own days off.)
     *
     * ⚠️ AND «EMPTY» IS NOT A WEEK. A company with no recorded rest days is one nobody has asked,
     * and answering «open seven days» there would make every reply deadline SHORTER than it should
     * be — the unsafe direction for a chase, where the old hard-coded Friday+Saturday was at least
     * a lower bound. ⟶ Falling back to the office's own week keeps the previous behaviour for
     * every insurer whose week is unknown, so nothing moves until somebody records one.
     *
     * ⛔ An office that HAS recorded a week overrides the catalogue, because it is the one dealing
     * with that company and the catalogue entry may be stale.
     */
    const stated = insurer?.insuranceCompany?.companyRestDays ?? [];
    const restDays =
      stated.length > 0
        ? stated
        : insurer && insurer.restDays.length > 0
          ? insurer.restDays
          : insurer?.insurerMaster && insurer.insurerMaster.restDays.length > 0
            ? insurer.insurerMaster.restDays
            : officeWeek;

    return {
      restDays,
      officialHolidays: official,
      // ⛔ EMPTY ON PURPOSE — see the header. An office's declared holiday is not the insurer's.
      officeHolidays: [],
    };
  }

  /**
   * The rest days in force at `at`, from the chain.
   *
   * ⚠️ `effectiveFrom <= at` ORDERED DESC, which is «the latest link that had started». ⛔ Not
   * «the newest row»: an office may declare on Sunday that its week changes at the start of next
   * month, and a deadline computed in between must use the week that is actually in force.
   */
  async findWeekInForce(at: Date): Promise<readonly number[]> {
    const row = await this.prisma.client.organizationWorkingWeek.findFirst({
      where: { effectiveFrom: { lte: at } },
      orderBy: [{ effectiveFrom: 'desc' }, { declaredAt: 'desc' }],
      select: { restDays: true },
    });
    /*
     * ⚠️ THE FALLBACK IS THE OLD CONSTANT, not an empty week. The migration gave every existing
     * organisation this exact week, so this branch should be unreachable — and if it is ever
     * reached, answering «no rest days» would make every deadline in that office shorter
     * overnight, where answering with what the product always did moves nothing.
     */
    return row?.restDays ?? [5, 6];
  }

  /** The whole chain, newest first — the «السجلّ» tab, and the audit answer. */
  findWeekChain() {
    return this.prisma.client.organizationWorkingWeek.findMany({
      orderBy: [{ effectiveFrom: 'desc' }, { declaredAt: 'desc' }],
    });
  }

  /**
   * Every official holiday, as `YYYY-MM-DD` keys.
   *
   * ⛔ NOT WINDOWED BY YEAR. The table holds a handful of rows per year and a deadline can land in
   * the next one; filtering would make a year boundary a place where a holiday silently stops
   * counting, which is the hardest kind of date defect to see.
   */
  async officialHolidayKeys(): Promise<ReadonlySet<string>> {
    const rows = await this.prisma.client.officialHoliday.findMany({
      select: { observedOn: true },
    });
    return new Set(rows.map((r) => utcDateKey(r.observedOn)));
  }

  /**
   * The office's own declared holidays that are in force at `at`.
   *
   * ⚠️ `endedAt` IS A POINT IN TIME, NOT A FLAG. Decision 200's record-and-do-not-prevent means a
   * holiday that has already moved a deadline may never be deleted — the date would sit there
   * with nothing accounting for it. So an office ENDS one, and a deadline computed before that
   * moment still sees it.
   */
  async officeHolidayWindows(at: Date): Promise<OfficeHolidayWindow[]> {
    const rows = await this.prisma.client.slaHoliday.findMany({
      where: { OR: [{ endedAt: null }, { endedAt: { gt: at } }] },
      select: { observedOn: true, endsOn: true, name: true, nameAr: true },
      orderBy: { observedOn: 'asc' },
    });
    return rows.map((r) => ({
      startsOn: r.observedOn,
      endsOn: r.endsOn,
      name: r.name,
      nameAr: r.nameAr,
    }));
  }
}
