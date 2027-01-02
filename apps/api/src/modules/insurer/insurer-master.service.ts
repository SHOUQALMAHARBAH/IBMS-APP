import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { InsurerMasterRepository } from '../../repositories/insurer-master.repository';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import {
  deriveMasterView,
  deriveTemplateView,
  duplicateFieldKeys,
  enumFieldsMissingOptions,
  fieldsWithNoName,
  type InsurerFormTemplateView,
  type InsurerMasterView,
} from './insurer-master.config';
import type { MapInsurerFormDto } from './dto/map-insurer-form.dto';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { refusal } from '../../common/domain-refusal-codes';
import { refuseStopped } from '../../common/stopped-reference';

/**
 * Part I §5 (multi-tenancy Phase 3 step 10) — the global insurer registry.
 *
 * Everything here is deliberately NOT tenant-scoped. Two offices dealing with
 * the same real insurance company must see the same company and reuse the same
 * mapped submission form, rather than each re-mapping the same PDF and drifting
 * into two divergent copies of one objectively-identical document.
 *
 * The per-office half of the relationship — the negotiated commission, the
 * named contacts, the credit terms — lives on `Insurer` and is scoped like any
 * other table, so nothing commercially sensitive is shared by this module.
 */
@Injectable()
export class InsurerMasterService {
  constructor(
    private readonly masters: InsurerMasterRepository,
    private readonly audit: AuditService,
    private readonly lines: InsuranceLineRepository,
    private readonly prisma: PrismaService,
  ) {}

  async list(): Promise<InsurerMasterView[]> {
    const rows = await this.masters.listMasters();
    return rows.map(deriveMasterView);
  }

  /** The catalogue row the forms hang on is there, or the answer is 404 rather than an empty shape. */
  private async assertMasterExists(id: string): Promise<void> {
    const master = await this.masters.findMaster(id);
    if (!master) throw new NotFoundException('Insurer master not found');
  }

  /**
   * Every mapped form for an insurer, newest version of each line first.
   *
   * No Organization filter, by design: this is the read that makes §5's promise
   * real — an office that has never touched this insurer still gets the mapping
   * someone else made.
   */
  async listForms(
    insurerMasterId: string,
    insuranceLineId?: string,
  ): Promise<InsurerFormTemplateView[]> {
    await this.assertMasterExists(insurerMasterId);
    // Validated even on a READ. A filter on an id that does not exist returns an empty list,
    // which reads as "nobody has mapped this line" when the truth is "that is not a line" —
    // two different answers the caller cannot tell apart.
    if (insuranceLineId !== undefined) {
      await this.assertGlobalLine(insuranceLineId);
    }
    const templates = await this.masters.listTemplates(
      insurerMasterId,
      insuranceLineId,
    );
    return templates.map(deriveTemplateView);
  }

  /**
   * The version an office should actually submit against for a given line, or
   * null when nobody has mapped this insurer+line yet.
   *
   * Null is a meaningful answer, not an error: §5 is explicit that when no form
   * has been mapped the submission falls back to the generic structured fields
   * already collected during Needs Assessment/RFQ, so there is never a case
   * where data has nowhere to go.
   */
  async currentForm(
    insurerMasterId: string,
    insuranceLineId: string,
  ): Promise<InsurerFormTemplateView | null> {
    await this.assertMasterExists(insurerMasterId);
    await this.assertGlobalLine(insuranceLineId);
    const form = await this.masters.findCurrentTemplate(
      insurerMasterId,
      insuranceLineId,
    );
    return form === null ? null : deriveTemplateView(form);
  }

