import { IsBoolean, IsOptional } from 'class-validator';

export class MarkSentDto {
  /** The file handed over was the one opened with a reason, health answers included. */
  @IsOptional()
  @IsBoolean()
  healthHandedOver?: boolean;
}
