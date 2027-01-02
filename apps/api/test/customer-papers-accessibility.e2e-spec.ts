import { readFileSync } from 'node:fs';
import { chromium, type Browser } from 'playwright-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildQuotationComparisonHtml } from '../src/modules/comparison/quotation-comparison.template';
import { buildComplaintAcknowledgementHtml } from '../src/modules/customer-service/complaint-acknowledgement.template';
import { ComplaintMechanismService } from '../src/modules/customer-service/complaint-mechanism.service';
import { complaintMechanism } from '../src/modules/customer-service/complaint-mechanism.config';
import { statementSheet } from '../src/modules/customer-statement/statement-sheet';
import { buildStatementHtml } from '../src/modules/customer-statement/statement.template';
import { statementContentFixture } from './utils/statement-content';
import type { DocumentLanguage } from '../src/modules/document-generation/document-html.util';
import { PdfRendererService } from '../src/modules/document-generation/pdf-renderer.service';
import { buildDsrReplyHtml } from '../src/modules/pdpl/dsr-reply.template';
import { questionsFor } from '../src/modules/needs-assessment/needs-assessment.config';
import { buildNeedsAssessmentHtml } from '../src/modules/needs-assessment/needs-assessment-paper';
import { buildInvoiceHtml } from '../src/modules/finance/invoice-document.template';
import {
  buildChequeNoticeHtml,
  buildVoucherHtml,
  type ChequeNoticeData,
  type PaperSubject,
  type VoucherPaperData,
} from '../src/modules/finance/voucher-document.template';
import { buildCertificateOfInsuranceHtml } from '../src/modules/policy/certificate-of-insurance.template';
import { buildPolicyScheduleSummaryHtml } from '../src/modules/policy/policy-schedule-summary.template';
import { buildRecommendationReportHtml } from '../src/modules/recommendation/recommendation-report.template';

/**
 * MODULE 17 ITEMS 6 AND 8 — EVERY PAPER THE CUSTOMER RECEIVES, CHECKED BY A MACHINE (Instructions 12/2018,
 * art. 7): its words by axe-core at the level the page is checked at, its width at the size of the page and
 * enlarged, and the PDF itself for the tags a screen reader reads it by.
 *
 * ⚠️ A paper that is added for a customer is added here. What leaves for an insurer, and a form the
 * insurance company itself wrote, is not one of them.
 */
const day = (iso: string) => new Date(`${iso}T00:00:00Z`);
const LONG =
  'شركة الاسم الطويل جداً للتجارة والمقاولات والاستيراد والتصدير والخدمات اللوجستية المساندة المحدودة المسؤولية';
const body = { bodyAr: 'نصّ الورقة.', bodyEn: 'The text of the paper.' };
const names = {
  insurerName: 'Jordan Insurance',
  insurerNameAr: 'شركة التأمين الأردنية',
  insuranceLine: 'Motor Comprehensive',
  insuranceLineAr: 'تأمين المركبات الشامل',
};
const contact = {
  name: 'لينا حداد',
  phone: '+962 6 555 0100',
  email: 'care@office.test',
  address: 'عمّان، شارع الملكة رانيا',
};
const figures = [{ key: 'total', value: '6200000.000' }];
const mechanism = {
  mechanismAr: complaintMechanism('مكتب النور', contact, 'ar', null),
  mechanismEn: complaintMechanism('Al Nour', contact, 'en', null),
};
const terms = {
  premium: '1250.500',
  currency: 'JOD',
  deductible: '100.000',
  liabilityLimit: '500000.000',
  biPeriodMonths: 12,
  commissionRatePercent: null,
  exclusions: 'أخطار الحرب',
  conditions: 'معاينة سنوية',
};

