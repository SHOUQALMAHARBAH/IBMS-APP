import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { OrganizationType } from '@ibms/db';

import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { OrgContextService } from '../../common/org-context/org-context.service';
import { SYSTEM_ACCOUNT_EMAIL } from '../../common/org-context/per-organization.runner';
import { refusal } from '../../common/domain-refusal-codes';
import {
  actWouldChangeNothing,
  statusAfter,
  type OrganizationStandingAct,
} from './organization-standing.config';
import type { OrganizationStandingDto } from './dto/organization-standing.dto';

/**
 * 🔴 OWNER DECISION 168 — «تعطيل» AND «إعادة تفعيل», FOR THE PLATFORM OPERATOR.
 *
 * «لا حذف، بسبب مكتوب، ومُدوَّن.» — no deletion, a written reason, audited.
 *
 * ## ONE SERVICE FOR BOTH, BECAUSE BOTH ARE AN `Organization`
 *
 * A brokerage office and an insurance company registered by the provider are rows in the same
 * table, separated by `type`. Two services would be two implementations of one rule, and the
 * thing that must differ — WHICH type each route may act on — is one argument.
 *
 * ⚠️ AND THE TYPE IS CHECKED, not assumed from the route. `POST
 * /provider/brokerage-offices/:id/deactivate` reaching an insurance company would let the
 * operator take a company off the platform through a route named for offices, and the audit row
 * would say «brokerage office» about something that is not one.
 *
 * ## ⛔ WHAT IS NOT BUILT, AND IS SAID RATHER THAN LEFT TO BE DISCOVERED
 *
 * Nothing CASCADES. A deactivated office keeps its customers, policies, claims and documents —
 * that is the ruling's own «لا حذف، السجل يبقى» — and its users keep their rows and their roles.
 * What changes is that nobody can be IN it: `AuthService.login` refuses, and
 * `SessionService.validateAndTouch` revokes an open session on its next request.
 *
 * ⛔ And no session is revoked HERE, at the moment of deactivation. It would need a cross-tenant
 * write over an unbounded number of rows, and the per-request guard already closes the hole at
 * the only moment that matters — the deactivated office's next request. Stated so the absence is
 * a decision rather than a gap: a reader checking «are open sessions killed?» finds the answer
 * here and in `session.service.ts`.
 */
