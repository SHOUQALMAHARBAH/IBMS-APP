import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import type { Response } from 'express';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { PlacementFollowUpService } from './placement-follow-up.service';
import { IssueLetterDto } from './dto/placement-follow-up.dto';

class LettersQuery {
  @IsUUID()
  opportunityId!: string;
}

/** 🔴 OWNER DECISION 212 — the acceptance and apology letters, after the customer agrees. */
@ApiTags('quotation-letters')
@Controller('quotation-letters')
export class QuotationLetterController {
  constructor(private readonly followUp: PlacementFollowUpService) {}

  @RequirePermissions(
    'insurance-application.read',
    'insurance-application.manage',
  )
  @Get()
  list(@Query() query: LettersQuery, @CurrentUser() user: AuthenticatedUser) {
    return this.followUp.listLetters(query.opportunityId, user);
  }

  @RequirePermissions('insurance-application.manage')
  @Post()
  issue(@Body() dto: IssueLetterDto, @CurrentUser() user: AuthenticatedUser) {
    return this.followUp.issueLetter(dto, user);
  }

  @RequirePermissions(
    'insurance-application.read',
    'insurance-application.manage',
  )
  @Get(':id/file')
  async file(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const built = await this.followUp.letterFile(id, user);
    response.set({
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Length': String(built.bytes.length),
      'Content-Disposition': attachmentDisposition(built.fileName),
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(built.bytes);
  }
}
