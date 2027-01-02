import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  CLAIM_COMPANY_DECISION_KINDS,
  CLAIM_NOTICE_CHANNELS,
} from '../claim-follow.config';
import { CLAIM_LINE_FAMILIES } from '../claim-follow.config';

/*
 * MODULE 10 — the bodies of the routes that FOLLOW a claim.
 *
 * ⚠️ Lengths and «is it there at all» are checked by the SERVICE, not here: an empty box is
 * refused with a named code the screen words under that box, and a `class-validator` 400 has no
 * name. What is here is shape: a date is a date, a choice is one of its choices.
 *
 * An id is matched by the shape the DATABASE accepts, never `@IsUUID()` — a fixed seed id has no
 * version digit (module 19).
 */
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const trimmed = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export class SendClaimToCompanyDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DAY)
  sentOn?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(100)
  insurerClaimReference?: string;

  /** MODULE 4 — why the work goes on without a valid mandate. Recorded, never required here. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  mandateReason?: string;
}

export class ClaimCompanyPackageDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  paperIds!: string[];
}

export class ClaimPapersAskedDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DAY)
  askedOn?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class ClaimPapersCompleteDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DAY)
  completeOn?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(2000)
  note?: string;
}

/** Multipart: every field arrives as a string. */
export class RecordCompanyDecisionDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(CLAIM_COMPANY_DECISION_KINDS)
  decision?: (typeof CLAIM_COMPANY_DECISION_KINDS)[number];

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DAY)
  decidedOn?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(/^\d{1,15}(\.\d{1,3})?$/)
  approvedAmount?: string;

  /** Decision 225/3 — the approved money passes through the office, or goes to the customer. */
  @IsOptional()
  @Transform(({ value }) =>
    value === 'true' ? true : value === 'false' ? false : (value as unknown),
  )
  @IsBoolean()
  moneyThroughOffice?: boolean;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(4000)
  companyReason?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(ID)
  correctsDecisionId?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(2000)
  correctionReason?: string;

  /** The company's paper carries medical detail: opened only with the medical code. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  paperIsMedical?: boolean;

  /** MODULE 4 — why the work goes on without a valid mandate. Recorded, never required here. */
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  mandateReason?: string;
}

export class TellClaimCustomerDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsISO8601()
  toldAt?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(CLAIM_NOTICE_CHANNELS)
  channel?: (typeof CLAIM_NOTICE_CHANNELS)[number];

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(4000)
  whatWasTold?: string;

  /** Who told him, when it was not the person recording it. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(ID)
  toldByUserId?: string;
}

export class ReassignClaimDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(ID)
  toUserId?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

export class HandOverClaimsDto extends ReassignClaimDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(ID)
  fromUserId?: string;
}

export class RecordClaimAdjusterDto {
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(200)
  firm?: string;

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(100)
  licenceNumber?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DAY)
  licenceExpiresOn?: string;
}

/** Multipart. */
export class UploadClaimPaperDto {
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(ID)
  requiredPaperId?: string;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  isMedical?: boolean;
}

/** Decision 231 — the written reason a closed claim is opened again. */
export class ReopenClaimDto {
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

export class CreateClaimRequiredPaperDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(CLAIM_LINE_FAMILIES)
  lineFamily?: (typeof CLAIM_LINE_FAMILIES)[number];

  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsBoolean()
  isMedical?: boolean;
}

export class SetClaimStaleLimitDto {
  /** Null clears it: an office with no limit marks no claim «راكد». */
  @ValidateIf((o: SetClaimStaleLimitDto) => o.days !== null)
  @IsInt()
  @Min(1)
  @Max(3650)
  days!: number | null;
}
