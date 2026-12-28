import {
  Body,
  Controller,
  Get,
  Header,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { ComplaintMechanismService } from './complaint-mechanism.service';
import {
  MechanismPageQueryDto,
  SaveComplaintsContactDto,
} from './dto/complaint-register.dto';

/**
 * MODULE 12 item 3 — the complaints mechanism shown to the customer (CBJ Instructions 9/2026
 * art. 15/س). Whoever records a complaint reads it and prints it; only a holder of
 * `complaint.mechanism.manage` writes the office's own contact.
 */
@ApiTags('customer-service')
@Controller('complaint-mechanism')
export class ComplaintMechanismController {
  constructor(private readonly mechanism: ComplaintMechanismService) {}

  @RequirePermissions('complaint.log', 'complaint.mechanism.manage')
  @Get()
  view(@CurrentUser() user: AuthenticatedUser) {
    return this.mechanism.view(user.organizationId);
  }

  @RequirePermissions('complaint.mechanism.manage')
  @Put('contact')
  saveContact(
    @Body() dto: SaveComplaintsContactDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mechanism.saveContact(dto, user);
  }

  @RequirePermissions('complaint.log', 'complaint.mechanism.manage')
  @Get('page')
  @Header('Content-Type', 'application/pdf')
  async page(
    @Query() query: MechanismPageQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StreamableFile> {
    const { buffer, fileName } = await this.mechanism.page(
      user.organizationId,
      query.language,
    );
    return new StreamableFile(buffer, {
      disposition: `attachment; filename="${fileName}"`,
    });
  }
}