  /**
   * Maps an insurer's form for one line. A second mapping of the same
   * insurer+line is a NEW version — never an edit of the one other offices are
   * already submitting against.
   */
  async mapForm(
    insurerMasterId: string,
    dto: MapInsurerFormDto,
    actorUserId: string,
  ): Promise<InsurerFormTemplateView> {
    await this.assertMasterExists(insurerMasterId);
    await this.assertGlobalLine(dto.insuranceLineId);
    // A new version of a form the line already has is not a new choice of the line.
    const stopped = await this.lines.stoppedLines([dto.insuranceLineId]);
    if (
      stopped.length > 0 &&
      (await this.masters.findCurrentTemplate(
        insurerMasterId,
        dto.insuranceLineId,
      )) === null
    ) {
      refuseStopped(stopped);
    }

    const duplicates = duplicateFieldKeys(dto.fields);
    if (duplicates.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'FORM_MAPPING_DUPLICATE_KEYS',
          `Duplicate field keys in this mapping: ${duplicates.join(', ')}`,
        ),
      );
    }
    const unnamed = fieldsWithNoName(dto.fields);
    if (unnamed.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'FORM_MAPPING_FIELD_HAS_NO_NAME',
          `Field(s) ${unnamed.join(', ')} carry neither an Arabic nor an English name.`,
        ),
      );
    }
    const missingOptions = enumFieldsMissingOptions(dto.fields);
    if (missingOptions.length > 0) {
      throw new UnprocessableEntityException(
        refusal(
          'FORM_MAPPING_ENUM_NEEDS_OPTIONS',
          `ENUM fields need at least one option: ${missingOptions.join(', ')}`,
        ),
      );
    }

    const template = await this.masters.createNextVersion({
      insurerMasterId,
      insuranceLineId: dto.insuranceLineId,
      sourceDocumentRef: dto.sourceDocumentRef ?? null,
      fields: dto.fields.map((f) => ({
        fieldKey: f.fieldKey,
        labelEn: f.labelEn ?? null,
        labelAr: f.labelAr ?? null,
        dataType: f.dataType,
        isRequired: f.isRequired ?? false,
        options: f.options ?? [],
        displayOrder: f.displayOrder,
      })),
    });

    // Audited even though the row itself is global: a mapping every office on
    // the platform will submit against is exactly the kind of change that needs
    // an attributable author.
    await this.audit.record({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'InsurerFormTemplate',
      entityId: template.id,
      afterValue: {
        insurerMasterId,
        insuranceLine: template.insuranceLine,
        version: template.version,
        fieldCount: template.fields.length,
      },
    });

    return deriveTemplateView(template);
  }

  /**
   * Ledger ط٣١٨ — the provider stops the line's form: no new request takes it, one that began with
   * it keeps it, and a new version brings the line back. Every office reads the form, so the act is
   * the provider's alone.
   */
  async retireForm(
    insurerMasterId: string,
    insuranceLineId: string,
    actor: AuthenticatedUser,
  ): Promise<InsurerFormTemplateView> {
    const caller = await this.prisma.client.organization.findUnique({
      where: { id: actor.organizationId },
      select: { type: true },
    });
    if (caller?.type !== 'PROVIDER') {
      throw new ForbiddenException(
        refusal(
          'PROVIDER_ONLY_ACT',
          'Only the platform provider stops a form every office reads.',
        ),
      );
    }
    await this.assertMasterExists(insurerMasterId);
    await this.assertGlobalLine(insuranceLineId);
    const stopped = await this.masters.retireTemplates(
      insurerMasterId,
      insuranceLineId,
      actor.id,
    );
    if (!stopped) {
      throw new ConflictException(
        refusal(
          'GENERAL_FORM_NOT_IN_USE',
          'This line has no general form in use.',
        ),
      );
    }
    const [latest] = await this.masters.listTemplates(
      insurerMasterId,
      insuranceLineId,
    );
    await this.audit.record({
      userId: actor.id,
      action: 'UPDATE',
      entityType: 'InsurerFormTemplate',
      entityId: latest.id,
      beforeValue: { retiredAt: null },
      afterValue: { retiredAt: latest.retiredAt?.toISOString() ?? null },
    });
    return deriveTemplateView(latest);
  }

  /**
   * The line must exist AND be one of the 32 global ones.
   *
   * An office's own addition is refused with its own message rather than a generic "unknown
   * id", because the two are different problems and the second one is not the caller's fault:
   * the id IS real, they can see it in their own picker, and the reason it cannot be used here
   * is a tenancy property of this model that nothing on their screen explains.
   *
   * `InsurerFormTemplate` carries no `organizationId` — it hangs off `InsurerMaster`, so one
   * mapping is read by EVERY office. A row pointing at an `OfficeInsuranceLine` would put one
   * office's private vocabulary on a row the others read. The FK already makes that impossible;
   * this turns "impossible" into a sentence.
   *
   * THE PRECONDITION THIS RESTRICTION DEPENDS ON: the model is GLOBAL. That is still true, and
   * Q9 — which the previous version of this comment expected to end the restriction — has landed
   * WITHOUT ending it. An office's own form now lives on `OfficeInsurerFormTemplate`, a
   * tenant-scoped model hanging off `Insurer`, and `OfficeInsurerFormService.resolveLine` accepts
   * an office's own line precisely because that row is readable by one office.
   *
   * So the two endpoints differ on purpose, and `office-insurer-forms.e2e-spec.ts` asserts BOTH
   * halves in one test: this method refuses an office line naming why, and the office endpoint
   * accepts the same id. Removing this check would not "unblock" anything — it would put one
   * office's private vocabulary on a row every office reads.
   */
  private async assertGlobalLine(insuranceLineId: string): Promise<void> {
    const [standard] = await this.lines.findStandardByIds([insuranceLineId]);
    if (standard !== undefined) return;

    const office = await this.lines.findOfficeLineById(insuranceLineId);
    if (office !== null) {
      throw new UnprocessableEntityException(
        refusal(
          'MASTER_FORM_NEEDS_A_SHARED_LINE',
          `Insurance line "${office.nameEn}" is your office's own addition, and an insurer form mapping is read by every office on the platform — so it can only be mapped to a line from the shared catalogue. Pick one from GET /insurance-lines, or ask for this type to be added to the standard list.`,
        ),
      );
    }
    throw new UnprocessableEntityException(
      refusal(
        'INSURANCE_LINE_ID_DOES_NOT_EXIST',
        `Insurance line id does not exist: ${insuranceLineId}. Pick one from GET /insurance-lines.`,
      ),
    );
  }
}
