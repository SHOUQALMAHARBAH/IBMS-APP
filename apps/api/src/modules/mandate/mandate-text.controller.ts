import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { PublishMandateTextDto } from './dto/mandate.dto';
import { MandateTextService } from './mandate-text.service';

/** ITEM 2 — read by whoever may read mandates or write their text; written on its own code. */
@ApiTags('mandate-text')
@Controller('mandate-text')
export class MandateTextController {
  constructor(private readonly texts: MandateTextService) {}

  @RequirePermissions('mandate.read', 'mandate-text.publish')
  @Get()
  read() {
    return this.texts.read();
  }

  @RequirePermissions('mandate-text.publish')
  @Post('versions')
  publish(
    @Body() dto: PublishMandateTextDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.texts.publish(dto.kind, dto.bodyAr, user);
  }
}
