import {
  COVERAGE_EXTENSIONS,
  NAMED_PERILS,
  SUM_INSURED_KINDS,
} from '../quotation/coverage-terms.config';
import { deriveQuotationValidity } from '../quotation/quotation-validity.config';
import { Injectable } from '@nestjs/common';
import { ComparisonService } from './comparison.service';
import { DocumentTemplateRepository } from '../../repositories/document-template.repository';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import type { DocumentLanguage } from '../document-generation/document-html.util';
import { buildQuotationComparisonHtml } from './quotation-comparison.template';
import type { AuthenticatedUser } from '../auth/auth.types';

import { OrganizationRepository } from '../../repositories/organization.repository';
import { commissionIsPrintedForCustomer } from '../document-generation/commission-on-customer-paper.config';
const QUOTATION_COMPARISON_TEMPLATE_TYPE = 'quotation_comparison';

/** Built-in fallback boilerplate — used whenever no `quotation_comparison`
 * `DocumentTemplate` row exists yet. Byte-identical to the real seed row
 * (`packages/db/prisma/seed-data/document-templates.ts`) so the two never
 * silently diverge — the same guarantee `ComplaintAcknowledgementService`
 * already established for the first document type. */
const FALLBACK_BODY_EN =
  'The following is a structured comparison of the quotations received ' +
  'for this insurance requirement. Coverage, exclusions, deductibles, ' +
  'limits, and insurer service quality have all been considered ' +
  'alongside price — this comparison should never be read on price ' +
  'alone.';
const FALLBACK_BODY_AR =
  'فيما يلي مقارنة منظّمة لعروض التأمين الواردة لهذا الطلب. تم النظر في ' +
  'التغطية والاستثناءات والتحملات وحدود التغطية وجودة خدمة شركة التأمين ' +
  'إلى جانب السعر — لا ينبغي قراءة هذه المقارنة بناءً على السعر فقط.';

export interface GeneratedDocument {
  buffer: Buffer;
  fileName: string;
}

@Injectable()
export class QuotationComparisonDocumentService {
  constructor(
    private readonly comparisons: ComparisonService,
    private readonly templates: DocumentTemplateRepository,
    private readonly pdfRenderer: PdfRendererService,
    /** OWNER DECISION 167/4 — the office's own «print the commission rate» setting. */
    private readonly organizations: OrganizationRepository,
  ) {}

