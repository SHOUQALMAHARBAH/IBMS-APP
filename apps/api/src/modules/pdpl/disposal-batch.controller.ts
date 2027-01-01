import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { streamed } from '../regulatory-returns/regulatory-shared';
import { IssueCertificateDto } from './dto/destruction-certificate.dto';
import { CombinedDutyDeclarationDto } from '../../common/dto/combined-duty-declaration.dto';
import { ApiTags } from '@nestjs/swagger';
import { DisposalBatchService } from './disposal-batch.service';
import type { DisposalBatchView } from './disposal-batch.config';
import { ErasureLedgerService } from '../record-life/erasure-ledger.service';
import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';
import {
  CancelDisposalItemDto,
  CreateDisposalBatchDto,
} from './dto/create-disposal-batch.dto';
import { ListDisposalBatchesQueryDto } from './dto/list-disposal-batches-query.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { RequireStepUp } from '../auth/decorators/require-step-up.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * M06 — the dual-control disposal workflow. `retention.dispose.nominate`
 * (Manager, the maker) gates nominate/manager-approve; `retention.dispose.
 * approve` (DPO, the checker) gates dpo-approve/execute/issue the
 * certificate/close. Reads accept either permission — a Manager checking
 * on a batch they nominated needs to see it too.
 */
@ApiTags('pdpl')
@ReachesBlockedRecords('it erases blocked files and names them')
@Controller('disposal-batches')
export class DisposalBatchController {
  constructor(
    private readonly disposalBatches: DisposalBatchService,
    private readonly ledger: ErasureLedgerService,
  ) {}

  @RequirePermissions('retention.dispose.nominate')
  @Post()
  nominate(
    @Body() dto: CreateDisposalBatchDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.view(this.disposalBatches.nominate(dto, user), user);
  }

  /** Before `:id`, so that «due» is never read as a batch. */
  @RequirePermissions('retention.dispose.nominate')
  @Get('due')
  due(@CurrentUser() user: AuthenticatedUser) {
    return this.disposalBatches.due(user.organizationId);
  }

  /**
   * OWNER DECISION 242/1 — the leads who never became customers and may be offered today. Before `:id`.
   * The same code as the customers' list: the same person names both on the same batch.
   */
  @RequirePermissions('retention.dispose.nominate')
  @Get('due-leads')
  dueLeads(@CurrentUser() user: AuthenticatedUser) {
    return this.disposalBatches.dueLeads(user.organizationId);
  }

  /** The boxes of the office's own PRIV-FRM-10, and the parties that may have destroyed it. Before `:id`. */
  @RequirePermissions('retention.dispose.approve')
  @Get('certificate-form')
  certificateForm() {
    return this.disposalBatches.certificateForm();
  }

  /**
   * What the officer is told before the list: whether the list of erased ids leaves the database, so that
   * a restored copy brings nobody back, and how many orders of a court stop every erasure today.
   */
  @RequirePermissions('retention.dispose.nominate', 'retention.dispose.approve')
  @Get('erased-list')
  async erasedList(@CurrentUser() user: AuthenticatedUser) {
    const [list, holdsOnEveryone] = await Promise.all([
      this.ledger.standing(),
      this.disposalBatches.holdsOnEveryone(user.organizationId),
    ]);
    return { ...list, holdsOnEveryone };
  }

  @RequirePermissions('retention.dispose.nominate', 'retention.dispose.approve')
  @Get()
  async list(
    @Query() query: ListDisposalBatchesQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const rows = await this.disposalBatches.list(query, user.id);
    return rows.map((row) => forReader(row, user));
  }

  @RequirePermissions('retention.dispose.nominate', 'retention.dispose.approve')
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.view(this.disposalBatches.get(id, user.id), user);
  }

  @RequirePermissions('retention.dispose.nominate')
  @Post(':id/manager-approve')
  managerApprove(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.view(this.disposalBatches.managerApprove(id, user.id), user);
  }

  /**
   * ROW 68 — STEP-UP. Added 2026-11-06 (module 0-c batch 6b). The decorator's second named case.
   *
   * THE DPO HALF AND NOT THE MANAGER HALF, stated because the omission would otherwise read as an
   * oversight. Disposal is dual control — a Department Manager nominates, the DPO approves — and
   * these two approvals are not the same act: the manager's advances a nomination, the DPO's is the
   * authorisation that permits records to be destroyed, which is the irreversible one. Step-up is a
   * re-authentication in front of an irreversible act, and putting one in front of both halves
   * would train the pair to answer it twice per batch, which is how a prompt stops being read.
   */
  @RequirePermissions('retention.dispose.approve')
  @RequireStepUp()
  @Post(':id/dpo-approve')
  dpoApprove(
    @Param('id') id: string,
    @Body() dto: CombinedDutyDeclarationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.disposalBatches.dpoApprove(id, user.id, dto.combinedDutyReason);
  }

  @RequirePermissions('retention.dispose.approve')
  @Post(':id/execute')
  execute(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.disposalBatches.execute(id, user.id);
  }

  /** Either half may change its mind (owner decision 240/2), so either code opens it. */
  @RequirePermissions('retention.dispose.nominate', 'retention.dispose.approve')
  @Post(':id/items/:itemId/cancel')
  cancelItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: CancelDisposalItemDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.view(
      this.disposalBatches.cancelItem(id, itemId, dto.reason, user.id),
      user,
    );
  }

  @RequirePermissions('retention.dispose.approve')
  @Post(':id/certificate')
  issueCertificate(
    @Param('id') id: string,
    @Body() dto: IssueCertificateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.disposalBatches.issueCertificate(id, dto, user.id);
  }

  /** PRIV-STD-03, 6.5 — the second employee, whichever half of the disposal he holds. */
  @RequirePermissions('retention.dispose.nominate', 'retention.dispose.approve')
  @Post(':id/certificate/sign')
  signCertificate(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.view(this.disposalBatches.signCertificate(id, user.id), user);
  }

  /** What the outside party that destroyed it wrote. */
  @RequirePermissions('retention.dispose.nominate', 'retention.dispose.approve')
  @Get(':id/vendor-certificate')
  async vendorCertificate(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    return streamed(
      await this.disposalBatches.vendorCertificate(id, user.id),
      response,
    );
  }

  @RequirePermissions('retention.dispose.approve')
  @Post(':id/close')
  close(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.disposalBatches.close(id, user);
  }

  private async view(
    batch: Promise<DisposalBatchView>,
    user: AuthenticatedUser,
  ): Promise<DisposalBatchView> {
    return forReader(await batch, user);
  }
}

/** The count of old audit rows is the approver's alone (owner decision 240/1). */
function forReader(
  view: DisposalBatchView,
  user: AuthenticatedUser,
): DisposalBatchView {
  if (user.permissions.has('retention.dispose.approve')) return view;
  return {
    ...view,
    items: view.items.map((i) => ({ ...i, oldAuditRowsRemaining: null })),
  };
}
