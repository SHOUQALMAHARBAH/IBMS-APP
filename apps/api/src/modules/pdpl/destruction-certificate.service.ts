import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma, type CertificateOfDestruction } from '@ibms/db';
import { refusal } from '../../common/domain-refusal-codes';
import { PrismaService } from '../../prisma/prisma.service';
import {
  DisposalBatchRepository,
  type DisposalBatchWithAct,
} from '../../repositories/disposal-batch.repository';
import { ErasureRepository } from '../../repositories/erasure.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { UserRepository } from '../../repositories/user.repository';
import { filePrivacyPaper } from '../../repositories/vendor-relationship.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { isoDay } from '../finance/money-day';
import {
  OperationFormService,
  type ReadAnswer,
} from '../operation-form/operation-form.service';
import { PaperService } from '../paper/paper.service';
import { todayInJordan } from '../regulatory-returns/regulatory-shared';
import { dayFromIso } from '../regulatory-returns/regulatory-returns.config';
import type { IssueCertificateDto } from './dto/destruction-certificate.dto';

const SYSTEM_FILLS: ReadonlySet<string> = new Set([
  'destruction.category',
  'destruction.quantity',
  'destruction.registerReference',
  'destruction.executor',
]);

export interface CertificateView {
  serialYear: number | null;
  serialNumber: number | null;
  issuedAt: Date;
  issuedByName: string | null;
  issuedByUserId: string;
  secondSignedAt: Date | null;
  secondSignedByName: string | null;
  /** The outside party's own certificate. Null where the office destroyed it itself. */
  vendorPaperName: string | null;
  answers: ReadAnswer[];
}

/**
 * PRIV-STD-03, 6.5 and PRIV-FRM-10 — THE CERTIFICATE OF DESTRUCTION.
 *
 * Whoever destroyed the batch in the office completes it and another employee signs it with him; an
 * outside party's certificate is filed with it, and until it arrives the batch stays open.
 */
