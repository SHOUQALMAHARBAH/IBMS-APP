import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Min,
  Validate,
  ValidateIf,
  ValidatorConstraint,
  type ValidationArguments,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  CustomerEntityKind,
  CustomerType,
  ENTITY_FIELDS,
  ENTITY_KIND_RULES,
  fileKindOf,
  InteractionChannel,
  kindHoldsField,
  LanguagePreference,
  type EntityField,
} from '@ibms/db';
import {
  emptyStringToUndefined,
  MONEY_STRING,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import { IsCalendarDate } from '../../../common/is-calendar-date.validator';
import {
  IsCountryCode,
  IsDateOfBirth,
  isForeignNationality,
  IsNationalNumber,
  IsNationality,
  MAX_SENIOR_MANAGERS,
  PASSPORT_LENGTH,
} from './screening-identity.dto-parts';

/**
 * Enforces that the two customer forms stay mutually exclusive: an
 * INDIVIDUAL record never carries the corporate-only fields, and a
 * CORPORATE record never carries a personal `nationalId` or the Part F
 * item #4 national-ID-convention name parts (`legalName` is computed
 * server-side for an individual, from those 4 parts — a client sending it
 * directly would be stale the moment `CustomerService.create()` recomputes
 * it). `@ValidateIf` alone only makes the *required-for-this-type* fields
 * optional for the other type — it does not reject a value the other form
 * should never send, so without this a `{ customerType: 'CORPORATE',
 * nationalId: '...' }` body would sail through validation and
 * `CustomerService.create()` would still encrypt it into `nationalIdEnc`.
 */
@ValidatorConstraint({ name: 'customerTypeFieldCoherence' })
class CustomerTypeFieldCoherence implements ValidatorConstraintInterface {
  validate(_value: unknown, args: ValidationArguments): boolean {
    const dto = args.object as CreateCustomerDto;
    if (dto.customerType === 'CORPORATE') {
      return (
        (dto.nationalId === undefined || dto.nationalId === null) &&
        dto.passportNumber == null &&
        dto.placeOfBirth == null &&
        dto.currentAddress == null &&
        dto.permanentAddress == null &&
        dto.dateOfBirth == null &&
        dto.givenName == null &&
        dto.fatherName == null &&
        dto.grandfatherName == null &&
        dto.familyName == null &&
        entityFieldsFit(dto)
      );
    }
    if (dto.customerType === 'INDIVIDUAL') {
      return (
        dto.entityKind == null &&
        ENTITY_FIELDS.every((field) => dto[field] == null) &&
        dto.legalName == null
      );
    }
    return true;
  }

  defaultMessage(args: ValidationArguments): string {
    const dto = args.object as CreateCustomerDto;
    return dto.customerType === 'CORPORATE'
      ? 'a field that this kind of entity has no place for, or one of nationalId, passportNumber, dateOfBirth, placeOfBirth, currentAddress, permanentAddress, givenName, fatherName, grandfatherName and familyName, which are only accepted on the INDIVIDUAL customer form'
      : 'registrationNumber, registeredAddress, natureOfBusiness, legalFormCode, capitalAmount, registrationDate, establishmentNationalNumber, seniorManagementNames and legalName are only accepted on the CORPORATE customer form (an INDIVIDUAL legalName is computed server-side from givenName/fatherName/grandfatherName/familyName)';
  }
}

/** Request 185 — a field the chosen kind has no place for is refused, never dropped in silence. */
function entityFieldsFit(dto: CreateCustomerDto): boolean {
  const kind = fileKindOf(dto);
  return ENTITY_FIELDS.every(
    (field) =>
      dto[field] == null ||
      (kind !== 'INDIVIDUAL' && kindHoldsField(kind, field)),
  );
}

/** Whether this body's kind is not saved without the field (`ENTITY_KIND_RULES`). */
function neededToSave(dto: CreateCustomerDto, field: EntityField): boolean {
  const kind = fileKindOf(dto);
  return (
    kind !== 'INDIVIDUAL' && ENTITY_KIND_RULES[kind].toSave.includes(field)
  );
}

/** Process 3-4 — "Create a Customer via two distinct forms (short
 * individual / full corporate)". The two screens
 * (apps/web/components/customer/) render different field sets, but both
 * post here: `customerType` decides which of the corporate-only fields
 * (`registrationNumber`, `registeredAddress`, `natureOfBusiness`) are
 * required, via `@ValidateIf`; `CustomerTypeFieldCoherence` (on
 * `customerType`) rejects a body that mixes the two forms. */
export class CreateCustomerDto {
  @IsIn(Object.values(CustomerType))
  @Validate(CustomerTypeFieldCoherence)
  customerType!: CustomerType;

  /** Request 185 — which kind of entity; omitted, a company. */
  @ValidateIf((o: CreateCustomerDto) => o.entityKind != null)
  @IsIn(Object.values(CustomerEntityKind))
  entityKind?: CustomerEntityKind;

  /** Corporate: registered legal name. Individual: NOT accepted here —
   * computed server-side from givenName/fatherName/grandfatherName/familyName
   * (see CustomerTypeFieldCoherence above). */
  @ValidateIf((o: CreateCustomerDto) => o.customerType === 'CORPORATE')
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(1, 300)
  legalName?: string;

  /** Individual only — Jordanian national-ID-convention name parts (Part F
   * item #4). givenName/familyName are the two universally-present anchors
   * of a name and so are required; fatherName/grandfatherName are optional
   * — not every record has both on file. */
  @ValidateIf((o: CreateCustomerDto) => o.customerType === 'INDIVIDUAL')
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(1, 150)
  givenName?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 150)
  fatherName?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 150)
  grandfatherName?: string;

  @ValidateIf((o: CreateCustomerDto) => o.customerType === 'INDIVIDUAL')
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(1, 150)
  familyName?: string;

  /**
   * MODULE 3, owner decision 213/1 — a Jordanian gives a national number; anybody else gives a
   * PASSPORT number instead, and is no longer refused for having no national number.
   *
   * ⛔ The passport does not block a save: it is one of the fields asked for before KYC approval
   * (`customer-completeness.config.ts`). The national number of a Jordanian is mandatory here, as
   * it has always been.
   */
  @ValidateIf(
    (o: CreateCustomerDto) =>
      o.customerType === 'INDIVIDUAL' &&
      (!isForeignNationality(o.nationality) || o.nationalId !== undefined),
  )
  @Transform(trimmedOrUndefined)
  @IsString()
  @IsNationalNumber()
  nationalId?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(...PASSPORT_LENGTH)
  passportNumber?: string;

  /**
   * Part B §11 — the screening discriminators, MANDATORY AT SAVING since module 3 (the owner's
   * ruling of 3 November: «لأن عملية اعرف عميلك بتعتمد عليهم»): both for an individual, the
   * nationality for a company too.
   *
   * ⚠️ They were optional until then, so rows without them exist; those are completed through
   * `PATCH /customers/:id/identifiers`, and the columns stay nullable.
   */
  @Transform(emptyStringToUndefined)
  @ValidateIf((o: CreateCustomerDto) => o.customerType === 'INDIVIDUAL')
  @IsDateOfBirth()
  dateOfBirth?: string;

  @Transform(emptyStringToUndefined)
  @IsNationality()
  nationality!: string;

  @ValidateIf(
    (o: CreateCustomerDto) =>
      neededToSave(o, 'registrationNumber') ||
      o.registrationNumber !== undefined,
  )
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(1, 100)
  registrationNumber?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 100)
  taxRegistrationNumber?: string;

  @ValidateIf((o: CreateCustomerDto) => o.customerType === 'CORPORATE')
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(1, 300)
  registeredAddress?: string;

  @ValidateIf((o: CreateCustomerDto) => o.customerType === 'CORPORATE')
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(1, 200)
  natureOfBusiness?: string;

  /** What an entity that is none of the others is, in words: without it nobody knows who he is. */
  @ValidateIf(
    (o: CreateCustomerDto) =>
      neededToSave(o, 'entityDescription') || o.entityDescription !== undefined,
  )
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(3, 500)
  entityDescription?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(3, 500)
  foundingInstrument?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(2, 500)
  registrationAuthority?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(3, 500)
  fundingSources?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(3, 500)
  authorizedSignatory?: string;

  // ── MODULE 3, OWNER DECISION 213/1 ── none of these blocks a save; each is asked for before KYC
  // approval, and `customer-completeness.config.ts` is the one list that says so.

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(2, 150)
  placeOfBirth?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(3, 500)
  currentAddress?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(3, 500)
  permanentAddress?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(3, 500)
  relationshipPurpose?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsCountryCode()
  country?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 60)
  legalFormCode?: string;

  /** Money crosses the wire as a STRING (`money-decimal-jod.md`). */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Matches(MONEY_STRING, {
    message: 'capitalAmount must be a decimal amount with at most 3 places',
  })
  capitalAmount?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsCalendarDate({ message: 'registrationDate must be a day that exists' })
  registrationDate?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(3, 40)
  establishmentNationalNumber?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SENIOR_MANAGERS)
  @IsString({ each: true })
  @Length(2, 150, { each: true })
  seniorManagementNames?: string[];

  @IsString()
  @Length(4, 40)
  contactPhone!: string;

  @IsEmail()
  contactEmail!: string;

  @IsIn(Object.values(LanguagePreference))
  languagePreference!: LanguagePreference;

  /** Process 44 — the customer's recorded outbound-communication channel
   * preference. Optional; omitted, an outbound communication must name a
   * channel explicitly. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(Object.values(InteractionChannel))
  preferredContactChannel?: InteractionChannel;

  /** Optional link back to the qualifying Prospect (0..1, same shape as
   * Lead->Prospect) — a Customer may also be onboarded directly with no
   * prior Prospect. Does not advance Prospect.status: that field has no
   * workflow-engine transitions in this backlog item either (see the C#2
   * "Known gaps" note) — creating a Customer from a Prospect is not treated
   * as the trigger to add one now. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  prospectId?: string;

  /**
   * LAYER 1 of duplicate prevention: the officer's answer to "a customer with this name already
   * exists — is this the same person?"
   *
   * OPTIONAL, deliberately. A create where no warning fired must behave exactly as it did before, and
   * a required field here would make every existing caller — including the bulk import and ~80 spec
   * fixtures — send an answer to a question nobody asked them.
   *
   * `false` means "a different person", and the create proceeds: two real people share a name, 7 of
   * dev's 1,634 individuals collide on the ordered canonical key, and refusing one of them would refuse
   * a real customer. **So layer 1 does not prevent** — it asks, records the answer, and lets the
   * officer decide. The HARD refusal lives on the bulk import, where there is nobody to ask.
   *
   * It is recorded whichever way it is answered, because the measurement is the input to the deferred
   * layer-2 decision: see `DuplicateNameWarning` and migration 20261109100000.
   */
  @IsOptional()
  @IsBoolean()
  duplicateNameSamePerson?: boolean;

  /**
   * How many existing customers the warning showed. Carried from the client because the count the
   * officer actually SAW is the measurement — re-deriving it here would record the count at submit time,
   * and a second customer created by a colleague in between would silently rewrite what they were told.
   *
   * Only read when `duplicateNameSamePerson` is present.
   */
  @IsOptional()
  @IsInt()
  @Min(0)
  duplicateNameMatchCount?: number;
}
