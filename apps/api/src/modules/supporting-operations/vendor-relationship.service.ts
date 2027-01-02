import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Prisma } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { UserRepository } from '../../repositories/user.repository';
import { VendorRelationshipRepository } from '../../repositories/vendor-relationship.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { PaperService } from '../paper/paper.service';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { SlaTimerService } from '../sla/sla-timer.service';
import type {
  AddSubProcessorDto,
  RecordVendorReviewDto,
  VendorContractDto,
  VendorDisposalChecksDto,
} from './dto/vendor-relationship.dto';
import { VendorAssessmentService } from './vendor-assessment.service';
import {
  SUB_PROCESSOR_ACT,
  VENDOR_ANNUAL_REVIEW_SLA_WORKFLOW,
  VENDOR_SUGGESTED_TIERS,
  type VendorType,
} from './vendor.config';
import { vendorIsTerminated } from './vendor-refusals';

type VendorFile = NonNullable<
  Awaited<ReturnType<VendorRelationshipRepository['find']>>
>;

/** PRIV-SOP-10 and PRIV-STD-04 — a party, from its assessment to the end of its work. */
@Injectable()
export class VendorRelationshipService {
  constructor(
    private readonly vendors: VendorRelationshipRepository,
    private readonly assessments: VendorAssessmentService,
    private readonly users: UserRepository,
    private readonly slaTimers: SlaTimerService,
    private readonly dutySegregation: DutySegregationService,
    private readonly papers: PaperService,
    private readonly audit: AuditService,
  ) {}

  async get(id: string, actor: AuthenticatedUser) {
    const vendor = await this.load(id);
    const [form, assessments, names] = await Promise.all([
      this.assessments.template(),
      this.assessments.list(id, actor.id),
      this.users.displayNamesForUserIds([
        ...vendor.reviews.map((r) => r.recordedByUserId),
        ...vendor.subProcessors.flatMap((s) => [
          s.recordedByUserId,
          s.approvedByUserId,
        ]),
      ]),
    ]);
    return {
      suggestedTiers:
        VENDOR_SUGGESTED_TIERS[vendor.vendorType as VendorType] ?? [],
      contractStartedOn: vendor.contractStartedOn,
      crossBorderTransfer: vendor.crossBorderTransfer,
      usesSubProcessors: vendor.usesSubProcessors,
      disposalChecks: vendor.disposalChecks,
      returnProof: vendor.returnProofDocument,
      form,
      assessments,
      reviews: vendor.reviews.map((r) => ({
        id: r.id,
        reviewedOn: r.reviewedOn,
        result: r.result,
        refusedUpdatedAgreement: r.refusedUpdatedAgreement,
        note: r.note,
        recordedByName: names.get(r.recordedByUserId) ?? null,
      })),
      subProcessors: vendor.subProcessors.map((s) => ({
        id: s.id,
        name: s.name,
        service: s.service,
        outsideJordan: s.outsideJordan,
        state: stateOfSubProcessor(s),
        recordedByMe: s.recordedByUserId === actor.id,
        approvedOn: s.approvedOn,
        endedOn: s.endedOn,
        recordedAt: s.recordedAt,
        recordedByName: names.get(s.recordedByUserId) ?? null,
        approvedByName: s.approvedByUserId
          ? (names.get(s.approvedByUserId) ?? null)
          : null,
      })),
    };
  }

  async setContract(
    id: string,
    dto: VendorContractDto,
    actor: AuthenticatedUser,
  ) {
    await this.load(id, { open: true });
    const [last] = (await this.assessments.list(id, actor.id)).filter(
      (a) => !a.waiting && !a.cancelled,
    );
    if (last?.decision === 'REFUSED')
      throw new UnprocessableEntityException(
        refusal(
          'VENDOR_CONTRACT_AFTER_A_REFUSAL',
          'The last assessment refused this vendor: a contract does not start on it.',
        ),
      );
    await this.vendors.setContract(id, dayFromIso(dto.contractStartedOn));
    await this.record(actor, 'UPDATE', id, {
      contractStartedOn: dto.contractStartedOn,
    });
    return { id };
  }

