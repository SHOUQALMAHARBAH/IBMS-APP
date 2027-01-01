import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { trimmedOrUndefined } from '../../../common/dto.util';

export class CloseRecertificationCycleDto {
  @Transform(trimmedOrUndefined)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string;
}
