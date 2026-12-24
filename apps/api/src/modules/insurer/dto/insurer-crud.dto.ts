import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { emptyStringToUndefined, queryBoolean } from '../../../common/dto.util';
import { IsCalendarDate } from '../../../common/is-calendar-date.validator';

/**
 * Insurer management — the DTOs for an office's own insurer records.
 *
 * ## One body, two registration paths
 *
 * `insurerMasterId` links to a company already in the shared catalogue;
 * `legalName` + `legalNameAr` register one that is in no catalogue. Exactly one of
 * those is expected, and the XOR is NOT expressed with `@ValidateIf` — it lives in
 * `resolveIdentityPath()` as a pure function, because the three ways a body can be
 * wrong each need their own sentence and a decorator can only say "invalid".
 *
 * ## What is deliberately absent
 *
 * `organizationId` — the tenant boundary; supplied by `tenantScopeExtension` and
 * never by a caller. `isActive` — deactivation is its own act with its own impact
 * summary, not a field you can flip in passing while editing a phone number.
 * `linesOffered` — what the company offers is the next commit, which is waiting on
 * the insurance-line vocabulary question.
 */
const NO_CONTROL_CHARACTERS = /^[^\p{C}]+$/u;

/** Applied to every free-text field: the shape check the Role DTOs established.
 *  These values reach audit rows, log lines and both languages of the UI. */
function printable(field: string) {
  return { message: `${field} must not contain control characters` };
}

/** Conventional, takaful, or a takaful window inside a conventional company. Three
 *  values and not a boolean: the Jordanian market has windows, which is neither. */
const STRUCTURES = ['CONVENTIONAL', 'TAKAFUL', 'TAKAFUL_WINDOW'] as const;

export class RegisterInsurerDto {
  /** The company's row in the shared catalogue. Mutually exclusive with the two
   *  local name fields below. */
  @IsOptional()
  @IsUUID()
  insurerMasterId?: string;

  /** The company's legal name, when this office is registering one the catalogue
   *  does not have. Unique within the office, case-insensitively — see
   *  `Insurer_one_local_name_per_org`. */
  @IsOptional()
  @IsString()
  @Length(2, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('legalName'))
  legalName?: string;

  /** Required alongside `legalName`, never on its own. Arabic is this system's
   *  primary language and an insurer's name appears on documents a client reads. */
  @IsOptional()
  @IsString()
  @Length(2, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('legalNameAr'))
  legalNameAr?: string;

  /**
   * REQUIRED. Whether a company writes conventional or takaful business decides
   * whether a client who needs Sharia-compliant cover can be placed there at all, so
   * "we did not ask" is not a useful state for a record whose purpose is to be
   * searched. It is a three-option choice, which is no friction.
   *
   * Nullable in the column, because every insurer registered before the column
   * existed has no answer and a DEFAULT would state a fact nobody checked.
   */
  @IsEnum(STRUCTURES)
  structure!: 'CONVENTIONAL' | 'TAKAFUL' | 'TAKAFUL_WINDOW';

  /**
   * What the company offers, as ids from `GET /insurance-lines` — standard lines and
   * this office's own additions in one array, because a person picking a line should
   * not have to know which half of the vocabulary it came from.
   *
   * OPTIONAL, and an empty set is legitimate: an office often registers a company
   * before it knows the full product list, and forcing a pick would produce a chosen-
   * to-get-past-the-form value that is worse than an absent one. On `PATCH` the array
   * REPLACES the set — an explicit `[]` clears it, an absent key leaves it alone.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  lineIds?: string[];

  /**
   * COMPANY-level contact details — the four the directory shows, kept apart from
   * the relationship contacts below because that separation IS the boundary.
   *
   * Phone and email are REQUIRED on both registration paths. They are what make a
   * company findable by anyone who has not dealt with it: a brokerage agreement has
   * to be sent somewhere, and a search result nobody can act on is not a lead. The
   * columns are nullable because insurers registered before this existed have
   * neither and there is nothing honest to backfill — so the requirement lives here,
   * where it applies to new registrations only.
   */
  @IsString()
  @Length(3, 40)
  @Matches(NO_CONTROL_CHARACTERS, printable('companyPhone'))
  companyPhone!: string;

