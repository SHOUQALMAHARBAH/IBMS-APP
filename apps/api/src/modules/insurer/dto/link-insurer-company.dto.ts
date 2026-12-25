import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

/**
 * MODULE 0-ب ITEM (e), DECISION 63 — the body of `POST /insurers/:id/company-link`.
 *
 * ONE FIELD. Everything else about the act is decided by the service: that the target is an
 * `INSURANCE_COMPANY` needs a read of another table, and that this record is not already linked needs
 * a read of this one. Neither is something a DTO can ask.
 *
 * There is deliberately no "force" or "relink" flag. Relinking in one step would change which source
 * answers for an insurer's details with nothing in the audit trail saying what it was linked to
 * before — so the service refuses, and unlinking is its own act with its own permission and its own
 * row recording what it undid.
 */
/**
 * What the database accepts as an organization's id: thirty-two hexadecimal digits in the
 * 8-4-4-4-12 grouping.
 *
 * ⚠️ NOT `@IsUUID()`, MEASURED 2026-12-25. That decorator also checks the VERSION and VARIANT
 * digits, and the demo seed's companies carry fixed ids that have neither — so the office's own
 * link screen was refused with a 400 for a company the picker had just offered it. The check
 * exists so a string that is not an id never reaches the query; the shape is what does that.
 */
const ORGANIZATION_ID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class LinkInsurerCompanyDto {
  @IsString()
  @Matches(ORGANIZATION_ID_SHAPE)
  insuranceCompanyId!: string;
}

/** The fewest characters an unlink reason may hold — the same floor a decline's reason has. */
export const UNLINK_REASON_MIN_LENGTH = 10;

/**
 * MODULE 19 PART 1, ITEM 1 — unlinking states its reason in writing. Unlinking returns the
 * company's details to whatever the office last typed and closes the portal route for every
 * request not yet sent, so the audit row says WHY, in the office's own words.
 */
export class UnlinkInsurerCompanyDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(UNLINK_REASON_MIN_LENGTH)
  @MaxLength(1000)
  reason!: string;
}

/** The picker's query: part of a registered company's name, Arabic or Latin. */
export class SearchRegisteredCompaniesDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(200)
  q?: string;
}
