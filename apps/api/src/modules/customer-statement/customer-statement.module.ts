import { Module } from '@nestjs/common';
import { CustomerMessageListRepository } from '../../repositories/customer-message-list.repository';
import { CustomerStatementRepository } from '../../repositories/customer-statement.repository';
import { AuthModule } from '../auth/auth.module';
import { CustomerServiceModule } from '../customer-service/customer-service.module';
import { DocumentGenerationModule } from '../document-generation/document-generation.module';
import { EmailModule } from '../email/email.module';
import { MandateModule } from '../mandate/mandate.module';
import { SecurityModule } from '../security/security.module';
import { ClaimMoneyRepository } from '../../repositories/claim-money.repository';
import { CustomerMessageListService } from './customer-message-list.service';
import {
  CustomerMessageListController,
  CustomerStatementController,
} from './customer-statement.controller';
import { CustomerMoneyController } from './customer-money.controller';
import { CustomerMoneyService } from './customer-money.service';
import { CustomerStatementScheduler } from './customer-statement.scheduler';
import { CustomerStatementService } from './customer-statement.service';
import { StatementPageController } from './statement-page.controller';
import { StatementPageService } from './statement-page.service';

/** MODULE 17 — what the customer receives: his statement of account, and the list of what he was sent. */
@Module({
  imports: [
    AuthModule,
    CustomerServiceModule,
    DocumentGenerationModule,
    EmailModule,
    MandateModule,
    SecurityModule,
  ],
  controllers: [
    CustomerStatementController,
    CustomerMessageListController,
    StatementPageController,
    CustomerMoneyController,
  ],
  providers: [
    CustomerStatementService,
    CustomerStatementScheduler,
    CustomerMessageListService,
    StatementPageService,
    CustomerMoneyService,
    ClaimMoneyRepository,
    CustomerStatementRepository,
    CustomerMessageListRepository,
  ],
})
export class CustomerStatementModule {}
