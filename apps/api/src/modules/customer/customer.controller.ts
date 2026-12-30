import { ReachesBlockedRecords } from '../record-life/reaches-blocked-records.decorator';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { attachmentDisposition } from '../../common/content-disposition.util';
import { CustomerService } from './customer.service';
import { RecordFileService } from './record-file.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerContactDto } from './dto/update-customer-contact.dto';
import { CorrectCustomerIdentifiersDto } from './dto/correct-customer-identifiers.dto';
import { ListCustomersQueryDto } from './dto/list-customers-query.dto';
import { SearchCustomersDto } from './dto/search-customers.dto';
import { CUSTOMER_SEARCH_CODES } from '../../common/picker-search.config';
import {
  CheckDuplicateNameDto,
  RecordAbandonedDuplicateDto,
} from './dto/duplicate-name.dto';
import { CreateUboDto } from './dto/create-ubo.dto';
import { NoBeneficialOwnerReasonDto } from './dto/no-beneficial-owner-reason.dto';
import {
  CreateCustomerDocumentDto,
  OpenIdentityPaperDto,
  SayCustomerPaperKindDto,
} from './dto/create-customer-document.dto';
import { RevealFieldDto } from './dto/reveal-field.dto';
import { SaveOnboardingDraftDto } from './dto/save-onboarding-draft.dto';
import { OnboardingDraftService } from './onboarding-draft.service';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/** Process 3-4 — Customer Acquisition/Onboarding. Frontend:
 * apps/web/app/(app)/customers/ (KYC wizard + list/profile screens). KYC
 * lifecycle actions (submit/screen/approve/reject) live in
 * kyc.controller.ts, not here — this controller is the Customer/UBO/
 * customer-scoped-Document surface only. */
@ApiTags('customers')
@Controller('customers')
export class CustomerController {
  constructor(
    private readonly customers: CustomerService,
    /* Owner decisions 182/183 — the record-file read behind the counted tabs and the journey. */
    private readonly recordFiles: RecordFileService,
    /* MESSAGE 74 ROW 1 — the onboarding wizard's half-filled form, so a step is saved as she goes. */
    private readonly onboardingDrafts: OnboardingDraftService,
  ) {}

  @RequirePermissions('customer.create')
  @Post()
  create(
    @Body() dto: CreateCustomerDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.create(dto, user);
  }

  /**
   * FINDING a customer is not READING one — so the list has its own code.
   *
   * This was gated on `customer.360-view.read`, the same code as `@Get(':id')` below, because no narrower
   * customer read existed. Measured consequence: PLACEMENT/CLAIMS/FINANCE hold `interaction.log` and could
   * not list customers, and the two administrator roles hold `customer.bulk-import` and could not see a
   * customer after importing hundreds.
   *
   * Widening `customer.360-view.read` instead would have been one line and would have handed those roles the
   * history, programmes, risk profiles, UBO register and reveal endpoint. Every other route in this
   * controller keeps `customer.360-view.read`.
   */
  @RequirePermissions('customer.read')
  @Get()
  list(
    @Query() query: ListCustomersQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.list(query, user);
  }

  /**
   * The ONE FIELD that finds a named customer — the owner's decision of 2026-10-01.
   *
   * Every screen needing a customer showed a search box AND a separate select below it: correct, and not
   * practical. One field now completes names as somebody types, and it carries the four anti-browsing
   * conditions the owner set for the employee search, applied to customers because a field that
   * completes names is closer to a directory by nature.
   *
   * ## Why a second route rather than `?search=` on the list
   *
   * `GET /customers` has an unfiltered mode and must keep it — it is a paged register somebody browses
   * on purpose. The conditions are the opposite of that, so they live on their own route, exactly as
   * `GET /employees/search` stands beside `GET /employees`. One route per intent.
   *
   * The RESULT is narrower than a list row — see `CustomerSearchResultView`.
   *
   * Declared BEFORE `@Get(':id')` so `search` is never parsed as a customer id — the same ordering
   * `GET /employees/search` needs and says so.
   *
   * ## The gate: WIDENED 2026-10-02, and the first version was wrong
   *
   * This shipped gated on `customer.read` alone, with a comment arguing that finding a customer is the
   * same act as listing one. Right for nine of the ten roles that need it and wrong for the one whose
   * screen it matters most to: **the DATA_PROTECTION_OFFICER holds `dsr.log` and NOT `customer.read`**,
   * and `/dsr` — logging a data-subject request against a named customer — is theirs. So the field
   * built to stop every screen showing a search box AND a select was unusable by the DPO the day after
   * it shipped.
   *
   * Found by `scripts/measurements/picker-route-reachability.mjs`, which is the measurement behind the
   * owner's rule that a picker's route is gated on ANY OF the permissions of the screens that use it.
   * See `common/picker-search.config.ts` for that rule and for the other instance of it.
   */
  @ReachesBlockedRecords(
    'only a search for his data rights finds him; every other search leaves him out',
  )
  @RequirePermissions(...CUSTOMER_SEARCH_CODES)
  @Get('search')
  search(
    @Query() query: SearchCustomersDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.search(query, user);
  }

