import {
  IsBoolean,
  IsInt, IsIn, IsOptional, IsUUID } from 'class-validator';
import { Transform } from 'class-transformer';
import { KycStatus } from '@ibms/db';
import { emptyStringToUndefined } from '../../../common/dto.util';

/** Backs the Compliance queue (GET /kyc-records) — no owner-scoping filter
 * here the way Lead/Prospect/Customer have: kyc.approve is COMPLIANCE-only
 * in the seeded permission grid, and every Compliance Officer sees the
 * whole queue, not a per-officer slice (there is no "compliance officer who
 * owns this KYC file" concept — the maker is the Sales Officer who
 * captured it, not a Compliance owner). */
export class ListKycRecordsQueryDto {
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsIn(Object.values(KycStatus))
  status?: KycStatus;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  customerId?: string;

  /**
   * 🔴 WALK FINDING L11 — the queue pages.
   *
   * ⚠️ OPTIONAL, and omitting it is the server's own default window rather than «everything»:
   * a compliance queue only grows, and the screen that rendered all of it got slower every week
   * it was used.
   */
  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  page?: number;

  @IsOptional()
  @Transform(({ value }) => (value === undefined ? undefined : Number(value)))
  @IsInt()
  pageSize?: number;

  /**
   * 🔴 WALK FINDING L11 — «shows what needs work by default».
   *
   * ⚠️ A STRING ON THE WIRE, folded here. A query parameter is always text, and `@IsBoolean`
   * against `'true'` refuses the one value every caller actually sends.
   */
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  needsWork?: boolean;
}
