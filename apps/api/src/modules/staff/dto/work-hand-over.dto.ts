import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { HANDED_KINDS, type HandedKind } from '../../../common/work-cover';

export class HandedRecordDto {
  @IsIn(HANDED_KINDS)
  kind!: HandedKind;

  @IsUUID()
  recordId!: string;
}

export class CreateWorkHandOverDto {
  /** Whose work. Left out, his own; another's asks for `employee.hand-over`. */
  @IsOptional()
  @IsUUID()
  fromUserId?: string;

  @IsUUID()
  toUserId!: string;

  @IsDateString({ strict: true })
  startsOn!: string;

  @IsDateString({ strict: true })
  endsOn!: string;

  /** All his work, and what becomes his while he is away. */
  @IsBoolean()
  everything!: boolean;

  @ValidateIf((o: CreateWorkHandOverDto) => !o.everything)
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => HandedRecordDto)
  records?: HandedRecordDto[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  note?: string;
}

export class WhoseWorkQueryDto {
  @IsOptional()
  @IsUUID()
  userId?: string;
}
