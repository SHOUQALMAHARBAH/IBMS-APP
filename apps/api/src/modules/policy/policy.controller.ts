import {
  Body,
  Controller,
  Get,
  HttpCode,
  Header,
  Param,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PolicyService } from './policy.service';
import { PolicyCheckingService } from './policy-checking.service';
import { PolicyDeliveryService } from './policy-delivery.service';
import { PolicyScheduleSummaryDocumentService } from './policy-schedule-summary-document.service';
import { CertificateOfInsuranceDocumentService } from './certificate-of-insurance-document.service';
import { PlacePolicyDto } from './dto/place-policy.dto';
import {
  CorrectIssuedCoverDto,
  RecordPolicyIssuanceDto,
} from './dto/record-policy-issuance.dto';
import { AttachPolicyDocumentsDto } from './dto/attach-policy-documents.dto';
import { RecordPolicyCheckingDto } from './dto/record-policy-checking.dto';
import { RecordPolicyDeliveryDto } from './dto/record-policy-delivery.dto';
import { AcknowledgeReceiptDto } from './dto/acknowledge-receipt.dto';
import { ListPoliciesQueryDto } from './dto/list-policies-query.dto';
import { DocumentLanguageQueryDto } from '../document-generation/dto/document-language-query.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { DiscardDto } from '../../common/dto/discard.dto';
import type { AuthenticatedUser } from '../auth/auth.types';
import { POLICY_SEARCH_CODES } from '../../common/picker-search.config';
import { SearchPoliciesDto } from '../../common/picker-search.dto';
import { MandateWarningService } from '../mandate/mandate-warning.service';

/** Process 18-19 — Policy Placement & Issuance (backlog Part C #18-19, Domain
 * B). Create the `Policy` from an accepted Opportunity and set its inception
 * date, then record the insurer-issued policy / schedule / documents / premium
 * invoice and move it to `ISSUED`. See policy.service.ts for the rules.
 * Frontend: the "Policy" section on apps/web/app/(app)/opportunities/[id]/. */
@ApiTags('policies')
@Controller('policies')
export class PolicyController {
  constructor(
    private readonly policies: PolicyService,
    private readonly policyChecking: PolicyCheckingService,
    private readonly policyDelivery: PolicyDeliveryService,
    private readonly policyDocuments: PolicyScheduleSummaryDocumentService,
    private readonly certificateDocuments: CertificateOfInsuranceDocumentService,
    private readonly mandates: MandateWarningService,
  ) {}

  @RequirePermissions('policy.create')
  @Post()
  place(@Body() dto: PlacePolicyDto, @CurrentUser() user: AuthenticatedUser) {
    return this.policies.place(dto, user);
  }

  /**
   * THE POLICY PICKER's source. Gated on ANY OF `POLICY_SEARCH_CODES`.
   *
   * That list is the union of the permissions of the screens that type a `policyId`, per the owner's
   * rule — and the rule exists because the opposite shipped twice, most sharply when
   * `GET /employees/search` was gated on `employee.national-id.reveal` and an Executive therefore could
   * not find an employee on the employee performance screen. `PermissionsGuard` ORs its codes, so the
   * spread is exactly "any one of these is enough".
   *
   * Declared BEFORE any `:id` route so `search` is never parsed as an id.
   */
  @RequirePermissions(...POLICY_SEARCH_CODES)
  @Get('search')
  searchForPicker(
    @Query() query: SearchPoliciesDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.searchForPicker(query, user);
  }

  @RequirePermissions('policy.read')
  @Get()
  list(
    @Query() query: ListPoliciesQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.list(query, user);
  }

