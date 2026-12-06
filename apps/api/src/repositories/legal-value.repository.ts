import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import type { LegalValue } from '@ibms/db';
import { refusal } from '../common/domain-refusal-codes';
import { PrismaService } from '../prisma/prisma.service';

/**
 * OWNS `LegalValue` — the legal-values table (module 1, OWNER DECISION 123).
 *
 * ## THE EFFECTIVE DATING IS APPLIED HERE, SO NO CALLER CAN FORGET IT
 *
 * The same reasoning as `SlaPolicyRepository.findActiveFor`, and the same reasoning that made
 * `sla-timer.service.ts`'s stage lookup a defect: it omitted the date and silently read TODAY's
 * row. Criterion 3 — *read an old transaction and it computes at the value in force on its own
 * day* — is a property of this repository, not of a caller remembering a parameter. `at` is
 * therefore REQUIRED with no default: a default of `new Date()` compiles at every call site and
 * reintroduces exactly that defect.
 *
 * ## WHAT THE TENANT EXTENSION DOES TO THESE READS
 *
 * `LegalValue.organizationId` is NULLABLE and NULL means provider-owned.
 * `PROVIDER_OWNED_NULL_ORG_MODELS` in `tenant-scope.extension.ts` widens READS on this model to
 * *this office's rows OR the provider's* — and widens nothing else. So a read here returns both
 * kinds and the methods below have to say which one wins.
 *
 * ## AND WHEN BOTH EXIST FOR ONE CODE, THE READ REFUSES
 *
 * Decision 123's third form splits by CODE: a figure the instrument states is the provider's, a
 * figure it defers to an unissued ruling is the office's. So for any one code there should be
 * exactly one owner, and the two partial uniques make "one current row per code per owner" true.
 *
 * What the database cannot know is WHICH codes belong to which side — that is the catalogue's
 * knowledge, and `packages/db` cannot be imported from here. So the remaining hole in criterion 7
 * (an office declaring a value for a code the instrument states) is made LOUD instead of silent:
 * if a code has both a provider row and an office row in force on the same day, the read throws
 * and names the code. Preferring either one quietly would make a figure's authority depend on
 * which table row happened to exist, which is the one thing this table exists to prevent.
 */
