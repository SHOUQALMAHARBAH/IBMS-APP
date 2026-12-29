import { IsString, Length } from 'class-validator';
import { NoLongDigitRun } from '../../../common/no-long-digit-run.validator';

/** M04 — `POST /dsr/:id/reject` (`dsr.handle`). Legal from RECEIVED,
 * IDENTITY_VERIFIED, or IN_PROGRESS (`WORKFLOW_TRANSITIONS.
 * DataSubjectRequest`). A reason is mandatory — a rejected exercise of a
 * PDPL right with no recorded justification is a regulator-facing gap. */
export class RejectDsrDto {
  @IsString()
  @Length(1, 1000)
  @NoLongDigitRun()
  reason!: string;
}
