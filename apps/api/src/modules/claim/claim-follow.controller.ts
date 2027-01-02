import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Put,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { ClaimFollowService } from './claim-follow.service';
import {
  ClaimCompanyPackageDto,
  ClaimPapersAskedDto,
  ClaimPapersCompleteDto,
  ReassignClaimDto,
  RecordClaimAdjusterDto,
  RecordCompanyDecisionDto,
  ReopenClaimDto,
  SendClaimToCompanyDto,
  TellClaimCustomerDto,
  UploadClaimPaperDto,
} from './dto/claim-follow.dto';
import { MandateWarningService } from '../mandate/mandate-warning.service';

/*
 * The transport ceiling, above the store's own 2 MiB on purpose: a file between the two reaches
 * the service and is refused in ARABIC with its named code, where multer's own refusal is an
 * English 413 nobody words (the cover note's rule, module 6).
 */
const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;

/**
 * MODULE 10 — the routes that FOLLOW a claim, each under its own claim id.
 *
 * ⚠️ A second controller on the `claims` prefix, in its own file (one `@Controller` per file).
 * Every route here has a segment AFTER `:id`, so none can be taken by `GET /claims/:id`.
 */
@ApiTags('claims')
@Controller('claims')
export class ClaimFollowController {
  constructor(
    private readonly follow: ClaimFollowService,
    private readonly mandates: MandateWarningService,
  ) {}

  /** The claim record on one page: the claim, the company's period, the papers, the reference. */
  @RequirePermissions('claim.read')
  @Get(':id/file')
  file(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.follow.file(id, user);
  }

  @RequirePermissions('claim.register')
  @Post(':id/sent')
  async sent(
    @Param('id') id: string,
    @Body() dto: SendClaimToCompanyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const saved = await this.follow.sendToCompany(id, dto, user);
    await this.mandates.recordAct(
      'SEND_CLAIM',
      saved.id,
      dto.mandateReason,
      user,
    );
    return saved;
  }

  @RequirePermissions('claim.document')
  @Post(':id/papers-asked')
  papersAsked(
    @Param('id') id: string,
    @Body() dto: ClaimPapersAskedDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.papersAsked(id, dto, user);
  }

  @RequirePermissions('claim.document')
  @Post(':id/papers-complete')
  papersComplete(
    @Param('id') id: string,
    @Body() dto: ClaimPapersCompleteDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.papersComplete(id, dto, user);
  }

  @RequirePermissions('claim.document')
  @Post(':id/papers')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  uploadPaper(
    @Param('id') id: string,
    @Body() dto: UploadClaimPaperDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.uploadPaper(id, dto, file, user);
  }

  /** ⛔ A medical paper is refused here unless the reader holds its own code — in the service. */
  @RequirePermissions('claim.read')
  @Get(':id/papers/:paperId/file')
  async paperFile(
    @Param('id') id: string,
    @Param('paperId') paperId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const stored = await this.follow.paperFile(id, paperId, user);
    response.set({
      'Content-Type': stored.contentType,
      'Content-Length': String(stored.byteSize),
      'Content-Disposition': attachmentDisposition(stored.fileName),
      'X-Content-Sha256': stored.sha256,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(stored.bytes);
  }

  /**
   * ط٢٠٢ — the chosen papers of the claim in one locked zip, for whoever sends the claim to the
   * company. The password is answered once, in this body alone.
   */
  @RequirePermissions('claim.register')
  @Post(':id/company-package')
  @Header('Cache-Control', 'no-store')
  companyPackage(
    @Param('id') id: string,
    @Body() dto: ClaimCompanyPackageDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.companyPackage(id, dto.paperIds, user);
  }

  @RequirePermissions('claim.decision.record')
  @Post(':id/company-decisions')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  async recordDecision(
    @Param('id') id: string,
    @Body() dto: RecordCompanyDecisionDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const saved = await this.follow.recordDecision(id, dto, file, user);
    // The mandate matters only when the money passes through the office (decision 225/3).
    if (dto.decision !== 'REFUSED' && dto.moneyThroughOffice === true) {
      await this.mandates.recordAct(
        'CLAIM_APPROVED',
        saved.id,
        dto.mandateReason,
        user,
      );
    }
    return saved;
  }

  @RequirePermissions('claim.read')
  @Get(':id/company-decisions/:decisionId/paper')
  async decisionPaper(
    @Param('id') id: string,
    @Param('decisionId') decisionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const stored = await this.follow.decisionPaperFile(id, decisionId, user);
    response.set({
      'Content-Type': stored.contentType,
      'Content-Length': String(stored.byteSize),
      'Content-Disposition': attachmentDisposition(stored.fileName),
      'X-Content-Sha256': stored.sha256,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(stored.bytes);
  }

  @RequirePermissions('claim.customer.inform')
  @Post(':id/customer-notices')
  tellCustomer(
    @Param('id') id: string,
    @Body() dto: TellClaimCustomerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.tellCustomer(id, dto, user);
  }

  /** Decision 231 — on the code that closes: whoever may close may open again, with a reason. */
  @RequirePermissions('claim.close')
  @Post(':id/reopening')
  reopen(
    @Param('id') id: string,
    @Body() dto: ReopenClaimDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.reopen(id, dto, user);
  }

  @RequirePermissions('claim.reassign')
  @Post(':id/responsible')
  reassign(
    @Param('id') id: string,
    @Body() dto: ReassignClaimDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.reassign(id, dto, user);
  }

  @RequirePermissions('claim.adjuster.record')
  @Put(':id/adjuster')
  recordAdjuster(
    @Param('id') id: string,
    @Body() dto: RecordClaimAdjusterDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.follow.recordAdjuster(id, dto, user);
  }
}
