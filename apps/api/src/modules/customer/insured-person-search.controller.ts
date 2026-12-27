import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { INSURED_PERSON_SEARCH_CODES } from '../../common/picker-search.config';
import { SearchInsuredPersonsDto } from '../../common/picker-search.dto';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { InsuredPersonSearchService } from './insured-person-search.service';

@ApiTags('customers')
@Controller('insured-persons')
export class InsuredPersonSearchController {
  constructor(private readonly persons: InsuredPersonSearchService) {}

  @RequirePermissions(...INSURED_PERSON_SEARCH_CODES)
  @Get('search')
  search(
    @Query() query: SearchInsuredPersonsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.persons.search(query, user);
  }
}
