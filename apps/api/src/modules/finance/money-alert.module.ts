import { Module } from '@nestjs/common';
import { InsurerAgreementRepository } from '../../repositories/insurer-agreement.repository';
import { LegalValueRepository } from '../../repositories/legal-value.repository';
import { MoneyAlertRepository } from '../../repositories/money-alert.repository';
import { SlaPolicyRepository } from '../../repositories/sla-policy.repository';
import { MoneyAlertService } from './money-alert.service';
import { MoneyDeadlineService } from './money-deadline.service';

/** What the bell asks of the money, apart from `FinanceModule`: a bell needs none of its writers. */
@Module({
  providers: [
    MoneyAlertService,
    MoneyAlertRepository,
    MoneyDeadlineService,
    LegalValueRepository,
    InsurerAgreementRepository,
    SlaPolicyRepository,
  ],
  exports: [MoneyAlertService],
})
export class MoneyAlertModule {}
