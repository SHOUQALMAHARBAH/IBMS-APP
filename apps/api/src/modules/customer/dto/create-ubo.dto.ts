import {
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  emptyStringToUndefined,
  trimmedOrUndefined,
} from '../../../common/dto.util';
import {
  IsDateOfBirth,
  isForeignNationality,
  IsNationalNumber,
  IsNationality,
  PASSPORT_LENGTH,
} from './screening-identity.dto-parts';

/** Process 3 — corporate KYC UBO capture. `isPep` has no default, same
 * rationale as CreateLeadDto.marketingConsentGranted: a PEP flag is a
 * material compliance fact the officer must affirmatively state, never
 * silently default to "false" (Part 5.1/6.3 — the caller must say).
 *
 * A UBO is always a real individual, so — unlike Customer, which branches on
 * customerType — the Part F item #4 Jordanian national-ID-convention name
 * parts (given/father's/grandfather's/family name) always apply here; the
 * flat `fullName` is computed server-side from them (see
 * `composeFullName()`), not accepted directly. */
export class CreateUboDto {
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(1, 150)
  givenName!: string;

  /** Part B §11 — screening discriminators. Optional for the same reason as
   * on `CreateCustomerDto`: absent means "not known", which is different from
   * "does not match" and is reported as such. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsDateOfBirth()
  dateOfBirth?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsNationality()
  nationality?: string;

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

  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(1, 150)
  familyName!: string;

  /** Module 3 — an owner follows the customer's own rule: a Jordanian gives a national number, a
   * non-Jordanian gives a passport number instead (asked for before KYC approval, never at saving). */
  @ValidateIf(
    (o: CreateUboDto) =>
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

  /** «عناوين المالكين» — asked for before KYC approval. */
  @IsOptional()
  @Transform(trimmedOrUndefined)
  @IsString()
  @Length(3, 500)
  address?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  ownershipPercent?: number;

  @IsOptional()
  @IsBoolean()
  isAuthorizedSignatory?: boolean;

  @IsBoolean()
  isPep!: boolean;
}
