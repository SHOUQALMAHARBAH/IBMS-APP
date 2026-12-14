import { UnprocessableEntityException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { WorkingCalendarService } from './working-calendar.service';
import { WorkingWeekService } from './working-week.service';
import {
  businessDayOptionsFor,
  officeHolidayExtensionOf,
} from './working-calendar.config';
import { addBusinessDays } from '../../common/business-days.util';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';

/*
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 * WHOSE DAYS A DEADLINE IS COUNTED ON — OWNER DECISION 200, message 73 rows 9 and 10
 * ═══════════════════════════════════════════════════════════════════════════════════════════════
 *
 * Ruling 1: *«كلُّ مكتبٍ يحدّد أيامَ عطلتِه الأسبوعية»*. Ruling 2: *«ولكلِّ شركةِ تأمينٍ أيامُها،
 * ومهلةُ ردِّها تُعَدُّ على أيامِها هي لا أيامِ المكتب.»*
 *
 * ## 🔴 WHAT THIS FILE HOLDS THAT THE CALL-SITE TESTS CANNOT
 *
 * Those prove a deadline moves when the calendar changes. This proves the calendar is RESOLVED
 * correctly in the first place — which week wins when three are available, and what happens when
 * none is recorded. The second half is the one that could go wrong quietly: an insurer nobody has
 * asked about must not get «open seven days», which would make every reply deadline SHORTER than
 * the hard-coded week it replaced.
 */

/** A Thursday. Every figure below is counted from it, written out where it is asserted. */
const THURSDAY = new Date('2027-01-07T09:00:00.000Z');

function prismaStub(overrides: {
  week?: { restDays: number[] } | null;
  insurer?: {
    restDays: number[];
    insurerMaster: { restDays: number[] } | null;
  } | null;
  official?: { observedOn: Date }[];
  holidays?: {
    observedOn: Date;
    endsOn: Date | null;
    name: string;
    nameAr: string | null;
  }[];
}) {
  return {
    client: {
      organizationWorkingWeek: {
        findFirst: vi.fn().mockResolvedValue(overrides.week ?? null),
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn(),
      },
      officialHoliday: {
        findMany: vi.fn().mockResolvedValue(overrides.official ?? []),
      },
      slaHoliday: {
        findMany: vi.fn().mockResolvedValue(overrides.holidays ?? []),
      },
      insurer: {
        findUnique: vi.fn().mockResolvedValue(overrides.insurer ?? null),
      },
      user: { findMany: vi.fn().mockResolvedValue([]) },
    },
  } as unknown as PrismaService;
}

describe('the office working week — decision 200 ruling 1', () => {
  it('reads the link IN FORCE at an instant, not the newest row', async () => {
    const prisma = prismaStub({ week: { restDays: [4, 5] } });
    const service = new WorkingCalendarService(prisma);

    await service.findWeekInForce(THURSDAY);

    /*
     * 🔴 THE QUERY IS THE ASSERTION HERE, because «the newest row» and «the latest link that had
     * started» return the same thing until an office declares a FUTURE change — and that is
     * precisely the case a date explanation has to survive. `effectiveFrom <= at`, ordered
     * descending.
     */
    const call = (
      prisma.client.organizationWorkingWeek.findFirst as unknown as ReturnType<
        typeof vi.fn
      >
    ).mock.calls[0]?.[0] as {
      where: { effectiveFrom: { lte: Date } };
      orderBy: { effectiveFrom?: string }[];
    };
    expect(call.where.effectiveFrom.lte).toEqual(THURSDAY);
    expect(call.orderBy[0]?.effectiveFrom).toBe('desc');
  });

  it('falls back to Friday+Saturday when an office has no link at all', async () => {
    const service = new WorkingCalendarService(prismaStub({ week: null }));
    /*
     * ⚠️ THE OLD CONSTANT, NOT AN EMPTY WEEK. The migration gave every existing organisation this
     * exact week, so this branch should be unreachable — and reaching it must move nothing, where
     * answering «no rest days» would make every deadline in that office shorter overnight.
     */
    expect(await service.findWeekInForce(THURSDAY)).toEqual([5, 6]);
  });

  /* ⚠️ NOT `async`: this one is pure arithmetic and reads no stub, which eslint's
     `require-await` says out loud. */
  it('counts three working days on the week it is handed', () => {
    const friSat = businessDayOptionsFor({
      restDays: [5, 6],
      officialHolidays: new Set<string>(),
      officeHolidays: [],
    });
    const thuFri = businessDayOptionsFor({
      restDays: [4, 5],
      officialHolidays: new Set<string>(),
      officeHolidays: [],
    });

    /*
     * Thursday 7 January 2027, three working days.
     *   Fri+Sat rest: Sun 10 (1), Mon 11 (2), Tue 12 (3).
     *   Thu+Fri rest: Sat 9 (1), Sun 10 (2), Mon 11 (3).
     * One receipt, one day, two correct dates — which is the whole of ruling 1.
     */
    expect(
      addBusinessDays(THURSDAY, 3, friSat).toISOString().slice(0, 10),
    ).toBe('2027-01-12');
    expect(
      addBusinessDays(THURSDAY, 3, thuFri).toISOString().slice(0, 10),
    ).toBe('2027-01-11');
  });
});

describe('the insurer working week — decision 200 ruling 2', () => {
  async function weekFor(
    insurer: {
      restDays: number[];
      insurerMaster: { restDays: number[] } | null;
    } | null,
  ) {
    const service = new WorkingCalendarService(
      prismaStub({ week: { restDays: [5, 6] }, insurer }),
    );
    return (await service.forCounterparty('ins-1', THURSDAY)).restDays;
  }

  it("prefers the office's own record of the company", async () => {
    expect(
      await weekFor({ restDays: [0, 1], insurerMaster: { restDays: [4, 5] } }),
    ).toEqual([0, 1]);
  });

  it('falls back to the shared catalogue when this office recorded none', async () => {
    /*
     * ⚠️ «the provider's directory entry» — `InsurerMaster` is a SEEDED, read-only catalogue, so
     * its column is a fallback the provider fills once for everybody rather than a field any
     * office edits.
     */
    expect(
      await weekFor({ restDays: [], insurerMaster: { restDays: [4, 5] } }),
    ).toEqual([4, 5]);
  });

  it("falls back to the OFFICE's week when nobody has recorded the company's", async () => {
    /*
     * 🔴 THE ONE THAT COULD GO WRONG QUIETLY. An insurer nobody has asked must NOT be read as
     * «open seven days»: that would make every reply deadline shorter than the hard-coded week it
     * replaced, which is the unsafe direction for a chase. Falling back to the office's week keeps
     * the previous behaviour until somebody records one.
     */
    expect(await weekFor({ restDays: [], insurerMaster: null })).toEqual([
      5, 6,
    ]);
    expect(await weekFor(null)).toEqual([5, 6]);
  });

  it("does NOT lend the office's own declared holidays to a company", async () => {
    const service = new WorkingCalendarService(
      prismaStub({
        week: { restDays: [5, 6] },
        insurer: { restDays: [0, 1], insurerMaster: null },
        official: [{ observedOn: new Date('2027-01-11T00:00:00.000Z') }],
        holidays: [
          {
            observedOn: new Date('2027-01-12T00:00:00.000Z'),
            endsOn: null,
            name: 'Office day out',
            nameAr: null,
          },
        ],
      }),
    );
    const calendar = await service.forCounterparty('ins-1', THURSDAY);

    // The national holiday is everybody's…
    expect(calendar.officialHolidays.has('2027-01-11')).toBe(true);
    /*
     * …and the OFFICE's own closure is not. ⛔ An insurer does not answer slower because the broker
     * chasing it took a day off, and a deadline that moved for that reason would be the office
     * giving itself more time to notice a company's silence.
     */
    expect(calendar.officeHolidays).toEqual([]);
  });
});

describe('declaring a working week — a chain, not an overwrite', () => {
  const USER = {
    id: 'user-1',
    organizationId: 'org-1',
  } as unknown as AuthenticatedUser;

  function makeService(week: { restDays: number[] } | null) {
    const prisma = prismaStub({ week });
    const created = { id: 'link-2' };
    (
      prisma.client.organizationWorkingWeek.create as unknown as ReturnType<
        typeof vi.fn
      >
    ).mockResolvedValue(created);
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new WorkingWeekService(
      prisma,
      audit as unknown as AuditService,
      new WorkingCalendarService(prisma),
    );
    return { service, prisma, audit };
  }

  /** Tomorrow, so «today or later» is satisfied without the test depending on the hour. */
  function tomorrow(): string {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  }

  it('INSERTS a dated link carrying who declared it, and updates nothing', async () => {
    const { service, prisma } = makeService({ restDays: [5, 6] });

    await service.declare(
      { restDays: [5, 4, 4], effectiveFrom: tomorrow() },
      USER,
    );

    const create = (
      prisma.client.organizationWorkingWeek.create as unknown as ReturnType<
        typeof vi.fn
      >
    ).mock.calls[0]?.[0] as { data: { restDays: number[] } };
    // ⚠️ De-duplicated and sorted, so one week has one representation.
    expect(create.data.restDays).toEqual([4, 5]);
    // ⛔ And nothing is updated: the model exposes no update path from this service at all.
    expect(
      (
        prisma.client.organizationWorkingWeek as unknown as Record<
          string,
          unknown
        >
      ).update,
    ).toBeUndefined();
  });

  it('records BOTH weeks in the audit row', async () => {
    const { service, audit } = makeService({ restDays: [5, 6] });

    await service.declare(
      { restDays: [4, 5], effectiveFrom: tomorrow() },
      USER,
    );

    const entry = audit.record.mock.calls[0]?.[0] as {
      action: string;
      entityType: string;
      beforeValue: { restDays: number[] };
      afterValue: { restDays: number[] };
    };
    /*
     * 🔴 THE BEFORE HALF IS WHAT MAKES IT READABLE. «Rest days are now Thursday and Friday» answers
     * nothing on its own; «they were Friday and Saturday and from the 20th they are Thursday and
     * Friday» is the fact an inspector is asking for.
     */
    expect(entry.beforeValue.restDays).toEqual([5, 6]);
    expect(entry.afterValue.restDays).toEqual([4, 5]);
    // ⚠️ CREATE, because that is what happened: a link was added to an append-only chain.
    expect(entry.action).toBe('CREATE');
    expect(entry.entityType).toBe('OrganizationWorkingWeek');
  });

  it('refuses a week with no working day in it', async () => {
    const { service } = makeService({ restDays: [5, 6] });
    await expect(
      service.declare(
        { restDays: [0, 1, 2, 3, 4, 5, 6], effectiveFrom: tomorrow() },
        USER,
      ),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('accepts a week with NO rest day, which is a real office', async () => {
    const { service, prisma } = makeService({ restDays: [5, 6] });
    await service.declare({ restDays: [], effectiveFrom: tomorrow() }, USER);
    const create = (
      prisma.client.organizationWorkingWeek.create as unknown as ReturnType<
        typeof vi.fn
      >
    ).mock.calls[0]?.[0] as { data: { restDays: number[] } };
    expect(create.data.restDays).toEqual([]);
  });

  it('refuses a week backdated before today', async () => {
    const { service, prisma } = makeService({ restDays: [5, 6] });
    /*
     * ⛔ RULING 5 DOES NOT LICENSE THIS. «Announce and record, do not prevent» governs an office
     * HOLIDAY pushing a deadline forward with a note beside it. A backdated WEEK changes what
     * «three working days» meant in the past, silently re-dating deadlines already counted,
     * reported and relied upon, with nothing on any screen to say so.
     */
    await expect(
      service.declare({ restDays: [4, 5], effectiveFrom: '2020-01-06' }, USER),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(prisma.client.organizationWorkingWeek.create).not.toHaveBeenCalled();
  });
});

describe('what an office holiday did to a deadline — decision 200 ruling 5', () => {
  /** Friday+Saturday, no national holidays, and whatever the office declared. */
  function calendar(
    officeHolidays: {
      startsOn: Date;
      endsOn: Date | null;
      name: string;
      nameAr: string | null;
    }[],
  ) {
    return {
      restDays: [5, 6],
      officialHolidays: new Set<string>(),
      officeHolidays,
    };
  }

  const MONDAY = new Date('2027-01-11T09:00:00.000Z');

  it('reports no extension when the office declared nothing', () => {
    const out = officeHolidayExtensionOf(
      MONDAY,
      new Date('2027-01-14T09:00:00.000Z'),
      calendar([]),
    );
    expect(out.names).toEqual([]);
    /*
     * ⚠️ AND THE WITHOUT-DATE EQUALS THE REAL ONE rather than being null. «The question was asked
     * and nothing moved it» is a different fact from «nobody asked», and the column above is what
     * carries the second.
     */
    expect(out.withoutOfficeHolidays.toISOString()).toBe(
      '2027-01-14T09:00:00.000Z',
    );
  });

  it('counts a declared WORKING day and names the occasion', () => {
    /*
     * Wednesday 13 January 2027 is an ordinary working day for a Fri+Sat office. Declaring it a
     * holiday pushes a Thursday deadline to the Sunday — one working day later.
     */
    const out = officeHolidayExtensionOf(
      MONDAY,
      new Date('2027-01-17T09:00:00.000Z'),
      calendar([
        {
          startsOn: new Date('2027-01-13T00:00:00.000Z'),
          endsOn: null,
          name: 'Office day out',
          nameAr: 'يوم تدريب المكتب',
        },
      ]),
    );
    expect(out.names).toEqual(['يوم تدريب المكتب']);
    // Sunday 17 minus one working day on a Fri+Sat week is Thursday 14.
    expect(out.withoutOfficeHolidays.toISOString().slice(0, 10)).toBe(
      '2027-01-14',
    );
  });

  it('🔴 counts NOTHING for a holiday declared on a day the office already rested', () => {
    /*
     * THE CASE A MEMBERSHIP TEST GETS WRONG, and the reason this is a difference rather than a
     * «did any holiday fall in the window» check. Friday 15 January is already a rest day for this
     * office: declaring it changes no date at all, and telling an inspector the deadline was
     * extended would be a FALSE ENTRY in the book — the one thing ruling 5's record cannot afford.
     */
    const out = officeHolidayExtensionOf(
      MONDAY,
      new Date('2027-01-17T09:00:00.000Z'),
      calendar([
        {
          startsOn: new Date('2027-01-15T00:00:00.000Z'),
          endsOn: null,
          name: 'Already a rest day',
          nameAr: 'يوم عطلة أصلاً',
        },
      ]),
    );
    expect(out.names).toEqual([]);
    expect(out.withoutOfficeHolidays.toISOString()).toBe(
      '2027-01-17T09:00:00.000Z',
    );
  });

  it('counts every WORKING day of a multi-day occasion, once', () => {
    /*
     * Wednesday 13 to Sunday 17 January: Wed, Thu and Sun are working days for a Fri+Sat office
     * and Fri and Sat are not — so three days, not five, and the occasion is named ONCE.
     */
    const out = officeHolidayExtensionOf(
      MONDAY,
      new Date('2027-01-21T09:00:00.000Z'),
      calendar([
        {
          startsOn: new Date('2027-01-13T00:00:00.000Z'),
          endsOn: new Date('2027-01-17T00:00:00.000Z'),
          name: 'Eid',
          nameAr: 'عيد الفطر',
        },
      ]),
    );
    expect(out.names).toEqual(['عيد الفطر']);
    // Thursday 21 minus three working days: Wed 20, Tue 19, Mon 18.
    expect(out.withoutOfficeHolidays.toISOString().slice(0, 10)).toBe(
      '2027-01-18',
    );
  });

  it('ignores a holiday that falls outside the deadline it is asked about', () => {
    const out = officeHolidayExtensionOf(
      MONDAY,
      new Date('2027-01-14T09:00:00.000Z'),
      calendar([
        {
          startsOn: new Date('2027-02-10T00:00:00.000Z'),
          endsOn: null,
          name: 'Later',
          nameAr: 'لاحقاً',
        },
        {
          startsOn: new Date('2026-12-10T00:00:00.000Z'),
          endsOn: null,
          name: 'Earlier',
          nameAr: 'سابقاً',
        },
      ]),
    );
    expect(out.names).toEqual([]);
  });

  it('falls back to the stored English when a holiday has no Arabic name', () => {
    /*
     * ⚠️ DECISION 49's OWN SHAPE. The 24 inherited rows carry an English `name` and no Arabic, and
     * back-filling one would have been inventing a word — so the record shows what is stored. An
     * empty name beside an extended deadline would say «extended by nothing».
     */
    const out = officeHolidayExtensionOf(
      MONDAY,
      new Date('2027-01-17T09:00:00.000Z'),
      calendar([
        {
          startsOn: new Date('2027-01-13T00:00:00.000Z'),
          endsOn: null,
          name: 'Independence Day',
          nameAr: null,
        },
      ]),
    );
    expect(out.names).toEqual(['Independence Day']);
  });
});
