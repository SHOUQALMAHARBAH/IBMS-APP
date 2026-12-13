import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ConsentTextService } from './consent-text.service';
import { PublishConsentTextDto } from './dto/publish-consent-text.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

/**
 * 🔴 OWNER DECISION 189 — THE OFFICE'S OWN CONSENT TEXT.
 *
 * TWO ROUTES AND TWO DIFFERENT CODES, which is the whole of her ruling 4's shape.
 *
 * ## THE READ IS ON `consent.manage`, THE WRITE ON `consent-text.publish`
 *
 * ⛔ AND THAT IS NOT A LOOSENING OF THE READ. The consent TEXT is the thing a customer is shown
 * before they consent, so whoever captures a consent must be able to display it — gating the read
 * on the publish code would mean an officer able to take a consent and unable to show the data
 * subject what they are consenting to, which is not a narrower product but a broken one.
 *
 * MEASURED, 3 December 2026: `consent.manage` reaches CLAIMS_OFFICER, DATA_PROTECTION_OFFICER,
 * PLACEMENT_TECHNICAL_OFFICER and SALES_RELATIONSHIP_OFFICER — the four roles that take consents at
 * a touchpoint — and `consent-text.publish` reached NOBODY.
 *
 * 🔴 THAT LAST CLAUSE WENT STALE AND THE READ HAD TO FOLLOW IT — OWNER DECISION 199 RULING 2,
 * ITEM 9. Decision 196 granted `consent-text.publish` to the office administrator in the two demo
 * offices' seed, and that role does NOT hold `consent.manage` — so the one reader who can publish
 * the office's consent text was refused the screen that publishes it, and would have been refused
 * this read even if the screen had let them in.
 *
 * ⟶ The READ is an ANY-OF: `consent.manage` OR `consent-text.publish`. Decision 170 ruling 1 —
 * the screen's own permission opens the screen's own read. ⛔ Still a ROUTE widening and NEVER a
 * grant: nobody gains a code here, and the four capture roles are untouched.
 *
 * ⛔ AND THE WRITE IS NOT WIDENED. Publishing stays `consent-text.publish` alone, so the four
 * capture roles still cannot change what a customer is shown.
 */
@ApiTags('pdpl')
@Controller('consent-text')
export class ConsentTextController {
  constructor(private readonly texts: ConsentTextService) {}

  /**
   * The version in force and the whole series.
   *
   * ⚠️ ONE ROUTE FOR BOTH, because the office's own screen needs both at one instant — a series
   * whose newest row is not the one reported in force is a screen contradicting itself — and the
   * capture surface simply reads `inForce` and ignores the rest.
   *
   * ⛔ NO FILTERS AND NO PAGING. A consent text's series is one row per edit by one office, which
   * is a handful; paging it would be a mechanism with nothing to govern.
   */
  @RequirePermissions('consent.manage', 'consent-text.publish')
  @Get()
  read() {
    return this.texts.read();
  }

  /**
   * Publish the next version — which is what «editing» the text IS (her ruling 3).
   *
   * ⛔ A BARE `POST` AND NOT A `PUT /:id`: there is no shape in which a caller addresses an
   * existing version, because an existing version cannot be changed.
   */
  @RequirePermissions('consent-text.publish')
  @Post()
  publish(
    @Body() dto: PublishConsentTextDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.texts.publish(dto, user);
  }
}
