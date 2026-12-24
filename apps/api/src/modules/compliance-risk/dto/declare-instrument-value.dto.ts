import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

/**
 * THE PLATFORM OPERATOR ENTERING A FIGURE THE INSTRUMENT STATES — OWNER DECISION 135.
 *
 * ## HOW IT DIFFERS FROM `DeclareLegalValueDto`, WHICH IS THE WHOLE OF DECISION 123's SPLIT
 *
 * That DTO is an OFFICE declaring a figure the instrument DEFERS to a ruling nobody has issued, so
 * it carries `sourceReference` — the office's own authority. This one is the instrument's own
 * figure, so it carries the CITATION TRIPLE instead, and all three parts are mandatory:
 *
 *   * `sourceInstrument` — which instrument.
 *   * `sourceArticle` — which article.
 *   * `sourcePrintedPage` — **and the page is not decoration.** The schema states the reason: our
 *     OCR extraction of this instrument publishes two wrong figures marked «موثوق», so a citation
 *     without a page cannot be checked against the printed document.
 *
 * ⛔ AND `sourceType` IS NOT A FIELD. A provider row is always `INSTRUMENT` and a CHECK ties that
 * to the ownership in both directions, so a field here would be a value the caller could set and
 * the database would then refuse. Same reasoning as the office DTO's own note.
 *
 * ⛔ NEITHER IS `organizationId`. The repository passes `null` explicitly because that NULL is the
 * row's meaning; a field would be a way to name an office, which RLS refuses anyway.
 *
 * ## ⚠️ `name` IS ENGLISH, AND THAT IS A REPORTED EMPTY CELL RATHER THAN A CHOICE
 *
 * Decision 173 answered the SCREEN's words and did not name the thirteen figures. See
 * `legal-value-names.config.ts` for the measurement: five have her Arabic, one of those names
 * covers five codes, and four have none anywhere. The screen identifies a row by its ARTICLE,
 * which is her own framing, and this field keeps the developer-facing English the catalogue
 * already uses.
 */
export class DeclareInstrumentValueDto {
  /**
   * The code this figure is for. Must be one the instrument STATES — the service refuses an
   * office-owned code with `LEGAL_VALUE_CODE_IS_NOT_THE_INSTRUMENT_S` and names the office's own
   * screen, because decision 123 splits the table by code and this is the provider's half.
   */
  @IsString()
  @Length(3, 100)
  @Matches(/^[A-Z][A-Z0-9_]*$/, {
    message:
      'code must be an upper-case identifier, e.g. SINGLE_INSURER_EXEMPTION_PREMIUM_CEILING_JOD — ' +
      'it is quoted in governance documents and must not change when the value does',
  })
  code!: string;

  @IsString()
  @Length(3, 200)
  name!: string;

  @IsIn([
    'MONEY_JOD',
    'COUNT',
    'CALENDAR_DAYS',
    // 🔴 THE UNITS art. 15 USES — walk finding O5. See the enum's own comment in schema.prisma.
    'WORKING_DAYS',
    'MONTHS',
    'HOURS',
    'YEARS',
    'PERCENT',
    'DATE',
    'TEXT_LIST',
  ])
  kind!:
    | 'MONEY_JOD'
    | 'COUNT'
    | 'CALENDAR_DAYS'
    | 'WORKING_DAYS'
    | 'MONTHS'
    | 'HOURS'
    | 'YEARS'
    | 'PERCENT'
    | 'DATE'
    | 'TEXT_LIST';

  /**
   * The figure, as a STRING — `money-decimal-jod.md`, and because one column holds counts and
   * spans too.
   *
   * ⚠️ OPTIONAL HERE AND YET A CHECK REFUSES A PROVIDER ROW WITH NO FIGURE
   * (`LegalValue_provider_row_states_a_figure`). It is optional on the DTO because `kind: 'DATE'`
   * puts its value in `dateValue` instead, and a required field would make the date case
   * unexpressible. The database is what guarantees that one of the two is present — which is the
   * right place for it, since the rule is "a figure in the column matching its kind".
   */
  @IsOptional()
  @IsString()
  @Matches(/^-?\d{1,15}(\.\d{1,3})?$/, {
    message:
      'value must be a plain decimal with at most three places, e.g. "2400" or "2400.500" — the ' +
      'column is Decimal(18,3) and a JOD figure may never be a JS number',
  })
  numericValue?: string;

  /** For `kind: 'DATE'` only — the instrument's commencement is the one such figure today. */
  @IsOptional()
  @IsISO8601()
  dateValue?: string;

  @IsString()
  @Length(3, 300)
  sourceInstrument!: string;

  /** As CITED, e.g. `art. 15/d/4`. Grouping and display both key on this, and it is also the
   *  row's IDENTITY on the screen — see `legal-value-names.config.ts`. */
  @IsString()
  @Length(1, 60)
  sourceArticle!: string;

  /**
   * The PRINTED page the figure was read on.
   *
   * `Min(1)` because page zero is not a page, and `Max(10000)` because an unbounded integer in a
   * citation is a typo nobody catches: the instrument is 30-odd pages and a four-digit page is a
   * mistake, while refusing five digits costs nothing anybody will ever need.
   */
  @IsInt()
  @Min(1)
  @Max(10000)
  sourcePrintedPage!: number;

  /** The day the figure starts applying — decision 135's «من اي تاريخ صار المكتب يمشي عليها». */
  @IsISO8601()
  effectiveFrom!: string;

  @IsOptional()
  @IsString()
  @Length(0, 2000)
  note?: string;
}
