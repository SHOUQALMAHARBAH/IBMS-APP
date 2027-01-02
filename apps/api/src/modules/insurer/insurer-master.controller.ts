import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { InsurerMasterService } from './insurer-master.service';
import {
  MapInsurerFormDto,
  RetireInsurerFormDto,
} from './dto/map-insurer-form.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';

class ListFormsQueryDto {
  /** A GLOBAL `InsuranceLine.id`. Omit it for every line this insurer has a mapping for. */
  @IsOptional()
  @IsUUID()
  insuranceLineId?: string;
}

class CurrentFormQueryDto {
  /** A GLOBAL `InsuranceLine.id` — required here, because "the version to submit against"
   *  is a question about one line. */
  @IsUUID()
  insuranceLineId!: string;
}

/**
 * Part I §5 — the GLOBAL insurer registry.
 *
 * Note what is absent: there is no Organization filter on any route here, and
 * that is the feature, not an oversight. A form mapped once by whoever first
 * dealt with this insurer is immediately available, unmodified, to every other
 * office — the Part V multi-tenancy checklist item this module exists to
 * satisfy.
 *
 * The commercially sensitive half of an insurer relationship is not served
 * here at all: the negotiated commission, the named contacts and the credit
 * terms live on the tenant-scoped `Insurer` row and are filtered like every
 * other table.
 */
@ApiTags('insurer')
@Controller('insurer-masters')
export class InsurerMasterController {
  constructor(private readonly masters: InsurerMasterService) {}

  /*
   * 🔴 CLOSURE B ITEM 22 — THE PLATFORM OPERATOR READS THIS LIST, AND IT IS A ROUTE WIDENING
   * AND NEVER A GRANT (decision 170 ruling 2).
   *
   * Her item: «مُصدِر التأمين المهني كتابة حرّة مع وجود قائمة الشركات» — the professional-indemnity
   * issuer is typed by hand WHILE THE COMPANY LIST EXISTS. `/provider-register-office` is where
   * that box is, it is gated on `provider.office.register`, and MEASURED against the fixture
   * generated from the seeded database: PLATFORM_OPERATOR's fifteen codes do NOT include
   * `insurer.master.read`. So a picker fed from this route would have been EMPTY — or a 403 — for
   * the only role that opens that screen, which is decision 170's empty-beneath-its-own-gate
   * defect arriving as a dropdown with nothing in it.
   *
   * ⛔ NO ROLE WAS GRANTED ANYTHING. The SCREEN's own code joins the route's any-of, which is
   * what ruling 1 prescribes, and ruling 3's bound holds: this route serves the global registry's
   * public half only — the commercially sensitive side of an insurer relationship lives on the
   * tenant-scoped `Insurer` row, as the paragraph at the head of this file says.
   */
  /*
   * 🔴 WALK 2 ROW 50 — AND A SECOND SCREEN'S CODE JOINS THE ANY-OF, FOR THE SAME REASON.
   *
   *   > «**إضافة شركة من الدليل طريق مسدود:** البيانات تُحمَل للنموذج، ثم تقول الشاشة «الدليل العام
   *   >  غير متاح لك»، وخانة «الشركة في الدليل» فارغة وإلزامية، والحفظ يردّ «أدخل الشركة في
   *   >  الدليل». مدير المكتب يرى الدليل ولا يستطيع الإضافة منه»
   *
   * `/insurers/new` resolves the arriving company through `GET /insurer-directory/:directoryKey`
   * — which the office administrator CAN read — and then, because the entry is `catalogued`,
   * switches the form to the catalogue path and asks this route for the list. MEASURED: the
   * office administrator holds `insurer.create` and `insurer.directory.read` and NOT
   * `insurer.master.read`, so the list came back `null`, the required picker rendered EMPTY, and
   * the save was refused for a field the reader could not fill.
   *
   * ⟶ `insurer.create` IS THE SCREEN'S OWN CODE — `POST /insurers` requires it and the directory's
   *   «أضف» button is gated on it — so this is ruling 1's prescribed shape exactly, and the
   *   paragraph above is its precedent in this very file.
   *
   * ⛔ NO ROLE WAS GRANTED ANYTHING, and ruling 3's bound still holds: this route serves the
   * global registry's PUBLIC half only. A reader who may create an insurer record may already see
   * every company in the cross-office directory; the catalogue is the same companies with their
   * canonical identity, which is what makes a LINK possible instead of a second copy.
   */
  @RequirePermissions(
    'insurer.master.read',
    'provider.office.register',
    'provider.legal-value.declare',
    'insurer.create',
  )
  @Get()
  list() {
    return this.masters.list();
  }

  @RequirePermissions('insurer.master.read', 'provider.legal-value.declare')
  @Get(':id/form-templates')
  listForms(@Param('id') id: string, @Query() query: ListFormsQueryDto) {
    return this.masters.listForms(id, query.insuranceLineId);
  }

  /**
   * The version to submit against for one line, or `null` when nobody has
   * mapped this insurer+line yet — see `currentForm` for why null is a real
   * answer rather than a 404.
   *
   * Declared BEFORE `:id/form-templates/:templateId` would be, if one is ever
   * added: Nest matches routes in declaration order, so a later literal segment
   * behind a parameter route is unreachable.
   */
  @RequirePermissions('insurer.master.read', 'provider.legal-value.declare')
  @Get(':id/form-templates/current')
  currentForm(@Param('id') id: string, @Query() query: CurrentFormQueryDto) {
    return this.masters.currentForm(id, query.insuranceLineId);
  }

  // Ledger ط٣١٨ — the provider's own screen keeps these forms; its code joins, no role is granted.
  @RequirePermissions('insurer.form.map', 'provider.legal-value.declare')
  @Post(':id/form-templates')
  mapForm(
    @Param('id') id: string,
    @Body() dto: MapInsurerFormDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.masters.mapForm(id, dto, user.id);
  }

  /** The line's general form is stopped: a request that began with it keeps it. */
  @RequirePermissions('provider.legal-value.declare')
  @HttpCode(200)
  @Post(':id/form-templates/retire')
  retireForm(
    @Param('id') id: string,
    @Body() dto: RetireInsurerFormDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.masters.retireForm(id, dto.insuranceLineId, user);
  }
}
