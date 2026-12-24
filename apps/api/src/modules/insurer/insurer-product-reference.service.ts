import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { Module6SmallItemsRepository } from '../../repositories/module-6-small-items.repository';
import { AuditService } from '../audit/audit.service';
import { InsurerService } from './insurer.service';

export interface ProductReferenceLineView {
  offeredLineId: string;
  lineNameAr: string | null;
  lineNameEn: string | null;
  /** The number in force; null when none is recorded — which neither blocks nor warns. */
  referenceNumber: string | null;
  since: string | null;
  /** Every EARLIER number of this line with the dates it held, newest first. */
  history: { referenceNumber: string | null; from: string; to: string }[];
}

/**
 * 🔴 OWNER DECISION 219 — «الرقم المرجعي للمنتج», one per line of insurance on the insurer's file.
 *
 * OPTIONAL in every sense the owner listed: an empty one blocks nothing and warns about nothing,
 * no text anywhere says the law requires it, and there is NO FORMAT RULE — the instrument that
 * would define one is still a draft, so the office types what the company gave it. A change
 * keeps the earlier number with its dates.
 */
@Injectable()
export class InsurerProductReferenceService {
  constructor(
    private readonly insurers: InsurerService,
    private readonly repo: Module6SmallItemsRepository,
    private readonly audit: AuditService,
  ) {}

  async list(insurerId: string): Promise<ProductReferenceLineView[]> {
    await this.insurers.get(insurerId);
    const [lines, rows] = await Promise.all([
      this.repo.offeredLinesOf(insurerId),
      this.repo.productReferencesOf(insurerId),
    ]);
    return lines.map((line) => {
      const own = rows.filter((row) => row.insurerOfferedLineId === line.id);
      const inForce = own.find((row) => row.effectiveTo === null) ?? null;
      const name = line.officeInsuranceLine ?? line.insuranceLine;
      return {
        offeredLineId: line.id,
        lineNameAr: name?.nameAr ?? null,
        lineNameEn: name?.nameEn ?? null,
        referenceNumber: inForce?.referenceNumber ?? null,
        since:
          inForce && inForce.referenceNumber !== null
            ? inForce.effectiveFrom.toISOString()
            : null,
        history: own
          .filter((row) => row.effectiveTo !== null)
          .map((row) => ({
            referenceNumber: row.referenceNumber,
            from: row.effectiveFrom.toISOString(),
            to: (row.effectiveTo as Date).toISOString(),
          })),
      };
    });
  }

  async set(
    insurerId: string,
    offeredLineId: string,
    referenceNumber: string | null,
    actorUserId: string,
  ): Promise<ProductReferenceLineView[]> {
    await this.insurers.get(insurerId);
    const lines = await this.repo.offeredLinesOf(insurerId);
    if (!lines.some((line) => line.id === offeredLineId)) {
      throw new UnprocessableEntityException(
        refusal(
          'PRODUCT_REFERENCE_LINE_NOT_OFFERED',
          'This insurer does not offer that line of insurance, so it has no product reference number to record there.',
        ),
      );
    }
    const value = referenceNumber?.trim() || null;
    const before = (await this.list(insurerId)).find(
      (line) => line.offeredLineId === offeredLineId,
    );
    // Saving the number already in force writes nothing: a history row that records no change
    // would read, in an inspection, as a change somebody made.
    if ((before?.referenceNumber ?? null) !== value) {
      const row = await this.repo.setProductReference({
        insurerId,
        insurerOfferedLineId: offeredLineId,
        referenceNumber: value,
        recordedByUserId: actorUserId,
        at: new Date(),
      });
      await this.audit.record({
        userId: actorUserId,
        action: 'UPDATE',
        entityType: 'InsurerProductReference',
        entityId: row.id,
        beforeValue: { referenceNumber: before?.referenceNumber ?? null },
        afterValue: { referenceNumber: value, offeredLineId },
      });
    }
    return this.list(insurerId);
  }
}
