import {
  ForbiddenException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { LegalValue } from '@ibms/db';
import { parseCalendarDate } from '../../common/calendar-date.util';
import { refusal } from '../../common/domain-refusal-codes';
import { PrismaService } from '../../prisma/prisma.service';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { UserRepository } from '../../repositories/user.repository';
import type { CorrectInstrumentValueDto } from './dto/correct-instrument-value.dto';
import type { DeclareInstrumentValueDto } from './dto/declare-instrument-value.dto';
import type { DeclareLegalValueDto } from './dto/declare-legal-value.dto';
import {
  licenceFiguresFrom,
  type LicenceLegalFigures,
} from './legal-figures.config';
import {
  legalValueNameAr,
  OFFICE_OWNED_LEGAL_VALUE_CODES,
  REFERENCE_ONLY_LEGAL_VALUE_CODES,
} from './legal-value-names.config';

/**
 * THE ONE PLACE A LEGAL FIGURE IS READ — module 1, OWNER DECISION 123.
 *
 * ## WHY IT IS A SERVICE AND NOT A CONSTANT, WHICH IS THE WHOLE OF THE DECISION
 *
 * Before this, art. 4/a's five capital figures, art. 11's 45 days and art. 14/c's two years were
 * `const`s in three source files. A regulation that moved needed a code change, a review, a build
 * and a deploy — and an office could not supply a figure the instrument defers to a ruling the
 * Central Bank has not issued, because there was nowhere to put it. `check:legal-numbers` declared
 * all three with their reasons and its own message said to delete the declaration when the figure
 * moved into the table. This is where they moved to.
 *
 * ## `at` IS REQUIRED EVERYWHERE, AND THAT IS CRITERION 3
 *
 * *Read an old transaction and it computes at the value in force on its own day.* A default of
 * `new Date()` would compile at every call site and silently answer with today's row — which is
 * exactly the defect found in `sla-timer.service.ts` and fixed in this same batch. So every method
 * takes the date, and the repository applies the effective dating so no caller can forget it.
 *
 * ## NO CACHE, DELIBERATELY
 *
 * A cached figure is a second answer, and this is the table whose whole purpose is that there is
 * one. `LicenseGateService`'s own header makes the same call for the same reason — *a cached answer
 * is a fourth answer* — and the cost here is one indexed read per licence question.
 */
@Injectable()
export class LegalValueService {
  constructor(
    private readonly rows: LegalValueRepository,
    private readonly prisma: PrismaService,
    private readonly users: UserRepository,
  ) {}

  /**
   * Every figure the licence rules need, as at `at`.
   *
   * ONE query for all of them rather than one per figure: five round trips for one answer is five
   * chances to straddle midnight and read two different days, and the licence derivation needs
   * art. 4/a's five, art. 11's one and art. 14/c's one together.
   *
   * Refuses, naming the code, when a provider figure is absent — see `licenceFiguresFrom`. A
   * default would make an office's renewal deadline correct by coincidence.
   */
  async licenceFigures(at: Date): Promise<LicenceLegalFigures> {
    return licenceFiguresFrom(await this.rows.findAllInForce(at));
  }

  /**
   * One row, or null.
   *
   * Null is a real answer: a DORMANT office-supplied value (criterion 6 — nothing may rest on it,
   * no exemption, no refusal, no alert) and a code with no row read the same way, and a caller
   * must say what it does with the absence rather than defaulting it to a figure.
   */
  async findInForce(code: string, at: Date): Promise<LegalValue | null> {
    return this.rows.findInForce(code, at);
  }

  /** Every value in force on `at` — the provider's and this office's. */
  async listInForce(at: Date): Promise<LegalValue[]> {
    return this.rows.findAllInForce(at);
  }

  /** One code's whole dated history, newest window first. */
  async history(code: string): Promise<LegalValue[]> {
    return this.rows.findHistory(code);
  }

  /**
   * An office declares a value the instrument defers — decision 123.
   *
   * ## WHAT THIS METHOD DELIBERATELY DOES NOT CHECK
   *
   * That the code is one the instrument DEFERS rather than one it STATES. That is criterion 7, and
   * decision 123 says it is enforced by *a CHECK and an RLS policy, not application logic*:
   *
   *   * the RLS policy refuses this role any write to a provider (NULL-org) row, so an office can
   *     never edit the instrument's own figure;
   *   * the CHECK ties `sourceType` to the ownership, so an office row cannot claim the
   *     instrument's authority even when it names an instrument code.
   *
   * What remains possible is an office declaring a row for a code the instrument states, BESIDE
   * the provider's. The database cannot know which codes those are — the catalogue does, and
   * `packages/db` is unreachable from here — so the read REFUSES when both exist and names the
   * code (`pickOneOwner`). Loud on first use beats a figure whose authority depends on which row
   * happened to exist.
   *
   * ## AND THE DATES ARE PARSED AS CALENDAR DAYS
   *
   * `effectiveFrom` is `@db.Date`. Parsing with the shared helper rather than `new Date(string)`
   * keeps a value entered in Amman from landing on the previous day in UTC, which is the class of
   * error that moves a legal threshold by a day and looks like arithmetic.
   */
  async declare(
    dto: DeclareLegalValueDto,
    actor: { id: string },
  ): Promise<LegalValue> {
    // MODULE 10 item 10 — «shown and not editable». The one check this method makes on the code.
    if (REFERENCE_ONLY_LEGAL_VALUE_CODES.includes(dto.code)) {
      throw new UnprocessableEntityException(
        refusal(
          'LEGAL_VALUE_CODE_IS_REFERENCE_ONLY',
          `Legal value "${dto.code}" is a reference figure the provider writes from its source; an office does not declare it.`,
        ),
      );
    }
    return this.rows.declare({
      code: dto.code,
      name: dto.name,
      kind: dto.kind,
      // The CHECK refuses a figure in the wrong column; this puts it in the right one so the
      // refusal is reserved for a real contradiction rather than a shape mistake.
      numericValue: dto.kind === 'DATE' ? null : (dto.numericValue ?? null),
      dateValue:
        dto.kind === 'DATE' && dto.dateValue
          ? parseCalendarDate(dto.dateValue, 'dateValue')
          : null,
      sourceReference: dto.sourceReference,
      effectiveFrom: parseCalendarDate(dto.effectiveFrom, 'effectiveFrom'),
      note: dto.note ?? null,
      actorUserId: actor.id,
    });
  }

  // ───────────────────────────────────────────────────────────────────────────────────────────
  // OWNER DECISION 135 — THE PROVIDER'S HALF. «ندخل نحن القيمة الجديدة من شاشة عندنا، مرّة
  // واحدة، بمادتها وتاريخ سريانها؛ فتسري على كل المكاتب من ذلك التاريخ … ولا يُلمَس الكود.»
  // ───────────────────────────────────────────────────────────────────────────────────────────

  /** Every instrument row, newest first — the provider screen's whole table, history included. */
  async listInstrumentRows(): Promise<(LegalValue & { nameAr: string })[]> {
    /*
     * 🔴 THE ARABIC NAME TRAVELS WITH THE ROW — walk finding O4, 2026-12-22. The coordinator read
     * «الجدول بلا عمود اسم — «2» · «6» · «12» · «30» بلا ما يقول ما هي»: four bare figures in a
     * column, told apart only by an article reference printed in English.
     *
     * ⛔ RESOLVED HERE AND NOT MIRRORED IN THE WEB. `legalValueNameAr` is the one home for «which
     * name does this code have», and it also carries the ARTICLE FALLBACK for a figure nobody has
     * named — a second copy in the web dictionary would be two answers to that question, and the
     * first reworded one would let the screen and the bell disagree about what a figure is called.
     */
    const rows = await this.rows.findAllInstrumentRows();
    return rows.map((row) => ({
      ...row,
      nameAr: legalValueNameAr(row.code, row.sourceArticle),
    }));
  }

  /**
   * ADD a figure the instrument states — «إضافة لا تعديل».
   *
   * ## THREE LAYERS REFUSE AN OFFICE HERE, AND THIS METHOD IS THE SECOND
   *
   *   1. the route carries `provider.legal-value.declare`, which is PLATFORM-scoped and held by
   *      no office role in any organization;
   *   2. `assertCallerIsTheProvider` below — the caller's own `Organization.type`;
   *   3. `LegalValue_provider_rows_writable_by_the_provider`, which joins `app.current_org_id` to
   *      `Organization.type` in the DATABASE and is proven by attempting the write as `ibms_app`
   *      inside migration `20270102110000`.
   *
   * ⚠️ LAYER 2 IS NOT REDUNDANT WITH LAYER 3, and the difference is what a reader is told. Layer 3
   * answers with a Postgres error, which reaches a screen as «حدث خطأ ما»; layer 2 answers with a
   * coded refusal that names why holding the permission is not enough. The same split
   * `OrganizationStandingService` keeps for the same reason.
   *
   * ## AND THE OTHER DIRECTION IS REFUSED TOO, WHICH NOTHING ELSE CHECKS
   *
   * Criterion 7 is about an office reaching the instrument's figures. The reverse — the platform
   * operator entering a figure the instrument DEFERS, as though it stated it — has no enforcement
   * anywhere, and it is the worse of the two: a provider row for an office-owned code makes
   * `pickOneOwner` REFUSE every read of that code the moment any office declares its own value.
   * See `OFFICE_OWNED_LEGAL_VALUE_CODES`.
   */
  async declareInstrumentValue(
    dto: DeclareInstrumentValueDto,
    actor: { id: string; organizationId: string },
  ): Promise<LegalValue> {
    await this.assertCallerIsTheProvider(actor.organizationId);
    this.assertCodeIsTheInstrumentS(dto.code);
    return this.rows.declareInstrumentValue({
      code: dto.code,
      name: dto.name,
      kind: dto.kind,
      // The CHECK refuses a figure in the wrong column; this puts it in the right one so the
      // refusal is reserved for a real contradiction rather than a shape mistake. The office
      // path's own comment says the same.
      numericValue: dto.kind === 'DATE' ? null : (dto.numericValue ?? null),
      dateValue:
        dto.kind === 'DATE' && dto.dateValue
          ? parseCalendarDate(dto.dateValue, 'dateValue')
          : null,
      sourceInstrument: dto.sourceInstrument,
      sourceArticle: dto.sourceArticle,
      sourcePrintedPage: dto.sourcePrintedPage,
      effectiveFrom: parseCalendarDate(dto.effectiveFrom, 'effectiveFrom'),
      note: dto.note ?? null,
      actorUserId: actor.id,
    });
  }

  /**
   * CORRECT a figure entered in error — decision 135 item 5, «لا شخص ثانٍ يعتمد».
   *
   * ⛔ IT REFUSES A CORRECTION THAT CHANGES NOTHING. Without that, pressing «تصحيح» with the same
   * figure would mark the row corrected, write a second row saying the same thing, and send every
   * office administrator a notification about a change that did not happen — which is
   * `TRANSFER_TARGET_ALREADY_OWNS_IT`'s shape one module over, and the reason that code exists.
   *
   * ⚠️ THE COMPARISON IS ON THE DECIMAL'S STRING FORM, not on a JS number. `Decimal(18,3)` means
   * `2400` and `2400.000` are the same figure and `String()` of a Prisma Decimal normalises to the
   * column's scale, so the two compare equal — which is what we want. A `Number()` comparison
   * would be `money-decimal-jod.md`'s own prohibition, in the one place it would look harmless.
   */
  async correctInstrumentValue(
    rowId: string,
    dto: CorrectInstrumentValueDto,
    actor: { id: string; organizationId: string },
  ): Promise<LegalValue> {
    await this.assertCallerIsTheProvider(actor.organizationId);

    const wrong = await this.rows.findById(rowId);
    if (
      wrong === null ||
      wrong.organizationId !== null ||
      wrong.correctedAt !== null
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'LEGAL_VALUE_IS_NOT_CORRECTABLE',
          `Legal value row "${rowId}" is not a correctable instrument row: it does not exist, it ` +
            `is an office declaration, or it has already been corrected.`,
        ),
      );
    }

    const wasNumeric =
      wrong.numericValue === null ? null : String(wrong.numericValue);
    const wasDate =
      wrong.dateValue === null
        ? null
        : wrong.dateValue.toISOString().slice(0, 10);
    const nowNumeric = dto.numericValue ?? null;
    const nowDate = dto.dateValue ? dto.dateValue.slice(0, 10) : null;
    if (
      wasNumeric === nowNumeric &&
      wasDate === nowDate &&
      wrong.sourceInstrument === dto.sourceInstrument &&
      wrong.sourceArticle === dto.sourceArticle &&
      wrong.sourcePrintedPage === dto.sourcePrintedPage
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'LEGAL_VALUE_CORRECTION_CHANGES_NOTHING',
          'The correction states the same figure and the same citation as the row it corrects, ' +
            'so nothing would change — and it would still mark the row corrected and notify ' +
            'every office administrator.',
        ),
      );
    }

    return this.rows.correctInstrumentValue({
      wrongRowId: wrong.id,
      numericValue: wrong.kind === 'DATE' ? null : nowNumeric,
      dateValue:
        wrong.kind === 'DATE' && dto.dateValue
          ? parseCalendarDate(dto.dateValue, 'dateValue')
          : null,
      sourceInstrument: dto.sourceInstrument,
      sourceArticle: dto.sourceArticle,
      sourcePrintedPage: dto.sourcePrintedPage,
      note: dto.note ?? null,
      actorUserId: actor.id,
      // 🔴 THE ONE PLACE THAT ANSWERS «WHO DID THIS» — decision 48. `display-name.util.ts`'s own
      // rule, applied through the resolver rather than restated: an `Employee` record wins over
      // `User.fullName` wherever one is linked, and MEASURED on dev all 18 linked accounts
      // disagree. Decision 173 row 4 renders this name («صحّحه {الاسم}»), so taking the wrong one
      // would print an English role label where a person's name belongs.
      actorNameShown:
        (await this.users.displayNameForUserId(actor.id)) ?? 'unknown',
    });
  }

  /**
   * Criterion 5's two halves, for the bell: how many changes this office has not been told about,
   * and the write that clears them.
   *
   * ⚠️ The office's own `createdAt` is a PARAMETER of the count rather than read inside it, for
   * the same reason `isMarkedNew` takes it: a rule that reads the clock cannot be asked what an
   * office saw last week.
   */
  async countUnacknowledgedInstrumentChanges(
    organizationId: string,
    officeCreatedAt: Date,
  ): Promise<number> {
    return this.rows.countUnacknowledgedInstrumentChanges(
      organizationId,
      officeCreatedAt,
    );
  }

  async acknowledgeInstrumentChanges(input: {
    organizationId: string;
    officeCreatedAt: Date;
    actorUserId: string;
    actorNameShown: string;
  }): Promise<number> {
    return this.rows.acknowledgeInstrumentChanges(input);
  }

  /**
   * The route's own entry point — resolves the office's floor and the actor's name, then writes.
   *
   * ⚠️ THE OFFICE'S `createdAt` IS READ HERE RATHER THAN TAKEN FROM THE CALLER, because the
   * acknowledgement must cover exactly the set the COUNT covered. If the route accepted a date,
   * or a list of ids, a caller could acknowledge figures it was never shown — and criterion 5's
   * «مرّة واحدة» would become «once, for whichever ones somebody named».
   */
  async acknowledgeForOffice(actor: {
    id: string;
    organizationId: string;
  }): Promise<number> {
    const office = await this.prisma.client.organization.findUnique({
      where: { id: actor.organizationId },
      select: { createdAt: true },
    });
    if (office === null) return 0;
    return this.acknowledgeInstrumentChanges({
      organizationId: actor.organizationId,
      officeCreatedAt: office.createdAt,
      actorUserId: actor.id,
      // Decision 48's one resolver. An `OfficeLegalValueNotice` row says who in the office saw
      // the change, and an English role label where a person's name belongs is the measured
      // disagreement `display-name.util.ts` records for all 18 linked dev accounts.
      actorNameShown:
        (await this.users.displayNameForUserId(actor.id)) ?? 'unknown',
    });
  }

  /**
   * The caller's organization is the PROVIDER — the second of three layers.
   *
   * The refusal NAMES WHY rather than returning a bare 403, which would read as a missing grant
   * and send somebody asking for one that cannot help them. `office-administrator-invitation`'s
   * own `assertCallerIsTheProvider` says the same in the same words, and this is a third instance
   * of that shape rather than a new idea.
   */
  private async assertCallerIsTheProvider(
    organizationId: string,
  ): Promise<void> {
    const caller = await this.prisma.client.organization.findUnique({
      where: { id: organizationId },
      select: { type: true },
    });
    if (caller?.type !== 'PROVIDER') {
      throw new ForbiddenException(
        refusal(
          'PROVIDER_ONLY_ACT',
          'Only the platform provider may enter or correct a figure the Instructions themselves ' +
            'state. This figure applies to every office at once, which is why holding the ' +
            'permission is not enough on its own.',
        ),
      );
    }
  }

  /**
   * The code is one the instrument STATES, not one it defers to the office.
   *
   * ⛔ A plain refusal and not a silent skip: decision 123 splits the table by CODE, and a
   * provider row for an office-owned code is the one state in which `pickOneOwner` refuses every
   * read of that code — so it must be impossible to create rather than tidied up afterwards.
   */
  private assertCodeIsTheInstrumentS(code: string): void {
    if (OFFICE_OWNED_LEGAL_VALUE_CODES.includes(code)) {
      throw new UnprocessableEntityException(
        refusal(
          'LEGAL_VALUE_CODE_IS_NOT_THE_INSTRUMENT_S',
          `"${code}" is a figure the Instructions DEFER to a Central Bank decision that has not ` +
            `been issued, so each office declares it under its own permission. Entering it here ` +
            `would make every read of this code refuse for any office that declared its own.`,
        ),
      );
    }
  }
}
