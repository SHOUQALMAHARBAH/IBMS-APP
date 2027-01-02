import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { OfficeRegistrationService } from './office-registration.service';
import { InsuranceCompanyRegistrationService } from './insurance-company-registration.service';
import { RegisterBrokerageOfficeDto } from './dto/register-brokerage-office.dto';
import { InviteOfficeAdministratorDto } from './dto/invite-office-administrator.dto';
import { OfficeAdministratorInvitationService } from './office-administrator-invitation.service';
import { CompanyAdministratorInvitationService } from './company-administrator-invitation.service';
import { RegisterInsuranceCompanyDto } from './dto/register-insurance-company.dto';
import { RequirePermissions } from '../rbac/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { OrganizationStandingService } from './organization-standing.service';
import { OrganizationStandingDto } from './dto/organization-standing.dto';

/**
 * MODULE 0-ب ITEM (d) — the provider's registration surface.
 *
 * The ORGANIZATION is passed to the service alongside the actor, because item (j)'s third layer is
 * a check on the caller's organization TYPE and the service is where that is decided. A guard could
 * not: `PermissionsGuard` runs before the handler and has no resource, which is the same constraint
 * that decided role scope in item (h).
 */
@ApiTags('provider')
@Controller('provider/brokerage-offices')
export class ProviderOfficeRegistrationController {
  constructor(
    private readonly registration: OfficeRegistrationService,
    private readonly invitations: OfficeAdministratorInvitationService,
    private readonly standing: OrganizationStandingService,
  ) {}

  @RequirePermissions('provider.office.register')
  @Post()
  register(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterBrokerageOfficeDto,
  ) {
    return this.registration.registerBrokerageOffice(
      { id: user.id, organizationId: user.organizationId },
      dto,
    );
  }

  /**
   * MODULE 0-ب ITEM (f), BROKERAGE HALF — the office's FIRST account.
   *
   * A sub-path of the office rather than its own controller, which is the opposite of how item (e)
   * was shaped and for a stated reason: registering an insurance company is a DIFFERENT KIND of act
   * on a different entity, so it earned its own path. This is an act ON an office that already
   * exists, addressed by that office's id — the same resource, one step later in its life.
   *
   * `ParseUUIDPipe` so a malformed id is a 400 naming the parameter rather than a 404 that reads as
   * "no such office".
   */
  @RequirePermissions('provider.office.administrator.invite')
  @Post(':officeId/administrator')
  inviteAdministrator(
    @CurrentUser() user: AuthenticatedUser,
    @Param('officeId', ParseUUIDPipe) officeId: string,
    @Body() dto: InviteOfficeAdministratorDto,
  ) {
    return this.invitations.invite(
      { id: user.id, organizationId: user.organizationId },
      officeId,
      dto,
    );
  }

  /**
   * 🔴 OWNER DECISION 168 — «تعطيل» AND «إعادة تفعيل» FOR A BROKERAGE OFFICE.
   *
   * ⛔ NO DELETE ROUTE, AND THERE WILL NOT BE ONE. Her ruling is «لا حذف»: the record stays, the
   * office's customers and policies stay, and what changes is that nobody can be in it.
   *
   * ⚠️ TWO ROUTES RATHER THAN ONE TAKING A STATUS. A single `PATCH :id/status` would let the body
   * decide which act happened, so the AUDIT ACTION would come from user input — and `SUSPENDED`,
   * which nothing in this product should be able to set, would be one word away.
   *
   * ⚠️ AND BOTH TAKE THE SAME CODE, `provider.organization.deactivate`. Her ruling gives the
   * platform operator the pair; an operator who may take an office off the platform and not put
   * it back is one mistake away from a record nobody can repair.
   */
  /** Decision 168/3 — what a suspension would touch, read before it is done. */
  @RequirePermissions('provider.organization.deactivate')
  @Get(':officeId/affected')
  affected(
    @CurrentUser() user: AuthenticatedUser,
    @Param('officeId', ParseUUIDPipe) officeId: string,
  ) {
    return this.standing.affected(
      { organizationId: user.organizationId },
      officeId,
      'BROKERAGE_OFFICE',
    );
  }

