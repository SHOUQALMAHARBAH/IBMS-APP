/*
 * ⚠️ `IsString`, `MinLength` AND `MaxLength` ARE GONE WITH THE FIELD THEY VALIDATED — owner
 * decision 189 removed `consentTextVersion` from this DTO, and it was the only string here with a
 * length to police. CI step 7 named all three; ⛔ they are removed rather than kept against a
 * future field, because an import list is a claim about what this DTO validates.
 */
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { ConsentChannel, ConsentPurpose } from '@ibms/db';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';

/**
 * M03 — `POST /consent-records` (`consent.manage`). Captures ONE consent
 * decision at a touchpoint — a grant (`granted: true`) or an explicit
 * decline (`granted: false`, still recorded: someone was asked and said no,
 * which the register must show, not silently drop). Pre-ticked boxes are
 * prohibited (`granted` defaults unchecked on the model; this DTO makes it
 * mandatory so a caller can never omit the decision and have it default to
 * "granted").
 *
 * Exactly one of `customerId` / `insuredPersonId` / `leadId` identifies the
 * data subject (validated in the service —
 * `hasExactlyOneConsentOwner`). `leadId` covers the lead-capture touchpoint
 * — the one of the seven named touchpoints that pre-dates a Customer row
 * existing at all. `isMarketing` is NOT accepted here — it is derived from
 * `purpose` (`consent.config.ts`).
 */
export class CreateConsentRecordDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  insuredPersonId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  leadId?: string;

  /**
   * 🔴 OWNER DECISION 218 RULING 2 — THE COMPANY THIS DISCLOSURE CONSENT NAMES.
   * Only with `SHARING_WITH_INSURER` and a customer; the service refuses it anywhere else. A
   * sharing consent captured WITHOUT it is still accepted (the customer file's general card
   * predates this) and opens no company: the send reads this column by id.
   */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  insurerId?: string;

  @IsIn(Object.values(ConsentPurpose))
  purpose!: string;

  @IsBoolean()
  granted!: boolean;

  /**
   * 🔴 OWNER DECISION 189 RULING 2 — HOW THE CONSENT WAS TAKEN.
   *
   * «حضورياً» · «على الهاتف» · «بنموذج موقَّع» — her row 27's three, ratified by decision 154.
   *
   * REQUIRED, because her ruling 1 lists the channel among the five facts every consent records
   * and there is no sensible default: guessing `IN_PERSON` for a telephone sale would put a false
   * statement about how consent was obtained into the one record that exists to prove it.
   *
   * ⛔ AND `PHONE` CARRIES NOTHING ELSE — no recording, no file, no reference. Her ruling 2: «ما
   * النا دخل تسجيل المكالمات عندهم هما ع اجهزتهم نظامنا ما اله دخل بالتسجيل».
   */
  @IsIn(Object.values(ConsentChannel))
  channel!: string;

  /**
   * Module 11 — with `KEEPING_RECORDS_LONGER` only: what the customer agreed his data is kept for,
   * and the last day of it. Both are demanded in the service, by code, because which purpose needs
   * them is a rule about the pair and not about either box.
   */
  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(500)
  statedPurpose?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  validUntil?: string;

  /**
   * OWNER DECISION 242/4 — the signed consent paper, where the office has one. Optional. The
   * answer of `POST /papers`: the paper is uploaded first and named here by its id. ⛔ Not a call
   * recording (decision 189 ruling 2 stands): a PDF or a picture of the paper he signed.
   */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  signedPaperId?: string;
}

/*
 * 🔴 AND `consentTextVersion` IS GONE FROM THIS DTO — OWNER DECISION 189 RULING 1.
 *
 * It was `@IsString() @MinLength(1) @MaxLength(200)` and its own comment described it as «a label
 * identifying which approved text they saw» — which is what it was supposed to be, and in practice
 * it was whatever the caller typed. Its spec fixtures say `consentTextVersion:
 * 'privacy-notice-v1.2'`: a privacy-notice label on a consent record, because no consent text
 * existed to point at.
 *
 * ⟶ Her ruling is «لا كتابة يدوية لرقم الإصدار», so the SERVICE resolves the office's published
 *   version in force and writes both its id and its label. A caller cannot supply, override or
 *   guess it.
 *
 * ⛔ REMOVED RATHER THAN LEFT AND IGNORED. A field a caller still sends and the server silently
 * discards is worse than either: it reads as the thing that decides the version, and the next
 * person to debug «the wrong version was recorded» would look here first and find a value that
 * never mattered.
 */
