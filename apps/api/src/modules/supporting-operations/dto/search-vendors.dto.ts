import { IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { PICKER_MIN_CHARS } from '../../../common/picker-search.config';

/**
 * The search behind `GET /vendors/search` — the VENDOR picker on `/data-sharing-approvals`.
 *
 * ## Why this route exists at all
 *
 * «معرّف المورّد» was the LAST typed entity identifier left in the product. Message 57 §4 measured
 * the four fields it was asked about and found three already had pickers; this one had no route, no
 * `VENDOR_SEARCH_CODES` and no `vendor` member of `EntityKind` to point at. So the only way to
 * request a data share was to open `/vendors`, open the vendor, and copy a uuid out of an address
 * bar — and four of the five roles that may request one cannot open `/vendors` at all, because they
 * do not hold `vendor.read`.
 *
 * ## The term is MANDATORY, and it is TRIMMED FIRST
 *
 * The trap is a whitespace-only term: it satisfies a bare `@IsString()` and then reaches the
 * repository as a match-everything pattern, which is the owner's own condition 1 — "an empty search
 * that returns everyone is browsing with extra steps". `@Transform` runs BEFORE validation, so
 * `'   '` becomes `''` and fails the floor with a 400.
 *
 * **THE DECORATOR ORDER IS THE MECHANISM**, and `vendor-search-narrowness.inventory.spec.ts` asserts
 * it as source structure rather than only through a request — a test that sends `''` would pass
 * against a reordered DTO.
 *
 * There is deliberately no `page`, no `take` and no "list all" mode: a parameter that can widen the
 * result set is the first step back toward the register this replaces.
 */
export class SearchVendorsDto {
  /**
   * A fragment of the vendor's name — the field the picker DISPLAYS, so a match is always for a
   * reason its reader can see.
   *
   * Two characters, taken from `PICKER_MIN_CHARS.vendor` rather than written again here: the client
   * reads the same constant through `ENTITY_SOURCES`, and a floor that disagreed between the two
   * would either send a request known to 400 or withhold one the server would have answered.
   */
  @Transform(trimIfString)
  @IsString()
  @MinLength(PICKER_MIN_CHARS.vendor, {
    message: `q must be at least ${PICKER_MIN_CHARS.vendor} characters — a vendor search has no "list everything" mode, by design`,
  })
  @MaxLength(100)
  q!: string;
}
