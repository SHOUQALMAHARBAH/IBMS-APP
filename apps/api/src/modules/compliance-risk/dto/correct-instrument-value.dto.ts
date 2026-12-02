import {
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
 * A FIGURE WE TYPED WRONG — OWNER DECISION 135 item 5, closed by the owner on 15 ت٢.
 *
 * «لو إحنا دخّلنا رقم غلط، في عملية تعديل للقيمة عادي لو انتبهنا الها بنعدل» — one press, and ⛔ no
 * second approver. Decision 123's third condition is older and governs HOW: «التغييرُ يُضاف ولا
 * يُمحى», so the wrong row is kept and marked and the right one takes its place **from the same
 * effective date**.
 *
 * ## ⛔ WHAT IS DELIBERATELY NOT ON THIS DTO, AND EACH ABSENCE IS A RULE
 *
 * `code` — the row being corrected already knows its code, and a field would let a correction move
 * a figure from one code to another, which is two acts wearing one.
 *
 * `name` and `kind` — carried over from the wrong row. A correction fixes a FIGURE that was
 * mistyped; changing what the figure IS is a new value with a new effective date, which is the
 * other route.
 *
 * `effectiveFrom` — the right figure was owed from the moment the wrong one was entered, so the
 * correction takes the original day. A field here would let somebody "correct" a figure into a
 * different period, which is exactly the dated history criterion 3 reads an old transaction
 * against.
 *
 * ⚠️ THE CITATION TRIPLE **IS** HERE, because a mistyped figure is very often a misread PAGE —
 * which is the case the schema's own note is about: our OCR publishes two wrong figures marked
 * «موثوق», so "I read the wrong page" is the likeliest reason to be here at all.
 */
export class CorrectInstrumentValueDto {
  /** The figure, as a STRING — the same rule as every other value column in this product. */
  @IsOptional()
  @IsString()
  @Matches(/^-?\d{1,15}(\.\d{1,3})?$/, {
    message:
      'value must be a plain decimal with at most three places, e.g. "2400" or "2400.500" — the ' +
      'column is Decimal(18,3) and a JOD figure may never be a JS number',
  })
  numericValue?: string;

  @IsOptional()
  @IsISO8601()
  dateValue?: string;

  @IsString()
  @Length(3, 300)
  sourceInstrument!: string;

  @IsString()
  @Length(1, 60)
  sourceArticle!: string;

  @IsInt()
  @Min(1)
  @Max(10000)
  sourcePrintedPage!: number;

  @IsOptional()
  @IsString()
  @Length(0, 2000)
  note?: string;
}
