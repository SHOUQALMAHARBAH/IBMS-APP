import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID, Length } from 'class-validator';

import { TRANSFER_REASON_MIN_LENGTH } from '../transfer.config';

/**
 * «نقل العميل لموظف آخر» — owner decisions 185 and 187.
 *
 * ## ⚠️ THE RECORD AND ITS KIND COME FROM THE ROUTE, NOT FROM HERE
 *
 * `POST /:kind/:id/transfer-owner` — so a caller cannot name a kind that disagrees with the id
 * they are transferring, which a body-carried kind would allow and which would silently read the
 * wrong table's column.
 *
 * ## ⛔ AND THERE IS NO `fromUserId`
 *
 * The old owner is READ, never supplied. A caller-supplied `from` is a caller-supplied claim about
 * who owns the record, and the one guard that makes this write race-safe is the repository
 * re-asserting the owner it read in its own `where` — which a supplied value would turn into the
 * caller's assertion rather than the database's.
 */
export class TransferOwnerDto {
  @ApiProperty({
    description:
      'The employee the record moves to. Must be an active user of the same office.',
  })
  @IsUUID()
  toUserId!: string;

  /**
   * ⚠️ `Length` WITH A FLOOR, DELIBERATELY, SO THE REFUSAL IS ONE OF HER FIELD SENTENCES.
   *
   * Decision 172: a validation failure travels as the DECORATOR'S OWN NAME, so this floor arrives
   * at the reader as «{الخانة} لازم تكون بين 10 و1000 حرف» rather than as prose. ⛔ The database
   * CHECK carries the same floor, which is what stops any other writer getting past it — a DTO
   * more lenient than the constraint behind it moves the refusal somewhere that cannot speak
   * Arabic (message 61's recorded lesson), and one more lenient the other way is the same defect
   * mirrored.
   */
  @ApiProperty({
    description:
      'Why the record is moving. Recorded permanently on the transfer row and in the audit trail.',
    minLength: TRANSFER_REASON_MIN_LENGTH,
  })
  @IsString()
  @Length(TRANSFER_REASON_MIN_LENGTH, 1000)
  reason!: string;
}
