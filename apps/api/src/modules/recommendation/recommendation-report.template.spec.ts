import { describe, expect, it } from 'vitest';
import {
  buildRecommendationReportHtml,
  type RecommendationReportData,
} from './recommendation-report.template';

/*
 * ⚠️ `insurerNameAr` IS NULL ON EVERY FIXTURE BELOW, DELIBERATELY.
 *
 * These fixtures put ARABIC TEXT in `insurerName`, which is the LATIN field — so an assertion
 * that the Arabic render shows an Arabic name passes against a template that never consults
 * `insurerNameAr` at all. That is the exact vacuity message 45 §2 caught in a Playwright
 * fixture, and leaving the Arabic half null here keeps these tests exercising the FALLBACK
 * direction (no Arabic recorded -> render the Latin name) rather than quietly proving nothing.
 *
 * The decision 153 §U2 test at the bottom of this file carries its own fixture, with a genuinely
 * Latin name and a DIFFERENT Arabic one, so it fails unless the pair is really being read.
 */
/**
 * OWNER DECISION 167/4 — the office setting, as every test here read the world before it existed:
 * the commission rate IS printed. `HIDES` is the other direction, used by the two tests about the
 * setting itself.
 */
const PRINTS = { showCommissionOnCustomerPaper: true } as const;
const HIDES = { showCommissionOnCustomerPaper: false } as const;

const BASE_DATA: RecommendationReportData = {
  customerLegalName: 'شركة الأفق للتأمين',
  insuranceLine: 'Property All Risks',
  createdAt: new Date('2026-03-05T00:00:00Z'),
  insurerName: 'الاتحاد للتأمين',
  insurerNameAr: null,
  premium: { toString: () => '1250.5' },
  currency: 'JOD',
  deductible: { toString: () => '100' },
  liabilityLimit: { toString: () => '500000' },
  biPeriodMonths: 12,
  commissionRatePercent: { toString: () => '15' },
  exclusions: 'War risks',
  conditions: 'Annual inspection required',
  rationale: 'Best overall balance of coverage and price.',
  rationaleFactors: {
    coverage: 'Matches every requested peril.',
    price: 'Second lowest premium.',
    financialStrength: 'A- rated carrier.',
    claimsService: 'Local adjuster panel.',
    deductible: 'In line with the market.',
    policyConditions: 'No unusual warranties.',
  },
  conflictOfInterestFlagged: false,
  conflictOfInterestDisclosureText: null,
  bodyEn: 'We recommend the following.',
  bodyAr: 'نوصي بما يلي.',
};

