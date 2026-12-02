import {
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { LegalValue } from '@ibms/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LegalValueService } from './legal-value.service';
import type { LegalValueRepository } from '../../repositories/legal-value.repository';
import type { PrismaService } from '../../prisma/prisma.service';
import type { UserRepository } from '../../repositories/user.repository';

/**
 * 🔴 THE PROVIDER'S HALF OF THE LEGAL-VALUES TABLE — OWNER DECISION 135.
 *
 * Every test here is about something that would be WRONG rather than merely broken:
 *
 *   * an office entering a figure the instrument states (criterion 7, from the other side);
 *   * the provider entering a figure the instrument DEFERS, which has no database enforcement at
 *     all and makes every read of that code refuse;
 *   * a correction that changes nothing, which would still mark a row and notify every office;
 *   * the ORDER the two refusals run in, because one of them reads a row by id.
 */

const INSTRUMENT_ROW: LegalValue = {
  id: 'lv-1',
  organizationId: null,
  code: 'SINGLE_INSURER_EXEMPTION_PREMIUM_CEILING_JOD',
  name: 'Single-insurer exemption premium ceiling',
  kind: 'MONEY_JOD',
  numericValue: new Prisma.Decimal('2000'),
  dateValue: null,
  sourceType: 'INSTRUMENT',
  sourceInstrument: 'CBJ Instructions No. 9 of 2026',
  sourceArticle: 'art. 15/d/4',
  sourcePrintedPage: 17,
  sourceReference: null,
  effectiveFrom: new Date('2026-06-24'),
  effectiveTo: null,
  note: null,
  createdByUserId: null,
  updatedByUserId: null,
  createdAt: new Date('2026-06-24'),
  updatedAt: new Date('2026-06-24'),
  correctedAt: null,
  correctedByUserId: null,
  correctedByNameShown: null,
  correctsLegalValueId: null,
};

function build(
  over: {
    callerType?: string | null;
    row?: LegalValue | null;
    displayName?: string | null;
  } = {},
) {
  const rows = {
    declareInstrumentValue: vi.fn().mockResolvedValue(INSTRUMENT_ROW),
    correctInstrumentValue: vi.fn().mockResolvedValue(INSTRUMENT_ROW),
    findById: vi
      .fn()
      .mockResolvedValue(over.row === undefined ? INSTRUMENT_ROW : over.row),
    findAllInstrumentRows: vi.fn().mockResolvedValue([INSTRUMENT_ROW]),
    countUnacknowledgedInstrumentChanges: vi.fn().mockResolvedValue(0),
    acknowledgeInstrumentChanges: vi.fn().mockResolvedValue(0),
  };
  const organization = {
    findUnique: vi.fn().mockResolvedValue(
      over.callerType === null
        ? null
        : {
            type: over.callerType ?? 'PROVIDER',
            createdAt: new Date('2026-01-01'),
          },
    ),
  };
  const prisma = { client: { organization } };
  const users = {
    displayNameForUserId: vi
      .fn()
      .mockResolvedValue(
        over.displayName === undefined ? 'نادر الشريف' : over.displayName,
      ),
  };
  const service = new LegalValueService(
    rows as unknown as LegalValueRepository,
    prisma as unknown as PrismaService,
    users as unknown as UserRepository,
  );
  return { service, rows, organization, users };
}

const ADD = {
  code: 'SINGLE_INSURER_EXEMPTION_PREMIUM_CEILING_JOD',
  name: 'Single-insurer exemption premium ceiling',
  kind: 'MONEY_JOD' as const,
  numericValue: '2400',
  sourceInstrument: 'CBJ Instructions No. 9 of 2026',
  sourceArticle: 'art. 15/d/4',
  sourcePrintedPage: 17,
  effectiveFrom: '2027-01-01',
};

const CORRECT = {
  numericValue: '2400',
  sourceInstrument: 'CBJ Instructions No. 9 of 2026',
  sourceArticle: 'art. 15/d/4',
  sourcePrintedPage: 17,
};

const PROVIDER_ACTOR = { id: 'u-1', organizationId: 'org-provider' };

describe('LegalValueService — the provider enters an instrument figure', () => {
  let b: ReturnType<typeof build>;
  beforeEach(() => {
    b = build();
  });

  it('writes the figure with its citation triple and the caller as author', async () => {
    await b.service.declareInstrumentValue(ADD, PROVIDER_ACTOR);
    expect(b.rows.declareInstrumentValue).toHaveBeenCalledWith({
      code: ADD.code,
      name: ADD.name,
      kind: 'MONEY_JOD',
      numericValue: '2400',
      dateValue: null,
      sourceInstrument: ADD.sourceInstrument,
      sourceArticle: ADD.sourceArticle,
      sourcePrintedPage: 17,
      // A CALENDAR DAY, parsed by the shared helper. A value entered in Amman landing on the
      // previous day in UTC is the class of error that moves a legal threshold by a day and looks
      // like arithmetic.
      effectiveFrom: new Date('2027-01-01T00:00:00.000Z'),
      note: null,
      actorUserId: 'u-1',
    });
  });

  it('⛔ refuses a caller whose organization is not the PROVIDER, with a coded refusal', async () => {
    /*
     * LAYER 2 OF THREE. The route's PLATFORM code is layer 1 and the RLS policy is layer 3 — and
     * layer 3 is the one that holds when the other two are wrong. This one exists so the reader is
     * TOLD why holding the permission is not enough, rather than meeting a Postgres error that
     * reaches a screen as «حدث خطأ ما».
     */
    const office = build({ callerType: 'BROKERAGE_OFFICE' });
    await expect(
      office.service.declareInstrumentValue(ADD, PROVIDER_ACTOR),
    ).rejects.toThrow(ForbiddenException);
    expect(office.rows.declareInstrumentValue).not.toHaveBeenCalled();
  });

  it('🔴 refuses an OFFICE-owned code, which nothing in the database stops', async () => {
    /*
     * The direction criterion 7 does NOT cover, and the worse of the two: a provider row for a
     * code the instrument defers makes `pickOneOwner` REFUSE every read of that code the moment
     * any office declares its own value — so one mistyped code here breaks a figure for every
     * office at once, and only when the second office acts.
     */
    await expect(
      b.service.declareInstrumentValue(
        { ...ADD, code: 'COMMISSION_BASIS_AND_CEILING' },
        PROVIDER_ACTOR,
      ),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(b.rows.declareInstrumentValue).not.toHaveBeenCalled();
  });

  it('🔴 and the caller-type check runs BEFORE the code check, so the route is not a code oracle', async () => {
    /*
     * ORDER, ASSERTED. An office calling this route with an office-owned code must be told it is
     * not the provider — NOT that the code belongs to the office, which is a fact about the
     * catalogue it would otherwise learn from a route it may not use.
     *
     * ⚠️ A WEAKER VERSION OF THE SAME CLASS AS §7's EXISTENCE ORACLE: the leak here is catalogue
     * metadata rather than another tenant's user ids, and the fix costs nothing, so it is closed
     * rather than argued about.
     */
    const office = build({ callerType: 'BROKERAGE_OFFICE' });
    await expect(
      office.service.declareInstrumentValue(
        { ...ADD, code: 'COMMISSION_BASIS_AND_CEILING' },
        PROVIDER_ACTOR,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('a DATE figure puts its value in the date column and leaves the numeric one null', async () => {
    await b.service.declareInstrumentValue(
      {
        ...ADD,
        code: 'INSTRUMENT_EFFECTIVE_DATE',
        kind: 'DATE',
        dateValue: '2026-06-24',
      },
      PROVIDER_ACTOR,
    );
    const arg = b.rows.declareInstrumentValue.mock.calls[0][0] as {
      numericValue: string | null;
      dateValue: Date | null;
    };
    expect(arg.numericValue).toBeNull();
    expect(arg.dateValue).toEqual(new Date('2026-06-24T00:00:00.000Z'));
  });
});

describe('LegalValueService — correcting a figure entered in error', () => {
  it('marks the wrong row and writes the right one, with the actor NAME resolved', async () => {
    const b = build();
    await b.service.correctInstrumentValue('lv-1', CORRECT, PROVIDER_ACTOR);
    expect(b.rows.correctInstrumentValue).toHaveBeenCalledWith(
      expect.objectContaining({
        wrongRowId: 'lv-1',
        numericValue: '2400',
        actorUserId: 'u-1',
        // 🔴 DECISION 48's ONE RESOLVER, not `User.fullName`. Her row 4 renders this name
        // («صحّحه {الاسم}»), and MEASURED on dev all 18 linked accounts disagree between the two
        // — so taking the wrong one prints an English role label where a person belongs.
        actorNameShown: 'نادر الشريف',
      }),
    );
  });

  it('⛔ refuses a correction that changes NOTHING', async () => {
    /*
     * Without this, pressing «تصحيح» with the same figure and the same citation would mark the row
     * corrected, write a second row saying the same thing, and send every office administrator a
     * notification about a change that did not happen — `TRANSFER_TARGET_ALREADY_OWNS_IT`'s shape
     * one module over, and the reason that code exists.
     */
    const b = build();
    await expect(
      b.service.correctInstrumentValue(
        'lv-1',
        {
          // The row's own values, exactly.
          numericValue: '2000',
          sourceInstrument: 'CBJ Instructions No. 9 of 2026',
          sourceArticle: 'art. 15/d/4',
          sourcePrintedPage: 17,
        },
        PROVIDER_ACTOR,
      ),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(b.rows.correctInstrumentValue).not.toHaveBeenCalled();
  });

  it('⚠️ and a figure that differs only in SCALE is the same figure', async () => {
    /*
     * `Decimal(18,3)` means `2000` and `2000.000` are one value, and `String()` of a Prisma Decimal
     * normalises to the column's scale — so the two compare EQUAL and the refusal fires, which is
     * what we want. ⛔ A `Number()` comparison would be `money-decimal-jod.md`'s own prohibition in
     * the one place it would look harmless, and it would agree here by luck rather than by rule.
     */
    const b = build();
    await expect(
      b.service.correctInstrumentValue(
        'lv-1',
        { ...CORRECT, numericValue: '2000' },
        PROVIDER_ACTOR,
      ),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('⛔ refuses a row that is an OFFICE declaration', async () => {
    const b = build({
      row: { ...INSTRUMENT_ROW, organizationId: 'org-office' },
    });
    await expect(
      b.service.correctInstrumentValue('lv-1', CORRECT, PROVIDER_ACTOR),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(b.rows.correctInstrumentValue).not.toHaveBeenCalled();
  });

  it('⛔ refuses a row already corrected, rather than letting a P2002 reach a reader', async () => {
    /*
     * The unique on `correctsLegalValueId` refuses a second correction of one row anyway. Saying so
     * here is the difference between a sentence and a Postgres constraint name on a screen.
     */
    const b = build({
      row: { ...INSTRUMENT_ROW, correctedAt: new Date('2026-07-01') },
    });
    await expect(
      b.service.correctInstrumentValue('lv-1', CORRECT, PROVIDER_ACTOR),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('⛔ refuses a row that does not exist, by the same code', async () => {
    const b = build({ row: null });
    await expect(
      b.service.correctInstrumentValue('nope', CORRECT, PROVIDER_ACTOR),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('🔴 and the caller-type check runs BEFORE the row is read, so the route cannot probe row ids', async () => {
    /*
     * ⚠️ THE SHARPEST OF THE ORDERING ASSERTIONS. `findById` is NOT tenant-filtered for a provider
     * row — it cannot be, because the row has no organization. So if the row were read first, an
     * office calling this route would learn whether an id exists from WHICH refusal came back.
     *
     * §7's own lesson, one message later: the first version of the transfer refusal reached for an
     * unscoped read so «another office» could be told from «no such employee», and that was an
     * existence oracle across tenants. Here the fix is free — the type check has no argument.
     */
    const office = build({ callerType: 'BROKERAGE_OFFICE' });
    await expect(
      office.service.correctInstrumentValue('lv-1', CORRECT, PROVIDER_ACTOR),
    ).rejects.toThrow(ForbiddenException);
    expect(office.rows.findById).not.toHaveBeenCalled();
  });
});

describe('LegalValueService — the office acknowledges a change', () => {
  it('resolves the office floor and the actor name server-side, never from the caller', async () => {
    /*
     * The acknowledgement must cover exactly the set the COUNT covered. If the route accepted a
     * date or a list of ids, a caller could acknowledge figures it was never shown — and criterion
     * 5's «مرّة واحدة» would become «once, for whichever ones somebody named».
     */
    const b = build();
    await b.service.acknowledgeForOffice({
      id: 'u-1',
      organizationId: 'org-office',
    });
    expect(b.rows.acknowledgeInstrumentChanges).toHaveBeenCalledWith({
      organizationId: 'org-office',
      officeCreatedAt: new Date('2026-01-01'),
      actorUserId: 'u-1',
      actorNameShown: 'نادر الشريف',
    });
  });

  it('writes nothing when the office row cannot be read', async () => {
    const b = build({ callerType: null });
    await expect(
      b.service.acknowledgeForOffice({ id: 'u-1', organizationId: 'gone' }),
    ).resolves.toBe(0);
    expect(b.rows.acknowledgeInstrumentChanges).not.toHaveBeenCalled();
  });

  it('⚠️ and an unresolvable name is written as «unknown» rather than left blank', async () => {
    /*
     * `displayNameForUserId` returns null for an account with neither an `Employee` link nor a
     * `User.fullName`. A blank `acknowledgedByNameShown` would fail the column's NOT NULL; a
     * literal is the same answer `article-15-d.service.ts` gives at its own two call sites.
     */
    const b = build({ displayName: null });
    await b.service.acknowledgeForOffice({
      id: 'u-1',
      organizationId: 'org-office',
    });
    expect(b.rows.acknowledgeInstrumentChanges).toHaveBeenCalledWith(
      expect.objectContaining({ actorNameShown: 'unknown' }),
    );
  });
});
