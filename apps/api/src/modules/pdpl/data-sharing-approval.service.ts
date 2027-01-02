import {
  DeadlineExtensionService,
  type WithExtension,
} from '../calendar/deadline-extension.service';
import {
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import type { RecordAuditEntryInput } from '../audit/audit.service';
import { SlaTimerService } from '../sla/sla-timer.service';
import { assertSecureChannel } from '../security/secure-channel.util';
import { DataSharingApprovalRepository } from '../../repositories/data-sharing-approval.repository';
import { VendorRepository } from '../../repositories/vendor.repository';
import { DataProcessingAgreementRepository } from '../../repositories/data-processing-agreement.repository';
import { computeDataShareReadiness } from '../supporting-operations/vendor.config';
import {
  DATA_SHARING_SLA_WORKFLOW,
  dataSharingApprovalAuditSnapshot,
  deriveDataSharingApprovalView,
  type DataSharingApprovalView,
} from './data-sharing-approval.config';
import type { CreateDataSharingApprovalDto } from './dto/create-data-sharing-approval.dto';
import type { ListDataSharingApprovalsQueryDto } from './dto/list-data-sharing-approvals-query.dto';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { refusal } from '../../common/domain-refusal-codes';

const DEFAULT_LIST_TAKE = 200;

/**
 * M08 — Third Parties & Data Sharing. `data-sharing.request` (the maker,
 * broad) gates `create()`; `data-sharing.approve` (DPO, the checker) gates
 * `approve()`/`decline()`. See `data-sharing-approval.config.ts`'s header
 * comment for the risk-tiering wiring, the regulatory-channel exemption,
 * and the approve-vs-decline shape.
 */
@Injectable()
export class DataSharingApprovalService {
  private readonly logger = new Logger(DataSharingApprovalService.name);

  constructor(
    private readonly repo: DataSharingApprovalRepository,
    private readonly vendors: VendorRepository,
    private readonly dpas: DataProcessingAgreementRepository,
    private readonly slaTimer: SlaTimerService,
    private readonly audit: AuditService,
    private readonly dutySegregation: DutySegregationService,
    private readonly extensions: DeadlineExtensionService,
  ) {}

  async create(
    dto: CreateDataSharingApprovalDto,
    actorUserId: string,
  ): Promise<WithExtension<DataSharingApprovalView>> {
    assertSecureChannel(dto.classification, dto.channel);

    const isRegulatoryChannel = dto.isRegulatoryChannel ?? false;

    if (dto.vendorId) {
      const vendor = await this.vendors.findById(dto.vendorId);
      if (!vendor) {
        throw new NotFoundException(`Vendor ${dto.vendorId} not found.`);
      }
      // "regulatory channels ... are exempt from the standard vendor-risk
      // assessment" — the exemption is scoped to THIS check only; the
      // classification/channel check above always runs.
      if (!isRegulatoryChannel) {
        const activeDpa = await this.dpas.findActiveByVendorId(dto.vendorId);
        const readiness = computeDataShareReadiness(
          dto.vendorId,
          vendor.riskTier,
          activeDpa
            ? {
                id: activeDpa.id,
                signedAt: activeDpa.signedAt,
                dpoApprovedByUserId: activeDpa.dpoApprovedByUserId,
              }
            : null,
        );
        if (!readiness.ready) {
          throw new UnprocessableEntityException(
            refusal(
              'VENDOR_NOT_READY_FOR_A_DATA_SHARE', // ⚠️ THE CODES, and that is deliberate on a 422 whose Arabic the web owns.
              // `readiness.reasons` carries codes now (owner decision 178/180), so this message
              // reads e.g. «NO_SIGNED_DPA» rather than a sentence. It is the api's own log and
              // developer-facing text; what a BROKER sees is the screen's sentence for the same
              // code. ⛔ Re-deriving English here would put a second home for the words one layer
              // from the one that was just removed.
              `Vendor is not ready for a data share: ${readiness.reasons.join('; ')}`,
            ),
          );
        }
      }
    }

    const now = new Date();
    const slaDueAt = await this.slaTimer.computeDueAt(
      DATA_SHARING_SLA_WORKFLOW,
      now,
      { regulatoryChannel: isRegulatoryChannel },
    );

    const row = await this.repo.create({
      vendorId: dto.vendorId ?? null,
      description: dto.description,
      classification: dto.classification,
      channel: dto.channel,
      isRegulatoryChannel,
      requestedByUserId: actorUserId,
      slaDueAt,
    });

    await this.safeAudit({
      userId: actorUserId,
      action: 'CREATE',
      entityType: 'DataSharingApproval',
      entityId: row.id,
      afterValue: dataSharingApprovalAuditSnapshot(row),
      isSensitiveDataAccess: true,
    });

    await this.slaTimer.startTimer({
      entityType: 'DataSharingApproval',
      entityId: row.id,
      workflowName: DATA_SHARING_SLA_WORKFLOW,
      dueAt: slaDueAt,
      baseDate: now,
      actorUserId,
    });

    return this.extensions.markOne(
      'DataSharingApproval',
      deriveDataSharingApprovalView(row),
    );
  }

  async get(id: string): Promise<WithExtension<DataSharingApprovalView>> {
    return this.extensions.markOne(
      'DataSharingApproval',
      deriveDataSharingApprovalView(await this.load(id)),
    );
  }

  async list(
    query: ListDataSharingApprovalsQueryDto,
  ): Promise<WithExtension<DataSharingApprovalView>[]> {
    const rows = await this.repo.findMany(
      {
        vendorId: query.vendorId,
        classification: query.classification,
        pendingOnly: query.pendingOnly,
      },
      DEFAULT_LIST_TAKE,
    );
    return this.extensions.mark(
      'DataSharingApproval',
      rows.map((r) => deriveDataSharingApprovalView(r)),
    );
  }

  async approve(
    id: string,
    actorUserId: string,
    /** Part 4 — present only when the checker is also the maker in an office that declared COMBINED. */
    combinedDutyReason?: string,
  ): Promise<WithExtension<DataSharingApprovalView>> {
    const existing = await this.load(id);
    const combinedDutyActId = await this.dutySegregation.resolve({
      constraint: 'DataSharingApproval_maker_checker_distinct',
      makerId: existing.requestedByUserId,
      checkerId: actorUserId,
      entityId: id,
      context: 'DataSharingApproval.approve',
      actorUserId,
      reason: combinedDutyReason,
    });

    const decidedAt = new Date();
    const res = await this.repo.approve(
      id,
      actorUserId,
      decidedAt,
      combinedDutyActId,
    );
    if (res.count === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'DATA_SHARING_ALREADY_DECIDED',
          `Data sharing request ${id} has already been decided.`,
        ),
      );
    }

    const row = await this.load(id);
    await this.safeAudit({
      userId: actorUserId,
      action: 'APPROVE',
      entityType: 'DataSharingApproval',
      entityId: row.id,
      afterValue: dataSharingApprovalAuditSnapshot(row),
      isSensitiveDataAccess: true,
    });
    await this.slaTimer.resolve({
      entityType: 'DataSharingApproval',
      entityId: row.id,
      workflowName: DATA_SHARING_SLA_WORKFLOW,
      actorUserId,
    });

    return this.extensions.markOne(
      'DataSharingApproval',
      deriveDataSharingApprovalView(row),
    );
  }

  /** Leaves `approvedByUserId` null — "reviewed and declined," no
   * maker/checker distinct-actor requirement applies (see this file's
   * config header comment). */
  async decline(
    id: string,
    actorUserId: string,
  ): Promise<WithExtension<DataSharingApprovalView>> {
    await this.load(id);
    const decidedAt = new Date();
    const res = await this.repo.decline(id, decidedAt);
    if (res.count === 0) {
      throw new UnprocessableEntityException(
        refusal(
          'DATA_SHARING_ALREADY_DECIDED',
          `Data sharing request ${id} has already been decided.`,
        ),
      );
    }

    const row = await this.load(id);
    await this.safeAudit({
      userId: actorUserId,
      action: 'REJECT',
      entityType: 'DataSharingApproval',
      entityId: row.id,
      afterValue: dataSharingApprovalAuditSnapshot(row),
      isSensitiveDataAccess: true,
    });
    await this.slaTimer.resolve({
      entityType: 'DataSharingApproval',
      entityId: row.id,
      workflowName: DATA_SHARING_SLA_WORKFLOW,
      actorUserId,
    });

    return this.extensions.markOne(
      'DataSharingApproval',
      deriveDataSharingApprovalView(row),
    );
  }

  private async load(id: string) {
    const row = await this.repo.findById(id);
    if (!row) {
      throw new NotFoundException(`Data sharing request ${id} not found.`);
    }
    return row;
  }

  private async safeAudit(input: RecordAuditEntryInput): Promise<void> {
    try {
      await this.audit.record(input);
    } catch (err) {
      this.logger.error(
        `DataSharingApproval audit (${input.action} ${input.entityId}) failed after the write committed: ${(err as Error).message}`,
      );
    }
  }
}
