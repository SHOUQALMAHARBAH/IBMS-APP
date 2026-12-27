import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;
const toNumber = ({ value }: { value: unknown }) =>
  value === undefined || value === '' ? undefined : Number(value);
const toBoolean = ({ value }: { value: unknown }) =>
  value === true || value === 'true'
    ? true
    : value === false || value === 'false'
      ? false
      : value;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Any id the database accepts — a fixed seed id has no version digit, which `@IsUUID()` refuses. */
const ID_SHAPE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export const COVERAGE_FILTERS = ['unscreened', 'no-reason', 'all'] as const;
export type CoverageFilter = (typeof COVERAGE_FILTERS)[number];

export class CoverageListQuery {
  @IsOptional()
  @IsIn(COVERAGE_FILTERS)
  filter?: CoverageFilter;

  /** Matched against the customer's name, case-insensitively, on the server. */
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @Length(1, 200)
  search?: string;

  @IsOptional()
  @Transform(toNumber)
  @IsInt()
  page?: number;

  @IsOptional()
  @Transform(toNumber)
  @IsInt()
  pageSize?: number;
}

export class PagedQuery {
  @IsOptional()
  @Transform(toNumber)
  @IsInt()
  page?: number;

  @IsOptional()
  @Transform(toNumber)
  @IsInt()
  pageSize?: number;
}

export class RecordNotDoneReasonDto {
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 2000)
  reason!: string;
}

export class UpdateListAgeDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  daysAutomatic!: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  monthsNational!: number;
}

export class ImportNationalListDto {
  @Matches(DAY)
  issuedOn!: string;
}

export class RejectNationalImportDto {
  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 2000)
  reason!: string;
}

export class ByCustomerQuery {
  @Matches(ID_SHAPE)
  customerId!: string;
}

export class RecordPepDeclarationDto {
  @Matches(ID_SHAPE)
  customerId!: string;

  @IsIn(['YES', 'NO'])
  answer!: 'YES' | 'NO';

  @IsOptional() @Transform(toBoolean) @IsBoolean() isSelf?: boolean;
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  isFirstDegreeRelative?: boolean;
  @IsOptional() @Transform(toBoolean) @IsBoolean() isCloseAssociate?: boolean;
  @IsOptional() @Transform(toBoolean) @IsBoolean() inJordan?: boolean;
  @IsOptional() @Transform(toBoolean) @IsBoolean() abroad?: boolean;
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  inInternationalOrganization?: boolean;

  /** Holds the position NOW (true) or held it before (false). */
  @IsOptional() @Transform(toBoolean) @IsBoolean() current?: boolean;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @Length(1, 500)
  position?: string;

  /** The day the customer answered. */
  @Matches(DAY)
  answeredOn!: string;
}

export class ByKycRecordQuery {
  @Matches(ID_SHAPE)
  kycRecordId!: string;
}

export class RecordRiskReviewDto {
  @Matches(ID_SHAPE)
  kycRecordId!: string;

  @IsIn(['STANDARD', 'HIGH'])
  level!: 'STANDARD' | 'HIGH';

  /** A review that falls due (PERIODIC) or one made because something changed (CHANGE). */
  @IsIn(['PERIODIC', 'CHANGE'])
  trigger!: 'PERIODIC' | 'CHANGE';

  @IsString()
  @Length(DECLARATION_REASON_MIN_LENGTH, 2000)
  reason!: string;

  @Matches(DAY)
  nextReviewDueOn!: string;
}