  async generate(
    comparisonId: string,
    requestedLanguage: DocumentLanguage | undefined,
    actor: AuthenticatedUser,
  ): Promise<GeneratedDocument> {
    // getByIdWithCustomer enforces the SAME visibility rule as every other
    // comparison-matrix read (the matrix inherits its RFQ's Opportunity's
    // Customer's visibility) — this call is the only authorization gate
    // for this whole method; nothing below re-derives the matrix from a
    // caller-supplied id.
    const { view, customer } = await this.comparisons.getByIdWithCustomer(
      comparisonId,
      actor,
    );

    const template = await this.templates.findByType(
      QUOTATION_COMPARISON_TEMPLATE_TYPE,
    );

    const language: DocumentLanguage =
      requestedLanguage ?? customer.languagePreference;

    /*
     * OWNER DECISION 167/4 — the OFFICE's setting, read from the ACTOR's office.
     *
     * ⚠️ `actor.organizationId` rather than anything on the comparison: this is the office whose
     * paper is going out, and `tenantScopeExtension` has already guaranteed the comparison belongs
     * to it. Reading it off the record would be a second answer to «whose paper is this».
     */
    const office = await this.organizations.findById(actor.organizationId);

    const html = buildQuotationComparisonHtml(
      {
        insuranceLine: view.insuranceLine,
        insuranceLineAr: view.insuranceLineAr,
        customerLegalName: customer.legalName,
        builtAt: view.builtAt,
        /*
         * 🔴 MODULE 6 ITEM 10 — «never the commission, and never ordered by it». The rows came in
         * whatever order the matrix stored them; they are ordered HERE, explicitly, by what the
         * customer pays (lowest first) and then by the company's name — two things printed on the
         * page, so the order can be checked by reading it.
         */
        rows: [...view.rows]
          .sort(
            (a, b) =>
              Number(a.quotation.premium) - Number(b.quotation.premium) ||
              a.quotation.insurer.name.localeCompare(b.quotation.insurer.name),
          )
          .map((r) => ({
            ...coverageAndValidity(
              r.quotation,
              office?.quotationValidityDays ?? null,
            ),
            // `.name`, not `insurerName(...)`: the view flattens each row's insurer
            // through `insurerIdentity()` now, so the name is already resolved here
            // and re-resolving it would need the raw join this no longer receives.
            insurerName: r.quotation.insurer.name,
            // Decision 153 §U2 — the Arabic half, from the SAME flatten. `insurerIdentity()`
            // picks one source and reads both names from it, so reading `.nameAr` off the row
            // here cannot disagree with the `.name` directly above it.
            insurerNameAr: r.quotation.insurer.nameAr,
            isCurrentVersion: r.quotation.isCurrentVersion,
            premium: r.quotation.premium,
            currency: r.quotation.currency,
            deductible: r.quotation.deductible,
            liabilityLimit: r.quotation.liabilityLimit,
            biPeriodMonths: r.quotation.biPeriodMonths,
            commissionRatePercent: r.quotation.commissionRatePercent,
            insurerQualityScore: r.insurerQualityScore,
            serviceScore: r.serviceScore,
            exclusions: r.quotation.exclusions,
            conditions: r.quotation.conditions,
          })),
        missingInsurers: view.missingInsurers,
        declinedInsurers: view.declinedInsurers,
        bodyEn: template?.bodyEn ?? FALLBACK_BODY_EN,
        bodyAr: template?.bodyAr ?? FALLBACK_BODY_AR,
      },
      language,
      {
        /*
         * ⛔ A MISSING OFFICE PRINTS NOTHING, which is the conservative direction and the
         * opposite of the column's default. The default is `true` because an office that has not
         * decided keeps the paper it had; but an office row that could not be READ is a state
         * nobody intended, and printing a commission rate on a customer's copy on the strength of
         * a failed lookup is the error that cannot be taken back.
         */
        showCommissionOnCustomerPaper:
          office !== null && commissionIsPrintedForCustomer(office),
      },
    );

    const buffer = await this.pdfRenderer.renderHtmlToPdf(
      html,
      'QUOTATION_COMPARISON',
    );
    return {
      buffer,
      fileName: `quotation-comparison-${view.id}.pdf`,
    };
  }
}

function words(
  codes: readonly string[],
  list: readonly { code: string; nameAr: string; nameEn: string }[],
  lang: 'nameAr' | 'nameEn',
): string[] {
  const byCode = new Map(list.map((term) => [term.code, term[lang]]));
  return codes.map((code) => byCode.get(code) ?? code);
}

function coverageAndValidity(
  quotation: {
    sumsInsured: unknown;
    namedPerils: string[];
    extensions: string[];
    validUntil: Date | null;
    receivedAt: Date;
  },
  officeValidityDays: number | null,
): { coverageEn: string[]; coverageAr: string[]; validUntil: string | null } {
  const sums = (
    Array.isArray(quotation.sumsInsured) ? quotation.sumsInsured : []
  ).flatMap((row) => {
    if (row === null || typeof row !== 'object') return [];
    const { code, amount } = row as { code?: unknown; amount?: unknown };
    return typeof code === 'string' && typeof amount === 'string'
      ? [{ code, amount }]
      : [];
  });
  const side = (lang: 'nameAr' | 'nameEn'): string[] => [
    ...sums.map(
      (row) =>
        `${words([row.code], SUM_INSURED_KINDS, lang)[0]}: ${row.amount}`,
    ),
    ...words(quotation.namedPerils, NAMED_PERILS, lang),
    ...words(quotation.extensions, COVERAGE_EXTENSIONS, lang),
  ];
  return {
    coverageEn: side('nameEn'),
    coverageAr: side('nameAr'),
    validUntil: deriveQuotationValidity(
      quotation,
      officeValidityDays,
      new Date(),
    ).validUntil,
  };
}
