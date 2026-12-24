import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import type { Vendor } from '@ibms/db';
import { VendorRepository } from '../../repositories/vendor.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { PICKER_MAX_RESULTS } from '../../common/picker-search.config';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import {
  computeDataShareReadiness,
  VENDOR_ANNUAL_REVIEW_SLA_WORKFLOW,
  VENDOR_TERMINATION_ACCESS_REVOCATION_SLA_WORKFLOW,
  dpaRequiredForTier,
  type DataShareReadiness,
} from './vendor.config';
import type { CreateVendorDto } from './dto/create-vendor.dto';
import type { UpdateVendorDto } from './dto/update-vendor.dto';
import type { ListVendorsQueryDto } from './dto/list-vendors-query.dto';
import type { SearchVendorsDto } from './dto/search-vendors.dto';
import type { SetVendorRiskTierDto } from './dto/set-vendor-risk-tier.dto';
import type { TerminateVendorDto } from './dto/terminate-vendor.dto';
import { DataProcessingAgreementRepository } from '../../repositories/data-processing-agreement.repository';
import { refusal } from '../../common/domain-refusal-codes';

/**
 * WHAT THE VENDOR PICKER RETURNS — three fields, and the count is the enforcement.
 *
 * Decision 170 ruling 3 bounds a widened route to what the picker DISPLAYS, which is the vendor's
 * name and its type. ⛔ NOT `riskTier`: that is the office's own risk assessment of a counterparty,
 * assigned before any data is shared, and it is an internal judgement rather than a label that tells
 * two vendors apart. ⛔ And not `annualReviewDueAt`, `accessRevokedAt` or
 * `terminationDataReturnConfirmedAt`, for the same reason.
 *
 * `vendor-search-narrowness.inventory.spec.ts` fails on a FOURTH field, which a request test could
 * not catch — a new field can be added and simply be null in whatever fixture the test builds.
 */
export interface VendorPickerResult {
  id: string;
  name: string;
  /** The stored machine value (`it_cloud`, `loss_adjuster`, …). The SCREEN maps it to a word; the
   *  api does not, because the word is a translation and translations live in one place. */
  vendorType: string;
}

/** Process 67 built the foundational `Vendor` CRUD; Process 71 (backlog
 * Part C #71, Domain H) extends it with risk tiering, the annual-review
 * SLA, termination + access revocation, and the data-share readiness
 * gate. See `vendor.config.ts` for the full design and
 * `ibms-brain/meta/context/vendor-management.md`. */
@Injectable()
export class VendorService {
  private readonly logger = new Logger(VendorService.name);

