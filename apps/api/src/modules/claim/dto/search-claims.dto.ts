import { IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { PICKER_MIN_CHARS } from '../../../common/picker-search.config';

/**
 * The search behind `GET /claims/search` — the DISPUTED CLAIM picker on `/complaints`.
 *
 * ## Why this route exists at all
 *
 * The owner's example: «Laila logs a complaint about a delayed claim and must assign it to Samer.» The
 * field that names the delayed claim asked for a uuid, which nobody knows, so the only way to fill it
 * was to open the claims queue and copy one out of an address bar.
 *
 * ## The term is MANDATORY, and it is TRIMMED FIRST
 *
 * The trap is a whitespace-only term: it satisfies a bare `@IsString()` and then reaches the
 * repository as a match-everything pattern, which is the owner's own condition 1 — "an empty search
 * that returns everyone is browsing with extra steps". `@Transform` runs BEFORE validation, so
 * `'   '` becomes `''` and fails the floor with a 400.
 *
 * **THE DECORATOR ORDER IS THE MECHANISM**, and `claim-search-narrowness.inventory.spec.ts` asserts
 * it as source structure rather than only through a request — a test that sends `''` would pass
 * against a reordered DTO.
 *
 * ## And this set is more than a convenience to keep narrow
 *
 * Two of the roles this route admits (COMPLIANCE_OFFICER, FINANCE_COLLECTIONS_OFFICER) reach it on
 * `complaint.log` and hold NO claim read code — decision 170 ruling 1 — so for them this is the only
 * claim-shaped read they have. Membership of the result set is itself a disclosure ("this customer
 * has made a claim"), which is why the floor is three rather than the one a small set would justify.
 *
 * There is deliberately no `page`, no `take` and no "list all" mode: a parameter that can widen the
 * result set is the first step back toward the register this replaces.
 */
export class SearchClaimsDto {
  /**
   * A claim number or a customer name fragment — the two things the picker DISPLAYS, so a match is
   * always for a reason its reader can see.
   *
   * Three characters, taken from `PICKER_MIN_CHARS.claim` rather than written again here: the client
   * reads the same constant through `ENTITY_SOURCES`, and a floor that disagreed between the two
   * would either send a request known to 400 or withhold one the server would have answered.
   */
  @Transform(trimIfString)
  @IsString()
  @MinLength(PICKER_MIN_CHARS.claim, {
    message: `q must be at least ${PICKER_MIN_CHARS.claim} characters — a claim search has no "list everything" mode, by design`,
  })
  @MaxLength(100)
  q!: string;
}
