import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { BrokerRelationsService } from './broker-relations.service';
import {
  ByCustomerOptionalQuery,
  RecordAppointmentDto,
  RecordArrivalCompanyDto,
  RecordArrivalDto,
  RecordDepartureDto,
  RecordHeldPolicyDto,
} from './dto/broker-relations.dto';

/** The transport's own ceiling; the store's 2 MiB limit is answered by the service, in Arabic. */
const UPLOAD_TRANSPORT_MAX_BYTES = 8 * 1024 * 1024;

/**
 * MODULE 13 items 1, 2, 5 and 7 — a customer arriving from another broker, the policies he
 * holds through one, a customer leaving, and the sole-broker appointment letter.
 */
@ApiTags('broker-moves')
@Controller('broker-moves')
export class BrokerMoveController {
  constructor(private readonly relations: BrokerRelationsService) {}

  @RequirePermissions('broker-move.read', 'broker-move.manage')
  @Get()
  overview(
    @Query() query: ByCustomerOptionalQuery,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.overview(query, user);
  }

  @RequirePermissions('broker-move.manage')
  @Post('arrivals')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  recordArrival(
    @Body() dto: RecordArrivalDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.recordArrival(dto, file, user);
  }

  @RequirePermissions('broker-move.manage')
  @Patch('arrivals/:id/company')
  recordArrivalCompany(
    @Param('id') id: string,
    @Body() dto: RecordArrivalCompanyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.recordArrivalCompany(id, dto, user);
  }

  @RequirePermissions('broker-move.manage')
  @Post('held-policies')
  recordHeldPolicy(
    @Body() dto: RecordHeldPolicyDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.recordHeldPolicy(dto, user);
  }

  @RequirePermissions('broker-move.manage')
  @Post('departures')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  recordDeparture(
    @Body() dto: RecordDepartureDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.recordDeparture(dto, file, user);
  }

  @RequirePermissions('broker-move.manage')
  @Post('appointments')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: UPLOAD_TRANSPORT_MAX_BYTES, files: 1 },
    }),
  )
  recordAppointment(
    @Body() dto: RecordAppointmentDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relations.recordAppointment(dto, file, user);
  }

  @RequirePermissions('broker-move.read', 'broker-move.manage')
  @Get('papers/:documentId')
  async paper(
    @Param('documentId') documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const stored = await this.relations.movePaper(documentId, user);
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
