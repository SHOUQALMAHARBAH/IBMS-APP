import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ReferenceDataService } from './reference-data.service';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';

/**
 * MODULE 0-ب — the eight provider-maintained vocabularies, for the screens that offer them.
 *
 * ## THE GATE, AND WHY IT IS THIS ONE
 *
 * `provider.office.register` is the only capability that needs these lists today, so it is the gate
 * — the same call `/audit-trail/actors` made: a picker-support route is gated on the permissions of
 * the screens that use it, and inventing a code nobody else holds would be a checkbox that removes
 * nothing.
 *
 * It WILL need widening. Item (e) registers an insurance company from the same lists, and an office
 * correcting its own address will need the city list. When that happens the gate becomes an ANY-OF,
 * which is a one-line decision then rather than a code invented now against a caller that does not
 * exist — the rule `permission-enforcement.inventory.spec.ts` enforces.
 */
@ApiTags('provider')
@Controller('reference-data')
export class ReferenceDataController {
  constructor(private readonly reference: ReferenceDataService) {}

  @RequirePermissions('provider.office.register')
  @Get()
  all() {
    return this.reference.all();
  }

  /**
   * 🔴 THE BANKS ALONE, FOR A BROKER -- owner decision 197 ruling 4, message 71 item 8.
   *
   * `/payment-channels` asks which bank a channel is held at, and that field was FREE TEXT because
   * the eight-list route above carries a PROVIDER code a broker does not hold. Decision 170 ruling
   * 1: the screen's own permission opens the list the screen needs.
   *
   * ## THE GATE IS THAT SCREEN'S OWN THREE CODES, AS AN ANY-OF
   *
   * `payment-channel.read` is the one a reader who only LOOKS holds, and `create`/`deactivate` are
   * the acts -- a holder of any of the three is on that screen, and the screen cannot work without
   * naming a bank. ⛔ NO CODE IS MINTED and no role is granted anything: this is a route widening
   * in the shape ruling 2 allows.
   *
   * ⛔ AND IT IS A SECOND ROUTE RATHER THAN A WIDER GATE ON `all()` -- see `banks()` in the service
   * for the argument. Ruling 3 bounds a widened route to what the picker DISPLAYS, and `all()`
   * answers with eight vocabularies where this picker shows one.
   *
   * ⚠️ `route-role-reach.spec.ts` pins the admitted set BY NAME, because «who can read the office's
   * bank register» is the kind of answer a count cannot hold.
   */
  @RequirePermissions(
    'payment-channel.read',
    'payment-channel.create',
    'payment-channel.deactivate',
  )
  @Get('banks')
  banks() {
    return this.reference.banks();
  }

  /**
   * THE GOVERNORATES, FOR THE SCREEN THAT QUALIFIES A PROSPECT — message 74 row 7c.
   *
   * ⛔ Gated on the same two codes as the size bands, for the same reason, and ⛔ no code is minted.
   * ⚠️ No `descriptionAr`: a governorate's name IS the value, and ruling 3 bounds a widened route
   * to what the picker displays — unlike the size bands, whose description carries the one sentence
   * that list exists for.
   */
  @RequirePermissions('prospect.read', 'prospect.create')
  @Get('cities')
  cities() {
    return this.reference.cities();
  }

  /**
   * 🔴 THE SIZE BANDS, FOR THE SCREEN THAT QUALIFIES A PROSPECT — message 74 row 7b.
   *
   * The same shape as `banks()` above and for the same reason: `/prospects/new` cannot work without
   * naming a size band, and `all()` answers with nine vocabularies where this picker shows one.
   *
   * ⛔ NO CODE IS MINTED and no role is granted anything. `prospect.create` is the act this screen
   * performs and `prospect.read` is what a reader who only looks holds — an any-of over the two,
   * which is the widening ruling 2 allows.
   *
   * ⚠️ AND IT CARRIES `descriptionAr`, UNLIKE `banks()`. Each band's description is where it says
   * that its THRESHOLD belongs to Central Bank circular 2513/3/28 and not to us — so dropping the
   * field to match the sibling would drop the one sentence this list exists to carry.
   */
  @RequirePermissions('prospect.read', 'prospect.create')
  @Get('business-sizes')
  businessSizes() {
    return this.reference.businessSizes();
  }

