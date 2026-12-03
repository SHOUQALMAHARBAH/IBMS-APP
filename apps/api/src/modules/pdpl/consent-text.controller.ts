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
 * a touchpoint — and `consent-text.publish` reaches NOBODY, by her ruling 4 and decision 131.
 *
 * ⚠️ SO ON DAY ONE EVERY OFFICE CAN READ (and finds nothing) AND NONE CAN PUBLISH. Decision 173's
 * rows 28 and 29 are the words for exactly that state, and the «جديدة» mark plus the live
 * notification are how an administrator learns the control that ends it exists.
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
  @RequirePermissions('consent.manage')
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
