import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { attachmentDisposition } from '../../common/content-disposition.util';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import {
  ListMandatesQuery,
  MandatePaperDto,
  MandateStandingQuery,
  RequestMandateDto,
  SendMandateLinkDto,
  WithdrawMandateDto,
  WriteMandateReasonDto,
} from './dto/mandate.dto';
import { MandateService } from './mandate.service';
import { MandateWarningService } from './mandate-warning.service';

/** The transport's own ceiling; the store's 2 MiB limit is answered by the service, in Arabic. */
const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;

/** PART 1. ⛔ No route here confirms a mandate for the customer: that is written from his own page. */
@ApiTags('mandates')
@Controller('mandates')
export class MandateController {
  constructor(
    private readonly mandates: MandateService,
    private readonly warnings: MandateWarningService,
  ) {}

  @RequirePermissions('mandate.read')
  @Get()
  list(
    @Query() query: ListMandatesQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mandates.list(query, user);
  }

  /** Asked by the screens of the six acts, so any of their own codes opens it. */
  @RequirePermissions(
    'rfq.create',
    'quotation.capture',
    'policy.issue',
    'endorsement.create',
    'claim.register',
    'claim.decision.record',
  )
  @Get('standing')
  standing(
    @Query() query: MandateStandingQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.warnings.standing(query, user);
  }

  @RequirePermissions('mandate.read')
  @Get('customers/:customerId')
  forCustomer(
    @Param('customerId') customerId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mandates.forCustomer(customerId, user);
  }

  @RequirePermissions('mandate.request')
  @Post()
  request(
    @Body() dto: RequestMandateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mandates.request(dto, user);
  }

  @RequirePermissions('mandate.request')
  @Post('signed-papers')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  recordPaper(
    @Body() dto: MandatePaperDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mandates.recordPaper(dto, file, user);
  }

  @RequirePermissions('mandate.read')
  @Get(':id/signed-paper')
  async paper(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const stored = await this.mandates.paper(id, user);
    response.set({
      'Content-Type': stored.contentType,
      'Content-Length': String(stored.byteSize),
      'Content-Disposition': attachmentDisposition(stored.fileName),
      'X-Content-Sha256': stored.sha256,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(stored.bytes);
  }

  @RequirePermissions('mandate.request')
  @Post(':id/link')
  sendAgain(
    @Param('id') id: string,
    @Body() dto: SendMandateLinkDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mandates.sendAgain(id, user, dto.evenIfArrived);
  }

  @RequirePermissions('mandate.request')
  @Post(':id/cancellation')
  @HttpCode(204)
  cancel(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.mandates.cancel(id, user);
  }

  @RequirePermissions('mandate.withdraw')
  @Post(':id/withdrawal')
  @HttpCode(204)
  withdraw(
    @Param('id') id: string,
    @Body() dto: WithdrawMandateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.mandates.withdraw(id, dto.note, user);
  }

  @RequirePermissions('mandate.request')
  @Post('warnings/:id/reason')
  @HttpCode(204)
  writeReason(
    @Param('id') id: string,
    @Body() dto: WriteMandateReasonDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.warnings.writeReason(id, dto.reason, user);
  }
}
