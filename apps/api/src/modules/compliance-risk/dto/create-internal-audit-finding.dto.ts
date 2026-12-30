import { IsISO8601, IsOptional, IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/**
 * Process 57 — `POST /internal-audit-findings` (`internal-audit.record` /
 * Compliance). `loggedAt` defaults to `now()` but can be backdated (the
 * #10/#12/#44/#45/#53 shape) — a finding is often discussed before it gets
 * formally entered.
 */
export class CreateInternalAuditFindingDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 300)
  auditPeriodLabel!: string;

  /**
   * 🔴 §3 FINDING 8 — the period as two DATES.
   *
   * ⚠️ OPTIONAL ON THE DTO AND REQUIRED ON THE SCREEN, which is not a contradiction: the eight
   * rows already recorded have a label and no dates, and `POST` is also how a backdated finding
   * discussed before today gets entered. Making them required here would refuse a caller that
   * has only what those rows have.
   *
   * ⛔ The database refuses ONE of them: `InternalAuditFinding_period_both_or_neither`. The
   * service reads both or neither, so a caller sending one gets the field refusal rather than a
   * half-stored period.
   */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601()
  auditPeriodStart?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsISO8601()
  auditPeriodEnd?: string;

  @Transform(trimIfString)
  @IsString()
  @Length(1, 4000)
  @NoLongDigitRun()
  finding!: string;

  @IsOptional()
  @Transform(trimIfString)
  @Transform(emptyStringToUndefined)
  @IsString()
  @Length(1, 2000)
  @NoLongDigitRun()
  remediationAction?: string;

  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsString()
  loggedAt?: string;
}
