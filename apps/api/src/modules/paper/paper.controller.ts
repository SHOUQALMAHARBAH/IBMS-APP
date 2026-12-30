import {
  Controller,
  Delete,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { PaperService } from './paper.service';

/** Above the store's own 2 MiB, so an ordinary large file reaches the service and is told why. */
const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;

/**
 * One paper, uploaded before the act that files it. The codes are exactly those of the acts that
 * name a paper, so whoever may file one may send one, and nobody else.
 */
@ApiTags('papers')
@Controller('papers')
export class PaperController {
  constructor(private readonly papers: PaperService) {}

  @RequirePermissions(
    'kyc.capture',
    'policy.issue',
    'document.create',
    // The written notice that changes a life beneficiary.
    'endorsement.create',
    'license.manage',
    'provider.office.register',
    'provider.insurer.register',
    // OWNER DECISION 242 — the business-continuity plan's own document.
    'bcp-dr.manage',
    // OWNER DECISION 242/4 — the signed consent paper, beside the consent.
    'consent.manage',
    // OWNER DECISION 242/5 — the paper an officer from outside the office signed.
    'dpia-assessment.sign',
    // MODULE 18 item 4 — the insurer's renewal notice, as it arrived.
    'renewal.notice.record',
    // MODULE 19, PART 2 — papers that cross between an office and a company.
    'rfq.insurer.update',
    'gate.policy.issue',
  )
  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.papers.upload(file, user);
  }

  /** A paper chosen by mistake. Only the sender's own, and only while it is unfiled. */
  @RequirePermissions(
    'kyc.capture',
    'policy.issue',
    'document.create',
    // The written notice that changes a life beneficiary.
    'endorsement.create',
    'license.manage',
    'provider.office.register',
    'provider.insurer.register',
    // OWNER DECISION 242 — the business-continuity plan's own document.
    'bcp-dr.manage',
    // OWNER DECISION 242/4 — the signed consent paper, beside the consent.
    'consent.manage',
    // OWNER DECISION 242/5 — the paper an officer from outside the office signed.
    'dpia-assessment.sign',
    // MODULE 18 item 4 — the insurer's renewal notice, as it arrived.
    'renewal.notice.record',
    // MODULE 19, PART 2 — papers that cross between an office and a company.
    'rfq.insurer.update',
    'gate.policy.issue',
  )
  @Delete(':id')
  discard(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.papers.discard([id], user.id);
  }
}