  @IsEmail()
  @Length(3, 320)
  companyEmail!: string;

  /** Optional: it lets somebody check what a company offers before making the call,
   *  and demanding it would add friction for no gain. `require_protocol: false`
   *  because "petra.jo" is what a person types — a renderer has to prepend a scheme
   *  rather than emit that as a relative href. */
  @IsOptional()
  @IsUrl({ require_protocol: false })
  @Length(4, 300)
  companyWebsite?: string;

  /** Optional, and specifically where FORMAL PAPERWORK goes. No control-character
   *  guard, unlike every other free-text field here: a postal address is genuinely
   *  multi-line, and `Customer.registeredAddress` sets that precedent. */
  @IsOptional()
  @IsString()
  @Length(2, 300)
  companyCorrespondenceAddress?: string;

  /**
   * 🔴 THE DAYS THIS COMPANY IS CLOSED — owner decision 200 ruling 2.
   *
   * *«ولكلِّ شركةِ تأمينٍ أيامُها، ومهلةُ ردِّها تُعَدُّ على أيامِها هي لا أيامِ المكتب.»*
   *
   * ⚠️ AN EMPTY ARRAY IS MEANINGFUL AND IS NOT «unknown»: it says the company works every day.
   * ⛔ There is therefore no way back to «nobody has asked them», which is deliberate — a third
   * state would have to be rendered differently everywhere a deadline is explained, and «unknown»
   * and «open every day» produce the same date.
   *
   * ⚠️ AND SEVEN IS REFUSED BY THE DATABASE rather than here, because the rule is about the
   * company rather than about this request: an insurer that never works could never answer an
   * RFQ, and a follow-up sweep counting on that week would never fire.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  restDays?: number[];

  @IsOptional()
  @IsString()
  @Length(1, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('rfqContactName'))
  rfqContactName?: string;

  @IsOptional()
  @IsEmail()
  @Length(3, 320)
  rfqContactEmail?: string;

  @IsOptional()
  @IsString()
  @Length(3, 40)
  @Matches(NO_CONTROL_CHARACTERS, printable('rfqContactPhone'))
  rfqContactPhone?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('claimsContactName'))
  claimsContactName?: string;

  @IsOptional()
  @IsEmail()
  @Length(3, 320)
  claimsContactEmail?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('underwriterContact'))
  underwriterContact?: string;

  /*
   * MODULE 5 PART 1 — the office's named contact in the company's BROKER RELATIONS department.
   * The three columns have been in the schema since module 0-ب item (e) and were on no DTO and
   * no screen (measured 2026-12-23). Relationship-level, like the contacts above: each office
   * deals with its own named person, so these never leave the office.
   */
  @IsOptional()
  @IsString()
  @Length(1, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('brokerRelationsName'))
  brokerRelationsName?: string;

  @IsOptional()
  @IsEmail()
  @Length(3, 320)
  brokerRelationsEmail?: string;

  @IsOptional()
  @IsString()
  @Length(3, 40)
  @Matches(NO_CONTROL_CHARACTERS, printable('brokerRelationsPhone'))
  brokerRelationsPhone?: string;

  /**
   * Days of credit the insurer extends this office. Bounded at two years: the
   * column is a plain Int, and a typo'd 3650 is a commercial term nobody would
   * notice until a reconciliation used it.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(730)
  creditTermsDays?: number;

  /** Free text, not an enum: agencies disagree (A-, A3, BBB+) and this office
   *  records whichever rating it was given. */
  @IsOptional()
  @IsString()
  @Length(1, 20)
  @Matches(NO_CONTROL_CHARACTERS, printable('financialStrengthRating'))
  financialStrengthRating?: string;

