import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConsumes } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { MoveComplaintLevelDto } from './dto/complaint-register.dto';
import { CombinedDutyDeclarationDto } from '../../common/dto/combined-duty-declaration.dto';
import { ApiTags } from '@nestjs/swagger';
import { ComplaintService } from './complaint.service';
import { ComplaintAcknowledgementService } from './complaint-acknowledgement.service';
import { CreateComplaintDto } from './dto/create-complaint.dto';
import { AssignComplaintDto } from './dto/assign-complaint.dto';
import { ComplaintActionDto } from './dto/complaint-action.dto';
import { ResolveComplaintDto } from './dto/resolve-complaint.dto';
import { EscalateComplaintDto } from './dto/escalate-complaint.dto';
import { ListComplaintsQueryDto } from './dto/list-complaints-query.dto';
import { DocumentLanguageQueryDto } from '../document-generation/dto/document-language-query.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * Process 42 (backlog Part C #42, Domain E) — Complaints Management. Log a
 * complaint (optionally against a disputed claim), assign / work / resolve it,
 * escalate it to the Insurance Dispute Resolution Committee when it cannot be
 * resolved internally, and close it — closure needs a **mandatory supervisor
 * sign-off** (`complaint.close` / MANAGER, a different user than the resolver).
 *
 *   - `complaint.log`      — log / assign / start / add-action / resolve / read
 *     (`[SALES, CLAIMS, FINANCE, COMPLIANCE, MANAGER]`)
 *   - `complaint.escalate` — `[MANAGER, COMPLIANCE]`
 *   - `complaint.close`    — `[MANAGER]`
 *
 * The global `PermissionsGuard` + `@CurrentUser` cover it — no `AuthModule`
 * import.
 */
@ApiTags('customer-service')
@Controller('complaints')
export class ComplaintController {
  constructor(
    private readonly complaints: ComplaintService,
    private readonly acknowledgements: ComplaintAcknowledgementService,
  ) {}

  @RequirePermissions('complaint.log')
  @Post()
  create(
    @Body() dto: CreateComplaintDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaints.create(dto, user.id);
  }

  @RequirePermissions('complaint.log')
  @Get()
  list(@Query() query: ListComplaintsQueryDto) {
    return this.complaints.list(query);
  }

  @RequirePermissions('complaint.log')
  @Get(':id')
  get(@Param('id') id: string) {
    return this.complaints.get(id);
  }

  // Part F item #7 — bilingual complaint-acknowledgement PDF. Generated
  // on demand and streamed back, not persisted (no object storage exists
  // anywhere in this app to persist it into — a user-scoped decision to
  // keep this item's scope to document generation itself). Same
  // `complaint.log` permission as `get()` above — reading a complaint's
  // acknowledgement is a read, not a new capability.
  @RequirePermissions('complaint.log')
  @Get(':id/acknowledgement')
  @Header('Content-Type', 'application/pdf')
  async acknowledgement(
    @Param('id') id: string,
    @Query() query: DocumentLanguageQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StreamableFile> {
    const { buffer, fileName } = await this.acknowledgements.generate(
      id,
      query.language,
      user.organizationId,
    );
    return new StreamableFile(buffer, {
      disposition: `attachment; filename="${fileName}"`,
    });
  }

  @RequirePermissions('complaint.log')
  @Post(':id/assign')
  assign(
    @Param('id') id: string,
    @Body() dto: AssignComplaintDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaints.assign(id, dto.responsibleEmployeeUserId, user.id);
  }

  @RequirePermissions('complaint.log')
  @Post(':id/start')
  start(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.complaints.start(id, user.id);
  }

  @RequirePermissions('complaint.log')
  @Post(':id/actions')
  addAction(
    @Param('id') id: string,
    @Body() dto: ComplaintActionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaints.addAction(id, dto, user.id);
  }

  @RequirePermissions('complaint.log')
  @Post(':id/resolve')
  resolve(
    @Param('id') id: string,
    @Body() dto: ResolveComplaintDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaints.resolve(id, dto, user.id);
  }

  @RequirePermissions('complaint.escalate')
  @Post(':id/escalate')
  escalate(
    @Param('id') id: string,
    @Body() dto: EscalateComplaintDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaints.escalate(id, dto, user.id);
  }

  @RequirePermissions('complaint.close')
  @Post(':id/close')
  close(
    @Param('id') id: string,
    @Body() dto: CombinedDutyDeclarationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaints.close(id, user.id, dto.combinedDutyReason);
  }

  /*
   * MODULE 12 item 2 — the complaint goes up a level (art. 15/س). On `complaint.escalate`,
   * which is the code that already says «this complaint leaves the person handling it»; no
   * code is added for it. One file at most, read by its content.
   */
  @RequirePermissions('complaint.escalate')
  @Post(':id/level-moves')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 8 * 1024 * 1024, files: 1 },
    }),
  )
  moveLevel(
    @Param('id') id: string,
    @Body() dto: MoveComplaintLevelDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.complaints.moveLevel(id, dto, file, user.id);
  }

  @RequirePermissions('complaint.log')
  @Get(':id/level-moves/:moveId/paper')
  async levelMovePaper(
    @Param('id') id: string,
    @Param('moveId') moveId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const stored = await this.complaints.levelMovePaper(id, moveId, user.id);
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
