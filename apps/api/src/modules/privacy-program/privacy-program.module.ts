import { Module } from '@nestjs/common';
import { PrivacyProgramRepository } from '../../repositories/privacy-program.repository';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { PrivacyProgramController } from './privacy-program.controller';
import { PrivacyProgramScheduler } from './privacy-program.scheduler';
import { PrivacyRoundService } from './privacy-round.service';
import { PrivacySampleService } from './privacy-sample.service';

@Module({
  imports: [AuditModule, AuthModule],
  controllers: [PrivacyProgramController],
  providers: [
    PrivacyRoundService,
    PrivacySampleService,
    PrivacyProgramScheduler,
    PrivacyProgramRepository,
  ],
  exports: [PrivacyRoundService, PrivacySampleService],
})
export class PrivacyProgramModule {}
