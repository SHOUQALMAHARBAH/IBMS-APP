import { Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { ComplaintRepository } from '../../repositories/complaint.repository';
import { CentralBankComplaintsContactRepository } from '../../repositories/central-bank-complaints-contact.repository';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import {
  DOCUMENT_BASE_CSS,
  escapeHtml,
  formatDocumentDate,
  type DocumentLanguage,
} from '../document-generation/document-html.util';
import { renderMechanismBlock } from './complaint-acknowledgement.template';
import {
  complaintMechanism,
  contactIsEmpty,
  type ComplaintMechanism,
  type ComplaintsContact,
} from './complaint-mechanism.config';
import type { SaveComplaintsContactDto } from './dto/complaint-register.dto';

/** Empty and blank are the same thing here: a cleared box clears what was stored. */
function orNull(value: string | undefined): string | null {
  return value === undefined || value.trim() === '' ? null : value.trim();
}

/**
 * MODULE 12 item 3 — the complaints mechanism the customer is shown (art. 15/س), in the office's
 * own name: read by the acknowledgement, printed as a page, and edited by the office.
 */
@Injectable()
export class ComplaintMechanismService {
  private readonly logger = new Logger(ComplaintMechanismService.name);

  constructor(
    private readonly repo: ComplaintRepository,
    private readonly centralBank: CentralBankComplaintsContactRepository,
    private readonly pdfRenderer: PdfRendererService,
    private readonly audit: AuditService,
  ) {}

  private async officeAndContact(organizationId: string): Promise<{
    officeNameAr: string;
    officeNameEn: string;
    contact: ComplaintsContact;
    updatedAt: Date | null;
    centralBankText: string | null;
  }> {
    const [{ office, setting }, centralBankText] = await Promise.all([
      this.repo.officeForMechanism(organizationId),
      this.centralBank.currentText(),
    ]);
    return {
      officeNameAr: office?.legalNameAr || office?.legalName || '',
      officeNameEn: office?.legalName || office?.legalNameAr || '',
      contact: {
        name: setting?.complaintsContactName ?? null,
        phone: setting?.complaintsContactPhone ?? null,
        email: setting?.complaintsContactEmail ?? null,
        address: setting?.complaintsContactAddress ?? null,
      },
      updatedAt: setting?.updatedAt ?? null,
      centralBankText,
    };
  }

  async texts(
    organizationId: string,
  ): Promise<{ ar: ComplaintMechanism; en: ComplaintMechanism }> {
    const found = await this.officeAndContact(organizationId);
    return {
      ar: complaintMechanism(
        found.officeNameAr,
        found.contact,
        'ar',
        found.centralBankText,
      ),
      en: complaintMechanism(
        found.officeNameEn,
        found.contact,
        'en',
        found.centralBankText,
      ),
    };
  }

  /** What the screen shows: the contact as stored, whether it is empty, and the Arabic text. */
  async view(organizationId: string) {
    const [found, kept] = await Promise.all([
      this.officeAndContact(organizationId),
      this.repo.complaintRetention(),
    ]);
    return {
      officeName: found.officeNameAr,
      contact: found.contact,
      contactMissing: contactIsEmpty(found.contact),
      // Item 4: the period is the retention table's own row, never a number written here.
      retention: {
        months: kept?.retentionPeriodMonths ?? null,
        legalBasis: kept?.legalBasis ?? null,
      },
      mechanism: complaintMechanism(
        found.officeNameAr,
        found.contact,
        'ar',
        found.centralBankText,
      ),
    };
  }

  async saveContact(
    dto: SaveComplaintsContactDto,
    actor: { id: string; organizationId: string },
  ) {
    const before = (await this.officeAndContact(actor.organizationId)).contact;
    const after: ComplaintsContact = {
      name: orNull(dto.name),
      phone: orNull(dto.phone),
      email: orNull(dto.email),
      address: orNull(dto.address),
    };
    await this.repo.saveComplaintsContact({ ...after, actorUserId: actor.id });
    try {
      await this.audit.record({
        userId: actor.id,
        action: 'UPDATE',
        entityType: 'OfficeRegulatorySetting',
        entityId: actor.organizationId,
        beforeValue: { complaintsContact: { ...before } },
        afterValue: { complaintsContact: { ...after } },
      });
    } catch (err) {
      this.logger.error(
        `Complaints contact: audit row failed after the write committed: ${(err as Error).message}`,
      );
    }
    return this.view(actor.organizationId);
  }

  /** The printable page, in the office's name. Arabic unless another language is asked for. */
  async page(
    organizationId: string,
    language: DocumentLanguage = 'AR',
  ): Promise<{ buffer: Buffer; fileName: string }> {
    const found = await this.officeAndContact(organizationId);
    const section = (lang: 'ar' | 'en'): string => {
      const office = lang === 'ar' ? found.officeNameAr : found.officeNameEn;
      return `
    <section dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}">
      <h1>${escapeHtml(office)}</h1>
      <p class="meta">${formatDocumentDate(new Date(), lang)}</p>
      ${renderMechanismBlock(complaintMechanism(office, found.contact, lang, found.centralBankText))}
    </section>`;
    };
    const sections =
      language === 'DUAL'
        ? `${section('ar')}<div class="page-break"></div>${section('en')}`
        : section(language === 'EN' ? 'en' : 'ar');
    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>${DOCUMENT_BASE_CSS}
  section { margin-bottom: 0; }
  h2 { font-size: 16px; margin: 24px 0 4px; }
  h3 { font-size: 14px; margin: 14px 0 2px; }
</style>
</head>
<body>${sections}</body>
</html>`;
    return {
      buffer: await this.pdfRenderer.renderHtmlToPdf(html),
      fileName: 'complaints-mechanism.pdf',
    };
  }
}
