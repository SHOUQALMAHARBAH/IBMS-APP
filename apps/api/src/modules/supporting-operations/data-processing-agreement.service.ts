import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { DECLARATION_REASON_MIN_LENGTH } from '../../common/declaration-reason';
import { refusal } from '../../common/domain-refusal-codes';
import {
  DataProcessingAgreementRepository,
  type DataProcessingAgreementWithAct,
} from '../../repositories/data-processing-agreement.repository';
import { VendorRepository } from '../../repositories/vendor.repository';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { UserRepository } from '../../repositories/user.repository';
import { PaperService } from '../paper/paper.service';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type { SignAgreementDto } from './dto/vendor-relationship.dto';
import { missingClauses, type DpaActorNames } from './vendor.config';
import { vendorIsTerminated } from './vendor-refusals';

/** Process 71 (backlog Part C #71, Domain H) — `DataProcessingAgreement`'s
 * first real writer. The maker (`assessedByUserId`, this module's own
 * `vendor.update`) and checker (`dpoApprovedByUserId`, `dpa.approve`)
 * are two DISTINCT pre-seeded permission codes — the maker-checker
 * default, already anticipated by the DB `CHECK` constraint added in the
 * A.5 foundational work. */
@Injectable()
export class DataProcessingAgreementService {
  private readonly logger = new Logger(DataProcessingAgreementService.name);

  constructor(
    private readonly dpas: DataProcessingAgreementRepository,
    /** Item 4(a) — decision 48's resolver, the one place that answers "who did this". */
    private readonly users: UserRepository,
    private readonly vendors: VendorRepository,
    private readonly audit: AuditService,
    private readonly dutySegregation: DutySegregationService,
    private readonly papers: PaperService,
  ) {}

  async create(
    vendorId: string,
    actorUserId: string,
  ): Promise<DataProcessingAgreementWithAct & DpaActorNames> {
    const vendor = await this.vendors.findById(vendorId);
    if (!vendor) throw new NotFoundException('Vendor not found');

    const dpa = await this.dpas.create({
      vendorId,
      assessedByUserId: actorUserId,
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'DataProcessingAgreement',
      entityId: dpa.id,
      afterValue: { vendorId, assessedByUserId: actorUserId },
    });

    return (await this.withNames([dpa]))[0];
  }

  async listByVendor(
    vendorId: string,
  ): Promise<(DataProcessingAgreementWithAct & DpaActorNames)[]> {
    const vendor = await this.vendors.findById(vendorId);
    if (!vendor) throw new NotFoundException('Vendor not found');
    const rows = await this.dpas.findByVendorId(vendorId);
    /* BATCHED — one resolve for the whole register rather than two per row, which is how a
     * vendor with a long agreement history stops loading. */
    return this.withNames(rows);
  }

