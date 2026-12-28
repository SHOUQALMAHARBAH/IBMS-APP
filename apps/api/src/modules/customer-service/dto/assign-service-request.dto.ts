import { IsOptional, IsUUID, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined, trimIfString } from '../../../common/dto.util';

/** Process 41 — `POST /service-requests/:id/assign`. Sets / changes the
 * handler while the request is still `open` or `in_progress`. */
export class AssignServiceRequestDto {
  @IsUUID()
  assignedToUserId!: string;

  /**
   * MODULE 12 item 5 — why the request is passed on. Asked for by the service when the request
   * leaves one person for another (ten characters), so the refusal is the rule's own sentence.
   */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @Transform(trimIfString)
  @MaxLength(1000)
  reason?: string;
}
