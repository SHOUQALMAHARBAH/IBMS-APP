import { Module } from '@nestjs/common';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { PrivacyRegisterRepository } from '../../repositories/privacy-register.repository';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { PdplModule } from '../pdpl/pdpl.module';
import { InformationAssetModule } from '../supporting-operations/information-asset.module';
import { PrivacyRegistersController } from './privacy-registers.controller';
import { PrivacyRegistersService } from './privacy-registers.service';

@Module({
  imports: [AuditModule, AuthModule, PdplModule, InformationAssetModule],
  controllers: [PrivacyRegistersController],
  providers: [
    PrivacyRegistersService,
    PrivacyRegisterRepository,
    OrganizationRepository,
  ],
})
export class PrivacyRegistersModule {}
