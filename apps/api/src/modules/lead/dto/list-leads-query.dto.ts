import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { LeadStatus } from '@ibms/db';
import {
  emptyStringToUndefined,
  LEAD_SOURCES,
  LEAD_STAGE_ALL_OPEN,
  type LeadSource,
} from '../lead.constants';

/** Every value the strip can select: «كل المفتوحين» plus each status by name. */
export const LEAD_STAGE_VALUES = [
  LEAD_STAGE_ALL_OPEN,
  ...Object.values(LeadStatus),
] as const;

export class ListLeadsQueryDto {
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
  @IsIn(LEAD_SOURCES)
  source?: LeadSource;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  ownerUserId?: string;

  /**
   * The strip's selected stage — owner decision 166.
   *
   * ⚠️ SEPARATE FROM `status`, which is kept, and the two are not the same question. `stage`
   * carries «كل المفتوحين», which is a SET of statuses and therefore not a `LeadStatus` value at
   * all; `status` is the single-value filter this route has answered since Process 1 shipped and
   * which other callers still pass. Collapsing them would either lose the set or put a
   * non-enum string where an enum is declared.
   */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(LEAD_STAGE_VALUES)
  stage?: (typeof LEAD_STAGE_VALUES)[number];

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(Object.values(LeadStatus))
  status?: LeadStatus;

  /**
   * The approved mockup's search box: «بحث بالاسم أو الهاتف».
   *
   * `emptyStringToUndefined` matters here: an empty search box must mean
   * "no filter" (show everything), not "search for an empty string".
   */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 200)
  search?: string;
}