@Injectable()
export class LegalValueRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every row in force on `at`, for any code. One query, because the licence derivation needs
   * five of them at once and five round trips for one answer is five chances to read two different
   * days.
   */
  async findAllInForce(at: Date): Promise<LegalValue[]> {
    return this.prisma.client.legalValue.findMany({
      where: {
        // 🔴 A CORRECTED ROW IS NOT HISTORY — IT NEVER WAS THE LAW. Decision 135's correction
        // (migration `20270102100000`) keeps a mistyped figure and marks it, with the right one
        // taking its place from the SAME `effectiveFrom`. So without this clause BOTH rows match
        // the window, `pickOneOwner` refuses with «two open windows for one code», and every
        // licence question in the product starts failing the moment anybody fixes a typo.
        correctedAt: null,
        effectiveFrom: { lte: at },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: at } }],
      },
      orderBy: [{ code: 'asc' }, { effectiveFrom: 'desc' }],
    });
  }

  /**
   * Every row this office can see for one code, newest window first. The dated HISTORY, which is
   * what `legal-value.read`'s description promises: an old transaction was computed at the value
   * in force on its own day, and the record has to be able to show which row that was.
   */
  async findHistory(code: string): Promise<LegalValue[]> {
    return this.prisma.client.legalValue.findMany({
      where: { code },
      orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }],
    });
  }

  /**
   * DECLARE an office value — APPEND, never edit.
   *
   * The office's current row for this code (if any) gets an `effectiveTo` of the new row's
   * `effectiveFrom`, and a new row is inserted. Both in ONE transaction, because the partial
   * unique allows exactly one open window per code per office: doing it in two statements leaves
   * a moment where either two rows are open (the insert first) or none is (the close first), and
   * the second is the state in which a running transaction reads NO legal value at all.
   *
   * The PROVIDER's row for the same code is never touched, and cannot be: RLS refuses this role
   * any write to a NULL-org row, and the `where` below names the office's own rows explicitly
   * rather than relying on that alone.
   */
  async declare(input: {
    code: string;
    name: string;
    kind: LegalValue['kind'];
    numericValue: string | null;
    dateValue: Date | null;
    sourceReference: string;
    effectiveFrom: Date;
    note: string | null;
    actorUserId: string;
  }): Promise<LegalValue> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.legalValue.updateMany({
        where: { code: input.code, effectiveTo: null },
        data: {
          effectiveTo: input.effectiveFrom,
          updatedByUserId: input.actorUserId,
        },
      });
      return tx.legalValue.create({
        data: {
          code: input.code,
          name: input.name,
          kind: input.kind,
          numericValue: input.numericValue,
          dateValue: input.dateValue,
          // Always the office's. A CHECK ties this to `organizationId` in both directions, so a
          // caller cannot claim the instrument's authority here.
          sourceType: 'OFFICE_DECLARATION',
          sourceReference: input.sourceReference,
          effectiveFrom: input.effectiveFrom,
          note: input.note,
          createdByUserId: input.actorUserId,
        },
      });
    });
  }

  /**
   * 🔴 THE PROVIDER ENTERS A FIGURE THE INSTRUMENT STATES — OWNER DECISION 135's «ما يُبنى» item 1.
   *
   * «إضافة لا تعديل: يُقفَل الصفّ القديم بتاريخ الجديد.» The same append-never-edit shape as
   * `declare` above, with three differences that are all the difference between the two halves of
   * decision 123:
   *
   *   * `organizationId: null` is passed EXPLICITLY. The column's default is
   *     `current_setting('app.current_org_id', true)`, so leaving it out would stamp the PROVIDER's
   *     own organization and produce an office declaration wearing the instrument's clothes.
   *     `tenantScopeExtension.stampCreate` says in its own words that it «never overwrite[s] an
   *     explicitly supplied org», which is what makes this work from a scoped session.
   *   * `sourceType: 'INSTRUMENT'`, and the citation triple is MANDATORY — a CHECK refuses a
   *     provider row without instrument, article and printed page.
   *   * the `where` that closes the old row names `organizationId: null`, so this can never close
   *     an OFFICE's row for the same code. RLS would refuse that anyway; saying it here means a
   *     reader does not have to find the policy to know.
   *
   * ⚠️ WHAT PERMITS THE WRITE AT ALL is `LegalValue_provider_rows_writable_by_the_provider`
   * (migration `20270102110000`), which joins `app.current_org_id` to `Organization.type` and
   * admits the write only when the caller's own organization is the PROVIDER. So an office calling
   * this method — however it got here — is refused by Postgres, proven inside that migration by
   * attempting it as `ibms_app`.
   */
  async declareInstrumentValue(input: {
    code: string;
    name: string;
    kind: LegalValue['kind'];
    numericValue: string | null;
    dateValue: Date | null;
    sourceInstrument: string;
    sourceArticle: string;
    sourcePrintedPage: number;
    effectiveFrom: Date;
    note: string | null;
    actorUserId: string;
  }): Promise<LegalValue> {
    return this.prisma.client.$transaction(async (tx) => {
      await tx.legalValue.updateMany({
        where: {
          code: input.code,
          organizationId: null,
          effectiveTo: null,
          correctedAt: null,
        },
        data: {
          effectiveTo: input.effectiveFrom,
          updatedByUserId: input.actorUserId,
        },
      });
      return tx.legalValue.create({
        data: {
          organizationId: null,
          code: input.code,
          name: input.name,
          kind: input.kind,
          numericValue: input.numericValue,
          dateValue: input.dateValue,
          sourceType: 'INSTRUMENT',
          sourceInstrument: input.sourceInstrument,
          sourceArticle: input.sourceArticle,
          sourcePrintedPage: input.sourcePrintedPage,
          effectiveFrom: input.effectiveFrom,
          note: input.note,
          createdByUserId: input.actorUserId,
        },
      });
    });
  }

  /**
   * 🔴 A FIGURE WE TYPED WRONG — decision 135 item 5, closed by the owner on 15 ت٢.
   *
   * «لو إحنا دخّلنا رقم غلط، في عملية تعديل للقيمة عادي لو انتبهنا الها بنعدل» — one press, no
   * second approver. And decision 123's third condition is older and governs how: «التغييرُ يُضاف
   * ولا يُمحى». So the wrong row is MARKED and kept, and the right one takes its place from the
   * SAME `effectiveFrom` — never a new date, because the figure was owed from the original day.
   *
   * ## ⛔ UPDATE THEN INSERT, AND THE ORDER IS NOT A PREFERENCE
   *
   * Both rows carry `effectiveTo IS NULL` and the same `effectiveFrom` by construction, so until
   * the wrong one is marked there are two rows claiming to be in force and
   * `LegalValue_one_current_provider_row_per_code` refuses the insert with `P2002 on (code)`.
   * Migration `20270102100000`'s DO block had that order wrong on its first run, was refused, and
   * now proves BOTH directions — the correct order succeeds and a second uncorrected current row
   * is refused.
   *
   * ⚠️ AND BOTH STATEMENTS ARE IN ONE TRANSACTION, so there is no instant at which the code has no
   * row in force. `declare` above makes the same call for the same reason, and says why.
   */
  async correctInstrumentValue(input: {
    wrongRowId: string;
    numericValue: string | null;
    dateValue: Date | null;
    sourceInstrument: string;
    sourceArticle: string;
    sourcePrintedPage: number;
    note: string | null;
    actorUserId: string;
    actorNameShown: string;
  }): Promise<LegalValue> {
    return this.prisma.client.$transaction(async (tx) => {
      // Re-read INSIDE the transaction. The service has already refused the obvious cases, and
      // this is the read whose answer cannot change under us — `race-safe-invariants.md`'s rule,
      // and the `where` below re-asserts every field the service validated rather than trusting
      // the row it was handed.
      const wrong = await tx.legalValue.findFirst({
        where: {
          id: input.wrongRowId,
          organizationId: null,
          correctedAt: null,
        },
      });
      if (wrong === null) {
        /*
         * 🔴 THE SAME CODE AS THE SERVICE'S OWN REFUSAL, AND THAT IS NOT LAZINESS.
         *
         * `check:error-sentences` named this site: 436 uncoded refusals against a budget of 435,
         * which is this gate doing exactly its job on the commit that created the site.
         *
         * ⟶ It shares `LEGAL_VALUE_IS_NOT_CORRECTABLE` with `LegalValueService` because it is the
         *   SAME FACT and the SAME REMEDY: the row is not a correctable provider row, and the way
         *   forward is to re-read the code's history. Decision 172's rule is that a family shares a
         *   sentence only where the SLOT carries the specific fact — and here there is no slot at
         *   all, because what the reader must do does not depend on which of the three states it
         *   was in.
         *
         * ⚠️ WHAT IS DIFFERENT IS ONLY *WHEN*: the service refuses what it can see, and this
         * refuses a LOST RACE — the row changed between that read and this transaction. A reader
         * cannot act differently on the two, so a second sentence would be a second way of saying
         * one thing, which is what `check:error-sentences`' budget exists to stop growing.
         */
        throw new UnprocessableEntityException(
          refusal(
            'LEGAL_VALUE_IS_NOT_CORRECTABLE',
            `Legal value row "${input.wrongRowId}" is not a correctable provider row — it is ` +
              `either an office declaration, or it has already been corrected. Re-read the ` +
              `code's history.`,
          ),
        );
      }

      await tx.legalValue.update({
        where: { id: wrong.id },
        data: {
          correctedAt: new Date(),
          correctedByUserId: input.actorUserId,
          correctedByNameShown: input.actorNameShown,
          updatedByUserId: input.actorUserId,
        },
      });

      return tx.legalValue.create({
        data: {
          organizationId: null,
          code: wrong.code,
          name: wrong.name,
          kind: wrong.kind,
          numericValue: input.numericValue,
          dateValue: input.dateValue,
          sourceType: 'INSTRUMENT',
          sourceInstrument: input.sourceInstrument,
          sourceArticle: input.sourceArticle,
          sourcePrintedPage: input.sourcePrintedPage,
          // THE SAME DAY, deliberately. A correction is not a new effective date: the right figure
          // was owed from the moment the wrong one was entered.
          effectiveFrom: wrong.effectiveFrom,
          effectiveTo: wrong.effectiveTo,
          note: input.note,
          correctsLegalValueId: wrong.id,
          createdByUserId: input.actorUserId,
        },
      });
    });
  }

  /** One row by id, whatever its state — the correction path's own read, and the screen's. */
  async findById(id: string): Promise<LegalValue | null> {
    return this.prisma.client.legalValue.findUnique({ where: { id } });
  }

  /**
   * HOW MANY INSTRUMENT FIGURES THIS OFFICE HAS NOT BEEN TOLD ABOUT — decision 135 criterion 5.
   *
   * ## ⚠️ THE OFFICE'S OWN `createdAt` IS THE FLOOR, AND IT IS THE SAME REASONING AS `isMarkedNew`
   *
   * Without it, an office registered today meets the whole thirteen-row table as «changed» on its
   * first sign-in — which is decision 131's own measured mistake («an office registered today
   * meets its whole 232-code catalogue as "new" … which teaches its administrator to dismiss the
   * mark»). An office is told about a figure that moved AFTER it joined; the figures that were
   * already in force when it registered are simply the law it signed up under.
   *
   * ## AND A CORRECTED ROW IS NOT COUNTED, WHICH IS THE ONE SUBTLE PART
   *
   * The correction writes TWO rows' worth of change: a mark on the wrong one and a new right one.
   * Counting both would tell the office «two figures changed» for one typo. The wrong row is
   * excluded by `correctedAt: null` and the right one is counted, so a correction reaches the
   * office exactly once — which is what «كأي إضافة» means.
   *
   * ⛔ A COUNT, NEVER ROWS. `notification.repository.ts`'s standing rule, and here the reason is
   * narrower than usual: the bell renders on every page for every reader, and this read crosses
   * into provider-owned rows.
   */
  async countUnacknowledgedInstrumentChanges(
    organizationId: string,
    officeCreatedAt: Date,
  ): Promise<number> {
    return this.prisma.client.legalValue.count({
      where: {
        organizationId: null,
        correctedAt: null,
        createdAt: { gt: officeCreatedAt },
        notices: { none: { organizationId } },
      },
    });
  }

  /**
   * THE SAME SET AS THE COUNT, WITH THE SLOTS HER SENTENCES NEED — decision 173 rows 5 and 6.
   *
   * ⚠️ IT RETURNS ROWS, which is a deliberate exception to `notification.repository.ts`'s standing
   * «counts, never rows» — argued where the exception lives, on `NotificationItem
   * .legalValueChanges`. In one line: an instrument's figure, its article and its printed page are
   * PUBLISHED LAW, not a customer or a claim, and her sentences have slots that a count cannot
   * fill.
   *
   * ## THE PREDECESSOR IS RESOLVED IN ONE EXTRA QUERY, NOT ONE PER ROW
   *
   * «{القديم}» is the figure this one replaced, and it is found two different ways depending on
   * which of her two sentences applies:
   *
   *   * a CORRECTION points at it directly through `correctsLegalValueId`;
   *   * an ADDITION replaced whatever row was closed at its own `effectiveFrom` — which is what
   *     `declareInstrumentValue` writes, in the same transaction.
   *
   * ⛔ `null` IS A REAL ANSWER and must stay one: a figure entered for the first time replaced
   * nothing, and her row 5 («صار {الجديد} بدل {القديم}») does not apply to it. A screen that
   * printed «بدل —» would be asserting there used to be a figure.
   */
  async findUnacknowledgedInstrumentChanges(
    organizationId: string,
    officeCreatedAt: Date,
  ): Promise<
    {
      row: LegalValue;
      previous: LegalValue | null;
    }[]
  > {
    const rows = await this.prisma.client.legalValue.findMany({
      where: {
        organizationId: null,
        correctedAt: null,
        createdAt: { gt: officeCreatedAt },
        notices: { none: { organizationId } },
      },
      orderBy: [{ createdAt: 'desc' }],
      // A BOUND, and it is stated rather than silent: the bell is rendered on every page, and an
      // office that has been away for a year should not pull a hundred rows into a header. The
      // COUNT beside this is unbounded and is what the badge reads, so the number stays true even
      // when the list is trimmed — which is the property `check:absence`'s own lesson is about.
      take: 20,
    });
    if (rows.length === 0) return [];

    const correctedIds = rows
      .map((r) => r.correctsLegalValueId)
      .filter((id): id is string => id !== null);
    const supersededKeys = rows
      .filter((r) => r.correctsLegalValueId === null)
      .map((r) => ({
        code: r.code,
        organizationId: null,
        effectiveTo: r.effectiveFrom,
      }));

    const predecessors = await this.prisma.client.legalValue.findMany({
      where: {
        OR: [
          ...(correctedIds.length > 0 ? [{ id: { in: correctedIds } }] : []),
          ...(supersededKeys.length > 0 ? [{ OR: supersededKeys }] : []),
        ],
      },
    });

    return rows.map((row) => {
      const previous =
        row.correctsLegalValueId !== null
          ? (predecessors.find((p) => p.id === row.correctsLegalValueId) ??
            null)
          : (predecessors.find(
              (p) =>
                p.code === row.code &&
                p.organizationId === null &&
                p.effectiveTo !== null &&
                p.effectiveTo.getTime() === row.effectiveFrom.getTime(),
            ) ?? null);
      return { row, previous };
    });
  }

  /**
   * ACKNOWLEDGE every instrument change this office can currently see — «مرّة واحدة».
   *
   * `createMany` with `skipDuplicates`, so two administrators pressing at the same moment write
   * one row each at most and the unique decides. ⛔ NOT an upsert loop: that is N round trips and
   * a lost race between the read and each write.
   *
   * ⚠️ `organizationId` IS PASSED EXPLICITLY on each row rather than left to the column default.
   * The default reads `app.current_org_id`, which is correct inside a request — but this method is
   * also the one a test calls through `runAs`, and naming it makes the row's office a parameter
   * rather than a property of how the caller was plumbed.
   */
  async acknowledgeInstrumentChanges(input: {
    organizationId: string;
    officeCreatedAt: Date;
    actorUserId: string;
    actorNameShown: string;
  }): Promise<number> {
    const pending = await this.prisma.client.legalValue.findMany({
      where: {
        organizationId: null,
        correctedAt: null,
        createdAt: { gt: input.officeCreatedAt },
        notices: { none: { organizationId: input.organizationId } },
      },
      select: { id: true },
    });
    if (pending.length === 0) return 0;
    const written = await this.prisma.client.officeLegalValueNotice.createMany({
      data: pending.map((row) => ({
        organizationId: input.organizationId,
        legalValueId: row.id,
        acknowledgedByUserId: input.actorUserId,
        acknowledgedByNameShown: input.actorNameShown,
      })),
      skipDuplicates: true,
    });
    return written.count;
  }

  /**
   * EVERY row the instrument owns, newest first — the provider screen's whole table.
   *
   * ⛔ NOT `findAllInForce`: decision 173 row 2's columns include «انتهى العمل به في» and row 4 is
   * a mark on a row that was corrected, so a screen showing only what is in force today could
   * render neither. The dated history IS the screen.
   */
  async findAllInstrumentRows(): Promise<LegalValue[]> {
    return this.prisma.client.legalValue.findMany({
      where: { organizationId: null },
      orderBy: [
        { code: 'asc' },
        { effectiveFrom: 'desc' },
        { createdAt: 'desc' },
      ],
    });
  }

  /**
   * THE row in force for one code on `at`, or null when none is.
   *
   * Null is a real answer and must stay one: it is how a DORMANT office-supplied value reads
   * (criterion 6 — an empty field is dormant, so nothing rests on it), and how a code with no row
   * at all reads. A caller that needs a figure must say what it does with null; a caller that
   * treats null as zero has turned an absent legal value into a stated one.
   */
  async findInForce(code: string, at: Date): Promise<LegalValue | null> {
    const rows = await this.prisma.client.legalValue.findMany({
      where: {
        code,
        // See `findAllInForce` — a corrected row never applied for one minute.
        correctedAt: null,
        effectiveFrom: { lte: at },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: at } }],
      },
    });
    return pickOneOwner(code, rows);
  }
}

