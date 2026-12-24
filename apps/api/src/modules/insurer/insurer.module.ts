import { InsurerProductReferenceController } from './insurer-product-reference.controller';
import { InsurerProductReferenceService } from './insurer-product-reference.service';
import { Module6SmallItemsRepository } from '../../repositories/module-6-small-items.repository';
import { Module } from '@nestjs/common';
import { InsurerController } from './insurer.controller';
import { InsurerService } from './insurer.service';
import { InsurerCompanyLinkService } from './insurer-company-link.service';
import { InsuranceLineController } from './insurance-line.controller';
import { InsuranceLineService } from './insurance-line.service';
import { InsurerRepository } from '../../repositories/insurer.repository';
import { InsuranceLineRepository } from '../../repositories/insurance-line.repository';
import { InsurerDirectoryController } from './insurer-directory.controller';
import { InsurerDirectoryService } from './insurer-directory.service';
import { InsurerDirectoryRepository } from '../../repositories/insurer-directory.repository';
import { InsurerMasterRepository } from '../../repositories/insurer-master.repository';
import { OfficeInsurerFormController } from './office-insurer-form.controller';
import { OfficeInsurerFormService } from './office-insurer-form.service';
import { OfficeInsurerFormRepository } from '../../repositories/office-insurer-form.repository';
import { InsurerMasterModule } from './insurer-master.module';
import { InsurerAgreementController } from './insurer-agreement.controller';
import { InsurerAgreementMarksController } from './insurer-agreement-marks.controller';
import { DocumentRepository } from '../../repositories/document.repository';
import { InsurerAgreementService } from './insurer-agreement.service';
import { InsurerAgreementRepository } from '../../repositories/insurer-agreement.repository';
import { VendorRepository } from '../../repositories/vendor.repository';
import { DataProcessingAgreementRepository } from '../../repositories/data-processing-agreement.repository';
import { AuditModule } from '../audit/audit.module';

/**
 * Insurer management — the office-scoped half.
 *
 * A separate module from `InsurerMasterModule` even though both live in this
 * directory, because the two halves differ in the one property that decides
 * everything else: the master registry is global and shared by every office, and
 * these records are tenant-scoped. Folding them together would put a module
 * docblock in the codebase that has to say "some of this is shared and some is
 * not", which is exactly the confusion the split avoids.
 *
 * `InsurerMasterModule` is imported for its repository: registering against the
 * shared catalogue has to check that the company is in it, and a cross-module read
 * goes through the other module's REPOSITORY, never its service — the rule every
 * cross-module import in this codebase already follows.
 */
@Module({
  imports: [AuditModule, InsurerMasterModule],
  // The vocabulary lives here rather than in a module of its own: an insurance line
  // exists so an insurer can be described by one, its only writer is the same
  // administrator, and both halves are gated on the same two permission codes. A
  // separate module would be a boundary with nothing on either side of it.
  controllers: [
    InsurerController,
    InsuranceLineController,
    InsurerDirectoryController,
    // Q9's office-scoped form mappings. In THIS module, not `InsurerMasterModule`, because the
    // rows are tenant-scoped — which is the one property that decides which half a thing
    // belongs to, and the reason the two modules exist.
    OfficeInsurerFormController,
    InsurerAgreementController,
    // Owner decision 219 — the product reference number per line of insurance.
    InsurerProductReferenceController,
    InsurerAgreementMarksController,
  ],
  providers: [
    InsurerService,
    // MODULE 0-ب ITEM (e), DECISION 63 — its own service, not a method on `InsurerService`: linking
    // is not an edit, it decides which SOURCE answers, and it reaches `Organization` which that
    // service has no business reading.
    InsurerCompanyLinkService,
    InsurerRepository,
    InsuranceLineService,
    InsuranceLineRepository,
    InsurerDirectoryService,
    InsurerDirectoryRepository,
    /* Walk findings A4 · A12 — the directory's by-key read answers «is this key a catalogue
       row» by LOOKING IT UP. ⚠️ The repository and not `InsurerMasterService`: this module must
       not import the master MODULE, which would close a Nest cycle (the same reason message 74
       row 8 gave for taking a repository rather than `LegalValueService`). */
    InsurerMasterRepository,
    OfficeInsurerFormService,
    OfficeInsurerFormRepository,
    /* MODULE 5 — the office's agreement with an insurer. The two REPOSITORIES below are the
       vendor module's, taken as plain providers (each needs only `PrismaService`) so this module
       can state an insurer's data-processing agreement without importing the vendor MODULE and
       its SLA and audit wiring. Read-only here: nothing in this module writes a vendor or a DPA. */
    InsurerAgreementService,
    InsurerProductReferenceService,
    Module6SmallItemsRepository,
    InsurerAgreementRepository,
    VendorRepository,
    DataProcessingAgreementRepository,
    /* Owner decision 215 — the one store an uploaded Word form and a signed copy share with the
       issued certificate. A plain provider: it needs only `PrismaService`. */
    DocumentRepository,
  ],
  // Exported: the screens and any later insurer work (the directory, deactivation)
  // read through this service rather than reaching for the repository.
  exports: [
    InsurerService,
    InsurerRepository,
    InsuranceLineService,
    InsuranceLineRepository,
  ],
})
export class InsurerModule {}
