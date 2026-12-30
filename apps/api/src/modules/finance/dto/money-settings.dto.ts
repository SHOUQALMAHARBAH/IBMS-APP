import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsUUID,
  Length,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { trimIfString } from '../../../common/dto.util';

export class SwitchMeansDto {
  @IsBoolean()
  on!: boolean;
}

export class CreateBarredKindDto {
  @Transform(trimIfString)
  @Length(3, 300)
  nameAr!: string;

  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  insuranceLineIds!: string[];

  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  officeInsuranceLineIds!: string[];
}

/** The name of one of the instrument's own eleven is never changed; the office's own kinds are. */
export class UpdateBarredKindDto {
  @IsOptional()
  @Transform(trimIfString)
  @Length(3, 300)
  nameAr?: string;

  @IsOptional()
  @IsBoolean()
  inForce?: boolean;

  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  insuranceLineIds!: string[];

  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID(undefined, { each: true })
  officeInsuranceLineIds!: string[];
}
