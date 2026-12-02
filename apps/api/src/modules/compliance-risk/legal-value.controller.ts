import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CorrectInstrumentValueDto } from './dto/correct-instrument-value.dto';
import { DeclareInstrumentValueDto } from './dto/declare-instrument-value.dto';
import { DeclareLegalValueDto } from './dto/declare-legal-value.dto';
import { LegalValueService } from './legal-value.service';

/**
 * THE LEGAL-VALUES TABLE OVER HTTP — module 1, OWNER DECISION 123.
 *
 * NO SCREEN SHIPS IN THIS BATCH (message 35 §6): every string a person would read goes to the
 * owner as a table first. These routes exist because decision 123's criteria 1, 2, 6 and 7 are
 * about what an office account may and may not do, and a criterion with no path cannot be planted
 * against.
 *
 * ## THE TWO CODES ARE SEPARATE, AND SEPARATE FROM EVERY ACT THE VALUE GOVERNS
 *
 * The module paper's §٤.١ states the rule the other way round and it applies here: *whoever can
 * act is not thereby able to declare*. A placement officer who sends quote requests works under
 * art. 15/d's ceiling every day and must not be able to move it.
 *
 * Neither code is granted to any role by the seed (`roles: []`). Who holds them is the office's
 * edit to its own roles — the standing rule that no role is granted a new code so a screen works.
 */
@ApiTags('legal-values')
@Controller('legal-values')
export class LegalValueController {
  constructor(private readonly legalValues: LegalValueService) {}

  /**
   * Every value in force today — the provider's and this office's together, which is what the
   * tenant extension's declared read-widening is for.
   */
  @RequirePermissions('legal-value.read')
  @Get()
  list() {
    return this.legalValues.listInForce(new Date());
  }

  /**
   * The whole dated history for one code, newest window first.
   *
   * Not only the row in force: an old transaction was computed at the value in force on ITS day,
   * and an inspector asking *what did this office apply in March* needs the row that answered then.
   */
  @RequirePermissions('legal-value.read')
  @Get(':code/history')
  history(@Param('code') code: string) {
    return this.legalValues.history(code);
  }

  /**
   * DECLARE a value for this office — decision 123's three conditions, the first of which is this
   * route's own permission.
   *
   * APPEND, never edit: the current row is closed at the new row's effective date and a new row is
   * inserted, in one transaction.
   */
  @RequirePermissions('legal-value.declare')
  @Post()
  declare(
    @Body() dto: DeclareLegalValueDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.legalValues.declare(dto, user);
  }

  // ───────────────────────────────────────────────────────────────────────────────────────────
  // 🔴 OWNER DECISION 135 — THE PROVIDER'S THREE ROUTES.
  //
  // «بنعمل صلاحية واحدة بتكون مع الادمن هو الي بيضيف القيمة الجديدة … و بيمشي عليها المكتب زي ما
  // كان ماشي ع القديمة. احنا ليش بدنا نصيب الكود خلص.»
  //
  // ⚠️ THEY SIT ON THIS CONTROLLER RATHER THAN IN `modules/provider/`, and that is deliberate:
  // every one of them reads and writes `LegalValue`, whose repository, dating rule and
  // one-owner-per-code refusal live here. A second controller would be a second place that knows
  // how this table is appended to — and `declare` above and `declareInstrument` below differ by
  // exactly which half of decision 123 they serve, which a reader can only see side by side.
  //
  // ⛔ ALL THREE CARRY `provider.legal-value.declare`, INCLUDING THE READ. That looks like a
  // write code gating a read and it is the right call: the read is of the WHOLE dated history
  // including corrected rows, which is the correction screen's own working set and is the only
  // place a mistyped figure is visible. An office reads instrument figures through
  // `legal-value.read` on `GET /legal-values`, which is in force rows only.
  // ───────────────────────────────────────────────────────────────────────────────────────────

  /**
   * Every instrument row with its whole history — decision 173 rows 1–4's table.
   *
   * ⛔ Not «in force today»: her columns include «انتهى العمل به في» and row 4 is a mark on a row
   * that was CORRECTED, so a screen reading only current rows could render neither.
   */
  @RequirePermissions('provider.legal-value.declare')
  @Get('instrument')
  listInstrument() {
    return this.legalValues.listInstrumentRows();
  }

  /**
   * THE OFFICE MARKS THE CHANGED FIGURES AS SEEN — decision 135 criterion 5's «مرّة واحدة».
   *
   * ## ⚠️ IT IS GATED, UNLIKE `POST /owner-transfers/acknowledge`, AND THE DIFFERENCE IS WHOSE
   * NOTICE IT IS
   *
   * A transfer notice belongs to ONE READER — their own user id is the entire `where`, so no shape
   * of call lets one person clear another's. `OfficeLegalValueNotice` belongs to the OFFICE: one
   * row per office per figure, because telling two administrators twice about one figure is noise
   * and criterion 5 says «مرّة واحدة». ⟶ So an ungated route here would let any employee clear the
   * office administrator's notice, and the administrator would never learn the law had moved.
   *
   * ⛔ AND THE GATE IS `role.update`, THE SAME CODE THAT RECEIVES THE NOTICE. That is the point
   * rather than a convenience: the act is *«I, the office's administrator, have seen this»*, so
   * whoever may perform it must be whoever it was addressed to. Any other code would let one
   * person acknowledge on another's behalf — and `legal-value.read`, the natural-looking choice,
   * holds ZERO grants across all twelve seeded roles, so it would make the route unreachable.
   *
   * ⚠️ `acknowledge` IS A TWO-SEGMENT PATH UNDER `instrument/`, so it cannot collide with
   * `instrument/:id/correction`, which is three. Declared above it anyway, for the ordering reason
   * message 65 §5 paid for: a prefix that swallows its sub-routes is cheap to avoid and expensive
   * to rediscover.
   */
  @RequirePermissions('role.update')
  @Post('instrument/acknowledge')
  async acknowledgeInstrumentChanges(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ acknowledged: number }> {
    return {
      acknowledged: await this.legalValues.acknowledgeForOffice(user),
    };
  }

  /**
   * ADD a figure the instrument states — decision 173 row 3's «إضافة رقم جديد».
   *
   * The old row is closed at the new one's effective date and KEPT, which is «إضافة لا تعديل».
   */
  @RequirePermissions('provider.legal-value.declare')
  @Post('instrument')
  declareInstrument(
    @Body() dto: DeclareInstrumentValueDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.legalValues.declareInstrumentValue(dto, user);
  }

  /**
   * CORRECT one — decision 173 row 3's «تصحيح», and row 4 is the mark it leaves.
   *
   * ⚠️ `POST`, not `PATCH`. A `PATCH` would say the row is being edited, and the whole point of
   * decision 123's third condition is that it is not: this creates a second row and marks the
   * first. The URL names the row being corrected because that is what the act is ABOUT, not what
   * it modifies.
   */
  @RequirePermissions('provider.legal-value.declare')
  @Post('instrument/:id/correction')
  correctInstrument(
    @Param('id') id: string,
    @Body() dto: CorrectInstrumentValueDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.legalValues.correctInstrumentValue(id, dto, user);
  }
}
