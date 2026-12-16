import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { CombinedDutyDeclarationDto } from '../../common/dto/combined-duty-declaration.dto';
import { ApiTags } from '@nestjs/swagger';
import { RecommendationService } from './recommendation.service';
import { RecommendationReportDocumentService } from './recommendation-report-document.service';
import { DraftRecommendationDto } from './dto/draft-recommendation.dto';
import { DiscloseConflictOfInterestDto } from './dto/disclose-conflict-of-interest.dto';
import { ListRecommendationsQueryDto } from './dto/list-recommendations-query.dto';
import { DocumentLanguageQueryDto } from '../document-generation/dto/document-language-query.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { DiscardDto } from '../../common/dto/discard.dto';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RATIONALE_REASONS } from './recommendation-reasons';

/** Process 16 — Broker Recommendation (backlog Part C #16, Domain B). Draft
 * the documented recommendation, gate it on a senior-officer approval above
 * the Opportunity's configurable premium threshold, and require a
 * conflict-of-interest disclosure before it can be sent to the client. See
 * recommendation.service.ts for the rules. Frontend: the "Broker
 * recommendation" section on apps/web/app/(app)/opportunities/[id]/. */
@ApiTags('recommendations')
@Controller('recommendations')
export class RecommendationController {
  constructor(
    private readonly recommendations: RecommendationService,
    private readonly documents: RecommendationReportDocumentService,
  ) {}

  /**
   * 🔴 THE SIX READY LISTS — owner decision 167 ruling 12, message 74 row 7k.
   *
   * ⛔ SERVED RATHER THAN MIRRORED IN THE WEB DICTIONARY. The api already renders these words:
   * `recommendation-report.template.ts` holds `FACTOR_LABELS` with its own `en`/`ar` pair for the
   * document a CLIENT is sent, so a copy in the dictionary would make the document and the screen
   * two homes for one sentence — and the first reworded one would send a client a reason the
   * broker did not see when they picked it.
   *
   * ⛔ `recommendation.draft` ALONE: the lists exist on the drafting form and nowhere else, so a
   * reader who may only READ a recommendation never meets them. No code minted, no grant.
   */
  @RequirePermissions('recommendation.draft')
  @Get('rationale-reasons')
  rationaleReasons() {
    return RATIONALE_REASONS;
  }

  @RequirePermissions('recommendation.draft')
  @Post()
  draft(
    @Body() dto: DraftRecommendationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recommendations.draft(dto, user);
  }

  @RequirePermissions('recommendation.read')
  @Get()
  list(
    @Query() query: ListRecommendationsQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recommendations.list(query, user);
  }

  @RequirePermissions('recommendation.read')
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.recommendations.get(id, user);
  }

  // Part F item #7 — bilingual recommendation-report PDF. Generated on
  // demand and streamed back, not persisted (no object storage exists
  // anywhere in this app). Same `recommendation.read` permission as
  // get() above, PLUS a business-state gate (422) the service itself
  // enforces — the SAME blockedFromSend check send() uses, a deliberate
  // user-confirmed decision: this document must not be generatable
  // while a required approval or COI disclosure is still outstanding.
  @RequirePermissions('recommendation.read')
  @Get(':id/document')
  @Header('Content-Type', 'application/pdf')
  async document(
    @Param('id') id: string,
    @Query() query: DocumentLanguageQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StreamableFile> {
    const { buffer, fileName } = await this.documents.generate(
      id,
      query.language,
      user,
    );
    return new StreamableFile(buffer, {
      disposition: `attachment; filename="${fileName}"`,
    });
  }

  /** Senior-officer approval (maker/checker: never the drafter). Only valid
   * when the recommendation is above the Opportunity's target threshold. */
  @RequirePermissions('recommendation.approve')
  @Post(':id/approve')
  approve(
    @Param('id') id: string,
    @Body() dto: CombinedDutyDeclarationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recommendations.approve(id, dto, user);
  }

  /** Record the mandatory conflict-of-interest disclosure (acknowledger
   * must differ from the drafter). Only valid when the recommendation was
   * flagged. */
  @RequirePermissions('conflict-of-interest.disclose')
  @Post(':id/conflict-of-interest-disclosure')
  disclose(
    @Param('id') id: string,
    @Body() dto: DiscloseConflictOfInterestDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recommendations.discloseConflictOfInterest(id, dto, user);
  }

  /** Send to the client — refused while an approval or a COI disclosure is
   * outstanding. */
  @RequirePermissions('recommendation.send')
  @Post(':id/send')
  send(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.recommendations.send(id, user);
  }
  /**
   * Mark this recommendation as raised in error. Terminal, reason mandatory, and refused once the recommendation has been
   * sent to the client — the record stays either way.
   *
   * ONE permission code, not two. `PermissionsGuard` ORs what it is given, so
   * `@RequirePermissions('recommendation.discard', 'recommendation.create')` would let a holder of EITHER through alone,
   * which is the opposite of the intent.
   */
  @RequirePermissions('recommendation.discard')
  @Post(':id/discard')
  discard(
    @Param('id') id: string,
    @Body() dto: DiscardDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recommendations.discard(id, dto, user);
  }
}
