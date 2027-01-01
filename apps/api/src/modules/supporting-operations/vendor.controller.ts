import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { VendorService } from './vendor.service';
import { CreateVendorDto } from './dto/create-vendor.dto';
import { UpdateVendorDto } from './dto/update-vendor.dto';
import { ListVendorsQueryDto } from './dto/list-vendors-query.dto';
import { SearchVendorsDto } from './dto/search-vendors.dto';
import { VENDOR_SEARCH_CODES } from '../../common/picker-search.config';
import { SetVendorRiskTierDto } from './dto/set-vendor-risk-tier.dto';
import { TerminateVendorDto } from './dto/terminate-vendor.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * Process 67 (Procurement) built the foundational CRUD; Process 71 (backlog
 * Part C #71, Domain H — Vendor Management) extends the SAME controller
 * with risk tiering, the annual-review action, termination + access
 * revocation, and the data-share readiness gate — all still under
 * the four `vendor.*` codes — read, create, update, deactivate.
 */
@ApiTags('supporting-operations')
@Controller('vendors')
export class VendorController {
  constructor(private readonly vendors: VendorService) {}

  @RequirePermissions('vendor.create')
  @Post()
  create(@Body() dto: CreateVendorDto, @CurrentUser() user: AuthenticatedUser) {
    return this.vendors.create(dto, user.id);
  }

  @RequirePermissions('vendor.read')
  @Get()
  list(@Query() query: ListVendorsQueryDto) {
    return this.vendors.list(query);
  }

  /**
   * THE DATA-SHARING VENDOR PICKER's source — the chooser behind `/data-sharing-approvals`'
   * «معرّف المورّد», which was the LAST typed entity identifier left in the product.
   *
   * Gated on ANY OF `VENDOR_SEARCH_CODES`, which is `vendor.read` PLUS the screen's own
   * `data-sharing.request` — **OWNER DECISION 170 ruling 1**, and here the widening is the clearest
   * non-no-op yet: FOUR of the five roles that may request a data share (CLAIMS_OFFICER,
   * FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER, SALES_RELATIONSHIP_OFFICER) do not
   * hold `vendor.read`, so this register was closed to them while the field asked them for a uuid.
   * `PermissionsGuard` ORs its codes, so the spread is exactly "any one of these is enough".
   *
   * ⛔ A ROUTE widening and NEVER a grant (ruling 2) — no role received a code, and
   *   `vendor-search-roles.spec.ts` asserts the admitted set BY NAME, before and after, in the
   *   seeded grid AND in a real new office.
   *
   * DECLARED BEFORE THE `:id` ROUTES BELOW so `search` is never parsed as a vendor id. With
   * `@Get(':id')` first, `GET /vendors/search` would reach `get('search')` and answer 404 on
   * `vendor.read` — refusing the four roles this route exists for with a message about a vendor that
   * does not exist.
   */
  @RequirePermissions(...VENDOR_SEARCH_CODES)
  @Get('search')
  searchForPicker(
    @Query() query: SearchVendorsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vendors.searchForPicker(query, user);
  }

  /** Declared here for the same reason: it is not a vendor called «agreement-coverage». */
  @RequirePermissions('vendor.read')
  @Get('agreement-coverage')
  agreementCoverage() {
    return this.vendors.agreementCoverage();
  }

  @RequirePermissions('vendor.read')
  @Get(':id')
  get(@Param('id') id: string) {
    return this.vendors.get(id);
  }

  @RequirePermissions('vendor.update')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateVendorDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vendors.update(id, dto, user.id);
  }

  @RequirePermissions('vendor.update')
  @Patch(':id/risk-tier')
  setRiskTier(
    @Param('id') id: string,
    @Body() dto: SetVendorRiskTierDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vendors.setRiskTier(id, dto, user.id);
  }

  @RequirePermissions('vendor.deactivate')
  @Post(':id/terminate')
  terminate(
    @Param('id') id: string,
    @Body() dto: TerminateVendorDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vendors.terminate(id, dto, user.id);
  }

  @RequirePermissions('vendor.deactivate')
  @Post(':id/revoke-access')
  revokeAccess(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vendors.revokeAccess(id, user.id);
  }

  @RequirePermissions('vendor.read')
  @Get(':id/data-share-readiness')
  dataShareReadiness(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.vendors.dataShareReadiness(id, user.id);
  }
}