  /**
   * 🔴 THE CURRENCIES, FOR THE PANEL THAT CAPTURES A QUOTATION — message 74 row 7e.
   *
   * ⛔ GATED ON THE QUOTATION PANEL'S OWN TWO ACTS, NOT ON `quotation.read`. The field only exists
   * inside the capture/revise form, and that form is drawn for a holder of `quotation.capture` or
   * `quotation.negotiate` — a reader who may only LOOK at quotations never meets the box, so
   * admitting them here would widen the route past anything that reads it. Decision 170 ruling 1
   * opens the list the screen needs; ruling 3 bounds it to what the picker DISPLAYS.
   *
   * ⚠️ `route-role-reach.spec.ts` PINS THE ADMITTED SET BY NAME, and measured it is EXACTLY ONE
   * seeded role — the plant that widened this decorator to `quotation.read` is named there.
   *
   * ⛔ No code is minted and no role is granted anything.
   */
  @RequirePermissions('quotation.capture', 'quotation.negotiate')
  @Get('currencies')
  currencies() {
    return this.reference.currencies();
  }

  /**
   * 🔴 THE COUNTRIES, FOR EVERY SCREEN THAT ASKS A NATIONALITY — message 74 row 7f.
   *
   * ⚠️ THE ANY-OF SPANS TWO SCREENS, which is the first of these picker routes to do so.
   * `customer.create` is the onboarding wizard's act and `customer.update` is the
   * identifier-correction panel's; both ask the SAME question of the SAME table, and splitting
   * them into two routes would be two answers to «which countries exist» — the thing ruling 3
   * bounds a route to displaying, not a reason to serve one list twice.
   *
   * ⛔ `customer.read` IS NOT HERE. A reader who may only LOOK at a customer never meets
   * either field, so admitting them would widen the route past anything that reads it — the
   * `currencies` call, one row up.
   *
   * ⛔ No code is minted and no role is granted anything; the admitted set is pinned by name
   * in `route-role-reach.spec.ts`.
   */
  @RequirePermissions('customer.create', 'customer.update')
  @Get('countries')
  countries() {
    return this.reference.countries();
  }

  /**
   * 🔴 THE LOSS CAUSES, FOR THE FORM THAT NOTIFIES A CLAIM — message 74 row 7g.
   *
   * ⛔ `claim.notify` ALONE, which is narrower than the sibling routes and deliberately so: the
   * field is on the notification form and nowhere else, so there is no reader of this list who
   * does not hold the act. Decision 170 ruling 1 opens the list the screen needs — it does not
   * open it to everybody who can read a claim.
   *
   * ⛔ No code is minted and no role is granted anything.
   */
  @RequirePermissions('claim.notify')
  @Get('loss-causes')
  lossCauses() {
    return this.reference.lossCauses();
  }

  /**
   * 🔴 THE DECLINE REASONS — message 74 row 7h.
   *
   * ⛔ `rfq.insurer.update` ALONE, the `claim.notify` call: recording an insurer's response is
   * that code's act, and the field exists on no other screen. A reader who may only LOOK at a
   * quote request never meets it.
   *
   * ⛔ No code is minted and no role is granted anything; the admitted set is pinned by name.
   */
  @RequirePermissions('rfq.insurer.update')
  @Get('decline-reasons')
  declineReasons() {
    return this.reference.declineReasons();
  }

  /**
   * 🔴 THE RATING AGENCIES AND THEIR SCALES — message 74 row 7i.
   *
   * ⛔ `insurer.update` ALONE. The two pickers are on the insurer EDIT panel, which only a holder
   * of that code is shown; `insurer.read` would admit every reader of the directory to a list
   * nothing on their screen asks for.
   *
   * ⛔ No code is minted and no role is granted anything; the admitted set is pinned by name.
   */
  @RequirePermissions('insurer.update')
  @Get('rating-scales')
  ratingScales() {
    return this.reference.ratingScales();
  }
}
