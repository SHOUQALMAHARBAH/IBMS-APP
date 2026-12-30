import { Global, Module } from '@nestjs/common';
import { DocumentRepository } from '../../repositories/document.repository';
import { UnsavedPaperRepository } from '../../repositories/unsaved-paper.repository';
import { SecurityModule } from '../security/security.module';
import { PaperController } from './paper.controller';
import { PaperService } from './paper.service';

/** Global: a customer, a policy, a document version, a licence and two registrations file papers. */
@Global()
@Module({
  imports: [SecurityModule],
  controllers: [PaperController],
  providers: [PaperService, DocumentRepository, UnsavedPaperRepository],
  exports: [PaperService, UnsavedPaperRepository],
})
export class PaperModule {}
