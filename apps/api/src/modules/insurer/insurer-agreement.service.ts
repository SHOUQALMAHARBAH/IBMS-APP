import {
  ConflictException,
  Injectable,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@ibms/db';
import { AuditService } from '../audit/audit.service';
import { InsurerService } from './insurer.service';
import {
  InsurerAgreementRepository,
  type InsurerAgreementTerms,
} from '../../repositories/insurer-agreement.repository';
import { VendorRepository } from '../../repositories/vendor.repository';
import { DataProcessingAgreementRepository } from '../../repositories/data-processing-agreement.repository';
import {
  EMPTY_TERMS,
  deriveAgreementView,
  deriveDpaView,
  sameTerms,
  termsOf,
  type InsurerAgreementRecord,
  type InsurerDpaView,
} from './insurer-agreement.config';
import type { RecordInsurerAgreementDto } from './dto/record-insurer-agreement.dto';
import { parseCalendarDate } from '../../common/calendar-date.util';
import { refusal } from '../../common/domain-refusal-codes';

/**
 * MODULE 5 PART 1 — the office's agreement with one insurer (owner decision 211).
 *
 * ⛔ NOTHING IN THIS SERVICE COMPUTES A DEADLINE OR AN AMOUNT, and it imports nothing from the
 * invoice, receipt, remittance or commission modules. The terms go in as the office entered them
 * and come out the same.
 */
@Injectable()
export class InsurerAgreementService {
  constructor(
    private readonly agreements: InsurerAgreementRepository,
    private readonly insurers: InsurerService,
    private readonly vendors: VendorRepository,
    private readonly dpas: DataProcessingAgreementRepository,
    private readonly audit: AuditService,
  ) {}

  async read(insurerId: string): Promise<InsurerAgreementRecord> {
    // 404s for an insurer this office does not hold — the tenant-scoped client cannot see another
    // office's, so «not found» is the only answer there is.
    await this.insurers.get(insurerId);
    const today = new Date();
    const chain = await this.agreements.listChain(insurerId);
    const inForce = chain.find((row) => row.effectiveTo === null) ?? null;
    return {
      inForce: inForce === null ? null : deriveAgreementView(inForce, today),
      history: chain
        .filter((row) => row.effectiveTo !== null)
        .map((row) => deriveAgreementView(row, today)),
      dataProcessingAgreement: await this.dpaOf(insurerId),
    };
  }

  /**
   * Record a new version of the terms.
   *
   * ⚠️ THE DATA-PROCESSING AGREEMENT NEVER STOPS THIS (module 5 Part 2). Its state at the moment
   * of the save is written into the audit row — `dataProcessingAgreementState` — so «the office
   * recorded commercial terms with a company it held no data-processing agreement with» is a
   * fact somebody can later read, and the response carries the same state for the screen to warn
   * with. Refusing would be the over-tightening her standing rule forbids: the harm of a missing
   * paper is the office's own and is reversible.
   */
  async record(
    insurerId: string,
    dto: RecordInsurerAgreementDto,
    actorUserId: string,
  ): Promise<InsurerAgreementRecord> {
    await this.insurers.get(insurerId);

    const terms: InsurerAgreementTerms = {
      ...EMPTY_TERMS,
      agreementReference: dto.agreementReference?.trim() || null,
      startsOn:
        dto.startsOn === undefined
          ? null
          : parseCalendarDate(dto.startsOn, 'startsOn'),
      endsOn:
        dto.endsOn === undefined
          ? null
          : parseCalendarDate(dto.endsOn, 'endsOn'),
      signedFileRef: dto.signedFileRef?.trim() || null,
      premiumCollectionBy: dto.premiumCollectionBy ?? null,
      remittanceDays: dto.remittanceDays ?? null,
      remittanceBasis: dto.remittanceBasis ?? null,
      maxClientCreditDays: dto.maxClientCreditDays ?? null,
      quoteResponseDays: dto.quoteResponseDays ?? null,
      commissionPaymentDays: dto.commissionPaymentDays ?? null,
      commissionSettlementCycle: dto.commissionSettlementCycle ?? null,
    };

    if (
      terms.startsOn !== null &&
      terms.endsOn !== null &&
      terms.endsOn.getTime() < terms.startsOn.getTime()
    ) {
      throw new UnprocessableEntityException(
        refusal(
          'PERIOD_END_BEFORE_START',
          'The agreement ends before it starts. Check the two dates.',
        ),
      );
    }

    const current = await this.agreements.findInForce(insurerId);

    // SAVING THE FORM UNCHANGED ADDS NO ROW — and so does saving an empty form where nothing is
    // recorded. A chain whose links repeat each other is a history nobody can read.
    if (sameTerms(terms, current === null ? EMPTY_TERMS : termsOf(current))) {
      return this.read(insurerId);
    }

    const dpa = await this.dpaOf(insurerId);

    let created: Awaited<
      ReturnType<InsurerAgreementRepository['recordVersion']>
    >;
    try {
      created = await this.agreements.recordVersion({
        insurerId,
        terms,
        changeNote: dto.changeNote?.trim() || null,
        createdByUserId: actorUserId,
        at: new Date(),
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException(
          'Another change to this agreement was recorded while yours was being saved. Reload the agreement and record your change again — yours was not stored.',
        );
      }
      throw err;
    }

    await this.audit.record({
      userId: actorUserId,
      action: current === null ? 'CREATE' : 'UPDATE',
      entityType: 'InsurerAgreement',
      entityId: created.id,
      beforeValue:
        current === null
          ? undefined
          : { supersededId: current.id, ...auditTerms(termsOf(current)) },
      afterValue: {
        insurerId,
        ...auditTerms(terms),
        changeNote: created.changeNote,
        // Recorded, never enforced — see the method's own paragraph.
        dataProcessingAgreementState: dpa.state,
      },
    });

    return this.read(insurerId);
  }

  private async dpaOf(insurerId: string): Promise<InsurerDpaView> {
    const vendor = await this.vendors.findByInsurerId(insurerId);
    if (vendor === null) return deriveDpaView(null, null);
    return deriveDpaView(
      vendor,
      await this.dpas.findActiveByVendorId(vendor.id),
    );
  }
}

function auditTerms(terms: InsurerAgreementTerms): Record<string, unknown> {
  return {
    ...terms,
    startsOn: terms.startsOn?.toISOString().slice(0, 10) ?? null,
    endsOn: terms.endsOn?.toISOString().slice(0, 10) ?? null,
  };
}
