import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { clientIpForRecord } from '../../common/client-ip';
import { ApiTags } from '@nestjs/swagger';
import { BrokerLicenseService } from './broker-license.service';
import { CreateBrokerLicenseDto } from './dto/create-broker-license.dto';
import { RenewBrokerLicenseDto } from './dto/renew-broker-license.dto';
import {
  AttachRenewalProofDto,
  RecordRenewalRequestDto,
} from './dto/record-renewal-request.dto';
import { AddScopeBranchDto } from './dto/add-scope-branch.dto';
import { BrokerLicenseScopeService } from './broker-license-scope.service';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RecordRegulatoryActionDto } from './dto/record-regulatory-action.dto';

/**
 * Process 51/Part 7.1, restructured by Module 0 item (c) — this OFFICE's CBJ licence, as a SERIES
 * OF TERMS. `license.manage` (`[COMPLIANCE_OFFICER]`) gates every route, unchanged.
 *
 * NOT a singleton any more, and the correction matters: the id it used to be keyed by was the
 * table's PRIMARY KEY, so there was one licence row for the whole platform rather than one per
 * office. The second office to POST here collided on `BrokerLicense_pkey` and could never hold a
 * licence, while its own gate then read the absence as "not blocked".
 */
@ApiTags('compliance-risk')
@Controller('broker-license')
export class BrokerLicenseController {
  constructor(
    private readonly licenses: BrokerLicenseService,
    private readonly scope: BrokerLicenseScopeService,
  ) {}

  /* ---- Module 0 item (e): WHAT the office is licensed for ----
   *
   * On this controller and under `license.manage`, not a surface of their own: the scope IS
   * part of the licence record, and a separate permission would let an office grant the right
   * to describe a licence to somebody who cannot see it.
   */

  /** The current term's types, branches, and the art. 4/a capital assessment. */
  @RequirePermissions('license.manage')
  @Get('scope')
  getScope() {
    return this.scope.get();
  }

  /** Adds one licensed branch. 422 when it would give a sole establishment a second
   *  insurance type (art. 3/a) — a SERVICE-level refusal, because deciding it spans three
   *  tables and a CHECK sees one row of one. */
  @RequirePermissions('license.manage')
  @Post('scope')
  addScopeBranch(
    @Body() dto: AddScopeBranchDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.scope.addBranch(dto, user.id);
  }

  @RequirePermissions('license.manage')
  @Delete('scope/:id')
  removeScopeBranch(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.scope.removeBranch(id, user.id);
  }

  @RequirePermissions('license.manage')
  @Post()
  create(
    @Body() dto: CreateBrokerLicenseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.licenses.create(dto, user.id);
  }

  @RequirePermissions('license.manage')
  @Post('renew')
  renew(
    @Body() dto: RenewBrokerLicenseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.licenses.renew(dto, user.id);
  }

  /** Records that the renewal application for the NEXT term has been filed, against the current
   * term — art. 11 measures its 45-day deadline from that term's expiry. Write-once: the filing
   * date is what lateness is judged by, so a second call is a 409 rather than an overwrite. */
  @RequirePermissions('license.manage')
  @Post('renewal-requested')
  recordRenewalRequest(
    @Body() dto: RecordRenewalRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.licenses.recordRenewalRequest(dto, user.id);
  }

  /**
   * OWNER DECISION 242 — the proof of a filing that was noted without one, attached later, once.
   * `license.manage`, the code the filing itself is recorded under: attaching a document is
   * recording a fact, and no code is minted for it.
   */
  @RequirePermissions('license.manage')
  @Post('renewal-proof')
  attachRenewalProof(
    @Body() dto: AttachRenewalProofDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.licenses.attachRenewalProof(dto, user.id);
  }

  /** OWNER DECISION 242 — the filing proof of one term, opened from the licence's own screen. */
  @RequirePermissions('license.manage')
  @Get('terms/:id/renewal-proof')
  async renewalProof(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const paper = await this.licenses.openRenewalProof(id, user.id);
    response.set({
      'Content-Type': paper.contentType,
      'Content-Length': String(paper.byteSize),
      'Content-Disposition': attachmentDisposition(paper.fileName),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(paper.bytes);
  }

  /**
   * THE OFFICE RECORDS A DECISION THE REGULATOR TOOK — and this REPLACES `POST mark-lapsed`.
   *
   * That route took no body and flipped a two-value column, so a CBJ suspension was recorded as a
   * flag with no basis, no date, no decision reference and no letter. It is gone: a bare marker is
   * precisely the state `RegulatoryAction` exists to end, and keeping both would be two homes for
   * "has the regulator stopped this office".
   *
   * SAME PERMISSION, deliberately — `license.manage`, held by COMPLIANCE_OFFICER. Recording a CBJ
   * letter about the licence is the same act the lapse marker was standing in for, so no code is
   * minted and the catalogue does not move.
   *
   * Returns the STANDING after the act, so the caller sees what it changed to.
   */
  /**
   * 🔴 OWNER DECISION 128 — THE STANDING DECLARATION. Once per term, and the ONE route on this
   * controller that is NOT `license.manage`.
   *
   * `license-renewal.declare`, minted for this and held by NO role (decision 131). So an office
   * past its printed expiry issues nothing until its administrator grants the code and a holder
   * calls this once. **That is the decision working as intended** — the «جديدة» mark and the live
   * notification are how the administrator learns the code exists, and the refusal on every
   * issuance attempt names them.
   *
   * NOT `license.manage`, deliberately. That code already attaches the filing proof and no code
   * was minted for it — recording a document is recording a fact. This swears to one, and
   * decision 128 §3 asks for «حامل الصلاحية» rather than whoever may edit the licence record.
   */
  @RequirePermissions('license-renewal.declare')
  @Post('renewal-declaration')
  declareRenewalStanding(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    /*
     * THE NETWORK ADDRESS IS THREADED FROM THE REQUEST, never resolved deeper — the fourth of
     * the hardening elements `DeclaredAct` already carries (module-1 paper §٨, OWNER DECISION
     * 126), copied here because this record answers the same question: who swore what, when,
     * and from where. Only a controller holds the `Request`, and `clientIpForRecord` returns
     * NULL rather than the string 'unknown', because a RECORD must not claim an address it does
     * not have.
     */
    return this.licenses.declareRenewalStanding(
      user,
      clientIpForRecord(request),
    );
  }

  @RequirePermissions('license.manage')
  @Post('regulatory-actions')
  recordRegulatoryAction(
    @Body() dto: RecordRegulatoryActionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.licenses.recordRegulatoryAction(dto, user);
  }

  /** The current term AND the series. Does not 404 on an office with no licence: that is a real
   * state the screen must be able to render, and it is also the state that blocks new business. */
  @RequirePermissions('license.manage')
  @Get()
  get() {
    return this.licenses.get();
  }
}