/** Module 9's papers of money: a receipt, a voucher whose cheque came back, a cheque that waits. */
const office = {
  name: 'Al Nour',
  nameAr: 'مكتب النور',
  registrationNumber: '114/2024',
};
const customer = { name: LONG, nameAr: null };
const cheque = {
  chequeNumber: '100204',
  bankName: 'البنك الأردني',
  dueDate: day('2026-04-01'),
};
const instalment = (sequence: number): PaperSubject => ({
  policyNumber: 'POL-2026-114',
  insuranceLine: names.insuranceLine,
  insuranceLineAr: names.insuranceLineAr,
  instalment: { sequence, count: 2 },
  invoiceNumber: { series: 'GENERAL', year: 2026, sequence: 14 },
  openingBalance: null,
  claimNumber: null,
  amount: '295.000',
});
const receiptVoucher: VoucherPaperData = {
  office,
  book: 'RECEIPT',
  purpose: 'PREMIUM_RECEIPT',
  number: { series: 'GENERAL', year: 2026, sequence: 4 },
  occurredOn: day('2026-03-02'),
  payer: customer,
  payee: office,
  customer: null,
  insurer: { name: names.insurerName, nameAr: names.insurerNameAr },
  subjects: [instalment(1), instalment(2)],
  amount: '590.000',
  foreign: {
    amount: '832.000',
    currency: 'USD',
    exchangeRate: '0.709',
    rateDate: day('2026-03-02'),
    rateSource: 'البنك المركزي',
  },
  exchangeDifference: '0.112',
  surplus: null,
  means: 'cliq',
  meansParty: 'البنك الأردني',
  reference: 'TRX-88120-2026',
  fromBalance: false,
  cheques: [],
  reason: null,
  recordedByName: 'سارة خليل',
  mark: null,
};
const chequeNotice: ChequeNoticeData = {
  office,
  receivedOn: day('2026-03-02'),
  from: customer,
  holderName: LONG,
  cheque,
  amount: '295.000',
  foreign: null,
  subject: instalment(1),
  recordedByName: 'سارة خليل',
  mark: null,
};

/** The office's printable complaints page is made inside its service: the same page, asked of it. */
async function mechanismPage(language: DocumentLanguage): Promise<string> {
  let made = '';
  const service = new ComplaintMechanismService(
    {
      officeForMechanism: () =>
        Promise.resolve({
          office: { legalName: 'Al Nour', legalNameAr: 'مكتب النور' },
          setting: {
            complaintsContactName: contact.name,
            complaintsContactPhone: contact.phone,
            complaintsContactEmail: contact.email,
            complaintsContactAddress: contact.address,
          },
        }),
    } as never,
    { currentText: () => Promise.resolve(null) } as never,
    {
      renderHtmlToPdf: (html: string) => {
        made = html;
        return Promise.resolve(Buffer.from(''));
      },
    } as never,
    {} as never,
  );
  await service.page('office', language);
  return made;
}

