import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { INCIDENT_SEVERITIES } from '../incident.config';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/**
 * Process 55 — `POST /incidents` (`incident.report` — deliberately broad:
 * Sales/Placement/Claims/Finance/Compliance/Manager/Admin/DPO, since any
 * employee may be the first to notice a security/privacy incident).
 * `reportedAt` is never caller-suppliable — always `new Date()` at create
 * time, the DSR `receivedAt` shape: the containment/notification SLA clocks
 * start from it, so backdating would let staff artificially extend their
 * own SLA window.
 *
 * MODULE 11 item 10: `discoveredAt` IS asked for, with its hour. The two breach notices
 * count from the discovery and not from the moment somebody typed the report, and an
 * earlier discovery only shortens what is left.
 */
export class CreateIncidentDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 300)
  @NoLongDigitRun()
  title!: string;

  @Transform(trimIfString)
  @IsString()
  @Length(1, 4000)
  @NoLongDigitRun()
  description!: string;

  @IsIn(INCIDENT_SEVERITIES, {
    message: `severity must be one of: ${INCIDENT_SEVERITIES.join(', ')}`,
  })
  severity!: string;

  @IsISO8601()
  discoveredAt!: string;

  /** «تاريخ ووقت الوقوع (إن عُرف)» — PRIV-FRM-06 § II. */
  @IsOptional()
  @IsISO8601()
  occurredAt?: string;

  /** What it touched, as far as the reporter knows. The assessment says it again and may differ. */
  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @Length(1, 2000)
  @NoLongDigitRun()
  dataCategoriesAffected?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  subjectsAffectedEstimate?: number;

  @IsOptional()
  @Transform(trimIfString)
  @Matches(/^\+?[0-9 ()-]{6,20}$/)
  reporterPhone?: string;

  @IsOptional()
  @IsISO8601()
  officerToldAt?: string;

  @IsOptional()
  @IsISO8601()
  technicalToldAt?: string;
}
