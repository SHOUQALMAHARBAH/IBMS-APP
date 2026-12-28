import { IsOptional, IsUUID } from 'class-validator';
import { Transform } from 'class-transformer';
import { emptyStringToUndefined } from '../../../common/dto.util';

/** `POST /invoices/:id/reconcile` (Process 32). */
export class ReconcileInstalmentDto {
  /** Module 7 item 5 — the instalment that was matched. Needed when the invoice has more than one. */
  @IsOptional()
  @Transform(emptyStringToUndefined)
  @IsUUID()
  instalmentId?: string;
}