  /** PRIV-STD-04, 6.4 — the signed paper itself, its days, and which clauses of annex A it holds. */
  async sign(
    id: string,
    dto: SignAgreementDto,
    actorUserId: string,
  ): Promise<DataProcessingAgreementWithAct & DpaActorNames> {
    const existing = await this.dpas.findById(id);
    if (!existing)
      throw new NotFoundException('Data Processing Agreement not found');
    const vendor = await this.vendors.findById(existing.vendorId);
    if (vendor?.terminationDataReturnConfirmedAt) throw vendorIsTerminated();

    const signedAt = dayFromIso(dto.signedOn);
    const expiresAt = dto.expiresOn ? dayFromIso(dto.expiresOn) : null;
    if (signedAt > todayInJordan()) {
      throw new UnprocessableEntityException(
        refusal(
          'AGREEMENT_SIGNING_DAY_IS_AHEAD',
          'The day the agreement was signed is still to come.',
        ),
      );
    }
    if (expiresAt !== null && expiresAt <= signedAt) {
      throw new UnprocessableEntityException(
        refusal(
          'AGREEMENT_ENDS_BEFORE_ITS_SIGNING',
          'The agreement ends on or before the day it was signed.',
        ),
      );
    }
    const missing = missingClauses(
      dto.clauses,
      vendor?.crossBorderTransfer ?? null,
    );
    const reason = dto.missingClausesReason ?? null;
    if (
      missing.length > 0 &&
      (reason?.length ?? 0) < DECLARATION_REASON_MIN_LENGTH
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'AGREEMENT_MISSING_CLAUSES_NEED_A_REASON',
          `The agreement misses ${missing.join(', ')}: say why it is signed without them.`,
        ),
      );
    }

    const signed = await this.dpas.sign(
      id,
      {
        signedAt,
        expiresAt,
        clauses: dto.clauses,
        missingClausesReason: missing.length > 0 ? reason : null,
      },
      { paperId: dto.paperId, userId: actorUserId },
    );
    if (!signed) {
      throw new ConflictException(
        `Data Processing Agreement ${id} has already been signed.`,
      );
    }

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'DataProcessingAgreement',
      entityId: id,
      afterValue: {
        signedAt: signedAt.toISOString(),
        expiresAt: expiresAt?.toISOString() ?? null,
        clauses: dto.clauses,
        missingClauses: missing,
        missingClausesReason: signed.missingClausesReason,
      },
    });

    return (await this.withNames([signed]))[0];
  }

  async paper(id: string, actorUserId: string) {
    const agreement = await this.dpas.findById(id);
    if (!agreement)
      throw new NotFoundException('Data Processing Agreement not found');
    return this.papers.openNamed(agreement.documentId, actorUserId);
  }

  /** `dpa.approve` (DPO only) — the checker step. `assertDifferentActors`
   * is the application-layer backstop; `DataProcessingAgreement_
   * maker_checker_distinct` is the DB one. */
  async dpoApprove(
    id: string,
    actorUserId: string,
    /** Part 4 — present only when the checker is also the maker in an office that declared COMBINED. */
    combinedDutyReason?: string,
  ): Promise<DataProcessingAgreementWithAct & DpaActorNames> {
    const existing = await this.dpas.findById(id);
    if (!existing)
      throw new NotFoundException('Data Processing Agreement not found');

    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'DataProcessingAgreement_maker_checker_distinct',
      makerId: existing.assessedByUserId ?? '',
      checkerId: actorUserId,
      entityId: id,
      context: 'DataProcessingAgreement.dpoApprove',
      actorUserId,
      reason: combinedDutyReason,
    });

    const approved = await this.dpas.dpoApprove(
      id,
      actorUserId,
      combinedDutyActId,
    );
    if (!approved) {
      throw new ConflictException(
        `Data Processing Agreement ${id} has already been DPO-approved.`,
      );
    }

    await this.safeAudit({
      userId: actorUserId,
      action: 'UPDATE',
      entityType: 'DataProcessingAgreement',
      entityId: id,
      afterValue: { dpoApprovedByUserId: actorUserId },
      isSensitiveDataAccess: true,
    });

    return (await this.withNames([approved]))[0];
  }

  /**
   * ONE place the four projection paths get their names, so the pair is resolved identically
   * wherever a DPA is returned. Decision 48's resolver takes IDS and is batched; a MISSING key
   * reports NO NAME, never the uuid.
   */
  private async withNames<
    T extends {
      assessedByUserId: string | null;
      dpoApprovedByUserId: string | null;
      signedAt: Date | null;
      clauses: string[];
      vendor: { crossBorderTransfer: boolean | null };
    },
  >(rows: readonly T[]): Promise<(T & DpaActorNames)[]> {
    const names = await this.users.displayNamesForUserIds(
      rows.flatMap((r) => [r.assessedByUserId, r.dpoApprovedByUserId]),
    );
    return rows.map((r) => ({
      ...r,
      assessedByName: r.assessedByUserId
        ? (names.get(r.assessedByUserId) ?? null)
        : null,
      dpoApprovedByName: r.dpoApprovedByUserId
        ? (names.get(r.dpoApprovedByUserId) ?? null)
        : null,
      missingClauses: r.signedAt
        ? missingClauses(r.clauses, r.vendor.crossBorderTransfer)
        : [],
    }));
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `DataProcessingAgreement audit (${input.action} ${input.entityId}) failed: ${(err as Error).message}`,
      );
    }
  }
}
