import { Injectable } from '@nestjs/common';
import { CommissionSettlementRepository } from '../../repositories/commission-settlement.repository';
import { PartnerShareRepository } from '../../repositories/partner-share.repository';
import type { CommissionAlertKind } from './commission-alert.config';
import { CommissionSettlementService } from './commission-settlement.service';
import { CommissionStatementService } from './commission-statement.service';

/** MODULE 9 items 5, 7, 13 and 14 — one number for each, from the reads the screens themselves use. */
@Injectable()
export class CommissionAlertService {
  constructor(
    private readonly repo: CommissionSettlementRepository,
    private readonly statements: CommissionStatementService,
    private readonly settlements: CommissionSettlementService,
    private readonly partners: PartnerShareRepository,
  ) {}

  async count(kind: CommissionAlertKind): Promise<number> {
    switch (kind) {
      case 'commission_late':
        return this.statements.lateInsurers('GENERAL');
      case 'commission_late_life':
        return this.statements.lateInsurers('LIFE');
      case 'commission_difference':
        return (await this.settlements.counts('GENERAL')).difference;
      case 'commission_difference_life':
        return (await this.settlements.counts('LIFE')).difference;
      case 'commission_invoice_owed':
        return (await this.settlements.counts('GENERAL')).withoutInvoice;
      case 'commission_invoice_owed_life':
        return (await this.settlements.counts('LIFE')).withoutInvoice;
      case 'commission_credit_note_owed':
        return (await this.settlements.counts('GENERAL')).creditNote;
      case 'commission_credit_note_owed_life':
        return (await this.settlements.counts('LIFE')).creditNote;
      case 'commission_rate_missing':
        return (await this.repo.awaitingRate({ skip: 0, take: 1 })).total;
      case 'partner_share_owed':
        return this.partners.waiting('GENERAL');
      case 'partner_share_owed_life':
        return this.partners.waiting('LIFE');
    }
  }
}
