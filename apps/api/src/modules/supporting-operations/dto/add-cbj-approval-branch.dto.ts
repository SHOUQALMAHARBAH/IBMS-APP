import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { trimIfString, trimmedOrUndefined } from '../../../common/dto.util';
import { IsCalendarDate } from '../../../common/is-calendar-date.validator';

const ID_SHAPE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** MODULE 16 item 5 — the days and the paper of one line's approval. */
export class CbjApprovalBranchDaysDto {
  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsCalendarDate()
  approvedOn?: string;

  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsCalendarDate()
  expiresOn?: string;

  @IsOptional()
  @Matches(ID_SHAPE)
  documentId?: string;
}

/**
 * Module 0 item (g) — `POST /employees/:id/cbj-approval/branches` (`employee.update`). Adds one
 * branch to a person's CBJ approval.
 *
 * ## "EXACTLY ONE CATALOGUE" IS CHECKED IN THE SERVICE, NOT HERE
 *
 * The same reasoning as `AddScopeBranchDto` one level up, and it is the reason rather than a
 * convention: `@IsOptional()` installs a condition that skips EVERY validator on its property when
 * the value is absent, so a class-level constraint on either optional field would be skipped in
 * precisely the case it exists for — a caller who sends NEITHER. The check lives in
 * `EmployeeCbjApprovalService`, where it always runs, and both the neither and the both case are
 * proven over real HTTP.
 *
 * The DATABASE is the control either way: `EmployeeCbjApprovalBranch_exactly_one_line` refuses the
 * shape however the row is written.
 *
 * ## No TYPE field, deliberately
 *
 * Every catalogue line carries a `category` of exactly GENERAL or LIFE, so the approved type
 * follows from the branch. Accepting a type would let a caller assert one the catalogue disagrees
 * with — and item (f) counts staff against those types.
 */
export class AddCbjApprovalBranchDto extends CbjApprovalBranchDaysDto {
  /** A standard catalogue line. Omit when naming an office line. */
  @IsOptional()
  @IsUUID()
  insuranceLineId?: string;

  /** This office's own line. Omit when naming a standard one. */
  @IsOptional()
  @IsUUID()
  officeInsuranceLineId?: string;
}

/** MODULE 16 item 6 — the same approval where the person then holds both types (art. 3/أ/1). */
export class DeclareCbjApprovalBranchDto extends AddCbjApprovalBranchDto {
  @Transform(trimIfString)
  @IsString()
  @MaxLength(2000)
  reason!: string;

  @IsBoolean()
  acknowledged!: boolean;
}