  /**
   * LAYER 1 of duplicate prevention: is there already a customer with this person's name?
   *
   * Gated on `customer.create`, NOT on `customer.read`. The two gates differ because the question
   * differs: this route exists only to be called from the create form, and a reader who cannot create a
   * customer has no use for it. Gating it on the read would hand the ordered-key lookup — which answers
   * "is this exact person on the book" — to every role that may browse the register, which is a narrower
   * version of the directory problem the search route was built to close.
   *
   * Declared BEFORE `@Get(':id')` for the same reason `search` is.
   */
  @RequirePermissions('customer.create')
  @Get('duplicate-name-check')
  checkDuplicateName(
    @Query() query: CheckDuplicateNameDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.checkDuplicateName(query.legalName, user);
  }

  /**
   * THE OTHER HALF OF THE MEASUREMENT: the officer saw the warning and did not create the customer.
   *
   * A separate route because there is no create to hang it on — which is the whole point. The warning
   * working leaves no customer row, so a field on the create body could never record it, and without
   * this route the measurement would count only the times the warning was ignored. That number read
   * alone says the warning is useless when it may be the opposite.
   */
  @RequirePermissions('customer.create')
  @Post('duplicate-name-abandoned')
  recordAbandonedDuplicate(
    @Body() body: RecordAbandonedDuplicateDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.recordAbandonedDuplicate(body, user.id);
  }

  /*
   * ═══════════════════════════════════════════════════════════════════════════════════════════
   * MESSAGE 74 ROW 1 — THE ONBOARDING WIZARD'S DRAFT. «each step saved as she goes».
   *
   * ⚠️ ALL THREE ARE DECLARED BEFORE `@Get(':id')`, which is this controller's own established
   * ordering rule and is load-bearing here: `onboarding-draft` would otherwise be parsed as a
   * customer id, and the reader would get «this customer does not exist» about a draft.
   *
   * ⛔ NO NEW PERMISSION CODE. Drafting a customer IS creating one, interrupted — so all three ride
   * on `customer.create`, the code the create route itself carries. A second code would put a
   * control behind a grant nobody has made, which is decision 131's mechanism used as an obstacle.
   *
   * ⚠️ AND THE DRAFT IS THE CALLER'S OWN. Every method resolves the row from the SESSION's user id,
   * never from a path or a body — so there is no route here that can name somebody else's draft,
   * and none that needs an id at all.
   */

  @RequirePermissions('customer.create')
  @Get('onboarding-draft')
  readOnboardingDraft(@CurrentUser() user: AuthenticatedUser) {
    return this.onboardingDrafts.read(user);
  }

  /**
   * `PUT`, not `PATCH`: the wizard sends its WHOLE state on every save, which is what makes «each
   * step saved as she goes» a single statement rather than a merge the two sides can disagree
   * about. A patch shape would need every field to distinguish «not sent» from «cleared».
   */
  @RequirePermissions('customer.create')
  @Put('onboarding-draft')
  saveOnboardingDraft(
    @Body() dto: SaveOnboardingDraftDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.onboardingDrafts.save(user, dto);
  }

  @RequirePermissions('customer.create')
  @Delete('onboarding-draft')
  discardOnboardingDraft(@CurrentUser() user: AuthenticatedUser) {
    return this.onboardingDrafts.discard(user);
  }

  /**
   * IMPROVEMENTS § 3.14 — the first write to a customer record other than its creation.
   *
   * `customer.update` gates exactly the three fields that trigger no screening. The identifier fields are
   * refused by the DTO, because changing one is a screening event under the AMLU rules and ships with the
   * re-screening mechanism: https://amlu.gov.jo/EN/Pages/Frequently_Asked_Questions
   */
  /**
   * Correct a customer's DATE OF BIRTH or NATIONALITY — the owner's narrow strike of her own
   * 2026-09-28 deferral (2026-10-28). INDIVIDUAL customers only.
   *
   * ## THE SAME PERMISSION AS THE CONTACT CORRECTION, AND THAT IS A DECISION
   *
   * `customer.update` gates both. No code is minted, for the reason the org-unit reactivate route
   * records one batch earlier: correcting a customer's record is ONE capability, and a second code
   * would let an office grant the power to fix a phone number while withholding the power to fix a
   * date of birth — a split nobody asked for, on a path whose whole purpose is answering a statutory
   * correction request. What separates the two is not who may call them but what each one DOES: this
   * one demands a written reason, records the before and the after, and re-screens.
   *
   * ## WHY A SEPARATE ROUTE RATHER THAN TWO MORE FIELDS ON `PATCH :id`
   *
   * Because `UpdateCustomerContactDto` being a three-field class IS the first of the three layers
   * that keep the other six identifiers uneditable (the 2026-09-28 deferral's safety condition 1).
   * Widening it would retire that layer for `legalName`, the four name parts, `nationalId` and
   * `registrationNumber` as well — all of which the owner's strike deliberately leaves in place.
   *
   * Declared ABOVE `@Patch(':id')` so the more specific path is registered first.
   */
  @RequirePermissions('customer.update')
  @Patch(':id/identifiers')
  correctIdentifiers(
    @Param('id') id: string,
    @Body() dto: CorrectCustomerIdentifiersDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.correctIdentifiers(id, dto, user);
  }