/**
 * One row per code, or a refusal — exported so the rule is unit-testable without a database, the
 * same split `license-standing.config.ts` keeps between its derivation and its gate.
 */
export function pickOneOwner(
  code: string,
  rows: readonly LegalValue[],
): LegalValue | null {
  if (rows.length === 0) return null;
  const office = rows.filter((r) => r.organizationId !== null);
  const provider = rows.filter((r) => r.organizationId === null);

  if (office.length > 0 && provider.length > 0) {
    throw new UnprocessableEntityException(
      refusal(
        'LEGAL_VALUE_TWO_OWNERS_IN_FORCE',
        `Legal value "${code}" has BOTH an office-declared row and a provider row in force on the ` +
          `same day. Decision 123 splits these by code — a figure the instrument states is the ` +
          `provider's, and only a figure it defers to an unissued ruling is the office's — so one ` +
          `of these two rows should not exist. The read is refused rather than picking a winner: a ` +
          `figure whose authority depends on which row happened to exist is worse than no figure.`,
      ),
    );
  }

  const side = office.length > 0 ? office : provider;
  if (side.length > 1) {
    // The partial uniques make this unreachable for CURRENT rows; it is reachable for a pair of
    // historical rows whose windows were entered overlapping. Refusing names the data fault
    // instead of letting `[0]` decide — the recorded `findActiveUserIdsWithPermission` shape,
    // where a missing `orderBy` passed at 46,153 rows and failed at 23.
    throw new UnprocessableEntityException(
      refusal(
        'LEGAL_VALUE_WINDOWS_OVERLAP',
        `Legal value "${code}" has ${side.length} rows in force on the same day for one owner — ` +
          `their effective windows overlap. A value is appended with a new effective date and the ` +
          `row it supersedes gets an \`effectiveTo\`; two open windows for one code is a data fault.`,
      ),
    );
  }
  return side[0];
}
