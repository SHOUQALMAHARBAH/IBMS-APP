import { IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/**
 * Process 57 — `POST /internal-audit-findings/:id/remediation`
 * (`internal-audit.record` / Compliance). Legal only while the finding is
 * still `open` — see `internal-audit-finding.repository.ts`'s
 * `recordRemediation`.
 */
export class UpdateInternalAuditFindingRemediationDto {
  @Transform(trimIfString)
  @IsString()
  @Length(1, 2000)
  @NoLongDigitRun()
  remediationAction!: string;
}
