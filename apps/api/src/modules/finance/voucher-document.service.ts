import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { refusal } from '../../common/domain-refusal-codes';
import { BrokerLicenseRepository } from '../../repositories/broker-license.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { VoucherPaperRepository } from '../../repositories/voucher-paper.repository';
import type { AuthenticatedUser } from '../auth/auth.types';
import { pickCurrentTerm } from '../compliance-risk/broker-license.config';
import type { DocumentLanguage } from '../document-generation/document-html.util';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import { PermissionsService } from '../rbac/services/permissions.service';
import type { GeneratedDocument } from './invoice-document.service';
import {
  CHEQUES_WITH_A_NOTICE,
  chequeNoticeData,
  mayReadVoucher,
  voucherPaperData,
} from './voucher-document.config';
import {
  buildChequeNoticeHtml,
  buildVoucherHtml,
  type PaperOffice,
} from './voucher-document.template';

/** Module 9 — the receipt, the payment voucher and the notice of a cheque received, drawn when asked
 * for and streamed; nothing is stored. */
@Injectable()
export class VoucherDocumentService {
  constructor(
    private readonly papers: VoucherPaperRepository,
    private readonly organizations: OrganizationRepository,
    private readonly licences: BrokerLicenseRepository,
    private readonly permissions: PermissionsService,
    private readonly pdfRenderer: PdfRendererService,
  ) {}

  async voucher(
    id: string,
    requestedLanguage: DocumentLanguage | undefined,
    actor: AuthenticatedUser,
  ): Promise<GeneratedDocument> {
    const row = await this.papers.findVoucher(id);
    if (!row) throw new NotFoundException('Voucher not found.');
    const held = await this.permissions.getCodesForRoles(actor.roleIds);
    if (!mayReadVoucher(row, held)) {
      throw new ForbiddenException(
        refusal(
          'PERMISSION_IS_NOT_HELD',
          'You do not hold a permission required to print this paper',
        ),
      );
    }
    const data = voucherPaperData(row, await this.office(actor));
    // The customer's own language where the paper is his; an insurer's and the office's are Arabic.
    const his =
      row.purpose === 'PREMIUM_RECEIPT' ||
      row.purpose === 'REFUND_PAYOUT' ||
      row.purpose === 'CLAIM_MONEY_HANDED_OVER';
    const language =
      requestedLanguage ??
      (his ? row.customer?.languagePreference : undefined) ??
      'AR';
    return {
      buffer: await this.pdfRenderer.renderHtmlToPdf(
        buildVoucherHtml(data, language),
        'VOUCHER',
      ),
      fileName: `${row.book.toLowerCase()}-${row.series.toLowerCase()}-${row.year}-${row.number}.pdf`,
    };
  }

  async chequeNotice(
    id: string,
    requestedLanguage: DocumentLanguage | undefined,
    actor: AuthenticatedUser,
  ): Promise<GeneratedDocument> {
    const row = await this.papers.findCheque(id);
    if (!row) throw new NotFoundException('Cheque not found.');
    if (row.direction !== 'INCOMING') {
      throw new UnprocessableEntityException(
        refusal(
          'CHEQUE_NOTICE_IS_FOR_RECEIVED_ONES',
          'Only a cheque the office received has a notice; one it wrote is on its payment voucher.',
        ),
      );
    }
    if (!CHEQUES_WITH_A_NOTICE.includes(row.status)) {
      throw new UnprocessableEntityException(
        refusal(
          'CHEQUE_COLLECTED_HAS_A_RECEIPT',
          'The bank collected this cheque; its paper is the receipt voucher.',
        ),
      );
    }
    const data = chequeNoticeData(row, await this.office(actor));
    const language =
      requestedLanguage ?? row.customer?.languagePreference ?? 'AR';
    const number = row.chequeNumber
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return {
      buffer: await this.pdfRenderer.renderHtmlToPdf(
        buildChequeNoticeHtml(data, language),
        'VOUCHER',
      ),
      fileName: number ? `cheque-notice-${number}.pdf` : 'cheque-notice.pdf',
    };
  }

  /** The office as the certificate of insurance names it: its legal name, and the number of its
   * current term with the Central Bank where one is recorded. */
  private async office(actor: AuthenticatedUser): Promise<PaperOffice> {
    const [office, terms] = await Promise.all([
      this.organizations.findById(actor.organizationId),
      this.licences.findTerms(),
    ]);
    if (!office) {
      throw new UnprocessableEntityException(
        refusal(
          'ISSUING_OFFICE_COULD_NOT_BE_READ',
          'The issuing office could not be read, so a paper naming it cannot be produced.',
        ),
      );
    }
    return {
      name: office.legalName,
      nameAr: office.legalNameAr,
      registrationNumber: pickCurrentTerm(terms)?.licenseNumber ?? null,
    };
  }
}
