import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { PrismaService } from '../../prisma/prisma.service';
import type { FilledWithAnswers } from '../../repositories/operation-form.repository';
import { UserRepository } from '../../repositories/user.repository';
import { VendorRepository } from '../../repositories/vendor.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { isoDay } from '../finance/money-day';
import { DutySegregationService } from '../duty-segregation/duty-segregation.service';
import { NO, YES } from '../operation-form/operation-form.config';
import { OperationFormService } from '../operation-form/operation-form.service';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import type {
  DecideVendorAssessmentDto,
  SaveVendorAssessmentDto,
} from './dto/vendor-relationship.dto';
import {
  CROSS_BORDER_WORD,
  DECISION_WORD,
  decisionIn,
  TIER_WORD,
} from './vendor-decision';
import { VENDOR_ASSESSMENT_ACT, type RiskTier } from './vendor.config';
import { vendorIsTerminated } from './vendor-refusals';
import { VendorService } from './vendor.service';

const SYSTEM_FILLS: ReadonlySet<string> = new Set([
  'vendor.name',
  'vendor.crossBorder',
  'vendor.subProcessors',
  'vendor.riskTier',
  'vendor.agreementNeeded',
  'vendor.decision',
]);

/**
 * PRIV-SOP-10, steps 1–4 and PRIV-FRM-07 — A PARTY IS ASSESSED BEFORE ITS CONTRACT.
 *
 * Whoever owns the relationship fills the paper, and the data-protection officer decides it: approved,
 * refused, or sent back for more. The paper is a filled form of the office; its tier, its place and its
 * sub-processors are also the vendor's own facts, because the rest of the system works with them.
 */
