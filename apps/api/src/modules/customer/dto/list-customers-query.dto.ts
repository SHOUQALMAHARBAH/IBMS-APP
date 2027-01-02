import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  CustomerEntityKind,
  CustomerStatus,
  CustomerType,
  KycStatus,
} from '@ibms/db';
import { emptyStringToUndefined, queryBoolean } from '../../../common/dto.util';
import { IsCountryCode, IsNationality } from './screening-identity.dto-parts';

export class ListCustomersQueryDto {
  /** 0-based. Out-of-range values are clamped rather than rejected — see
   *  `common/pagination.ts`. */
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  page?: number;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  pageSize?: number;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  ownerUserId?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(Object.values(CustomerStatus))
  status?: CustomerStatus;

  /** Part F item #6 — bilingual full-text search over legalName.
   * `emptyStringToUndefined` matters here: an empty search box must mean
   * "no filter" (show everything), not "search for an empty string" (which
   * matches nothing — verified empirically). */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 200)
  search?: string;

  // ── OWNER DECISION 232/3 ── five filters, answered by the server so they survive paging.

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(Object.values(CustomerType))
  customerType?: CustomerType;

  /** Request 185 — which kind of entity, beside «a person or not». */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(Object.values(CustomerEntityKind))
  entityKind?: CustomerEntityKind;

  /** The state of the customer's LATEST KYC file. `NONE` is «no file yet», which is a real answer
   * and the one an imported customer starts from. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn([...Object.values(KycStatus), 'NONE'])
  kycStatus?: KycStatus | 'NONE';

  /** «ملفه ناقص» — `customer-completeness.config.ts` says what a complete file holds. */
  @IsOptional()
  @Transform(queryBoolean)
  @IsBoolean()
  incomplete?: boolean;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsNationality()
  nationality?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsCountryCode()
  country?: string;
}
