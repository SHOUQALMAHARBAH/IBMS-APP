import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { QuotationModule } from '../quotation/quotation.module';
import { PlacementFollowUpRepository } from '../../repositories/placement-follow-up.repository';
import { DocumentRepository } from '../../repositories/document.repository';
import { PlacementFollowUpService } from './placement-follow-up.service';
import { InsuranceApplicationController } from './insurance-application.controller';
import { QuotationLetterController } from './quotation-letter.controller';
import { CoverNoteController } from './cover-note.controller';
import { DeemedAcceptanceScheduler } from './deemed-acceptance.scheduler';

/** MODULE 6, PART 3 — after the customer chooses: the application, the letters, the cover note. */
@Module({
  imports: [AuditModule, AuthModule, QuotationModule],
  controllers: [
    InsuranceApplicationController,
    QuotationLetterController,
    CoverNoteController,
  ],
  providers: [
    PlacementFollowUpService,
    PlacementFollowUpRepository,
    DocumentRepository,
    DeemedAcceptanceScheduler,
  ],
  exports: [PlacementFollowUpRepository],
})
export class PlacementFollowUpModule {}