@Injectable()
export class VendorAssessmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vendors: VendorRepository,
    private readonly vendorRules: VendorService,
    private readonly forms: OperationFormService,
    private readonly users: UserRepository,
    private readonly dutySegregation: DutySegregationService,
    private readonly audit: AuditService,
  ) {}

  template() {
    return this.forms.template('THIRD_PARTY', SYSTEM_FILLS);
  }

  async list(vendorId: string, userId: string) {
    const filled = await this.forms.ofRecords('THIRD_PARTY', { vendorId });
    const names = await this.users.displayNamesForUserIds(
      filled.flatMap((f) => [f.createdByUserId, f.completedByUserId]),
    );
    return Promise.all(
      filled.map(async (f) => {
        const { answers, notes } = await this.forms.read(f, userId);
        return {
          id: f.id,
          serialYear: f.serialYear,
          serialNumber: f.serialNumber,
          waiting: f.state === 'DRAFT',
          cancelled: f.state === 'CANCELLED',
          decision: decisionIn(
            answers.find((a) => a.meaning === 'vendor.decision')?.value,
          ),
          note: notes.get('vendor.decision') ?? null,
          writtenByMe: this.wrote(f, userId),
          createdAt: f.createdAt,
          createdByName: names.get(f.createdByUserId) ?? null,
          decidedAt: f.completedAt,
          decidedByName: f.completedByUserId
            ? (names.get(f.completedByUserId) ?? null)
            : null,
          answers,
        };
      }),
    );
  }

  /** A new one, or the one still waiting: a vendor has one open assessment at a time. */
  async save(
    vendorId: string,
    dto: SaveVendorAssessmentDto,
    actor: AuthenticatedUser,
  ): Promise<{ id: string }> {
    const vendor = await this.vendors.findById(vendorId);
    if (!vendor) throw new NotFoundException('Vendor not found');
    if (vendor.terminationDataReturnConfirmedAt) throw vendorIsTerminated();

    const id = await this.users.withCapabilityLocked(
      `vendor-assessment:${vendorId}`,
      async () => {
        const filled = (
          await this.forms.ofRecords('THIRD_PARTY', { vendorId })
        ).find((f) => f.state === 'DRAFT');
        const prepared = await this.forms.prepare({
          operation: 'THIRD_PARTY',
          filled,
          given: dto.answers,
          system: SYSTEM_FILLS,
          known: {
            'vendor.name': vendor.name,
            'vendor.crossBorder':
              CROSS_BORDER_WORD[dto.crossBorderTransfer ? 'yes' : 'no'],
            'vendor.subProcessors': dto.usesSubProcessors
              ? `${YES} — ${dto.subProcessorDetails}`
              : NO,
            'vendor.riskTier': TIER_WORD[dto.riskTier],
            // PRIV-STD-04, 6.4: asked of the medium and the high.
            'vendor.agreementNeeded': dto.riskTier === 'low' ? NO : YES,
            // What was still asked has been answered: the paper waits again.
            'vendor.decision': '',
            'vendor.owner.name':
              (await this.users.displayNameForUserId(actor.id)) ?? '',
            'vendor.owner.date': isoDay(todayInJordan()),
          },
          userId: actor.id,
        });
        this.forms.refuseEmpty(prepared);
        await this.prisma.client.$transaction(async (tx) => {
          await this.forms.write(tx, prepared, { vendorId }, actor.id);
          await tx.vendor.update({
            where: { id: vendorId },
            data: {
              crossBorderTransfer: dto.crossBorderTransfer,
              usesSubProcessors: dto.usesSubProcessors,
            },
          });
        });
        await this.audit.record({
          userId: actor.id,
          action: prepared.isNew ? 'CREATE' : 'UPDATE',
          entityType: 'FilledForm',
          entityId: prepared.id,
          afterValue: {
            operation: 'THIRD_PARTY',
            vendorId,
            riskTier: dto.riskTier,
            crossBorderTransfer: dto.crossBorderTransfer,
            usesSubProcessors: dto.usesSubProcessors,
          },
        });
        return prepared.id;
      },
    );
    return { id };
  }

  async decide(
    vendorId: string,
    assessmentId: string,
    dto: DecideVendorAssessmentDto,
    actor: AuthenticatedUser,
  ): Promise<{ id: string }> {
    const filled = await this.forms.find(assessmentId);
    if (filled?.vendorId !== vendorId)
      throw new NotFoundException('Assessment not found');
    if (filled.state !== 'DRAFT') throw this.alreadyDecided();

    const { answers } = await this.forms.read(filled, actor.id);
    const says = (meaning: string) =>
      answers.find((a) => a.meaning === meaning)?.value ?? null;
    if (decisionIn(says('vendor.decision')) === 'MORE_INFORMATION')
      throw new ConflictException(
        refusal(
          'VENDOR_ASSESSMENT_WAITS_FOR_ITS_ANSWER',
          'More information was asked for and has not been given yet.',
        ),
      );
    if (this.wrote(filled, actor.id)) {
      await this.dutySegregation.resolveSecondRow({
        entity: 'Vendor',
        entityId: vendorId,
        actName: VENDOR_ASSESSMENT_ACT,
        checkerPermission: 'dpa.approve',
        context: 'VendorAssessment.decide',
        actorUserId: actor.id,
        organizationId: actor.organizationId,
        reason: dto.combinedDutyReason,
        refuse: () => {
          throw new UnprocessableEntityException(
            refusal(
              'VENDOR_ASSESSMENT_NEEDS_ANOTHER_PERSON',
              'Whoever wrote the assessment does not decide it.',
            ),
          );
        },
      });
    }
    const final = dto.decision !== 'MORE_INFORMATION';
    const prepared = await this.forms.prepare({
      operation: 'THIRD_PARTY',
      filled,
      given: [],
      system: SYSTEM_FILLS,
      known: {
        'vendor.decision': DECISION_WORD[dto.decision],
        ...(final
          ? {
              'officer.name':
                (await this.users.displayNameForUserId(actor.id)) ?? '',
              'officer.date': isoDay(todayInJordan()),
            }
          : {}),
      },
      userId: actor.id,
    });
    prepared.rows.push(
      ...(await this.forms.note(
        filled,
        'vendor.decision',
        dto.note ?? '',
        actor.id,
      )),
    );
    await this.prisma.client.$transaction(async (tx) => {
      // The state is read again under the row's lock: of two decisions only the first is written.
      await tx.$queryRaw`SELECT "id" FROM "FilledForm" WHERE "id" = ${filled.id} FOR UPDATE`;
      const open = await tx.filledForm.count({
        where: { id: filled.id, state: 'DRAFT' },
      });
      if (open === 0) throw this.alreadyDecided();
      await this.forms.write(tx, prepared, { vendorId }, actor.id);
      if (final) await this.forms.complete(tx, filled.id, actor.id);
    });
    await this.audit.record({
      userId: actor.id,
      action: 'APPROVE',
      entityType: 'FilledForm',
      entityId: filled.id,
      afterValue: {
        operation: 'THIRD_PARTY',
        vendorId,
        decision: dto.decision,
        ...(dto.note ? { reason: dto.note } : {}),
      },
    });
    if (dto.decision === 'APPROVED') {
      const tier = (Object.keys(TIER_WORD) as RiskTier[]).find(
        (t) => TIER_WORD[t] === says('vendor.riskTier'),
      );
      if (tier) {
        await this.vendorRules.setRiskTier(
          vendorId,
          { riskTier: tier },
          actor.id,
        );
      }
    }
    return { id: filled.id };
  }

  /** Whoever wrote any of it, apart from the decision itself, is not the one who decides. */
  private wrote(filled: FilledWithAnswers, userId: string): boolean {
    const decisionItem = filled.version.items.find(
      (i) => i.meaning === 'vendor.decision',
    )?.id;
    return (
      filled.createdByUserId === userId ||
      filled.answers.some(
        (a) => a.filledByUserId === userId && a.itemId !== decisionItem,
      )
    );
  }

  private alreadyDecided() {
    return new ConflictException(
      refusal(
        'VENDOR_ASSESSMENT_ALREADY_DECIDED',
        'This assessment has already been decided.',
      ),
    );
  }
}
