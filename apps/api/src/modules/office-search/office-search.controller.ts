import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import {
  OFFICE_SEARCH_CODES,
  SEARCH_MAX,
  isEnoughToSearch,
  westernDigits,
} from './office-search.config';
import { OfficeSearchService } from './office-search.service';

class OfficeSearchDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? westernDigits(value).trim().replace(/\s+/g, ' ')
      : value,
  )
  @IsString()
  @MinLength(1)
  @MaxLength(SEARCH_MAX)
  term!: string;
}

/**
 * ⛔ A POST, though it only reads: what is typed is a customer's name, and it travels in the body, which no log
 * writes, never in the address, which every log does.
 */
@ApiTags('search')
@Controller('office-search')
export class OfficeSearchController {
  constructor(private readonly searches: OfficeSearchService) {}

  @RequirePermissions(...OFFICE_SEARCH_CODES)
  @Post()
  @HttpCode(200)
  search(@Body() dto: OfficeSearchDto, @CurrentUser() user: AuthenticatedUser) {
    return isEnoughToSearch(dto.term)
      ? this.searches.search(dto.term, user)
      : { found: [], nationalNumber: false };
  }
}
