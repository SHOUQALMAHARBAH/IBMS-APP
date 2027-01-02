import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Transform, type TransformFnParams } from 'class-transformer';
import { CustomerEntityKind } from '@ibms/db';
import {
  emptyStringToUndefined,
  MONEY_STRING,
  trimIfString,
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

/** An emptied box CLEARS the value; a box that was not sent is left alone. `@IsOptional()` lets the
 * null through. */
function emptiedToNull({ value }: TransformFnParams): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * MODULE 3, OWNER DECISIONS 208-أ AND 213/1 — completing or changing a customer's file after it is
 * saved.
 *
 * ⛔ TWO KINDS OF FIELD, AND THE DIFFERENCE IS THE RULE:
 *
 *   - the descriptive fields may be changed or emptied at any time;
 *   - `nationalId` and `registrationNumber` are accepted ONLY WHERE THE RECORD HOLDS NONE — an
 *     imported row that landed without one. Changing a number already on record stays refused (the
 *     2026-09-28 deferral), by the service and again by the write itself.
 *
 * The birth date, the nationality and the passport are not here: they are what screening matches on,
 * so they go through `PATCH /customers/:id/identifiers`, which asks for a reason and re-screens.
 */
export class CustomerFileDetailsDto {
  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(2, 150)
  placeOfBirth?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(3, 500)
  currentAddress?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(3, 500)
  permanentAddress?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(3, 500)
  relationshipPurpose?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsCountryCode()
  country?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(1, 60)
  legalFormCode?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Matches(MONEY_STRING, {
    message: 'capitalAmount must be a decimal amount with at most 3 places',
  })
  capitalAmount?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsCalendarDate({ message: 'registrationDate must be a day that exists' })
  registrationDate?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(3, 40)
  establishmentNationalNumber?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SENIOR_MANAGERS)
  @IsString({ each: true })
  @Length(2, 150, { each: true })
  seniorManagementNames?: string[];

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(3, 500)
  foundingInstrument?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(2, 500)
  registrationAuthority?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(3, 500)
  fundingSources?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(3, 500)
  authorizedSignatory?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(3, 500)
  entityDescription?: string | null;

  /** Request 185 — a kind chosen by mistake is put right here; what the new kind has no place for
   * leaves the file with it. */
  @IsOptional()
  @IsIn(Object.values(CustomerEntityKind))
  entityKind?: CustomerEntityKind;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(1, 200)
  natureOfBusiness?: string | null;

  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(1, 100)
  taxRegistrationNumber?: string | null;

  /** Only where the record holds none. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @IsNationalNumber()
  nationalId?: string;

  /** Only where the record holds none. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(1, 100)
  registrationNumber?: string;

  /** The `updatedAt` the form was opened on. Two people editing one file: the second is told rather
   * than silently overwriting the first. */
  @IsOptional()
  @IsDateString()
  openedAt?: string;
}

/** What an owner's record lets an employee fill in later. The identity fields are accepted only where
 * the record holds none; the address may be changed. */
export class UpdateUboDto {
  @IsOptional()
  @Transform(emptiedToNull)
  @IsString()
  @Length(3, 500)
  address?: string | null;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsNationality()
  nationality?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsDateOfBirth()
  dateOfBirth?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @IsNationalNumber()
  nationalId?: string;

  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(...PASSPORT_LENGTH)
  passportNumber?: string;
}

/** `InsuredPerson.role` — the schema's own four values. */
export const INSURED_PERSON_ROLES = [
  'employee_group_medical',
  'driver_motor_fleet',
  'beneficiary_life',
  'other',
] as const;

/** Module 3 item 4 — an insured person, screened as the customer is, so the same two discriminators
 * are asked for. */
export class CreateInsuredPersonDto {
  @Transform(trimIfString)
  @IsString()
  @Length(3, 300)
  fullName!: string;

  @IsIn(INSURED_PERSON_ROLES)
  role!: (typeof INSURED_PERSON_ROLES)[number];

  @Transform(emptyStringToUndefined)
  @IsDateOfBirth()
  dateOfBirth!: string;

  @Transform(emptyStringToUndefined)
  @IsNationality()
  nationality!: string;

  @ValidateIf(
    (o: CreateInsuredPersonDto) =>
      !isForeignNationality(o.nationality) || o.nationalId !== undefined,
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
}