@Injectable()
export class OrganizationStandingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly orgContext: OrgContextService,
  ) {}

  /**
   * Decision 168/3 — «عدد ما يتأثّر قبل التنفيذ»: how many people will no longer be able to sign in,
   * and how many requests between an office and a company are still open. Two counts and no name:
   * the operator decides about an organization and reads nothing of what is inside it.
   */
  async affected(
    actor: { organizationId: string },
    targetId: string,
    expectedType: OrganizationType,
  ): Promise<{ users: number; openPortalRequests: number }> {
    await this.assertCallerIsTheProvider(actor.organizationId);
    const target = await this.prisma.client.organization.findUnique({
      where: { id: targetId },
      select: { type: true },
    });
    if (target?.type !== expectedType) {
      throw new NotFoundException(
        refusal(
          'PROVIDER_ORGANIZATION_NOT_FOUND',
          'No organization with that id is registered on the platform.',
        ),
      );
    }
    return this.orgContext.runAs(targetId, async () => ({
      users: await this.prisma.client.user.count({
        where: { isActive: true, email: { not: SYSTEM_ACCOUNT_EMAIL } },
      }),
      openPortalRequests: await this.prisma.client.gateRequest.count({
        where: {
          state: {
            notIn: [
              'NOT_SELECTED',
              'DECLINED',
              'EXPIRED',
              'CANCELLED',
              'COMPLETED',
            ],
          },
        },
      }),
    }));
  }

  /**
   * Deactivate or reactivate one organization of the given type.
   *
   * ⚠️ THIS WRITES INTO ANOTHER ORGANIZATION'S ROW — the third such route in the product after the
   * two administrator invitations — and the provider is the only organization that may make it.
   * The caller's own type is checked FIRST, before anything is read about the target.
   */
  async setStanding(
    actor: { id: string; organizationId: string },
    targetId: string,
    expectedType: OrganizationType,
    act: OrganizationStandingAct,
    dto: OrganizationStandingDto,
  ) {
    await this.assertCallerIsTheProvider(actor.organizationId);

    /*
     * 🔴 AND NO TENANT BYPASS, WHICH IS A CORRECTION WORTH RECORDING.
     *
     * A first version wrapped this in `runUnscoped('provider-organization-standing')`, reasoning
     * that a write into another organization's row must need one. It does not: `Organization`
     * carries no `organizationId` and has never been in `TENANT_SCOPED_MODELS` — `schema.prisma`
     * says so at the column that names the type, and `UnscopedReason`'s own `subdomain-resolution`
     * entry says it «reads `Organization` only, which … is not tenant-scoped at all».
     *
     * ⛔ SO A FOURTH BYPASS REASON WAS NOT MINTED. Adding one would have widened a deliberately
     * closed union to describe a bypass that bypasses nothing, and
     * `unscoped-escape-hatches.inventory.spec.ts` would then be reporting an escape hatch that is
     * not an escape from anything.
     *
     * ⚠️ WHAT PROTECTS THIS ROW IS THEREFORE THE PERMISSION CODE AND THE CALLER-TYPE CHECK ABOVE,
     * and nothing else — said plainly, because a reader who assumes row-level security is also
     * watching this table would be wrong.
     */
    const { before, after } = await this.apply(targetId, expectedType, act);

    await this.audit.record({
      userId: actor.id,
      action: act === 'DEACTIVATE' ? 'DEACTIVATE' : 'REACTIVATE',
      entityType: 'Organization',
      entityId: targetId,
      /*
       * BOTH SIDES AND THE REASON.
       *
       * ⚠️ `beforeValue` as well as `afterValue`, because a row saying only «now DEACTIVATED»
       * cannot tell a first deactivation from a reactivation reversed an hour later — and the
       * whole point of «لا حذف» is that the trail is what survives.
       *
       * ⛔ NO PERSONAL DATA. `AuditLogEntry` is append-only by database trigger, so anything
       * quoted here is beyond the reach of an erasure request. The legal name of a company is not
       * personal data; the reason is the operator's own words about an organization, and the
       * route's DTO is the one place that could carry a person's name — which is why the reason
       * is the operator's to write and is recorded as given.
       */
      beforeValue: { status: before.status },
      afterValue: {
        status: after.status,
        organizationType: after.type,
        organizationName: after.legalName,
        reason: dto.reason,
      },
    });

    return after;
  }

  /** The target read, the three refusals, and the status write. */
  private async apply(
    targetId: string,
    expectedType: OrganizationType,
    act: OrganizationStandingAct,
  ) {
    const target = await this.prisma.client.organization.findUnique({
      where: { id: targetId },
      select: { id: true, legalName: true, type: true, status: true },
    });
    if (!target) {
      throw new NotFoundException(
        refusal(
          'PROVIDER_ORGANIZATION_NOT_FOUND',
          'No organization with that id is registered on the platform.',
        ),
      );
    }

    /*
     * ⛔ THE TYPE IS THE ROUTE'S OWN, CHECKED. The two routes are separate so that each refusal
     * names what it is about, and so an operator cannot reach a company through the office route.
     */
    if (target.type !== expectedType) {
      throw new NotFoundException(
        refusal(
          'PROVIDER_ORGANIZATION_WRONG_TYPE',
          'That id belongs to a different kind of organization than this route acts on.',
        ),
      );
    }

    /*
     * ⚠️ A NO-OP IS REFUSED. The act writes a REASON into an append-only trail: accepting
     * «deactivate» on an already-deactivated office would put a second reason on the record for
     * something that did not happen, and a reader would see two deactivations where there was one.
     */
    if (actWouldChangeNothing(target.status, act)) {
      throw new ConflictException(
        refusal(
          act === 'DEACTIVATE'
            ? 'PROVIDER_ORGANIZATION_ALREADY_DEACTIVATED'
            : 'PROVIDER_ORGANIZATION_ALREADY_ACTIVE',
          act === 'DEACTIVATE'
            ? 'That organization is already deactivated.'
            : 'That organization is already active.',
        ),
      );
    }

    const updated = await this.prisma.client.organization.update({
      where: { id: targetId },
      data: { status: statusAfter(act) },
      select: { id: true, legalName: true, type: true, status: true },
    });
    return { before: target, after: updated };
  }

  /**
   * ⛔ ONLY THE PROVIDER. The permission code is held by the platform-operator role alone
   * (decision 180 ruling 7), and this is the second lock: a code granted by mistake inside an
   * office still cannot reach another tenant's row.
   *
   * The same shape as `CompanyAdministratorInvitationService.assertCallerIsTheProvider`, and for
   * the same reason — a guard runs before the handler and has no resource to check.
   */
  private async assertCallerIsTheProvider(organizationId: string) {
    const caller = await this.prisma.client.organization.findUnique({
      where: { id: organizationId },
      select: { type: true },
    });
    if (caller?.type !== 'PROVIDER') {
      throw new ForbiddenException(
        refusal(
          'PROVIDER_ONLY_ACT',
          'Only the platform provider may deactivate or reactivate an organization. ' +
            'This route writes into another tenant, and the provider is the only organization that may.',
        ),
      );
    }
  }
}
