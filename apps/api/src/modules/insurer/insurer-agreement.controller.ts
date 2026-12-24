import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { IsString, Length } from 'class-validator';
import { Transform } from 'class-transformer';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { InsurerAgreementService } from './insurer-agreement.service';
import { RecordInsurerAgreementDto } from './dto/record-insurer-agreement.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * MODULE 5 PART 1 — THE OFFICE'S AGREEMENT WITH AN INSURER (owner decision 211).
 *
 * SINGULAR — `/agreement`, not `/agreements` — and the path is the decision: «سجل واحد لكل
 * شركة». There is one agreement per company; what multiplies is its VERSIONS, which the read
 * returns as `history`. So there is no `:agreementId` route: nothing addresses an old version to
 * change it, because nothing may.
 *
 * ## THE TWO CODES ARE NEW, AND HELD BY NO ROLE IN ANY REAL OFFICE (her answer 6)
 *
 * `insurer-agreement.read` and `insurer-agreement.manage`. The read admits the manage code too:
 * a person who may change the terms may see them, and refusing the screen's own reader its own
 * record is decision 170's defect.
 *
 * ## ⛔ THE COMMISSION RATE IS NOT SERVED HERE, TO ANYBODY (her answer 7)
 *
 * See `insurer-agreement.config.ts`. The rates stay on `GET /commission/agreements`, behind the
 * codes that route has always asked for.
 */
/**
 * «بسبب مكتوب» (owner decision 217). Trimmed BEFORE it is measured, so three spaces are not a
 * reason; the floor is three characters because the decision asks for a reason, not for a length.
 */
class AgreementSuspensionDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(3, 1000)
  reason!: string;
}

/** See `office-insurer-form.controller.ts` for why the transport limit sits above the store's. */
const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;

@ApiTags('insurer')
@Controller('insurers/:insurerId/agreement')
export class InsurerAgreementController {
  constructor(private readonly agreements: InsurerAgreementService) {}

  @RequirePermissions('insurer-agreement.read', 'insurer-agreement.manage')
  @Get()
  read(@Param('insurerId') insurerId: string) {
    return this.agreements.read(insurerId);
  }

  @RequirePermissions('insurer-agreement.manage')
  @Post()
  record(
    @Param('insurerId') insurerId: string,
    @Body() dto: RecordInsurerAgreementDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.agreements.record(insurerId, dto, user.id);
  }

  @RequirePermissions('insurer-agreement.manage')
  @Post('suspend')
  suspend(
    @Param('insurerId') insurerId: string,
    @Body() dto: AgreementSuspensionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.agreements.setSuspension(insurerId, true, dto.reason, user.id);
  }

  @RequirePermissions('insurer-agreement.manage')
  @Post('lift-suspension')
  liftSuspension(
    @Param('insurerId') insurerId: string,
    @Body() dto: AgreementSuspensionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.agreements.setSuspension(insurerId, false, dto.reason, user.id);
  }

  @RequirePermissions('insurer-agreement.manage')
  @Post('signed-copy')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  attachSignedCopy(
    @Param('insurerId') insurerId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.agreements.attachSignedCopy(insurerId, file, user.id);
  }

  /** «downloadable by whoever may read the agreement» — the same two codes as the read. */
  @RequirePermissions('insurer-agreement.read', 'insurer-agreement.manage')
  @Get('rows/:rowId/signed-copy')
  async signedCopy(
    @Param('insurerId') insurerId: string,
    @Param('rowId') rowId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const stored = await this.agreements.signedCopy(insurerId, rowId);
    response.set({
      'Content-Type': stored.contentType,
      'Content-Length': String(stored.byteSize),
      'Content-Disposition': attachmentDisposition(stored.fileName),
      'X-Content-Sha256': stored.sha256,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(stored.bytes);
  }
}