  /** The open correction requests one of the two corrections above may be answering. Its own route
   * under the corrector's code, because the requests themselves are `dsr.log`'s. */
  @RequirePermissions('customer.update')
  @Get(':id/correction-requests')
  openCorrectionRequests(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.openCorrectionRequests(id, user);
  }

  @RequirePermissions('customer.update')
  @Patch(':id')
  updateContactDetails(
    @Param('id') id: string,
    @Body() dto: UpdateCustomerContactDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.updateContactDetails(id, dto, user);
  }

  /**
   * `GET /customers/:id/file` — owner decisions 182 and 183.
   *
   * The counted tabs, the journey bar, the ONE next step, and the responsible employee's NAME.
   *
   * ⚠️ DECLARED BEFORE `@Get(':id')`, which is this controller's own established ordering rule —
   * `search` and `duplicate-name-check` carry the same note. A route declared after it would have
   * `file` parsed as a customer id.
   *
   * ⛔ GATED ON THE SCREEN'S OWN CODE AND NO NEW ONE. `customer.360-view.read` is what
   * `@Get(':id')` below asks for, so this read opens exactly when the file it decorates does —
   * and each TAB inside is gated again, on the permission guarding the screen ITS records live
   * on, which is owner message 65 §5's standing rule.
   */
  @RequirePermissions('customer.360-view.read')
  @Get(':id/file')
  file(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.recordFiles.forCustomer(user, id);
  }

  @RequirePermissions('customer.360-view.read')
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.customers.get(id, user);
  }

  @RequirePermissions('customer.360-view.read')
  @Post(':id/reveal-field')
  revealField(
    @Param('id') id: string,
    @Body() dto: RevealFieldDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.revealField(id, dto, user);
  }

  @RequirePermissions('ubo.record')
  @Post(':id/ubos')
  addUbo(
    @Param('id') id: string,
    @Body() dto: CreateUboDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.addUbo(id, dto, user);
  }

  /**
   * MODULE 12 leftovers (decision 234/2) — the written reason a company has no beneficial owner.
   * Under the code that records an owner: it is the same question, answered the other way.
   */
  @RequirePermissions('ubo.record')
  @Post(':id/no-beneficial-owner-reason')
  recordNoBeneficialOwnerReason(
    @Param('id') id: string,
    @Body() dto: NoBeneficialOwnerReasonDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.recordNoBeneficialOwnerReason(id, dto.reason, user);
  }

  @RequirePermissions('customer.360-view.read')
  @Get(':id/ubos')
  listUbos(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.customers.listUbos(id, user);
  }

  @RequirePermissions('kyc.capture')
  @Post(':id/documents')
  addDocument(
    @Param('id') id: string,
    @Body() dto: CreateCustomerDocumentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.addDocument(id, dto, user);
  }

  @RequirePermissions('customer.360-view.read')
  @Get(':id/documents')
  listDocuments(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.listDocuments(id, user);
  }

  @RequirePermissions('customer.360-view.read')
  @Get(':id/documents/:documentId/content')
  async openDocument(
    @Param('id') id: string,
    @Param('documentId') documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const paper = await this.customers.openDocument(id, documentId, user);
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
   * MODULE 8 (decision 241/6) — an identity card or a passport. The route asks what reading the file
   * asks; the service adds the code the national number itself needs, and takes the written reason
   * from the BODY: an address is kept in the log.
   */
  @RequirePermissions('customer.360-view.read')
  @Post(':id/documents/:documentId/reveal')
  async revealDocument(
    @Param('id') id: string,
    @Param('documentId') documentId: string,
    @Body() dto: OpenIdentityPaperDto,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const paper = await this.customers.revealDocument(
      id,
      documentId,
      dto.reason,
      user,
    );
    response.set({
      'Content-Type': paper.contentType,
      'Content-Length': String(paper.byteSize),
      'Content-Disposition': attachmentDisposition(paper.fileName),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(paper.bytes);
  }

  /** What a paper is: said where nobody has said, or corrected. The service decides which way needs the code. */
  @RequirePermissions('kyc.capture', 'customer.national-id.reveal')
  @Post(':id/documents/:documentId/kind')
  sayDocumentKind(
    @Param('id') id: string,
    @Param('documentId') documentId: string,
    @Body() dto: SayCustomerPaperKindDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customers.sayDocumentKind(id, documentId, dto.kind, user);
  }
}
