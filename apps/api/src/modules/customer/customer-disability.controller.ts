import {
  Body,
  Controller,
  Get,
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
import { attachmentDisposition } from '../../common/content-disposition.util';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CustomerDisabilityService } from './customer-disability.service';
import {
  RecordDisabilityDto,
  UploadMedicalReportDto,
} from './dto/customer-disability.dto';

/** What the transport accepts before the service answers with the real limit in Arabic. */
const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;

/** MODULE 3 ITEM 5. One permission for the whole of it, and no other code opens any of it. */
@ApiTags('customers')
@Controller('customers')
export class CustomerDisabilityController {
  constructor(private readonly disabilities: CustomerDisabilityService) {}

  @RequirePermissions('customer.disability.manage')
  @Get(':id/disability')
  read(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.disabilities.read(id, user);
  }

  @RequirePermissions('customer.disability.manage')
  @Put(':id/disability')
  record(
    @Param('id') id: string,
    @Body() dto: RecordDisabilityDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.disabilities.record(id, dto, user);
  }

  @RequirePermissions('customer.disability.manage')
  @Post(':id/disability/report-seen')
  reportSeen(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.disabilities.reportSeen(id, user);
  }

  @RequirePermissions('customer.disability.manage')
  @Post(':id/disability/report')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  storeReport(
    @Param('id') id: string,
    @Body() dto: UploadMedicalReportDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.disabilities.storeReport(id, file, dto.correctionReason, user);
  }

  @RequirePermissions('customer.disability.manage')
  @Get(':id/disability/report')
  async openReport(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const report = await this.disabilities.openReport(id, user);
    response.set({
      'Content-Type': report.contentType,
      'Content-Length': String(report.bytes.byteLength),
      'Content-Disposition': attachmentDisposition(report.fileName),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(report.bytes);
  }
}
