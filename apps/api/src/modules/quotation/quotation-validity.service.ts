import { Injectable, NotFoundException } from '@nestjs/common';
import { QuotationRepository } from '../../repositories/quotation.repository';
import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import { QuotationService } from './quotation.service';
import {
  coverageTermsForLine,
  type CoverageTermLists,
} from './coverage-terms.config';
import {
  deriveQuotationValidity,
  type QuotationValidity,
} from './quotation-validity.config';
import type { ConfirmQuotationValidityDto } from './dto/confirm-quotation-validity.dto';

export interface ValidityConfirmationView {
  id: string;
  confirmedByName: string;
  confirmedAt: string;
  method: string;
  note: string | null;
  recordedByUserId: string | null;
  createdAt: string;
}

export interface QuotationValidityView extends QuotationValidity {
  quotationId: string;
  rfqId: string;
  insurerId: string;
  /** Every confirmation the company gave after the validity ended, oldest first. */
  confirmations: ValidityConfirmationView[];
}

/**
 * MODULE 6 ITEMS 8 AND 9 — the lists a quotation's coverage is picked from, and whether each
 * current quotation still stands. Its own service so the capture path stays what it was.
 */
@Injectable()
export class QuotationValidityService {
  constructor(
    private readonly quotationService: QuotationService,
    private readonly quotations: QuotationRepository,
    private readonly audit: AuditService,
  ) {}

  async coverageTerms(
    rfqId: string,
    actor: AuthenticatedUser,
  ): Promise<CoverageTermLists> {
    const lineId = await this.quotationService.rfqLine(rfqId, actor);
    return coverageTermsForLine(await this.quotations.lineCodeOf(lineId));
  }

  /** The validity of every CURRENT quotation of one opportunity. */
  async forOpportunity(
    opportunityId: string,
    actor: AuthenticatedUser,
  ): Promise<QuotationValidityView[]> {
    const chains = await this.quotationService.list({ opportunityId }, actor);
    const officeDays = await this.quotations.officeValidityDays(
      actor.organizationId,
    );
    const confirmations = await this.quotations.listValidityConfirmations(
      chains.map((chain) => chain.current.id),
    );
    const now = new Date();
    return chains.map((chain) => ({
      quotationId: chain.current.id,
      rfqId: chain.rfqId,
      insurerId: chain.insurerId,
      insurerName: chain.insurer.name,
      insurerNameAr: chain.insurer.nameAr,
      ...deriveQuotationValidity(chain.current, officeDays, now),
      confirmations: confirmations
        .filter((row) => row.quotationId === chain.current.id)
        .map((row) => ({
          id: row.id,
          confirmedByName: row.confirmedByName,
          confirmedAt: row.confirmedAt.toISOString(),
          method: row.method,
          note: row.note,
          recordedByUserId: row.recordedByUserId,
          createdAt: row.createdAt.toISOString(),
        })),
    }));
  }

  /**
   * «asks for the company's confirmation (who, when, how)». ⛔ Recorded whether or not the
   * validity has ended, and never required: a confirmation is a fact the office was told, and
   * refusing to write it down would be the block the owner ruled out.
   */
  async confirm(
    dto: ConfirmQuotationValidityDto,
    actor: AuthenticatedUser,
  ): Promise<ValidityConfirmationView> {
    // 404 for a quotation the actor cannot see, by the read every other route uses.
    const chain = await this.quotationService.get(dto.quotationId, actor);
    if (!chain.versions.some((version) => version.id === dto.quotationId)) {
      throw new NotFoundException('Quotation not found');
    }
    const row = await this.quotations.createValidityConfirmation({
      quotationId: dto.quotationId,
      confirmedByName: dto.confirmedByName.trim(),
      confirmedAt: new Date(dto.confirmedAt),
      method: dto.method,
      note: dto.note?.trim() || null,
      recordedByUserId: actor.id,
    });
    await this.audit.record({
      userId: actor.id,
      action: 'CREATE',
      entityType: 'QuotationValidityConfirmation',
      entityId: row.id,
      afterValue: {
        quotationId: row.quotationId,
        method: row.method,
        confirmedAt: row.confirmedAt.toISOString(),
      },
    });
    return {
      id: row.id,
      confirmedByName: row.confirmedByName,
      confirmedAt: row.confirmedAt.toISOString(),
      method: row.method,
      note: row.note,
      recordedByUserId: row.recordedByUserId,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
