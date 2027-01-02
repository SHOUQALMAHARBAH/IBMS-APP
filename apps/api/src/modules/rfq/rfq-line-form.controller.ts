import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RfqPackageService } from './rfq-package.service';
import { RfqMailService } from './rfq-mail.service';
import { SendRfqMailDto } from './dto/send-rfq-mail.dto';
import { SaveRfqFormAnswersDto } from './dto/save-rfq-form-answers.dto';

/**
 * MODULE 6 ITEM 5 — the form of ONE company on one request: read it, fill it, download it.
 * Its own file because two route specs read one controller prefix per file. Guarded by the code
 * that already sends a request (`rfq.insurer.update`); no new code and no new reader.
 */
@ApiTags('rfq-insurers')
@Controller('rfq-insurers')
export class RfqLineFormController {
  constructor(
    private readonly packages: RfqPackageService,
    private readonly mail: RfqMailService,
  ) {}

  @RequirePermissions('rfq.insurer.update')
  @Get(':id/form')
  form(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.packages.form(id, user);
  }

  @RequirePermissions('rfq.insurer.update')
  @Put(':id/form')
  save(
    @Param('id') id: string,
    @Body() dto: SaveRfqFormAnswersDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.packages.saveAnswers(id, dto.answers, user);
  }

  /**
   * ط٢٠٢ — a POST, because what it answers is made once: the locked zip and its password, in the
   * body and nowhere else (an address and a header are what a log and a proxy keep).
   */
  @RequirePermissions('rfq.insurer.update')
  @Post(':id/package')
  @Header('Cache-Control', 'no-store')
  package(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.packages.package(id, user);
  }

  /** ط٥٩ — what would leave from the office's mailbox: to whom, in which words, with which file. */
  @RequirePermissions('rfq.insurer.update')
  @Get(':id/mail')
  message(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.mail.draft(id, user);
  }

  @RequirePermissions('rfq.insurer.update')
  @Post(':id/mail')
  @Header('Cache-Control', 'no-store')
  send(
    @Param('id') id: string,
    @Body() dto: SendRfqMailDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mail.send(id, dto, user);
  }

  /** «وصلت»: the answer for a message whose result never came. */
  @RequirePermissions('rfq.insurer.update')
  @Post(':id/mail/arrived')
  arrived(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.mail.arrived(id, user);
  }
}
