import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  CUSTOMER_ENTITY_KINDS,
  CustomerType,
  DataClassification,
} from '@ibms/db';
import { CUSTOMER_PAPER_KINDS } from '../customer-paper-kind';

/**
 * MESSAGE 74 ROW 1 — one step of the onboarding wizard, saved as she goes.
 *
 * ## 🔴 WHY THIS IS A TYPED SHAPE AND NOT `payload: object`
 *
 * The obvious DTO here is one field taking arbitrary JSON, because the api never looks inside it:
 * `payloadEnc` is AES-256-GCM and only the wizard that wrote it ever reads it back.
 *
 * ⛔ AND THAT IS PRECISELY THE REASON IT IS TYPED. A column nothing downstream can inspect, written
 * by anybody holding `customer.create`, is an unvalidated encrypted blob store — nothing in the
 * product could ever report what is in it, including a DSR answering «what do you hold about me».
 * A draft of a CUSTOMER must be shaped like a customer.
 *
 * ⚠️ EVERY FIELD IS OPTIONAL, WHICH IS THE WHOLE POINT. A draft is a form that is deliberately
 * half-filled; the create route's own DTO is where «required» is decided, and requiring anything
 * here would make «saved as she goes» mean «saved once it is finishable».
 *
 * ⛔ NO `@IsEmail`, NO `@Length(1, …)` FLOORS, AND NO NATIONALITY REGEX. Those are refusals about a
 * CUSTOMER, and `CreateCustomerDto` still applies every one of them at the last button. Applying
 * them to a draft would refuse to save a phone number halfway through being typed, which is the
 * state this table exists to hold. The caps that ARE here are storage bounds, not validations.
 */

const MAX_TEXT = 300;
/** An address or a nature-of-business line is prose; the customer columns are unbounded text. */
const MAX_PROSE = 2000;
/** A draft is one customer. Fifty UBOs or fifty document rows is not onboarding, it is a payload. */
const MAX_ROWS = 50;

class OnboardingDraftUboDto {
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) givenName?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) fatherName?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) grandfatherName?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) familyName?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) nationalId?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) dateOfBirth?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) nationality?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) ownershipPercent?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) passportNumber?: string;
  @IsOptional() @IsString() @MaxLength(MAX_PROSE) address?: string;
  @IsOptional() @IsBoolean() isPep?: boolean;
}

class OnboardingDraftDocumentDto {
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) fileName?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) paperId?: string;
  @IsOptional()
  @IsEnum(DataClassification)
  classification?: DataClassification;
  /** Module 8 (decision 241/6) — which paper of the file it is. A row kept before this has none. */
  @IsOptional() @IsIn(CUSTOMER_PAPER_KINDS) kind?: string;
}

class OnboardingDraftProfileDto {
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) prospectId?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) legalName?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) givenName?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) fatherName?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) grandfatherName?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) familyName?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) nationalId?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) dateOfBirth?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) nationality?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) registrationNumber?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) taxRegistrationNumber?: string;
  @IsOptional() @IsString() @MaxLength(MAX_PROSE) registeredAddress?: string;
  @IsOptional() @IsString() @MaxLength(MAX_PROSE) natureOfBusiness?: string;
  // Request 185 — which kind of entity, and what that kind is asked for.
  @IsOptional() @IsIn(CUSTOMER_ENTITY_KINDS) entityKind?: string;
  @IsOptional() @IsString() @MaxLength(MAX_PROSE) foundingInstrument?: string;
  @IsOptional()
  @IsString()
  @MaxLength(MAX_PROSE)
  registrationAuthority?: string;
  @IsOptional() @IsString() @MaxLength(MAX_PROSE) fundingSources?: string;
  @IsOptional() @IsString() @MaxLength(MAX_PROSE) authorizedSignatory?: string;
  @IsOptional() @IsString() @MaxLength(MAX_PROSE) entityDescription?: string;
  // Module 3 (owner decision 213/1). The senior management names are ONE typed box, a name a line.
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) passportNumber?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) placeOfBirth?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) country?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) legalFormCode?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) capitalAmount?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) registrationDate?: string;
  @IsOptional()
  @IsString()
  @MaxLength(MAX_TEXT)
  establishmentNationalNumber?: string;
  @IsOptional() @IsString() @MaxLength(MAX_PROSE) currentAddress?: string;
  @IsOptional() @IsString() @MaxLength(MAX_PROSE) permanentAddress?: string;
  @IsOptional() @IsString() @MaxLength(MAX_PROSE) relationshipPurpose?: string;
  @IsOptional()
  @IsString()
  @MaxLength(MAX_PROSE)
  seniorManagementNames?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) contactPhone?: string;
  @IsOptional() @IsString() @MaxLength(MAX_TEXT) contactEmail?: string;
  /** Not `@IsEnum(LanguagePreference)`: a draft may carry a value the enum later drops, and the
   * create route is what refuses one. `@IsIn` over the two live values is the storage bound. */
  @IsOptional() @IsIn(['AR', 'EN']) languagePreference?: string;
}

export class SaveOnboardingDraftDto {
  /**
   * Nullable rather than merely optional: clearing the type is a real act («ابدأ من جديد» without
   * losing the documents already listed), and `undefined` cannot say it. Deferred-register row 16
   * — «تفضية الخانة = امسح» — is the same rule one message later, and row 9e makes it API-wide.
   */
  @IsOptional()
  @IsEnum(CustomerType)
  customerType?: CustomerType | null;

  /** Which step she was on, so re-opening the wizard lands where she left it. */
  @IsOptional()
  @IsIn(['type', 'profile', 'ubos', 'documents', 'review'])
  step?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => OnboardingDraftProfileDto)
  profile?: OnboardingDraftProfileDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OnboardingDraftUboDto)
  @ArrayMaxSize(MAX_ROWS)
  ubos?: OnboardingDraftUboDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => OnboardingDraftDocumentDto)
  @ArrayMaxSize(MAX_ROWS)
  documents?: OnboardingDraftDocumentDto[];
}

export type {
  OnboardingDraftProfileDto,
  OnboardingDraftUboDto,
  OnboardingDraftDocumentDto,
};