  @RequirePermissions('provider.organization.deactivate')
  @Post(':officeId/deactivate')
  deactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('officeId', ParseUUIDPipe) officeId: string,
    @Body() dto: OrganizationStandingDto,
  ) {
    return this.standing.setStanding(
      { id: user.id, organizationId: user.organizationId },
      officeId,
      'BROKERAGE_OFFICE',
      'DEACTIVATE',
      dto,
    );
  }

  @RequirePermissions('provider.organization.deactivate')
  @Post(':officeId/reactivate')
  reactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('officeId', ParseUUIDPipe) officeId: string,
    @Body() dto: OrganizationStandingDto,
  ) {
    return this.standing.setStanding(
      { id: user.id, organizationId: user.organizationId },
      officeId,
      'BROKERAGE_OFFICE',
      'REACTIVATE',
      dto,
    );
  }
}

/**
 * MODULE 0-ب ITEM (e) — the OTHER kind of tenant.
 *
 * Its own controller and its own path, not a `?type=` on the office one. A brokerage office and an
 * insurance company are different legal entities licensed under different instruments, their forms
 * share perhaps half their fields, and a single route taking a discriminator would have to branch on
 * it in every refusal — which is how one branch quietly stops being checked.
 */
@ApiTags('provider')
@Controller('provider/insurance-companies')
export class ProviderInsurerRegistrationController {
  constructor(
    private readonly registration: InsuranceCompanyRegistrationService,
    private readonly invitations: CompanyAdministratorInvitationService,
    private readonly standing: OrganizationStandingService,
  ) {}

  @RequirePermissions('provider.insurer.register')
  @Post()
  register(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterInsuranceCompanyDto,
  ) {
    return this.registration.registerInsuranceCompany(
      { id: user.id, organizationId: user.organizationId },
      dto,
    );
  }

  /**
   * ITEM (f), THE COMPANY HALF — give a registered insurance company its FIRST account.
   *
   * A sub-path of the company, addressed by its id, for the same reason the office invite is a
   * sub-path of the office: this is an act ON a company that already exists, one step later in its
   * life, not a different kind of filing.
   *
   * ITS OWN CODE, not the office invite's. `provider.office.administrator.invite` names an office;
   * letting it reach a company too would make the name promise other than it does, which is the
   * defect class this close measured in `aml.alert.open` and `sanctions.screen`. Two acts, two
   * codes, two refusals each naming its own organization type.
   */
  @RequirePermissions('provider.insurance-company.administrator.invite')
  @Post(':companyId/administrator')
  inviteAdministrator(
    @CurrentUser() user: AuthenticatedUser,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: InviteOfficeAdministratorDto,
  ) {
    return this.invitations.invite(
      { id: user.id, organizationId: user.organizationId },
      companyId,
      dto,
    );
  }

  /**
   * 🔴 OWNER DECISION 168 — the same pair for an INSURANCE COMPANY. «الشركة تبقى بتاريخها.»
   *
   * ⚠️ Its own routes rather than a shared one taking a type, for the reason the two administrator
   * invitations are separate: the TYPE is checked in the service against what the route declares,
   * so an operator cannot reach a company through a route named for offices — and each refusal
   * names the kind of organization it is about.
   */
  /** Decision 168/3 — what a suspension would touch, read before it is done. */
  @RequirePermissions('provider.organization.deactivate')
  @Get(':companyId/affected')
  affected(
    @CurrentUser() user: AuthenticatedUser,
    @Param('companyId', ParseUUIDPipe) companyId: string,
  ) {
    return this.standing.affected(
      { organizationId: user.organizationId },
      companyId,
      'INSURANCE_COMPANY',
    );
  }

  @RequirePermissions('provider.organization.deactivate')
  @Post(':companyId/deactivate')
  deactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: OrganizationStandingDto,
  ) {
    return this.standing.setStanding(
      { id: user.id, organizationId: user.organizationId },
      companyId,
      'INSURANCE_COMPANY',
      'DEACTIVATE',
      dto,
    );
  }

  @RequirePermissions('provider.organization.deactivate')
  @Post(':companyId/reactivate')
  reactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Body() dto: OrganizationStandingDto,
  ) {
    return this.standing.setStanding(
      { id: user.id, organizationId: user.organizationId },
      companyId,
      'INSURANCE_COMPANY',
      'REACTIVATE',
      dto,
    );
  }
}
