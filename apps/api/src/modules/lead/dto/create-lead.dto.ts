import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  emptyStringToUndefined,
  LEAD_SOURCES,
  type LeadSource,
} from '../lead.constants';

export class CreateLeadDto {
  @IsString()
  @Length(1, 200)
  fullName!: string;

  @IsIn(LEAD_SOURCES)
  source!: LeadSource;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 40)
  contactPhone?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsEmail()
  contactEmail?: string;

  /** Marketing consent, captured distinctly from KYC consent (Part 6.3) —
   * no default here on purpose: the intake screen must ask, not assume. */
  @IsBoolean()
  marketingConsentGranted!: boolean;

  /**
   * Part D §5.1 (touchpoint #1) — the exact wording version presented at intake
   * (`PRIV-FRM-04/05`'s consent-text versioning). Mandatory for the same reason
   * `marketingConsentGranted` has no default: the intake screen must show a real, identifiable
   * notice, not assume one.
   *
   * 🔴 OWNER DECISION 189 RULING 1 REACHES THIS FIELD AND HAS NOT BEEN APPLIED TO IT —
   * REPORTED, 3 DECEMBER 2026.
   *
   * ⚠️ THE SENTENCE ABOVE USED TO SAY «the same `CreateConsentRecordDto.consentTextVersion`
   * shape», and that is now FALSE: §3 of message 67 removed that field, replacing it with a
   * server-resolved `consentTextVersionId` pointing at the office's own published
   * `ConsentTextVersion`. So this is a SECOND home for the fact her ruling 1 is about — «كل
   * موافقة تشير إلى الإصدار الذي عُرض فعلاً» — and it is still a string a caller types.
   *
   * ⛔ NOT CHANGED IN THAT BUILD, and the reason is a consequence nobody has ruled on: applying
   * the pattern here means `POST /leads` REFUSES while the office has published no consent text,
   * because that is what §3's capture does. That would stop an office creating leads AT ALL until
   * an administrator publishes a first version — and her rows 28 and 29 are about a consent that
   * cannot be RECORDED, not about an office that cannot take a lead. Deciding that an intake is
   * blocked is hers, so the field is reported with its own consequence named rather than migrated
   * on the engineer's reading. ⚠️ `Lead.consentTextVersion` is the column behind it.
   */
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  consentTextVersion!: string;
}