type Paper = (language: DocumentLanguage) => string | Promise<string>;
const PAPERS: Record<string, Paper> = {
  'the needs assessment': (language) =>
    buildNeedsAssessmentHtml(
      {
        officeName: { ar: 'مكتب النور', en: 'Al Nour' },
        customerName: LONG,
        askedOn: day('2026-03-01'),
        preparedBy: 'لينا حداد',
        questions: questionsFor('INDIVIDUAL'),
        answers: {
          wantsToInsure: ['vehicle', 'life'],
          whoIsCovered: ['customer'],
          vehicleTypeAndYear: 'كيا سبورتاج، 2019',
          hasCurrentInsurance: true,
          currentInsuranceEndsOn: '2027-05-31',
          annualBudget: '450.500',
          wantsRegularIncome: true,
        },
        cover: [{ ar: 'تأمين المركبات الشامل', en: 'Motor Comprehensive' }],
      },
      language,
    ),
  'the certificate of insurance': (language) =>
    buildCertificateOfInsuranceHtml(
      {
        ...names,
        ...body,
        customerLegalName: LONG,
        policyNumber: 'POL-2026-114',
        officeLegalName: 'Al Nour',
        officeLegalNameAr: 'مكتب النور',
        brokerLicenseNumber: '114/2024',
        inceptionDate: day('2026-03-01'),
        expiryDate: day('2027-02-28'),
        currency: 'JOD',
        sumsInsured: figures,
      },
      language,
    ),
  'the summary of the policy': (language) =>
    buildPolicyScheduleSummaryHtml(
      {
        ...names,
        ...body,
        customerLegalName: LONG,
        policyNumber: 'POL-2026-114',
        productReference: null,
        inceptionDate: day('2026-03-01'),
        expiryDate: day('2027-02-28'),
        requestedPremium: '500.000',
        issuedPremium: '500.000',
        premiumVariance: null,
        currency: 'JOD',
        scheduleEffectiveFrom: day('2026-03-01'),
        scheduleEffectiveTo: null,
        limits: figures,
        sumsInsured: figures,
        namedPerils: ['حريق', 'سرقة'],
        extensions: ['المساعدة على الطريق'],
      },
      language,
    ),
  'the invoice': (language) =>
    buildInvoiceHtml(
      {
        ...names,
        ...body,
        customerLegalName: LONG,
        policyNumber: 'POL-2026-114',
        invoiceDate: day('2026-03-01'),
        dueDate: day('2026-03-15'),
        premiumAmount: '500.000',
        taxAmount: '80.000',
        feesAmount: '10.000',
        totalAmount: '590.000',
        currency: 'JOD',
        invoiceNumber: { series: 'GENERAL', year: 2026, sequence: 14 },
        commissionAmount: null,
        cancelledAt: null,
        receipts: [
          {
            amount: '295.000',
            method: 'bank_transfer',
            receivedAt: day('2026-03-02'),
          },
        ],
        instalments: [
          { sequence: 1, amount: '295.000', dueDate: day('2026-03-15') },
          { sequence: 2, amount: '295.000', dueDate: day('2026-09-15') },
        ],
      },
      language,
    ),
  'the receipt': (language) => buildVoucherHtml(receiptVoucher, language),
  'the payment voucher of a cheque that came back': (language) =>
    buildVoucherHtml(
      {
        ...receiptVoucher,
        book: 'PAYMENT',
        purpose: 'REFUND_PAYOUT',
        payer: office,
        payee: customer,
        subjects: [instalment(1)],
        foreign: null,
        means: 'cheque',
        reference: null,
        cheques: [cheque],
        mark: { word: 'RETURNED', on: day('2026-04-03') },
      },
      language,
    ),
  'the notice of a cheque received': (language) =>
    buildChequeNoticeHtml(chequeNotice, language),
  'the notice of a cheque that came back': (language) =>
    buildChequeNoticeHtml(
      { ...chequeNotice, mark: { word: 'RETURNED', on: day('2026-04-03') } },
      language,
    ),
  'the comparison of quotations': (language) =>
    buildQuotationComparisonHtml(
      {
        ...names,
        ...body,
        customerLegalName: LONG,
        builtAt: day('2026-02-20'),
        rows: [1, 2, 3].map((n) => ({
          ...names,
          ...terms,
          insurerNameAr: `${names.insurerNameAr} ${n}`,
          isCurrentVersion: true,
          insurerQualityScore: null,
          serviceScore: null,
          coverageEn: ['Fire', 'Theft'],
          coverageAr: ['حريق', 'سرقة'],
          validUntil: '2026-03-20',
        })),
        missingInsurers: [{ name: 'شركة لم تردّ بعد', status: null }],
        declinedInsurers: [{ name: 'شركة اعتذرت', status: null }],
      },
      language,
      { showCommissionOnCustomerPaper: false },
    ),
  'the recommendation': (language) =>
    buildRecommendationReportHtml(
      {
        ...names,
        ...body,
        ...terms,
        customerLegalName: LONG,
        createdAt: day('2026-02-22'),
        rationale: 'الأفضل بين التغطية والسعر.',
        rationaleFactors: { coverage: 'تغطي كل الأخطار المطلوبة.' },
        conflictOfInterestFlagged: true,
        conflictOfInterestDisclosureText: 'للمكتب اتفاقية مع هذه الشركة.',
      },
      language,
      { showCommissionOnCustomerPaper: false },
    ),
  'the acknowledgement of a complaint': (language) =>
    buildComplaintAcknowledgementHtml(
      {
        ...body,
        ...mechanism,
        complaintId: '00000000-0000-4000-8000-000000000001',
        serial: '2026/14',
        customerLegalName: LONG,
        issue: 'تأخّر الردّ على مطالبتي.',
        category: null,
        createdAt: day('2026-12-01'),
        dueAt: day('2026-12-15'),
      },
      language,
    ),
  'the page of the complaints mechanism': mechanismPage,
  // Arabic in every case: the office answers him in the language of the paper he was asked to fill.
  'the answer to a data-subject request': () =>
    buildDsrReplyHtml({
      officeName: 'مكتب النور',
      recordNumber: '2026/14',
      writtenOn: day('2026-12-20'),
      receivedOn: day('2026-12-01'),
      subjectName: LONG,
      requester: { name: 'سامي المحامي', capacity: 'AGENT' },
      type: 'DELETION',
      outcome: 'PARTLY_DONE',
      reason: 'مُحي ما جُمع للتسويق.\nيبقى ملف المطالبة حتى تنتهي مدّة حفظه.',
      touched: ['MARKETING_CONSENT'],
      officer: {
        name: contact.name,
        phone: contact.phone,
        email: contact.email,
      },
    }),
  'the statement of account': (language) =>
    buildStatementHtml(
      statementSheet(
        statementContentFixture(),
        language === 'EN' ? 'en' : 'ar',
        false,
      ),
    ),
  'the statement of account in large type': (language) =>
    buildStatementHtml(
      statementSheet(
        statementContentFixture(),
        language === 'EN' ? 'en' : 'ar',
        true,
      ),
    ),
};

const axe = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
/** A4 at the screen's 96 points, less nothing: the papers carry their own margin. */
const width = 794;