  async setDisposalChecks(
    id: string,
    dto: VendorDisposalChecksDto,
    actor: AuthenticatedUser,
  ) {
    await this.load(id, { open: true });
    await this.vendors.setDisposalChecks(id, dto.checks);
    await this.record(actor, 'UPDATE', id, { disposalChecks: dto.checks });
    return { id };
  }

  /** PRIV-SOP-10 step 9: the review with its result, and the next one a year after its day. */
  async recordReview(
    id: string,
    dto: RecordVendorReviewDto,
    actor: AuthenticatedUser,
  ) {
    const vendor = await this.load(id, { open: true });
    if (!vendor.annualReviewDueAt) {
      throw new UnprocessableEntityException(
        refusal(
          'VENDOR_HAS_NO_SCHEDULED_REVIEW',
          `Vendor ${id} has no annual review currently scheduled.`,
        ),
      );
    }
    const today = todayInJordan();
    const reviewedOn = dayFromIso(dto.reviewedOn);
    if (reviewedOn > today) {
      throw new UnprocessableEntityException(
        refusal(
          'VENDOR_REVIEW_DAY_IS_AHEAD',
          'The day of the review is still to come.',
        ),
      );
    }
    const now = new Date();
    const baseDate = reviewedOn < today ? reviewedOn : now;
    const dueAt = await this.slaTimers.computeDueAt(
      VENDOR_ANNUAL_REVIEW_SLA_WORKFLOW,
      baseDate,
    );
    const reviewId = await this.vendors.addReview(
      id,
      {
        reviewedOn,
        result: dto.result,
        refusedUpdatedAgreement: dto.refusedUpdatedAgreement,
        note: dto.note || null,
        recordedByUserId: actor.id,
      },
      dueAt,
    );
    const timer = {
      entityType: 'Vendor',
      entityId: id,
      workflowName: VENDOR_ANNUAL_REVIEW_SLA_WORKFLOW,
      actorUserId: actor.id,
    };
    await this.slaTimers.resolve({ ...timer, createdBefore: now });
    await this.slaTimers.startTimer({ ...timer, dueAt, baseDate });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'VendorReview',
      entityId: reviewId,
      afterValue: {
        vendorId: id,
        reviewedOn: dto.reviewedOn,
        result: dto.result,
        refusedUpdatedAgreement: dto.refusedUpdatedAgreement,
        annualReviewDueAt: dueAt.toISOString(),
      },
    });
    return { id: reviewId };
  }

  async addSubProcessor(
    id: string,
    dto: AddSubProcessorDto,
    actor: AuthenticatedUser,
  ) {
    await this.load(id, { open: true });
    const subId = await this.vendors.addSubProcessor(
      id,
      {
        name: dto.name,
        service: dto.service,
        outsideJordan: dto.outsideJordan,
      },
      actor.id,
    );
    await this.recordSub(actor, 'CREATE', subId, {
      vendorId: id,
      name: dto.name,
      service: dto.service,
      outsideJordan: dto.outsideJordan,
    });
    return { id: subId };
  }

  async approveSubProcessor(
    id: string,
    subId: string,
    combinedDutyReason: string | undefined,
    actor: AuthenticatedUser,
  ) {
    await this.load(id, { open: true });
    const sub = await this.subOr404(id, subId);
    if (stateOfSubProcessor(sub) !== 'WAITING') throw alreadyAnswered();
    if (sub.recordedByUserId === actor.id) {
      await this.dutySegregation.resolveSecondRow({
        entity: 'VendorSubProcessor',
        entityId: subId,
        actName: SUB_PROCESSOR_ACT,
        checkerPermission: 'dpa.approve',
        context: 'VendorSubProcessor.approve',
        actorUserId: actor.id,
        organizationId: actor.organizationId,
        reason: combinedDutyReason,
        refuse: () => {
          throw new UnprocessableEntityException(
            refusal(
              'SUB_PROCESSOR_NEEDS_ANOTHER_PERSON',
              'Whoever recorded the sub-processor does not approve it.',
            ),
          );
        },
      });
    }
    const today = todayInJordan();
    if (!(await this.vendors.approveSubProcessor(subId, today, actor.id)))
      throw alreadyAnswered();
    await this.recordSub(actor, 'APPROVE', subId, { vendorId: id });
    return { id: subId };
  }

  /** PRIV-STD-04, 6.6: the office may object before the sub-processor is given anything. */
  async objectToSubProcessor(
    id: string,
    subId: string,
    reason: string,
    actor: AuthenticatedUser,
  ) {
    await this.load(id);
    await this.subOr404(id, subId);
    if (
      !(await this.vendors.endSubProcessor(subId, todayInJordan(), 'WAITING'))
    )
      throw alreadyAnswered();
    await this.recordSub(actor, 'REJECT', subId, { vendorId: id, reason });
    return { id: subId };
  }

  async endSubProcessor(id: string, subId: string, actor: AuthenticatedUser) {
    await this.load(id);
    await this.subOr404(id, subId);
    if (
      !(await this.vendors.endSubProcessor(subId, todayInJordan(), 'APPROVED'))
    )
      throw alreadyAnswered();
    await this.recordSub(actor, 'UPDATE', subId, { vendorId: id, ended: true });
    return { id: subId };
  }

  /** What the vendor sent after the end: his confirmation, or the certificate that he destroyed it. */
  async fileReturnProof(id: string, paperId: string, actor: AuthenticatedUser) {
    const vendor = await this.load(id);
    if (!vendor.terminationDataReturnConfirmedAt)
      throw new UnprocessableEntityException(
        refusal(
          'VENDOR_NOT_TERMINATED_YET',
          `Vendor ${id} has not been terminated yet — call terminate first.`,
        ),
      );
    if (!(await this.vendors.fileReturnProof(id, paperId, actor.id)))
      throw new ConflictException(
        refusal(
          'VENDOR_RETURN_PROOF_IS_FILED',
          'A confirmation is already filed on this vendor.',
        ),
      );
    await this.record(actor, 'UPDATE', id, { returnProofFiled: true });
    return { id };
  }

  async returnProof(id: string, actor: AuthenticatedUser) {
    const vendor = await this.load(id);
    return this.papers.openNamed(vendor.returnProofDocumentId, actor.id);
  }

  private async load(
    id: string,
    asked: { open: boolean } = { open: false },
  ): Promise<VendorFile> {
    const vendor = await this.vendors.find(id);
    if (!vendor) throw new NotFoundException('Vendor not found');
    if (asked.open && vendor.terminationDataReturnConfirmedAt)
      throw vendorIsTerminated();
    return vendor;
  }

  private async subOr404(vendorId: string, id: string) {
    const sub = await this.vendors.subProcessor(vendorId, id);
    if (!sub) throw new NotFoundException('Sub-processor not found');
    return sub;
  }

  private record(
    actor: AuthenticatedUser,
    action: 'UPDATE',
    id: string,
    afterValue: Prisma.InputJsonObject,
  ) {
    return this.audit.record({
      userId: actor.id,
      action,
      entityType: 'Vendor',
      entityId: id,
      afterValue,
    });
  }

  private recordSub(
    actor: AuthenticatedUser,
    action: 'CREATE' | 'UPDATE' | 'APPROVE' | 'REJECT',
    id: string,
    afterValue: Prisma.InputJsonObject,
  ) {
    return this.audit.record({
      userId: actor.id,
      action,
      entityType: 'VendorSubProcessor',
      entityId: id,
      afterValue,
    });
  }
}

export type SubProcessorState = 'WAITING' | 'APPROVED' | 'OBJECTED' | 'ENDED';

export function stateOfSubProcessor(sub: {
  approvedOn: Date | null;
  endedOn: Date | null;
}): SubProcessorState {
  if (sub.approvedOn === null)
    return sub.endedOn === null ? 'WAITING' : 'OBJECTED';
  return sub.endedOn === null ? 'APPROVED' : 'ENDED';
}

const alreadyAnswered = () =>
  new ConflictException(
    refusal(
      'SUB_PROCESSOR_ALREADY_ANSWERED',
      'This sub-processor was already approved, objected to or ended.',
    ),
  );