  /**
   * MODULE 0-ب ITEM (e) — THE DATE THE RATING WAS AS AT, and the agency that published it.
   *
   * `Insurer_rating_carries_its_date` refuses either half alone from `20261125110000` onward, so a
   * rating submitted without a date is a CONSTRAINT VIOLATION — which decision 90 forbids a user from
   * ever meeting. `InsurerService.assertRatingCarriesItsDate` is the form-level equivalent and
   * produces a sentence naming both fields; the CHECK stays as the backstop for every other writer.
   *
   * The rule is NOT a decorator here, and that is item (e)'s own lesson repeated: it is about the
   * MERGED state of the row after a PATCH, not about this body. A PATCH carrying only the rating is
   * fine on a record that already has a date and wrong on one that does not, and a DTO cannot see the
   * row.
   */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsCalendarDate()
  financialStrengthRatingAsOf?: string;

  @IsOptional()
  @IsUUID()
  ratingAgencyId?: string;
}

/**
 * Correcting an existing record.
 *
 * Every field is optional and an empty body is accepted as a no-op rather than a
 * 400 — the alternative is a client that has to diff before it can save.
 *
 * `legalName`/`legalNameAr` are accepted here, unlike `insurerMasterId`, and that
 * asymmetry is the point: a company this office registered itself is the office's
 * own record to correct, and without this a typo in an insurer's name would be
 * permanent — there is no delete, and deactivation is not a fix for a typo. The
 * service refuses both fields for a catalogue-linked row, where the name is not
 * ours.
 */
export class UpdateInsurerDto {
  @IsOptional()
  @IsString()
  @Length(2, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('legalName'))
  legalName?: string;

  @IsOptional()
  @IsString()
  @Length(2, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('legalNameAr'))
  legalNameAr?: string;

  @IsOptional()
  @IsEnum(STRUCTURES)
  structure?: 'CONVENTIONAL' | 'TAKAFUL' | 'TAKAFUL_WINDOW';

  /** Replaces the whole set. `[]` clears it; an absent key leaves it alone. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  lineIds?: string[];

  /** The four COMPANY-level fields, all optional here. Correcting a switchboard
   *  number is exactly what a PATCH is for, and these belong to the office's own row
   *  even when the NAME comes from the shared catalogue — so unlike `legalName`,
   *  they are editable on a catalogue-linked insurer too. */
  @IsOptional()
  @IsString()
  @Length(3, 40)
  @Matches(NO_CONTROL_CHARACTERS, printable('companyPhone'))
  companyPhone?: string;

  @IsOptional()
  @IsEmail()
  @Length(3, 320)
  companyEmail?: string;

  @IsOptional()
  @IsUrl({ require_protocol: false })
  @Length(4, 300)
  companyWebsite?: string;

  @IsOptional()
  @IsString()
  @Length(2, 300)
  companyCorrespondenceAddress?: string;

  /**
   * 🔴 THE DAYS THIS COMPANY IS CLOSED — owner decision 200 ruling 2.
   *
   * *«ولكلِّ شركةِ تأمينٍ أيامُها، ومهلةُ ردِّها تُعَدُّ على أيامِها هي لا أيامِ المكتب.»*
   *
   * ⚠️ AN EMPTY ARRAY IS MEANINGFUL AND IS NOT «unknown»: it says the company works every day.
   * ⛔ There is therefore no way back to «nobody has asked them», which is deliberate — a third
   * state would have to be rendered differently everywhere a deadline is explained, and «unknown»
   * and «open every day» produce the same date.
   *
   * ⚠️ AND SEVEN IS REFUSED BY THE DATABASE rather than here, because the rule is about the
   * company rather than about this request: an insurer that never works could never answer an
   * RFQ, and a follow-up sweep counting on that week would never fire.
   */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  restDays?: number[];

  @IsOptional()
  @IsString()
  @Length(1, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('rfqContactName'))
  rfqContactName?: string;

  @IsOptional()
  @IsEmail()
  @Length(3, 320)
  rfqContactEmail?: string;

