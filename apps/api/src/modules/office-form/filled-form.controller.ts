import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { ReadsARecord } from '../record-life/reads-a-record.decorator';
import {
  ApplicationChoicesQuery,
  AttachPaperDto,
  CancelApplicationDto,
  CorrectFileDto,
  CreateApplicationDto,
  ListApplicationsQuery,
  OpenPaperDto,
  OpenReasonDto,
  PrintApplicationDto,
  SaveAnswersDto,
  ShareApplicationDto,
  SignedCopyDto,
} from './dto/filled-form.dto';
import { FilledFormService } from './filled-form.service';
import { sendFile } from './office-form.controller';

/** OWNER DECISIONS 245 AND 252/4–5 — the application forms the office fills with its customers. */
@ApiTags('application-forms')
@Controller('application-forms')
export class FilledFormController {
  constructor(private readonly forms: FilledFormService) {}

  @RequirePermissions('office-application.read', 'office-application.fill')
  @Get()
  list(
    @Query() query: ListApplicationsQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.list(query, user);
  }

  @RequirePermissions('office-application.read', 'office-application.fill')
  @Get('choices')
  choices(@Query() query: ApplicationChoicesQuery) {
    return this.forms.choicesFor(query);
  }

  @RequirePermissions('office-application.fill')
  @Post()
  create(
    @Body() dto: CreateApplicationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.create(dto, user);
  }

  /** And whoever checks the week's sample: an application that was drawn into one, and no other. */
  @RequirePermissions(
    'office-application.read',
    'office-application.fill',
    'privacy-round.record',
  )
  @Get(':id')
  read(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.forms.read(id, user);
  }

  @RequirePermissions('office-application.fill')
  @Put(':id/answers')
  save(
    @Param('id') id: string,
    @Body() dto: SaveAnswersDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.save(id, dto, user);
  }

  @RequirePermissions('office-application.fill')
  @Post(':id/attachments')
  attach(
    @Param('id') id: string,
    @Body() dto: AttachPaperDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.attach(id, dto.itemId, dto.paperId, user);
  }

  @RequirePermissions('office-application.fill')
  @Delete(':id/attachments/:answerId')
  detach(
    @Param('id') id: string,
    @Param('answerId') answerId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.detach(id, answerId, user);
  }

  /** ⛔ A reason travels in the body and never in an address: an address is written to the log. */
  @RequirePermissions('office-application.read', 'office-application.fill')
  @Post(':id/attachments/:answerId/open')
  @ReadsARecord()
  @HttpCode(200)
  async openAttachment(
    @Param('id') id: string,
    @Param('answerId') answerId: string,
    @Body() dto: OpenPaperDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return sendFile(
      response,
      await this.forms.openPaper(id, { answerId }, dto.reason, user),
    );
  }

  @RequirePermissions(
    'office-application.read',
    'office-application.fill',
    'privacy-round.record',
  )
  @Post(':id/signed/open')
  @ReadsARecord()
  @HttpCode(200)
  async openSigned(
    @Param('id') id: string,
    @Body() dto: OpenPaperDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return sendFile(
      response,
      await this.forms.openPaper(id, 'signed', dto.reason, user),
    );
  }

  /** The answers of the top grade, by module 3's own code and a written reason. */
  @RequirePermissions('office-application.read', 'office-application.fill')
  @Post(':id/open')
  @ReadsARecord()
  @HttpCode(200)
  openTop(
    @Param('id') id: string,
    @Body() dto: OpenReasonDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.openTop(id, dto.reason, user);
  }

  @RequirePermissions('office-application.fill')
  @Post(':id/complete')
  @HttpCode(200)
  complete(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.forms.complete(id, user);
  }

  @RequirePermissions('office-application.fill')
  @Post(':id/reopen')
  @HttpCode(200)
  reopen(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.forms.reopen(id, user);
  }

  @RequirePermissions('office-application.fill')
  @Post(':id/signed')
  @HttpCode(200)
  sign(
    @Param('id') id: string,
    @Body() dto: SignedCopyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.sign(id, dto.paperId, user);
  }

  @RequirePermissions('office-application.fill')
  @Post(':id/cancel')
  @HttpCode(200)
  cancel(
    @Param('id') id: string,
    @Body() dto: CancelApplicationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.cancel(id, dto.reason, user);
  }

  @RequirePermissions('office-application.read', 'office-application.fill')
  @Post(':id/print')
  @ReadsARecord()
  @HttpCode(200)
  async print(
    @Param('id') id: string,
    @Body() dto: PrintApplicationDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return sendFile(response, await this.forms.print(id, dto, user));
  }

  @RequirePermissions('office-application.fill')
  @Post(':id/share')
  @HttpCode(200)
  async share(
    @Param('id') id: string,
    @Body() dto: ShareApplicationDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return sendFile(
      response,
      await this.forms.share(id, dto.insurerId, dto, user),
    );
  }

  @RequirePermissions('customer.update')
  @Post(':id/file-corrections')
  @HttpCode(200)
  correctFile(
    @Param('id') id: string,
    @Body() dto: CorrectFileDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.forms.correctFile(id, dto, user);
  }
}
