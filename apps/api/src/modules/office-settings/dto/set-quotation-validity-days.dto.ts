import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const QUOTATION_VALIDITY_DAYS_MIN = 1;
export const QUOTATION_VALIDITY_DAYS_MAX = 365;

/** `days: null` clears the office's number — a quotation with no company date then has no end. */
export class SetQuotationValidityDaysDto {
  @IsOptional()
  @IsInt()
  @Min(QUOTATION_VALIDITY_DAYS_MIN)
  @Max(QUOTATION_VALIDITY_DAYS_MAX)
  days?: number | null;
}