@Injectable()
export class DestructionCertificateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly batches: DisposalBatchRepository,
    private readonly erasures: ErasureRepository,
    private readonly forms: OperationFormService,
    private readonly users: UserRepository,
    private readonly offices: OrganizationRepository,
    private readonly papers: PaperService,
    private readonly audit: AuditService,
  ) {}

  async template() {
    const [form, outsideParties] = await Promise.all([
      this.forms.template('DESTRUCTION', SYSTEM_FILLS),
      this.batches.outsideParties(),
    ]);
    return { form, outsideParties };
  }

  async issue(
    batch: DisposalBatchWithAct,
    dto: IssueCertificateDto,
    actorUserId: string,
  ): Promise<void> {
    if (batch.status !== 'EXECUTED' && batch.status !== 'CLOSED')
      throw new UnprocessableEntityException(
        refusal(
          'CERTIFICATE_NEEDS_EXECUTED_DISPOSAL',
          `DisposalBatch ${batch.id} is ${batch.status} — a Certificate of Destruction can only be issued once destruction has been recorded (EXECUTED).`,
        ),
      );
    if (await this.batches.findCertificateByBatchId(batch.id))
      throw alreadyIssued();

    const party = dto.vendorId
      ? await this.batches.outsideParty(dto.vendorId)
      : null;
    if (dto.vendorId && !party) throw new NotFoundException('Vendor not found');
    if (party && !dto.paperId)
      throw new UnprocessableEntityException(
        refusal(
          'DESTRUCTION_NEEDS_THE_PARTYS_CERTIFICATE',
          'An outside party destroyed it: its own certificate is filed first.',
        ),
      );

    const names = await this.users.displayNamesForUserIds([
      actorUserId,
      batch.managerApprovedByUserId,
      batch.dpoApprovedByUserId,
    ]);
    const nameOf = (id: string | null) => (id && names.get(id)) || '';
    const dayOf = (at: Date | null) => (at ? isoDay(todayInJordan(at)) : '');
    const today = todayInJordan();
    const erased = (await this.erasures.itemsOf([batch.id])).filter(
      (i) => i.executedAt !== null,
    );
    const leads = erased.filter((i) => i.leadId).length;
    const counted: [string, number][] = (
      [
        ['ملفات العملاء', erased.length - leads],
        ['ملفات العملاء المحتملين', leads],
      ] as [string, number][]
    ).filter(([, count]) => count > 0);
    // A batch of before the erasure by name says nothing of who was in it.
    if (counted.length === 0) counted.push(['سجلات لم تُسمَّ', 0]);

    const prepared = await this.forms.prepare({
      operation: 'DESTRUCTION',
      given: dto.answers,
      system: SYSTEM_FILLS,
      known: {
        'destruction.category': counted.map(([name]) => name).join(' و'),
        'destruction.quantity': counted
          .map(([name, count]) => `${name}: ${count}`)
          .join('، '),
        'destruction.registerReference': String(
          await this.batches.numberInRegister(batch),
        ),
        'destruction.executor': party
          ? party.name
          : `داخلية — ${nameOf(actorUserId)}`,
        'destruction.executorSigner.name': party?.name ?? nameOf(actorUserId),
        'destruction.executorSigner.date': isoDay(today),
        // In the office it is the second employee who confirms it, and he has not yet.
        ...(party
          ? {
              'destruction.manager.name': nameOf(batch.managerApprovedByUserId),
              'destruction.manager.date': dayOf(batch.managerApprovedAt),
            }
          : {}),
        'officer.name': nameOf(batch.dpoApprovedByUserId),
        'officer.date': dayOf(batch.dpoApprovedAt),
      },
      userId: actorUserId,
    });
    this.forms.refuseEmpty(prepared);
    const doneOn = prepared.says.get('destruction.doneOn');
    if (
      doneOn &&
      batch.dpoApprovedAt &&
      (dayFromIso(doneOn) > today ||
        dayFromIso(doneOn) < todayInJordan(batch.dpoApprovedAt))
    )
      throw new UnprocessableEntityException(
        refusal(
          'DESTRUCTION_DAY_IS_NOT_POSSIBLE',
          'The day of destruction lies between the approval of the batch and today.',
        ),
      );

    try {
      await this.prisma.client.$transaction(async (tx) => {
        await tx.certificateOfDestruction.create({
          data: { disposalBatchId: batch.id, issuedByUserId: actorUserId },
        });
        if (party && dto.paperId)
          await tx.disposalBatch.update({
            where: { id: batch.id },
            data: {
              vendorCertificateDocumentId: await filePrivacyPaper(
                tx,
                dto.paperId,
                actorUserId,
              ),
            },
          });
        await this.forms.write(
          tx,
          prepared,
          { disposalBatchId: batch.id },
          actorUserId,
        );
        // With an outside party nobody else signs here: its certificate is beside ours.
        if (party) await this.forms.complete(tx, prepared.id, actorUserId);
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      )
        throw alreadyIssued();
      throw err;
    }
  }

  async sign(batchId: string, actorUserId: string): Promise<void> {
    const certificate = await this.batches.findCertificateByBatchId(batchId);
    if (!certificate)
      throw new NotFoundException('Certificate of destruction not found.');
    if (certificate.issuedByUserId === actorUserId)
      throw new UnprocessableEntityException(
        refusal(
          'CERTIFICATE_NEEDS_ANOTHER_SIGNER',
          'Whoever completed the certificate does not sign it a second time.',
        ),
      );
    const filled = await this.formOf(batchId);
    const prepared = filled
      ? await this.forms.prepare({
          operation: 'DESTRUCTION',
          filled,
          given: [],
          system: SYSTEM_FILLS,
          known: {
            'destruction.manager.name':
              (await this.users.displayNameForUserId(actorUserId)) ?? '',
            'destruction.manager.date': isoDay(todayInJordan()),
          },
          userId: actorUserId,
        })
      : null;
    await this.prisma.client.$transaction(async (tx) => {
      const { count } = await tx.certificateOfDestruction.updateMany({
        where: { id: certificate.id, secondSignerUserId: null },
        data: { secondSignerUserId: actorUserId, secondSignedAt: new Date() },
      });
      if (count === 0)
        throw new ConflictException(
          refusal(
            'CERTIFICATE_ALREADY_SIGNED_TWICE',
            'A second employee has already signed this certificate.',
          ),
        );
      if (!prepared) return;
      await this.forms.write(
        tx,
        prepared,
        { disposalBatchId: batchId },
        actorUserId,
      );
      await this.forms.complete(tx, prepared.id, actorUserId);
    });
    await this.audit.record({
      userId: actorUserId,
      action: 'APPROVE',
      entityType: 'DisposalBatch',
      entityId: batchId,
      afterValue: { secondSignerUserId: actorUserId },
    });
  }

  /** PRIV-STD-03, 6.5: in the office, two employees sign. An office of one person has no second. */
  async refuseUnsigned(
    batch: DisposalBatchWithAct,
    certificate: CertificateOfDestruction,
    actor: Pick<AuthenticatedUser, 'organizationId'>,
  ): Promise<void> {
    if (batch.vendorCertificateDocumentId || certificate.secondSignerUserId)
      return;
    const office = await this.offices.findById(actor.organizationId);
    if (office?.dutySegregationMode === 'COMBINED') return;
    throw new UnprocessableEntityException(
      refusal(
        'CERTIFICATE_NEEDS_ITS_SECOND_SIGNATURE',
        'A second employee signs the certificate before the batch is closed.',
      ),
    );
  }

  async view(
    batch: DisposalBatchWithAct,
    certificate: CertificateOfDestruction | null,
    userId: string,
  ): Promise<CertificateView | null> {
    if (!certificate) return null;
    const filled = await this.formOf(batch.id);
    const names = await this.users.displayNamesForUserIds([
      certificate.issuedByUserId,
      certificate.secondSignerUserId,
    ]);
    return {
      serialYear: filled?.serialYear ?? null,
      serialNumber: filled?.serialNumber ?? null,
      issuedAt: certificate.issuedAt,
      issuedByName: names.get(certificate.issuedByUserId) ?? null,
      issuedByUserId: certificate.issuedByUserId,
      secondSignedAt: certificate.secondSignedAt,
      secondSignedByName: certificate.secondSignerUserId
        ? (names.get(certificate.secondSignerUserId) ?? null)
        : null,
      vendorPaperName: batch.vendorCertificateDocument?.fileName ?? null,
      answers: filled ? (await this.forms.read(filled, userId)).answers : [],
    };
  }

  vendorPaper(batch: DisposalBatchWithAct, userId: string) {
    return this.papers.openNamed(batch.vendorCertificateDocumentId, userId);
  }

  private async formOf(batchId: string) {
    return (
      await this.forms.ofRecords('DESTRUCTION', { disposalBatchId: batchId })
    )[0];
  }
}

const alreadyIssued = () =>
  new ConflictException(
    refusal(
      'CERTIFICATE_ALREADY_ISSUED',
      'This batch already has its certificate of destruction.',
    ),
  );
