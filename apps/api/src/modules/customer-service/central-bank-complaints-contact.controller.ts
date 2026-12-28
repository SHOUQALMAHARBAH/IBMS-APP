import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CentralBankComplaintsContactService } from './central-bank-complaints-contact.service';
import { RecordCentralBankContactDto } from './dto/central-bank-complaints-contact.dto';

/**
 * OWNER DECISION 236 (M12/4) — the provider's box. Both routes carry the provider's existing code
 * for what the regulator states, so no new permission is minted; the offices see the text on the
 * complaints mechanism itself, never here.
 */
@ApiTags('customer-service')
@Controller('central-bank-complaints-contact')
export class CentralBankComplaintsContactController {
  constructor(private readonly contact: CentralBankComplaintsContactService) {}

  @RequirePermissions('provider.legal-value.declare')
  @Get()
  view() {
    return this.contact.view();
  }

  @RequirePermissions('provider.legal-value.declare')
  @Post()
  record(
    @Body() dto: RecordCentralBankContactDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.contact.record(dto, user);
  }
}