  // `getDetail`, not `get`: the detail read carries the coverage the client AGREED to, which the
  // policy quality check's form prefills from (message 60 §1). Deliberately not on the paginated
  // list, where it would be one extra query per row — see `PolicyDetailView`'s own docblock.
  @RequirePermissions('policy.read')
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.policies.getDetail(id, user);
  }

  // Part F item #7 — bilingual policy-schedule-summary PDF. Generated on
  // demand and streamed back, not persisted (no object storage exists
  // anywhere in this app). Same `policy.read` permission and the SAME
  // visibility rule as get() above — PolicyScheduleSummaryDocumentService
  // .generate() goes through PolicyService.getByIdWithCustomer, never
  // the repository directly. A 422 (not 403/404) means the policy is
  // visible but not yet issued — there is no coverage schedule yet.
  @RequirePermissions('policy.read')
  @Get(':id/document')
  @Header('Content-Type', 'application/pdf')
  async document(
    @Param('id') id: string,
    @Query() query: DocumentLanguageQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StreamableFile> {
    const { buffer, fileName } = await this.policyDocuments.generate(
      id,
      query.language,
      user,
    );
    return new StreamableFile(buffer, {
      disposition: `attachment; filename="${fileName}"`,
    });
  }

  // Part F item #7 — bilingual certificate-of-insurance PDF, the 6th and
  // final of the 6 named document types. Same permission, visibility read
  // (PolicyService.getByIdWithCustomer) and `schedules.length === 0` ->
  // 422 data-availability gate as document() above — a genuinely
  // DIFFERENT content shape (short proof-of-coverage, no premium/tax
  // figures), not the same schedule-summary content under a new heading.
  @RequirePermissions('policy.read')
  @Get(':id/certificate')
  @Header('Content-Type', 'application/pdf')
  async certificate(
    @Param('id') id: string,
    @Query() query: DocumentLanguageQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StreamableFile> {
    const { buffer, fileName } = await this.certificateDocuments.generate(
      id,
      query.language,
      user,
    );
    return new StreamableFile(buffer, {
      disposition: `attachment; filename="${fileName}"`,
    });
  }

  /** Module 7 items 9 and 13 — what is missing and what it resembles, before it is issued. Writes nothing. */
  @RequirePermissions('policy.issue')
  @HttpCode(200)
  @Post(':id/issuance/check')
  checkIssuance(
    @Param('id') id: string,
    @Body() dto: RecordPolicyIssuanceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.checkIssuance(id, dto, user);
  }

  /** Module 7 item 14 — the lists the issued cover is chosen from: the quotation's own, for this line. */
  @RequirePermissions('policy.issue', 'policy.check', 'endorsement.create')
  @Get(':id/issuance-lists')
  issuanceLists(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.issuanceLists(id, user);
  }

  /** Record the insurer-issued policy: number, issued premium, opening
   * coverage schedule, issued documents. Drives PLACEMENT_CONFIRMED ->
   * ISSUED through the workflow engine. */
  @RequirePermissions('policy.issue')
  @Post(':id/issuance')
  async recordIssuance(
    @Param('id') id: string,
    @Body() dto: RecordPolicyIssuanceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const saved = await this.policies.recordIssuance(id, dto, user);
    await this.mandates.recordAct(
      'ISSUE_POLICY',
      saved.id,
      dto.mandateReason,
      user,
    );
    return saved;
  }

  /** The insurer put its document right after the check found a difference; the check is then made again. */
  @RequirePermissions('policy.issue')
  @Post(':id/issuance/correction')
  correctIssuedCover(
    @Param('id') id: string,
    @Body() dto: CorrectIssuedCoverDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.correctIssuedCover(id, dto, user);
  }

  /** Attach documents to the policy's electronic Insurance File (Part 4.2)
   * at any lifecycle stage — used when certificates / an endorsement
   * template / the wording PDF arrive separately. */
  @RequirePermissions('document.create')
  @Post(':id/documents')
  attachDocuments(
    @Param('id') id: string,
    @Body() dto: AttachPolicyDocumentsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.attachDocuments(id, dto, user);
  }

  /** Process 20 — the mandatory maker/checker quality-control check: a
   * line-by-line comparison of Requested Coverage vs the issued policy
   * schedule. The checker must not be the officer who placed the cover; a
   * discrepancy drives the policy to `DISCREPANCY` (blocking Delivery) and
   * auto-logs a Professional Indemnity risk event. */
  @RequirePermissions('policy.check')
  @Post(':id/checking')
  check(
    @Param('id') id: string,
    @Body() dto: RecordPolicyCheckingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policyChecking.check(id, dto, user);
  }

  /** Process 21 — record that the issued policy document was delivered to the
   * client (`method` / `recipient` / `deliveredAt`). Drives `VERIFIED →
   * DELIVERED`. */
  @RequirePermissions('policy.deliver')
  @Post(':id/delivery')
  recordDelivery(
    @Param('id') id: string,
    @Body() dto: RecordPolicyDeliveryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policyDelivery.recordDelivery(id, dto, user);
  }

  /** Process 21 — record the client's confirmation of receipt. Stamps
   * `DeliveryRecord.receiptAcknowledgedAt` and best-effort advances the
   * policy `DELIVERED → ACTIVE`. */
  @RequirePermissions('policy.deliver')
  @Post(':id/delivery/acknowledge-receipt')
  acknowledgeReceipt(
    @Param('id') id: string,
    @Body() dto: AcknowledgeReceiptDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policyDelivery.acknowledgeReceipt(id, dto, user);
  }
  /**
   * Mark this policy as raised in error. Terminal, reason mandatory, and refused once the policy has been
   * issued — the record stays either way.
   *
   * ONE permission code, not two. `PermissionsGuard` ORs what it is given, so
   * `@RequirePermissions('policy.discard', 'policy.create')` would let a holder of EITHER through alone,
   * which is the opposite of the intent.
   */
  @RequirePermissions('policy.discard')
  @Post(':id/discard')
  discard(
    @Param('id') id: string,
    @Body() dto: DiscardDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.policies.discard(id, dto, user);
  }
}
