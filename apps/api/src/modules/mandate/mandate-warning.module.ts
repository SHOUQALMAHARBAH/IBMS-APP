import { Module } from '@nestjs/common';
import { MandateRepository } from '../../repositories/mandate.repository';
import { AuthModule } from '../auth/auth.module';
import { MandateWarningService } from './mandate-warning.service';
import { NotEnabledSmsProvider, SMS_PROVIDER } from './sms-channel';

/** Small on purpose: the modules whose acts are warned about import this and nothing else of mandates. */
@Module({
  imports: [AuthModule],
  providers: [
    MandateRepository,
    MandateWarningService,
    { provide: SMS_PROVIDER, useClass: NotEnabledSmsProvider },
  ],
  exports: [MandateRepository, MandateWarningService],
})
export class MandateWarningModule {}
