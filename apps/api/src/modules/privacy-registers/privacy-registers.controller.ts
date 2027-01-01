import { Controller, Get, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireStepUp } from '../auth/decorators/require-step-up.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';
import { generated } from '../regulatory-returns/regulatory-shared';
import type { RegisterName } from './privacy-register-sheets';
import { PrivacyRegistersService } from './privacy-registers.service';

/**
 * The seven registers of the office's workbook, each as Excel. The data-protection officer owns all
 * of them (the workbook's own table), so `ropa.manage` opens each; whoever keeps one of them opens it
 * too. The password is asked again where a file leaves with customers' names, or with all activities.
 */
@ApiTags('pdpl')
@ReachesBlockedRecords(
  'a register names every line it holds; a blocked customer is his number alone',
)
@Controller('privacy-registers')
export class PrivacyRegistersController {
  constructor(private readonly registers: PrivacyRegistersService) {}

  @RequirePermissions('ropa.manage')
  @RequireStepUp()
  @Get('processing')
  processing(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.send('processing', user, response);
  }

  @RequirePermissions('ropa.manage', 'information-asset.manage')
  @Get('data-inventory')
  dataInventory(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.send('data-inventory', user, response);
  }

  @RequirePermissions('ropa.manage')
  @RequireStepUp()
  @Get('consents')
  consents(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.send('consents', user, response);
  }

  @RequirePermissions('ropa.manage')
  @RequireStepUp()
  @Get('requests')
  requests(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.send('requests', user, response);
  }

  @RequirePermissions('ropa.manage', 'incident.notify-regulator')
  @Get('breaches')
  breaches(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.send('breaches', user, response);
  }

  @RequirePermissions('ropa.manage', 'vendor.read')
  @Get('vendors')
  vendors(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.send('vendors', user, response);
  }

  @RequirePermissions('ropa.manage')
  @Get('retention')
  retention(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return this.send('retention', user, response);
  }

  private async send(
    name: RegisterName,
    user: AuthenticatedUser,
    response: Response,
  ) {
    return generated(await this.registers.file(name, user), response);
  }
}
