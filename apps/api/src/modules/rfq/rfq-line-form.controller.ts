import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { OpenReasonDto } from '../office-form/dto/filled-form.dto';
import { RfqPackageService } from './rfq-package.service';
import { SaveRfqFormAnswersDto } from './dto/save-rfq-form-answers.dto';

/**
 * MODULE 6 ITEM 5 — the form of ONE company on one request: read it, fill it, download it.
 * Its own file because two route specs read one controller prefix per file. Guarded by the code
 * that already sends a request (`rfq.insurer.update`); no new code and no new reader.
 */
@ApiTags('rfq-insurers')
@Controller('rfq-insurers')
export class RfqLineFormController {
  constructor(private readonly packages: RfqPackageService) {}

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

  @RequirePermissions('rfq.insurer.update')
  @Get(':id/package')
  package(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return this.send(id, user, response);
  }

  /** The same file with what he said of his health: the code is asked by the service, and the reason travels in the body. */
  @RequirePermissions('rfq.insurer.update')
  @Post(':id/package')
  @HttpCode(200)
  packageWithHealth(
    @Param('id') id: string,
    @Body() dto: OpenReasonDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    return this.send(id, user, response, dto.reason);
  }

  private async send(
    id: string,
    user: AuthenticatedUser,
    response: Response,
    reason?: string,
  ): Promise<StreamableFile> {
    const built = await this.packages.package(id, user, reason);
    response.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Length': String(built.bytes.length),
      'Content-Disposition': attachmentDisposition(built.fileName),
      'X-Answers-Placed': String(built.placed),
      'X-Answers-Appended': String(built.appended),
      'Access-Control-Expose-Headers':
        'Content-Disposition, X-Answers-Placed, X-Answers-Appended',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(built.bytes);
  }
}
