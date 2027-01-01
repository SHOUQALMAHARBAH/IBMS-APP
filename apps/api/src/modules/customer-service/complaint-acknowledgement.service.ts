import { Injectable, NotFoundException } from '@nestjs/common';
import { ComplaintRepository } from '../../repositories/complaint.repository';
import { CustomerRepository } from '../../repositories/customer.repository';
import { DocumentTemplateRepository } from '../../repositories/document-template.repository';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import type { DocumentLanguage } from '../document-generation/document-html.util';
import { buildComplaintAcknowledgementHtml } from './complaint-acknowledgement.template';
import { complaintSerialText } from './complaint-register.config';
import { ComplaintMechanismService } from './complaint-mechanism.service';

const COMPLAINT_ACKNOWLEDGEMENT_TEMPLATE_TYPE = 'complaint_acknowledgement';

/** Built-in fallback boilerplate — used whenever no
 * `complaint_acknowledgement` `DocumentTemplate` row exists yet (a fresh
 * environment before anyone seeds/edits one). Generation must not hard-fail
 * over a missing EDITABLE-prose row; this keeps the same wording the real
 * seed row (`packages/db/prisma/seed-data/document-templates.ts`) uses. */
const FALLBACK_BODY_EN =
  'Thank you for contacting us. We confirm that we have received your ' +
  'complaint and that it has been logged for review. Our team will ' +
  'investigate the matter and keep you informed of its progress.\n' +
  'We appreciate your patience and your continued trust in us.';
const FALLBACK_BODY_AR =
  'شكراً لتواصلكم معنا. نؤكد استلام شكواكم وتسجيلها للمراجعة. سيقوم ' +
  'فريقنا بدراسة الموضوع وإبقائكم على اطلاع بمستجداته.\n' +
  'نقدّر صبركم وثقتكم المستمرة بنا.';

export interface GeneratedDocument {
  buffer: Buffer;
  fileName: string;
}

@Injectable()
export class ComplaintAcknowledgementService {
  constructor(
    private readonly complaints: ComplaintRepository,
    private readonly customers: CustomerRepository,
    private readonly templates: DocumentTemplateRepository,
    private readonly pdfRenderer: PdfRendererService,
    private readonly mechanism: ComplaintMechanismService,
  ) {}

  async generate(
    complaintId: string,
    requestedLanguage: DocumentLanguage | undefined,
    organizationId: string,
  ): Promise<GeneratedDocument> {
    const complaint = await this.complaints.findById(complaintId);
    if (!complaint) {
      throw new NotFoundException(`Complaint ${complaintId} not found.`);
    }
    const customer = await this.customers.findById(complaint.customerId);
    if (!customer) {
      throw new NotFoundException(
        `Customer ${complaint.customerId} not found.`,
      );
    }

    const template = await this.templates.findByType(
      COMPLAINT_ACKNOWLEDGEMENT_TEMPLATE_TYPE,
    );

    const mechanism = await this.mechanism.texts(organizationId);

    const language: DocumentLanguage =
      requestedLanguage ?? customer.languagePreference;

    const html = buildComplaintAcknowledgementHtml(
      {
        complaintId: complaint.id,
        customerLegalName: customer.legalName,
        issue: complaint.issue,
        category: complaint.category,
        createdAt: complaint.createdAt,
        dueAt: complaint.slaTimer?.dueAt ?? null,
        bodyEn: template?.bodyEn ?? FALLBACK_BODY_EN,
        bodyAr: template?.bodyAr ?? FALLBACK_BODY_AR,
        serial: complaintSerialText(
          complaint.serialYear,
          complaint.serialNumber,
        ),
        mechanismAr: mechanism.ar,
        mechanismEn: mechanism.en,
      },
      language,
    );

    const buffer = await this.pdfRenderer.renderHtmlToPdf(
      html,
      'COMPLAINT_ACKNOWLEDGEMENT',
    );
    return {
      buffer,
      fileName: `complaint-acknowledgement-${complaint.id}.pdf`,
    };
  }
}