let browser: Browser;
const renderer = new PdfRendererService();
beforeAll(async () => {
  browser = await chromium.launch({ args: ['--no-sandbox'] });
}, 60_000);
afterAll(async () => {
  await browser.close();
  await renderer.onModuleDestroy();
});

describe.each(Object.keys(PAPERS))('%s', (name) => {
  const paper = PAPERS[name];

  it.each(['AR', 'EN', 'DUAL'] as const)(
    'reads well to a machine that reads aloud, and fits its page — %s',
    async (language) => {
      // The statement is written in one language: the one his file says.
      if (language === 'DUAL' && name.includes('statement')) return;
      const page = await browser.newPage({ viewport: { width, height: 1200 } });
      try {
        await page.setContent(await paper(language), { waitUntil: 'load' });
        const wider = () =>
          page.evaluate<number>(
            'document.documentElement.scrollWidth - window.innerWidth',
          );
        expect(
          await wider(),
          `${name} at the size of the page`,
        ).toBeLessThanOrEqual(0);
        await page.addScriptTag({ content: axe });
        const found = await page.evaluate<string[]>(
          `axe.run({ exclude: [['.mark[aria-hidden=true]']] }, { runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice'] })
             .then((r) => r.violations.map((v) => v.id + ': ' + v.nodes.map((n) => n.html).join(' | ')))`,
        );
        expect(found).toEqual([]);
        // The pale word across a paper that no longer stands is drawing: whoever cannot see it reads it in a row.
        const unsaid = await page.evaluate<string[]>(
          `[...document.querySelectorAll('.mark')].filter((m) => ![...m.closest('section').querySelectorAll('td')]
             .some((td) => td.textContent.includes(m.textContent.trim()))).map((m) => m.textContent)`,
        );
        expect(unsaid).toEqual([]);
        // Read in the order it is seen: nothing is placed above what stands before it.
        const outOfOrder = await page.evaluate<string[]>(
          `(() => { let last = 0; const bad = [];
             for (const e of document.querySelectorAll('h1,h2,h3,caption,tr,p')) {
               // The word printed across a paper that no longer stands: its status is a row as well.
               if (e.closest('[aria-hidden=true]')) continue;
               const top = e.getBoundingClientRect().top;
               if (top < last - 1) bad.push(e.textContent.trim().slice(0, 60));
               last = top; }
             return bad; })()`,
        );
        expect(outOfOrder).toEqual([]);
        // No empty room is asked for after its last word: at the foot of a full page it was an empty page.
        expect(
          await page.evaluate<number>(
            `(() => { const all = [...document.querySelectorAll('main *')];
               return document.body.getBoundingClientRect().bottom -
                 Math.max(...all.map((e) => e.getBoundingClientRect().bottom)); })()`,
          ),
        ).toBeLessThanOrEqual(1);
        // Enlarged to 200%, every word grows with it: one written in a fixed size would stay small.
        const sizes = () =>
          page.evaluate<number[]>(
            `[...document.querySelectorAll('main *')].map((e) => parseFloat(getComputedStyle(e).fontSize))`,
          );
        const before = await sizes();
        await page.addStyleTag({ content: 'html { font-size: 200% }' });
        await page.setViewportSize({ width: 2 * width, height: 1200 });
        const after = await sizes();
        const large = name.endsWith('large type') ? 27.5 / 16 : 1;
        expect(after.map((size) => size.toFixed(1))).toEqual(
          before.map((size) => ((size * 2) / large).toFixed(1)),
        );
        expect(await wider(), 'enlarged to 200%').toBeLessThanOrEqual(0);
      } finally {
        await page.close();
      }
    },
    60_000,
  );

  it('is a tagged PDF: its language, its headings and its tables are in the file', async () => {
    const pdf = (
      await renderer.renderHtmlToPdf(await paper('AR'), 'CONFIDENTIAL')
    ).toString('latin1');
    // Named, never printed: a failure must not empty a file into the log.
    const holds = {
      tagged: /\/MarkInfo\s*<<\s*\/Type\s*\/MarkInfo\s*\/Marked true/.test(pdf),
      tree: pdf.includes('/StructTreeRoot'),
      language: /\/Lang\s*\(ar/.test(pdf),
      title: pdf.includes('/DisplayDocTitle true'),
      heading: /\/S\s*\/H1\b/.test(pdf),
      headsOfColumns:
        [
          'the page of the complaints mechanism',
          'the statement of account in large type',
        ].includes(name) || /\/S\s*\/TH\b/.test(pdf),
    };
    expect(holds).toEqual({
      tagged: true,
      tree: true,
      language: true,
      title: true,
      heading: true,
      headsOfColumns: true,
    });
  }, 60_000);
});
