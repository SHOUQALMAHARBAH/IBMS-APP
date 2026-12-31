import { Module, type OnModuleInit } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { CommissionModule } from '../commission/commission.module';
import { EndorsementModule } from '../endorsement/endorsement.module';
import { CollectionService } from '../finance/collection.service';
import { FinanceModule } from '../finance/finance.module';
import { GateLandingService } from '../insurer-gate/gate-landing.service';
import { InsurerGateModule } from '../insurer-gate/insurer-gate.module';
import { MandateWarningModule } from '../mandate/mandate-warning.module';
import { PolicyModule } from '../policy/policy.module';
import { RenewalService } from '../renewal/renewal.service';
import { RenewalModule } from '../renewal/renewal.module';
import { RfqModule } from '../rfq/rfq.module';
import { CompanyNoticeRepository } from '../../repositories/company-notice.repository';
import { DocumentRepository } from '../../repositories/document.repository';
import { GatePolicyRepository } from '../../repositories/gate-policy.repository';
import { GateTransferRepository } from '../../repositories/gate-transfer.repository';
import { CompanyNoticeService } from './company-notice.service';
import { CompanySecondPersonService } from './company-second-person.service';
import { GateBookService } from './gate-book.service';
import { GateChangeService } from './gate-change.service';
import { GateDeliveryService } from './gate-delivery.service';
import { GateIssueService } from './gate-issue.service';
import { GatePolicyCompanyController } from './gate-policy-company.controller';
import { GatePolicyOfficeController } from './gate-policy-office.controller';
import { GatePolicyOfficeService } from './gate-policy-office.service';
import { GateTransferService } from './gate-transfer.service';

/**
 * MODULE 19, PART 2 — the insurer's portal: issuing.
 *
 * Apart from part 1's module because it writes with the policy, the invoice, the endorsement and the
 * renewal, and the policy's own module already reads part 1. What it lands in an office is handed to part
 * 1's landing instead of being imported by it.
 */
@Module({
  imports: [
    AuditModule,
    AuthModule,
    CommissionModule,
    EndorsementModule,
    FinanceModule,
    InsurerGateModule,
    MandateWarningModule,
    PolicyModule,
    RenewalModule,
    RfqModule,
  ],
  controllers: [GatePolicyCompanyController, GatePolicyOfficeController],
  providers: [
    DocumentRepository,
    GatePolicyRepository,
    GateTransferRepository,
    GateIssueService,
    GateDeliveryService,
    GatePolicyOfficeService,
    GateChangeService,
    GateBookService,
    GateTransferService,
    CompanyNoticeRepository,
    CompanyNoticeService,
    CompanySecondPersonService,
  ],
})
export class GatePolicyModule implements OnModuleInit {
  constructor(
    private readonly landing: GateLandingService,
    private readonly delivery: GateDeliveryService,
    private readonly changes: GateChangeService,
    private readonly book: GateBookService,
    private readonly renewals: RenewalService,
    private readonly transfers: GateTransferService,
    private readonly collection: CollectionService,
  ) {}

  onModuleInit(): void {
    this.landing.alsoLand((office) => this.delivery.deliver(office));
    this.landing.alsoLand((office) => this.changes.landAnswers(office));
    this.landing.alsoLand(() => this.book.landNotices());
    this.landing.alsoLand((office) => this.transfers.exchange(office));
    this.collection.whenTransferred((office) => this.landing.land(office));
    this.renewals.companyNoticesComeFrom(() => this.book.landNotices());
  }
}
