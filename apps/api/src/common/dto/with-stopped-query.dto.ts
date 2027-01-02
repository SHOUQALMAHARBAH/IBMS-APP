import { IsIn, IsOptional } from 'class-validator';

/** Asks a list for its stopped rows too, each marked, to name what old records hold. */
export class WithStoppedQueryDto {
  @IsOptional()
  @IsIn(['true', 'false'])
  withStopped?: 'true' | 'false';
}