  constructor(
    private readonly vendors: VendorRepository,
    private readonly dpas: DataProcessingAgreementRepository,
    private readonly slaTimers: SlaTimerService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateVendorDto, actorUserId: string): Promise<Vendor> {
    /*
     * MODULE 5 PART 2 — a vendor row that names an insurer record. Three refusals, each by name,
     * the first carrying its own code (`check:error-sentences` refuses an uncoded 400, rightly:
     * the reason would reach a reader as «حدث خطأ ما»): a link on a non-insurer vendor; an
     * insurer this office does not hold is «not found»; and a second vendor row for the same
     * insurer is a conflict, because «this company's data-processing agreement» must have one
     * answer (`Vendor_one_per_insurer`).
     */
    if (dto.insurerId !== undefined) {
      if (dto.vendorType !== 'insurer') {
        throw new BadRequestException(
          refusal(
            'VENDOR_INSURER_LINK_NEEDS_INSURER_TYPE',
            'insurerId may only be sent with vendorType "insurer".',
          ),
        );
      }
      if (!(await this.vendors.insurerExists(dto.insurerId))) {
        throw new NotFoundException('Insurer not found');
      }
      if ((await this.vendors.findByInsurerId(dto.insurerId)) !== null) {
        throw new ConflictException(
          'This insurer is already registered as a vendor. Open that vendor record to manage its data-processing agreement.',
        );
      }
    }

    let vendor: Vendor;
    try {
      vendor = await this.vendors.create({
        name: dto.name,
        vendorType: dto.vendorType,
        ...(dto.insurerId === undefined ? {} : { insurerId: dto.insurerId }),
      });
    } catch (err) {
      // The race the read above cannot close: two registrations for one insurer at once.
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'This insurer is already registered as a vendor. Open that vendor record to manage its data-processing agreement.',
        );
      }
      throw err;
    }

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'Vendor',
      entityId: vendor.id,
      afterValue: {
        name: vendor.name,
        vendorType: vendor.vendorType,
        ...(vendor.insurerId === null ? {} : { insurerId: vendor.insurerId }),
      },
    });

    return vendor;
  }

  // Part F item #6 — resolve the search term to a set of ids first, then
  // filter the existing Prisma query by them.
  async list(query: ListVendorsQueryDto): Promise<Vendor[]> {
    return this.vendors.findMany({
      vendorType: query.vendorType,
      id: query.search ? await this.vendors.searchIds(query.search) : undefined,
    });
  }

  async get(id: string): Promise<Vendor> {
    const vendor = await this.vendors.findById(id);
    if (!vendor) throw new NotFoundException('Vendor not found');
    return vendor;
  }

  /**
   * THE DATA-SHARING VENDOR PICKER — `GET /vendors/search`, owner decision 170.
   *
   * `/data-sharing-approvals` asks which vendor a data share is requested WITH, and that field asked
   * for a uuid — the last typed entity identifier in the product.
   *
   * ## AUDITED, and the reason is NOT the one the other pickers give
   *
   * The customer, policy, employee and claim searches are audited because their results NAME PEOPLE,
   * and the insurer and branch pickers are not audited for the mirror reason. A vendor is a COMPANY,
   * so by that rule alone this would join the second group. It is audited because of what the SCREEN
   * is: a register of who this office shares personal data with, read by a regulator. Who went
   * looking for a processor, and which processors came back, is part of that story.
   *
   * ⛔ `isSensitiveDataAccess` is therefore LEFT FALSE (the default). Setting it would file this read
   *   beside the national-ID reveals and the customer 360 views in every report that counts them, and
   *   a company name is not personal data. An audit row that overstates what it recorded is worse
   *   than none, because the figure it inflates is the one somebody uses to find real exposure.
   *
   * ## ⛔ NO OWNER SCOPE, AND NOTHING TO GET WRONG
   *
   * `Vendor` has no `ownerUserId` — a vendor is a counterparty of the OFFICE — so unlike the claim
   * picker there is no second predicate that could admit a caller at the gate and then hand them an
   * empty list. Tenant isolation is `tenantScopeExtension`'s, as for every other read here.
   */
  async searchForPicker(
    dto: SearchVendorsDto,
    actor: AuthenticatedUser,
  ): Promise<VendorPickerResult[]> {
    const rows = await this.vendors.searchForPicker(
      { term: dto.q },
      PICKER_MAX_RESULTS.vendor,
    );

    await this.audit.record({
      userId: actor.id,
      action: 'READ',
      entityType: 'VendorSearch',
      // The actor, not a vendor: this row is about a person SEARCHING and there is no single vendor
      // it happened to. Same shape as the customer, policy, employee and claim searches.
      entityId: actor.id,
      afterValue: {
        term: dto.q,
        matchedVendorIds: rows.map((r) => r.id),
        matchCount: rows.length,
        // A silently cut list reads as a complete answer — "the office has only these three
        // processors" when there are forty.
        truncated: rows.length === PICKER_MAX_RESULTS.vendor,
      },
    });

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      vendorType: r.vendorType,
    }));
  }

  async update(
    id: string,
    dto: UpdateVendorDto,
    actorUserId: string,
  ): Promise<Vendor> {
    const existing = await this.vendors.findById(id);
    if (!existing) throw new NotFoundException('Vendor not found');

    const updated = await this.vendors.update(id, {
      name: dto.name,
      vendorType: dto.vendorType,
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Vendor',
      entityId: id,
      afterValue: { name: updated.name, vendorType: updated.vendorType },
    });

    return updated;
  }

  /** Backlog #71 checkbox 1 — assigns/reassigns the risk tier. The FIRST
   * time a vendor is tiered Medium or High and has no annual review
   * scheduled yet, this also starts the (already-registered,
   * previously-zero-caller) `vendor_annual_review` SLA timer — a tier
   * moved back down to Low does NOT clear an already-scheduled review, a
   * deliberate simplification (see `vendor-management.md`). */
  async setRiskTier(
    id: string,
    dto: SetVendorRiskTierDto,
    actorUserId: string,
  ): Promise<Vendor> {
    const existing = await this.vendors.findById(id);
    if (!existing) throw new NotFoundException('Vendor not found');

    let updated = await this.vendors.setRiskTier(id, dto.riskTier);

    if (dpaRequiredForTier(dto.riskTier) && !existing.annualReviewDueAt) {
      const baseDate = new Date();
      const dueAt = await this.slaTimers.computeDueAt(
        VENDOR_ANNUAL_REVIEW_SLA_WORKFLOW,
        baseDate,
      );
      updated = await this.vendors.scheduleAnnualReview(id, dueAt);
      await this.slaTimers.startTimer({
        entityType: 'Vendor',
        entityId: id,
        workflowName: VENDOR_ANNUAL_REVIEW_SLA_WORKFLOW,
        dueAt,
        baseDate,
        actorUserId,
      });
    }

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Vendor',
      entityId: id,
      afterValue: {
        riskTier: updated.riskTier,
        annualReviewDueAt: updated.annualReviewDueAt?.toISOString() ?? null,
      },
    });

    return updated;
  }

  /** Backlog #71 checkbox 3 — records the annual review as done and
   * re-bases the schedule +12 months, resolving the old timer and starting
   * a new one (the `SlaTimerService`-documented re-basing shape). 422s if
   * no review is currently scheduled (the vendor has never been tiered
   * Medium/High). */
  async recordAnnualReview(id: string, actorUserId: string): Promise<Vendor> {
    const existing = await this.vendors.findById(id);
    if (!existing) throw new NotFoundException('Vendor not found');
    if (!existing.annualReviewDueAt) {
      throw new UnprocessableEntityException(
        refusal(
          'VENDOR_HAS_NO_SCHEDULED_REVIEW',
          `Vendor ${id} has no annual review currently scheduled.`,
        ),
      );
    }

    const now = new Date();
    await this.slaTimers.resolve({
      entityType: 'Vendor',
      entityId: id,
      workflowName: VENDOR_ANNUAL_REVIEW_SLA_WORKFLOW,
      createdBefore: now,
      actorUserId,
    });
    const dueAt = await this.slaTimers.computeDueAt(
      VENDOR_ANNUAL_REVIEW_SLA_WORKFLOW,
      now,
    );
    const updated = await this.vendors.scheduleAnnualReview(id, dueAt);
    await this.slaTimers.startTimer({
      entityType: 'Vendor',
      entityId: id,
      workflowName: VENDOR_ANNUAL_REVIEW_SLA_WORKFLOW,
      dueAt,
      baseDate: now,
      actorUserId,
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Vendor',
      entityId: id,
      afterValue: {
        annualReviewDueAt: updated.annualReviewDueAt?.toISOString() ?? null,
      },
    });

    return updated;
  }

  /** Backlog #71 checkbox 3 — terminates the vendor relationship: the
   * officer must EXPLICITLY confirm data return/destruction
   * (`confirmDataReturnOrDestruction: true`, checked here rather than by
   * `class-validator` — the `FulfilDsrDto` staff-attestation precedent),
   * stamping `terminationDataReturnConfirmedAt` and starting the
   * (newly-registered) `vendor_termination_access_revocation` SLA timer
   * (2 business days). Status-conditional — 409s a second termination. */
  async terminate(
    id: string,
    dto: TerminateVendorDto,
    actorUserId: string,
  ): Promise<Vendor> {
    const existing = await this.vendors.findById(id);
    if (!existing) throw new NotFoundException('Vendor not found');
    if (!dto.confirmDataReturnOrDestruction) {
      throw new UnprocessableEntityException(
        refusal(
          'VENDOR_TERMINATION_NEEDS_ATTESTATION',
          'Terminating a vendor requires an explicit confirmDataReturnOrDestruction: true attestation.',
        ),
      );
    }
    if (existing.terminationDataReturnConfirmedAt) {
      throw new ConflictException(`Vendor ${id} has already been terminated.`);
    }

    const now = new Date();
    const updated = await this.vendors.terminate(id, now);
    if (!updated) {
      throw new ConflictException(`Vendor ${id} has already been terminated.`);
    }

    const dueAt = await this.slaTimers.computeDueAt(
      VENDOR_TERMINATION_ACCESS_REVOCATION_SLA_WORKFLOW,
      now,
    );
    await this.slaTimers.startTimer({
      entityType: 'Vendor',
      entityId: id,
      workflowName: VENDOR_TERMINATION_ACCESS_REVOCATION_SLA_WORKFLOW,
      dueAt,
      baseDate: now,
      actorUserId,
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Vendor',
      entityId: id,
      afterValue: {
        terminationDataReturnConfirmedAt: now.toISOString(),
      },
    });

    return updated;
  }

  /** Backlog #71 checkbox 3's second half — access revocation, which must
   * follow termination. Status-conditional — 409s a second revocation. */
  async revokeAccess(id: string, actorUserId: string): Promise<Vendor> {
    const existing = await this.vendors.findById(id);
    if (!existing) throw new NotFoundException('Vendor not found');
    if (!existing.terminationDataReturnConfirmedAt) {
      throw new UnprocessableEntityException(
        refusal(
          'VENDOR_NOT_TERMINATED_YET',
          `Vendor ${id} has not been terminated yet — call terminate first.`,
        ),
      );
    }
    if (existing.accessRevokedAt) {
      throw new ConflictException(
        `Vendor ${id}'s access has already been revoked.`,
      );
    }

    const now = new Date();
    const updated = await this.vendors.revokeAccess(id, now);
    if (!updated) {
      throw new ConflictException(
        `Vendor ${id}'s access has already been revoked.`,
      );
    }

    await this.slaTimers.resolve({
      entityType: 'Vendor',
      entityId: id,
      workflowName: VENDOR_TERMINATION_ACCESS_REVOCATION_SLA_WORKFLOW,
      actorUserId,
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'Vendor',
      entityId: id,
      afterValue: { accessRevokedAt: now.toISOString() },
    });

    return updated;
  }

  /** Backlog #71 checkbox 1 — the queryable form of a rule that IS enforced
   * elsewhere: `data-sharing-approval.service.ts:76` refuses a share with a
   * 422 when it is not ready. This endpoint only ANSWERS; it refuses nothing,
   * which is why a screen can call it to show why a share would fail.
   * Corrected 2026-11-06 — it said "not a live gate". */
  async dataShareReadiness(id: string): Promise<DataShareReadiness> {
    const vendor = await this.vendors.findById(id);
    if (!vendor) throw new NotFoundException('Vendor not found');

    const activeDpa = await this.dpas.findActiveByVendorId(id);
    return computeDataShareReadiness(id, vendor.riskTier, activeDpa);
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `Vendor audit (${input.action} ${input.entityId}) failed: ${(err as Error).message}`,
      );
    }
  }
}
