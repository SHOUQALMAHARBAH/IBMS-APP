import { IsIn, IsString, Length } from 'class-validator';
import {
  REVEAL_REASON_MAX_LENGTH,
  REVEAL_REASON_MIN_LENGTH,
} from '../../security/reveal-reason';

/** Part 10.6 justified drill-down — SensitiveFieldRevealService.reveal()
 * enforces the minimum-length reason itself; the `@Length` here just fails
 * fast at the DTO boundary with a clearer 400 before that service is ever
 * called. */
export class RevealFieldDto {
  @IsIn([
    'nationalId',
    'passportNumber',
    'contactPhone',
    'contactEmail',
  ] as const)
  field!: 'nationalId' | 'passportNumber' | 'contactPhone' | 'contactEmail';

  @IsString()
  @Length(REVEAL_REASON_MIN_LENGTH, REVEAL_REASON_MAX_LENGTH)
  reason!: string;
}