describe('buildRecommendationReportHtml', () => {
  it('renders an AR-only document with dir="rtl"', () => {
    const html = buildRecommendationReportHtml(BASE_DATA, 'AR', PRINTS);
    expect(html).toContain('dir="rtl"');
    expect(html).not.toContain('dir="ltr"');
    expect(html).toContain('نوصي بما يلي.');
    expect(html).not.toContain('We recommend the following.');
  });

  it('renders an EN-only document with dir="ltr"', () => {
    const html = buildRecommendationReportHtml(BASE_DATA, 'EN', PRINTS);
    expect(html).toContain('dir="ltr"');
    expect(html).not.toContain('dir="rtl"');
    expect(html).toContain('We recommend the following.');
  });

  it("DUAL renders both sections, Arabic first (this system's primary language)", () => {
    const html = buildRecommendationReportHtml(BASE_DATA, 'DUAL', PRINTS);
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('dir="ltr"');
    expect(html.indexOf('dir="rtl"')).toBeLessThan(html.indexOf('dir="ltr"'));
  });

  /*
   * 🔴 OWNER DECISION 167/4, THE OTHER DIRECTION — AND IT EXISTS BECAUSE `HIDES` WAS DECLARED AND
   * NEVER USED, WHICH CI STEP 7 REFUSED BY NAME.
   *
   * ⛔ The constant was NOT deleted to satisfy the lint. An unused `HIDES` beside a used `PRINTS`
   * is a suite that only ever exercises the printing half of a setting whose whole purpose is the
   * other half — so the honest repair is the missing assertion, not the missing declaration. The
   * file's own header already said `HIDES` «is the other direction», which was aspirational.
   *
   * ⚠️ BOTH HALVES OF A DUAL DOCUMENT, because the two language sections build their rows
   * separately and a single flag could reach one and not the other.
   */
  it('⛔ and an office that turned it off gets neither row, in BOTH halves', () => {
    const html = buildRecommendationReportHtml(BASE_DATA, 'DUAL', HIDES);
    expect(html).not.toContain('نسبة العمولة');
    expect(html).not.toContain('Commission Rate');
    // Non-vacuity: both sections still rendered.
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('dir="ltr"');
  });

  /*
   * 🔴 REVERSED BY OWNER DECISION 155 RULING 3, and kept rather than deleted.
   *
   * This asserted the opposite — that the internal id is printed «so a client can cite
   * it back». Measured for her: no model behind this report carries a customer-facing number,
   * so what a client could cite back was a 36-character uuid nobody had ever shown them.
   * Her ruling removes the row; the paper is identified by the customer, the line and the
   * date.
   *
   * ⛔ And the id left `RecommendationReportData` entirely, so this is STRUCTURAL rather than
   * disciplinary: the renderer does not HAVE an internal id and cannot print one.
   */
  it('⛔ prints NO internal reference, in either language (decision 155 ruling 3)', () => {
    for (const lang of ['EN', 'AR'] as const) {
      const html = buildRecommendationReportHtml(BASE_DATA, lang, PRINTS);
      expect(html).not.toContain('rec-123');
      expect(html).not.toContain('Reference');
      expect(html).not.toContain('رقم المرجع');
    }
  });

  it('and what it DOES carry still identifies the paper', () => {
    const html = buildRecommendationReportHtml(BASE_DATA, 'EN', PRINTS);
    expect(html).toContain('شركة الأفق للتأمين');
  });

  it("includes the recommended insurer and the quote's full commercial terms", () => {
    const html = buildRecommendationReportHtml(BASE_DATA, 'EN', PRINTS);
    expect(html).toContain('الاتحاد للتأمين');
    expect(html).toContain('JOD 1,250.500'); // premium
    expect(html).toContain('JOD 100.000'); // deductible
    expect(html).toContain('JOD 500,000.000'); // liability limit
    expect(html).toContain('12 mo'); // BI period
    expect(html).toContain('15%'); // commission rate
    expect(html).toContain('War risks / Annual inspection required');
  });

  it('renders an em dash for every null commercial-term field, never omitting the row', () => {
    const html = buildRecommendationReportHtml(
      {
        ...BASE_DATA,
        deductible: null,
        liabilityLimit: null,
        biPeriodMonths: null,
        commissionRatePercent: null,
        exclusions: null,
        conditions: null,
      },
      'EN',
      PRINTS,
    );
    expect(html).toContain('Deductible');
    expect(html).toContain('Commission Rate');
    expect(html).not.toContain('null');
    expect(html).not.toContain('undefined');
  });

  it('includes all 6 rationale factors with their bilingual labels', () => {
    const htmlEn = buildRecommendationReportHtml(BASE_DATA, 'EN', PRINTS);
    for (const label of [
      'Coverage',
      'Price',
      'Insurer Financial Strength',
      'Claims Service',
      'Deductible',
      'Policy Conditions',
    ]) {
      expect(htmlEn).toContain(label);
    }
    const htmlAr = buildRecommendationReportHtml(BASE_DATA, 'AR', PRINTS);
    expect(htmlAr).toContain('التغطية');
    expect(htmlAr).toContain('القوة المالية لشركة التأمين');
  });

  it('includes the COI disclosure text when flagged, and omits the section entirely when not', () => {
    const flagged = buildRecommendationReportHtml(
      {
        ...BASE_DATA,
        conflictOfInterestFlagged: true,
        conflictOfInterestDisclosureText:
          'We disclosed that this insurer pays a higher commission than a comparable competing quote.',
      },
      'EN',
      PRINTS,
    );
    expect(flagged).toContain('Conflict-of-Interest Disclosure');
    expect(flagged).toContain('We disclosed that this insurer pays');

    const notFlagged = buildRecommendationReportHtml(BASE_DATA, 'EN', PRINTS);
    expect(notFlagged).not.toContain('Conflict-of-Interest Disclosure');
  });

  it('never renders internal governance metadata (drafter/approver/sender ids)', () => {
    const html = buildRecommendationReportHtml(BASE_DATA, 'DUAL', PRINTS);
    expect(html).not.toContain('draftedBy');
    expect(html).not.toContain('approvedBy');
    expect(html).not.toContain('sentBy');
  });

  it('escapes HTML-shaped content in the rationale and factor notes instead of injecting it raw', () => {
    const html = buildRecommendationReportHtml(
      {
        ...BASE_DATA,
        rationale: '<script>alert(1)</script>',
        rationaleFactors: {
          ...BASE_DATA.rationaleFactors,
          coverage: '<b>Full</b> cover',
        },
      },
      'EN',
      PRINTS,
    );
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<b>Full</b> cover');
    expect(html).toContain('&lt;b&gt;Full&lt;/b&gt; cover');
  });

  it('escapes HTML-shaped content in the COI disclosure text too', () => {
    const html = buildRecommendationReportHtml(
      {
        ...BASE_DATA,
        conflictOfInterestFlagged: true,
        conflictOfInterestDisclosureText: '<img src=x onerror=alert(1)>',
      },
      'EN',
      PRINTS,
    );
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('escapes the commission rate exactly once, not zero or twice', () => {
    const html = buildRecommendationReportHtml(
      { ...BASE_DATA, commissionRatePercent: { toString: () => '<b>1</b>' } },
      'EN',
      PRINTS,
    );
    expect(html).toContain('&lt;b&gt;1&lt;/b&gt;%');
    // A double-escape would turn "&lt;" into "&amp;lt;" — assert that
    // never happens.
    expect(html).not.toContain('&amp;lt;');
  });

  /*
   * 🔴 DECISION 153 §U2, APPLIED TO THE FOUR DOCUMENTS THE CERTIFICATE'S FIX REPORTED.
   *
   * «أسماء شركات التأمين وفروع التأمين تُطبَع بالعربية حيث هي موجودة». The fixture below is
   * NON-VACUOUS BY CONSTRUCTION: the Latin name is genuinely Latin and the Arabic one is a
   * different string, so a template that ignored `insurerNameAr` would fail the first
   * assertion, and one that printed Arabic into the English render would fail the last.
   */
  it('🔴 decision 153 §U2 — the Arabic recommendation says «فرع التأمين» and names the insurer in Arabic', () => {
    const data: RecommendationReportData = {
      ...BASE_DATA,
      insurerName: 'Al-Ittihad Insurance',
      insurerNameAr: 'الاتحاد للتأمين',
    };

    const ar = buildRecommendationReportHtml(data, 'AR', PRINTS);
    expect(ar).toContain('فرع التأمين');
    expect(ar).not.toContain('خط التأمين');
    expect(ar).toContain('الاتحاد للتأمين');
    expect(ar).not.toContain('Al-Ittihad Insurance');

    /*
     * ⚠️ THE LINE IS STILL THE STORED ENGLISH STRING, asserted rather than left unsaid.
     * `RECOMMENDATION_INCLUDE` selects the RFQ's line FK IDS but not the catalogue rows they
     * point at, so there is no Arabic name here to read, and §1 of message 49 rules out the
     * query change. This fails the day that changes, which is the point.
     */
    expect(ar).toContain('Property All Risks');

    const en = buildRecommendationReportHtml(data, 'EN', PRINTS);
    expect(en).toContain('Al-Ittihad Insurance');
    expect(en).not.toContain('الاتحاد للتأمين');
  });
});
