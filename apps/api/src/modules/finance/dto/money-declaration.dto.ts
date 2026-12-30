import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';

/** What the declared window sends back with the act: the ticked box and the written reason. The
 * service judges both, so the person is told which half is missing. */
export class MoneyDeclarationDto {
  @IsOptional()
  @Transform(trimIfString)
  @IsString()
  @MaxLength(2000)
  declarationReason?: string;

  @IsOptional()
  @IsBoolean()
  declarationAcknowledged?: boolean;
}
