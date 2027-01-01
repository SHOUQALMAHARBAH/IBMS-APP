import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CombinedDutyDeclarationDto } from '../../common/dto/combined-duty-declaration.dto';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { generated } from '../regulatory-returns/regulatory-shared';
import {
  AddSubProcessorDto,
  DecideVendorAssessmentDto,
  ObjectToSubProcessorDto,
  RecordVendorReviewDto,
  SaveVendorAssessmentDto,
  VendorContractDto,
  VendorDisposalChecksDto,
  VendorPaperDto,
} from './dto/vendor-relationship.dto';
import { VendorAssessmentService } from './vendor-assessment.service';
import { VendorRelationshipService } from './vendor-relationship.service';

@ApiTags('supporting-operations')
@Controller('vendors/:id')
export class VendorRelationshipController {
  constructor(
    private readonly relationship: VendorRelationshipService,
    private readonly assessments: VendorAssessmentService,
  ) {}

  @RequirePermissions('vendor.read')
  @Get('relationship')
  get(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.relationship.get(id, actor);
  }

  @RequirePermissions('vendor.update')
  @Post('assessments')
  saveAssessment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SaveVendorAssessmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assessments.save(id, dto, actor);
  }

  @RequirePermissions('dpa.approve')
  @Post('assessments/:assessmentId/decision')
  decideAssessment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
    @Body() dto: DecideVendorAssessmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.assessments.decide(id, assessmentId, dto, actor);
  }

  @RequirePermissions('vendor.update')
  @Patch('contract')
  setContract(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VendorContractDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.relationship.setContract(id, dto, actor);
  }

  @RequirePermissions('vendor.update')
  @Patch('disposal-checks')
  setDisposalChecks(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VendorDisposalChecksDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.relationship.setDisposalChecks(id, dto, actor);
  }

  @RequirePermissions('vendor.update')
  @Post('annual-review')
  recordReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordVendorReviewDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.relationship.recordReview(id, dto, actor);
  }

  @RequirePermissions('vendor.update')
  @Post('sub-processors')
  addSubProcessor(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddSubProcessorDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.relationship.addSubProcessor(id, dto, actor);
  }

  @RequirePermissions('dpa.approve')
  @Post('sub-processors/:subId/approve')
  approveSubProcessor(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('subId', ParseUUIDPipe) subId: string,
    @Body() dto: CombinedDutyDeclarationDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.relationship.approveSubProcessor(
      id,
      subId,
      dto.combinedDutyReason,
      actor,
    );
  }

  @RequirePermissions('dpa.approve', 'vendor.update')
  @Post('sub-processors/:subId/object')
  objectToSubProcessor(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('subId', ParseUUIDPipe) subId: string,
    @Body() dto: ObjectToSubProcessorDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.relationship.objectToSubProcessor(id, subId, dto.reason, actor);
  }

  @RequirePermissions('vendor.update')
  @Post('sub-processors/:subId/end')
  endSubProcessor(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('subId', ParseUUIDPipe) subId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.relationship.endSubProcessor(id, subId, actor);
  }

  @RequirePermissions('vendor.deactivate')
  @Post('return-proof')
  fileReturnProof(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: VendorPaperDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.relationship.fileReturnProof(id, dto.paperId, actor);
  }

  @RequirePermissions('vendor.read')
  @Get('return-proof')
  async returnProof(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return generated(await this.relationship.returnProof(id, actor), response);
  }
}
