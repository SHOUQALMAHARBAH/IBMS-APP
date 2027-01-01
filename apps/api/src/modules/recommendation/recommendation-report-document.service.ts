import { Injectable } from '@nestjs/common';
import { RecommendationService } from './recommendation.service';
import { DocumentTemplateRepository } from '../../repositories/document-template.repository';
import { PdfRendererService } from '../document-generation/pdf-renderer.service';
import type { DocumentLanguage } from '../document-generation/document-html.util';
import { buildRecommendationReportHtml } from './recommendation-report.template';
import type { AuthenticatedUser } from '../auth/auth.types';
import { resolveInsurerNamePair } from '../../repositories/insurer-identity';

import { OrganizationRepository } from '../../repositories/organization.repository';
import { commissionIsPrintedForCustomer } from '../document-generation/commission-on-customer-paper.config';
const RECOMMENDATION_REPORT_TEMPLATE_TYPE = 'recommendation_report';

/** Built-in fallback boilerplate — used whenever no `recommendation_report`
 * `DocumentTemplate` row exists yet. Byte-identical to the real seed row
 * (`packages/db/prisma/seed-data/document-templates.ts`) so the two never
 * silently diverge. */
const FALLBACK_BODY_EN =
  'Based on a structured comparison of the quotations received for this ' +
  'insurance requirement, we recommend the following. Our assessment ' +
  'considered coverage, price, insurer financial strength, claims ' +
  'service, deductible, and policy conditions together — never price ' +
  'alone.';
const FALLBACK_BODY_AR =
  'بناءً على مقارنة منظّمة لعروض التأمين الواردة لهذا الطلب، نوصي بما ' +
  'يلي. أخذ تقييمنا بعين الاعتبار التغطية والسعر والقوة المالية لشركة ' +
  'التأمين وخدمة المطالبات والتحمل وشروط الوثيقة معاً — وليس السعر فقط.';

export interface GeneratedDocument {
  buffer: Buffer;
  fileName: string;
}

@Injectable()
export class RecommendationReportDocumentService {
  constructor(
    private readonly recommendations: RecommendationService,
    private readonly templates: DocumentTemplateRepository,
    private readonly pdfRenderer: PdfRendererService,
    /** OWNER DECISION 167/4 — the office's own «print the commission rate» setting. */
    private readonly organizations: OrganizationRepository,
  ) {}

  async generate(
    recommendationId: string,
    requestedLanguage: DocumentLanguage | undefined,
    actor: AuthenticatedUser,
  ): Promise<GeneratedDocument> {
    // getByIdWithCustomer enforces BOTH the visibility rule every
    // recommendation read already has AND the send-readiness gate (a
    // deliberate, user-confirmed decision) — the only authorization/
    // business-state check for this whole method.
    const { view, customer, recommendation } =
      await this.recommendations.getByIdWithCustomer(recommendationId, actor);

    const template = await this.templates.findByType(
      RECOMMENDATION_REPORT_TEMPLATE_TYPE,
    );

    const language: DocumentLanguage =
      requestedLanguage ?? customer.languagePreference;

    // Real Prisma.Decimal fields straight off the raw recommendation
    // (never `view`'s already-formatted display strings) — the same
    // raw-Decimal-in pattern `QuotationComparisonDocumentService` already
    // uses, avoiding an unnecessary format-then-reparse round-trip
    // through `view`'s own `formatMoney()`/`.toFixed(2)` output
    // (`@code-reviewer` MINOR, this slice's own first pass).
    // OWNER DECISION 167/4 — the ACTOR's office, which is whose paper is going out.
    const office = await this.organizations.findById(actor.organizationId);
    const q = recommendation.recommendedQuotation;
    const insurerPair = resolveInsurerNamePair(q.insurer);
    const html = buildRecommendationReportHtml(
      {
        customerLegalName: customer.legalName,
        insuranceLine: q.rfq.insuranceLine,
        createdAt: view.createdAt,
        /*
         * BOTH NAMES FROM ONE SOURCE — decision 153 §U2. `RECOMMENDATION_INCLUDE` already
         * selects `INSURER_IDENTITY_SELECT`, which carries every source the pair resolver
         * consults, so ⛔ no query changed here.
         */
        insurerName: insurerPair.name,
        insurerNameAr: insurerPair.nameAr,
        premium: q.premium,
        currency: q.currency,
        deductible: q.deductible,
        liabilityLimit: q.liabilityLimit,
        biPeriodMonths: q.biPeriodMonths,
        commissionRatePercent: q.commissionRatePercent,
        exclusions: q.exclusions,
        conditions: q.conditions,
        rationale: view.rationale,
        rationaleFactors: view.rationaleFactors,
        conflictOfInterestFlagged: view.conflictOfInterestFlagged,
        conflictOfInterestDisclosureText:
          view.conflictOfInterestDisclosure?.disclosureText ?? null,
        bodyEn: template?.bodyEn ?? FALLBACK_BODY_EN,
        bodyAr: template?.bodyAr ?? FALLBACK_BODY_AR,
      },
      language,
      {
        // ⛔ A MISSING OFFICE PRINTS NOTHING — the same call the comparison document makes, and
        // the same reason: the column's default is `true` because an office that has not decided
        // keeps the paper it had, but a FAILED LOOKUP is not a decision, and a commission rate
        // printed on a customer's copy cannot be taken back.
        showCommissionOnCustomerPaper:
          office !== null && commissionIsPrintedForCustomer(office),
      },
    );

    const buffer = await this.pdfRenderer.renderHtmlToPdf(
      html,
      'RECOMMENDATION_REPORT',
    );
    return {
      buffer,
      fileName: `recommendation-report-${view.id}.pdf`,
    };
  }
}
