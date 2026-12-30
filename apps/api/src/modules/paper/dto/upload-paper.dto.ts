import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  BOX_NAME_PATTERN,
  FORM_PATH_MAX_LENGTH,
  FORM_PATH_PATTERN,
} from '../unsaved-paper.config';

/** What travels beside the file: the form it was chosen in, and the box. Both are the app's own words. */
export class UploadPaperDto {
  @IsOptional()
  @IsString()
  @MaxLength(FORM_PATH_MAX_LENGTH)
  @Matches(FORM_PATH_PATTERN)
  formPath?: string;

  @IsOptional()
  @IsString()
  @Matches(BOX_NAME_PATTERN)
  boxName?: string;
}

/** The papers a form was opened with, from the bell. */
export class UnsavedPapersQuery {
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? (value as unknown[]) : [value],
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(64, { each: true })
  ids!: string[];
}
