import {
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InvoiceRepository } from '../../repositories/invoice.repository';
import { OrganizationRepository } from '../../repositories/organization.repository';
import { refusal } from '../../common/domain-refusal-codes';
import { commissionIsPrintedForCustomer } from '../document-generation/commission-on-customer-paper.config';
import { CustomerRepository } from '../../repositories/customer.repository';
import { PolicyRepository } from '../../repositories/policy.repository';
import { DocumentTemplateRepository } from '../../repositories/document-template.repository';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import type { DocumentLanguage } from '../document-generation/document-html.util';
import type { AuthenticatedUser } from '../auth/auth.types';
import { commissionOfInvoice, invoiceNumberOf } from './finance.config';
import { buildInvoiceHtml } from './invoice-document.template';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';
import { insuranceLineNameAr } from '../../repositories/insurance-line-names';

const INVOICE_TEMPLATE_TYPE = 'invoice';

/** Built-in fallback boilerplate — used whenever no `invoice`
 * `DocumentTemplate` row exists yet. Byte-identical to the real seed row
 * (`packages/db/prisma/seed-data/document-templates.ts`) so the two never
 * silently diverge — the same guarantee every earlier item #7 document
 * type already established. */
const FALLBACK_BODY_EN =
  'This is your invoice for the insurance premium below. Please arrange ' +
  'payment by the due date shown. Contact us promptly if you have any ' +
  'questions about this invoice.';
const FALLBACK_BODY_AR =
  'هذه فاتورتكم لقسط التأمين المبيّن أدناه. يرجى ترتيب السداد قبل تاريخ ' +
  'الاستحقاق المذكور. يرجى التواصل معنا فوراً في حال وجود أي استفسار ' +
  'بخصوص هذه الفاتورة.';

export interface GeneratedDocument {
  buffer: Buffer;
  fileName: string;
}

@Injectable()
export class InvoiceDocumentService {
  constructor(
    private readonly invoices: InvoiceRepository,
    private readonly customers: CustomerRepository,
    private readonly policies: PolicyRepository,
    private readonly templates: DocumentTemplateRepository,
    private readonly pdfRenderer: PdfRendererService,
    private readonly organizations: OrganizationRepository,
  ) {}

  async generate(
    invoiceId: string,
    requestedLanguage: DocumentLanguage | undefined,
    actor: AuthenticatedUser,
  ): Promise<GeneratedDocument> {
    // `client-accounting.read` (the same permission `InvoiceController.get()`
    // uses) is a flat, book-wide Finance permission — Invoice has NO
    // per-customer visibility scoping beyond it (confirmed by reading
    // InvoiceService/InvoiceController before building this: the same
    // class of flat-permission entity `ComplaintAcknowledgementService`
    // already established, unlike Policy/ComparisonMatrix/Recommendation'
    // s scoped `getByIdWithCustomer`). No visibility-preserving-read
    // helper is needed here — a bare repository read is already correct.
    const invoice = await this.invoices.findById(invoiceId);
    if (!invoice) {
      throw new NotFoundException(`Invoice ${invoiceId} not found.`);
    }
    if (invoice.openingBalance) {
      throw new UnprocessableEntityException(
        refusal(
          'OPENING_BALANCE_HAS_NO_INVOICE_PAPER',
          'An opening balance was billed before this system; it has no invoice paper here.',
        ),
      );
    }
    const customer = await this.customers.findById(invoice.customerId);
    if (!customer) {
      throw new NotFoundException(`Customer ${invoice.customerId} not found.`);
    }
    // `Invoice.policyId` is schema-nullable, though every invoice #31
    // creates today always carries one — tolerate the null case rather
    // than assume it away.
    const policy = invoice.policyId
      ? await this.policies.findById(invoice.policyId)
      : null;

    const template = await this.templates.findByType(INVOICE_TEMPLATE_TYPE);

    const language: DocumentLanguage =
      requestedLanguage ?? customer.languagePreference;

    /*
     * EVERY receipt, oldest first. Changed 2026-11-06 (module 0-c batch 6).
     *
     * This was `invoice.receipts[0] ?? null`. `INVOICE_CYCLE_INCLUDE` orders receipts
     * `receivedAt: 'asc'`, so it was deterministically the FIRST instalment — and the template read
     * *a receipt exists* as "Paid", so an invoice of 1,000 with one 100 instalment told the client
     * their bill was settled. The array is passed through in the repository's order and the template
     * decides settlement by SUMMING it.
     */

    const insurerPair = policy?.insurer
      ? resolveInsurerNamePair(policy.insurer)
      : null;

    const office = await this.organizations.findById(actor.organizationId);
    const number = invoiceNumberOf(invoice);
    const html = buildInvoiceHtml(
      {
        customerLegalName: customer.legalName,
        policyNumber: policy?.policyNumber ?? null,
        endorsement: invoice.endorsement
          ? { effectiveFrom: invoice.endorsement.effectiveFrom }
          : null,
        insuranceLine: policy?.insuranceLine ?? null,
        /*
         * THE LINE AND THE INSURER IN THE READER'S LANGUAGE — decision 153 §U2, applied to
         * the invoice. Both are read off the policy `findById` already returned, whose
         * `POLICY_INCLUDE` carries the insurer identity select AND the catalogue join — so
         * ⛔ no query changed here.
         *
         * ⚠️ `Invoice.policyId` is schema-nullable, so a policy-less invoice sends null for
         * every one of these four, exactly as it already did for the two Latin halves.
         */
        insuranceLineAr: policy ? insuranceLineNameAr(policy) : null,
        insurerName: insurerPair?.name ?? null,
        insurerNameAr: insurerPair?.nameAr ?? null,
        invoiceDate: invoice.createdAt,
        dueDate: invoice.dueDate,
        premiumAmount: invoice.premiumAmount,
        taxAmount: invoice.taxAmount,
        feesAmount: invoice.feesAmount,
        totalAmount: invoice.totalAmount,
        currency: invoice.currency,
        invoiceNumber: number,
        // ⛔ A missing office prints nothing: a failed lookup is not a decision to print it.
        commissionAmount:
          office !== null && commissionIsPrintedForCustomer(office)
            ? commissionOfInvoice(invoice)
            : null,
        cancelledAt: invoice.cancelledAt,
        // One whose paper was cancelled was never a payment, and he is not told of it here.
        receipts: invoice.receipts
          .filter((r) => !r.cancelledAt && !r.cancelsReceiptId)
          .map((receipt) => ({
            amount: receipt.amount,
            method: receipt.method,
            receivedAt: receipt.receivedAt,
            // Module 7 item 8 — a payment in another currency prints as the customer handed it over.
            paidIn: receipt.moneyMovement?.exchangeRate
              ? {
                  amount: receipt.moneyMovement.amount,
                  currency: receipt.moneyMovement.currency,
                  exchangeRate: receipt.moneyMovement.exchangeRate,
                }
              : null,
          })),
        instalments: invoice.instalments,
        bodyEn: template?.bodyEn ?? FALLBACK_BODY_EN,
        bodyAr: template?.bodyAr ?? FALLBACK_BODY_AR,
      },
      language,
    );

    const buffer = await this.pdfRenderer.renderHtmlToPdf(html, 'INVOICE');
    return {
      buffer,
      fileName: number
        ? `invoice-${number.series.toLowerCase()}-${number.year}-${number.sequence}.pdf`
        : `invoice-${invoice.id}.pdf`,
    };
  }
}