  @IsOptional()
  @IsString()
  @Length(3, 40)
  @Matches(NO_CONTROL_CHARACTERS, printable('rfqContactPhone'))
  rfqContactPhone?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('claimsContactName'))
  claimsContactName?: string;

  @IsOptional()
  @IsEmail()
  @Length(3, 320)
  claimsContactEmail?: string;

  @IsOptional()
  @IsString()
  @Length(1, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('underwriterContact'))
  underwriterContact?: string;

  /*
   * MODULE 5 PART 1 — the office's named contact in the company's BROKER RELATIONS department.
   * The three columns have been in the schema since module 0-ب item (e) and were on no DTO and
   * no screen (measured 2026-12-23). Relationship-level, like the contacts above: each office
   * deals with its own named person, so these never leave the office.
   */
  @IsOptional()
  @IsString()
  @Length(1, 200)
  @Matches(NO_CONTROL_CHARACTERS, printable('brokerRelationsName'))
  brokerRelationsName?: string;

  @IsOptional()
  @IsEmail()
  @Length(3, 320)
  brokerRelationsEmail?: string;

  @IsOptional()
  @IsString()
  @Length(3, 40)
  @Matches(NO_CONTROL_CHARACTERS, printable('brokerRelationsPhone'))
  brokerRelationsPhone?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(730)
  creditTermsDays?: number;

  @IsOptional()
  @IsString()
  @Length(1, 20)
  @Matches(NO_CONTROL_CHARACTERS, printable('financialStrengthRating'))
  financialStrengthRating?: string;

  /**
   * MODULE 0-ب ITEM (e) — THE DATE THE RATING WAS AS AT, and the agency that published it.
   *
   * `Insurer_rating_carries_its_date` refuses either half alone from `20261125110000` onward, so a
   * rating submitted without a date is a CONSTRAINT VIOLATION — which decision 90 forbids a user from
   * ever meeting. `InsurerService.assertRatingCarriesItsDate` is the form-level equivalent and
   * produces a sentence naming both fields; the CHECK stays as the backstop for every other writer.
   *
   * The rule is NOT a decorator here, and that is item (e)'s own lesson repeated: it is about the
   * MERGED state of the row after a PATCH, not about this body. A PATCH carrying only the rating is
   * fine on a record that already has a date and wrong on one that does not, and a DTO cannot see the
   * row.
   */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsCalendarDate()
  financialStrengthRatingAsOf?: string;

  @IsOptional()
  @IsUUID()
  ratingAgencyId?: string;
}

/**
 * The list query.
 *
 * `isActive` is tri-state on purpose: absent means BOTH, which is the default a
 * management list needs — an office that cannot see what it deactivated cannot
 * offer to reactivate it.
 */
export class ListInsurersQueryDto {
  @IsOptional()
  @Transform(queryBoolean)
  @IsBoolean()
  isActive?: boolean;

  /** Matched against all four name columns — this office's own Latin and Arabic
   *  names and the catalogue's. Plain containment; the fuzzy, transliteration-aware
   *  match belongs with the directory. */
  @IsOptional()
  @IsString()
  @Length(1, 200)
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;
}

/**
 * Deactivating or reactivating an insurer.
 *
 * A REASON is required to deactivate and optional to reactivate, and the asymmetry is
 * the point: deactivation is the consequential direction — it stops the office
 * soliciting anything new from that company — so the record needs a why. Refusing a
 * REACTIVATION for want of a sentence would leave an office unable to undo something it
 * regrets, which is the same reasoning that leaves role reactivation unguarded.
 *
 * Ten characters minimum, matching the justification floor the national-id reveal
 * already uses: long enough that "x" is not a reason, short enough not to be theatre.
 */
export class DeactivateInsurerDto {
  @IsString()
  @Length(10, 500)
  @Matches(NO_CONTROL_CHARACTERS, printable('reason'))
  reason!: string;
}

export class ReactivateInsurerDto {
  @IsOptional()
  @IsString()
  @Length(10, 500)
  @Matches(NO_CONTROL_CHARACTERS, printable('reason'))
  reason?: string;
}
