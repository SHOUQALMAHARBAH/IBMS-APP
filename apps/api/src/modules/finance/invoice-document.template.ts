import { compareMoney, sumMoney } from '../../common/money.util';
import { printedInvoiceNumber, type InvoiceNumberView } from './finance.config';
import {
  DOCUMENT_BASE_CSS,
  escapeHtml,
  formatDocumentDate,
  formatDocumentMoney,
  preferLanguage,
  type DocumentLanguage,
} from '../document-generation/document-html.util';

/** Part F item #7 — invoice, the 5th of the 6 named document types (after
 * complaint acknowledgement, quotation comparison, recommendation report,
 * policy schedule summary). A client-facing bill for the premium raised
 * against an issued policy (Process 31).
 *
 * **Content scope — a flagged decision, confirmed with the user via
 * `AskUserQuestion` before building**: `FinanceSection.tsx`'s existing
 * "Billing" block shows the commission and
 * `remittance` (the insurer leg) to Finance staff on screen, but this
 * document deliberately EXCLUDES the remittance — it is internal
 * broker-insurer economics, not part of what the client is being billed
 * for. The commission prints as its own line under the total ONLY where the office opened that
 * switch (owner decision 221/1), and ⛔ is never deducted from anything (module 7). Mirrors the recommendation-report document's own "internal
 * governance metadata stays internal" precedent. The client's OWN
 * collection `Receipt` (their own payment, not the insurer's remittance)
 * IS shown when one exists — that is the client's own payment history,
 * not a broker-internal figure.
 *
 * **Visibility — a flat permission, not a scoped one.** Unlike
 * Policy/ComparisonMatrix/Recommendation (each with a `getByIdWithCustomer`
 * visibility-preserving-read helper), `Invoice` reads are gated on
 * `client-accounting.read` alone — a book-wide Finance/cross-book
 * reporting permission with NO per-customer visibility filter (confirmed
 * by reading `InvoiceService`/`InvoiceController` before building — the
 * same flat shape `Complaint` has, not the scoped shape the other three
 * document types needed). `InvoiceDocumentService` therefore reads
 * straight off `InvoiceRepository`/`CustomerRepository`, the same shape
 * `ComplaintAcknowledgementService` already established. */

export interface InvoiceReceiptData {
  amount: { toString(): string };
  method: string | null;
  receivedAt: Date;
  /** What the customer handed over, where it was not dinars; null otherwise. */
  paidIn?: {
    amount: { toString(): string };
    currency: string;
    exchangeRate: { toString(): string };
  } | null;
}

/** Module 7 item 5 — one part of the invoice and the day it is due. */
export interface InvoiceInstalmentData {
  sequence: number;
  amount: { toString(): string };
  dueDate: Date;
}

export interface InvoiceDocumentData {
  customerLegalName: string;
  /** Null when the invoice carries no `policyId` (schema-permitted, though
   * every invoice created by #31 today always has one). */
  policyNumber: string | null;
  insuranceLine: string | null;
  /** The line's Arabic name from the policy's catalogue join, or null where none is known
   *  (and always null where the invoice carries no policy). */
  insuranceLineAr: string | null;
  insurerName: string | null;
  /** The insurer's Arabic name, read from the SAME source as `insurerName` by
   *  `resolveInsurerNamePair` — never coalesced field by field. */
  insurerNameAr: string | null;
  invoiceDate: Date;
  dueDate: Date;
  premiumAmount: { toString(): string };
  taxAmount: { toString(): string };
  feesAmount: { toString(): string };
  totalAmount: { toString(): string };
  currency: string;
  /** «عام 2026/14»; null only where the row takes no number out of the series. */
  invoiceNumber: InvoiceNumberView | null;
  /** The commission, only where the office prints it on its customers' papers; null otherwise. */
  commissionAmount: { toString(): string } | null;
  /** When it was cancelled; the paper says so in its status row. */
  cancelledAt: Date | null;
  /**
   * EVERY instalment, not one. Changed 2026-11-06 (module 0-c batch 6).
   *
   * This was `receipt: InvoiceReceiptData | null`, filled by
   * `invoice.receipts[0] ?? null`. `INVOICE_CYCLE_INCLUDE` orders receipts `receivedAt: 'asc'`, so
   * that was deterministically the FIRST instalment — not an undefined one, which is the only part
   * of the brief's description that was wrong. The consequences were two, and the first is the
   * serious one:
   *
   *   1. `clientStatus` read *any receipt exists* as "Paid". An invoice of 1,000 with a single 100
   *      instalment told the CLIENT, on their own invoice, that it was «مدفوعة» / "Paid".
   *   2. The payment section showed one instalment of however many, so a client who had paid twice
   *      saw only the first and could not reconcile the document against their own records.
   */
  receipts: InvoiceReceiptData[];
  /** The parts it is paid in. One part prints nothing beyond the due date above. */
  instalments?: InvoiceInstalmentData[];
  /** From `DocumentTemplate` when an `invoice` row exists; a built-in
   * fallback otherwise (see `invoice-document.service.ts`). */
  bodyEn: string;
  bodyAr: string;
}

/**
 * 🔴 OWNER DECISION 155 RULING 3 — how the money arrived, in words.
 *
 * The receipt block printed `Receipt.method` AS STORED, so an Arabic invoice handed to a
 * customer said «طريقة الدفع: bank_transfer» — a snake_case database token on a paper. Decision
 * 49's subject, on an outward document.
 *
 * ⚠️ `Receipt.method` IS A FREE STRING, not an enum (`schema.prisma`: `method String?`), and the
 * schema's own comment names four values. So this is a LOOKUP WITH A FALLBACK rather than a
 * total map, and the fallback is the stored value itself (decision 49) — never blank. A FIFTH
 * value renders exactly as it is stored, which is honest: the alternative is a paper that omits
 * how the customer paid.
 *
 * ⚠️ COPIED from `apps/web/lib/i18n/translations/policy.ts`, not imported — separate builds —
 * and `invoice-document.template.spec.ts` asserts these eight strings byte-equal to
 * `financeMethod*` so the two cannot drift. ⛔ Do not reword one half.
 */
const RECEIPT_METHOD_LABEL: Record<'en' | 'ar', Record<string, string>> = {
  ar: {
    bank_transfer: 'تحويل بنكي',
    cheque: 'شيك',
    card: 'بطاقة',
    cash: 'نقد',
  },
  en: {
    bank_transfer: 'Bank transfer',
    cheque: 'Cheque',
    card: 'Card',
    cash: 'Cash',
  },
};

function receiptMethodLabel(
  method: string | null | undefined,
  lang: 'en' | 'ar',
): string {
  if (!method) return '—';
  return RECEIPT_METHOD_LABEL[lang][method] ?? method;
}

function renderSection(data: InvoiceDocumentData, lang: 'en' | 'ar'): string {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const title = lang === 'ar' ? 'فاتورة قسط التأمين' : 'Premium Invoice';

  // A `@code-reviewer` MINOR, fixed here: the raw `Invoice.status` enum
  // (`INVOICED → COLLECTED → RECONCILED → RECONCILED → REMITTED`, plus
  // `EXCEPTION_RAISED`/`EXCEPTION_RESOLVED`) describes the BROKER's own
  // internal collection/settlement progress with the insurer — the same
  // class of internal-economics detail this file's own header comment
  // already excludes (the remittance). A client only needs to know whether THEIR payment is
  // outstanding or received — derived from `data.receipt` (their own
  // collection receipt), never from the raw workflow enum.
  // PAID means SETTLED, not "something was received". The two words are the ones that already
  // shipped here — no third state is invented, because a «مدفوعة جزئياً» would be a new Arabic
  // string and that is the owner's. A part-paid invoice therefore reads «مستحقة» / "Outstanding",
  // which is true (a balance is outstanding) where "Paid" was false.
  const amountPaid = sumMoney(data.receipts.map((r) => r.amount.toString()));
  const settled = compareMoney(amountPaid, data.totalAmount.toString()) >= 0;
  const clientStatus = data.cancelledAt
    ? lang === 'ar'
      ? 'ملغاة — لا يُدفع شيء عليها'
      : 'Cancelled — nothing is payable on it'
    : settled
      ? lang === 'ar'
        ? 'مدفوعة'
        : 'Paid'
      : lang === 'ar'
        ? 'مستحقة'
        : 'Outstanding';

  /*
   * THE INSURER AND THE LINE IN THE READER'S LANGUAGE — decision 153 §U2.
   *
   * ⚠️ Both halves are NULLABLE here, unlike the certificate: an invoice's policy link is
   * schema-nullable, so there may be no insurer and no line at all. `preferLanguage` is
   * therefore applied only where a Latin name exists, and the em dash the row already
   * printed for an absent value is unchanged.
   */
  const insurer =
    data.insurerName === null
      ? null
      : preferLanguage(data.insurerName, data.insurerNameAr, lang);
  const line =
    data.insuranceLine === null
      ? null
      : preferLanguage(data.insuranceLine, data.insuranceLineAr, lang);

  const numberRow: [string, string][] = data.invoiceNumber
    ? [
        [
          lang === 'ar' ? 'رقم الفاتورة' : 'Invoice Number',
          escapeHtml(printedInvoiceNumber(data.invoiceNumber, lang)),
        ],
      ]
    : [];

  const metaRows: [string, string][] =
    lang === 'ar'
      ? [
          ...numberRow,
          ['العميل', escapeHtml(data.customerLegalName)],
          ['رقم الوثيقة', escapeHtml(data.policyNumber ?? '—')],
          // 🔴 «خط التأمين» -> «فرع التأمين», decision 150 ruling 5, as on the certificate.
          ['فرع التأمين', escapeHtml(line ?? '—')],
          ['شركة التأمين', escapeHtml(insurer ?? '—')],
          ['تاريخ الفاتورة', formatDocumentDate(data.invoiceDate, 'ar')],
          ['تاريخ الاستحقاق', formatDocumentDate(data.dueDate, 'ar')],
          ['الحالة', clientStatus],
        ]
      : [
          ...numberRow,
          ['Customer', escapeHtml(data.customerLegalName)],
          ['Policy Number', escapeHtml(data.policyNumber ?? '—')],
          ['Insurance Line', escapeHtml(line ?? '—')],
          ['Insurer', escapeHtml(insurer ?? '—')],
          ['Invoice Date', formatDocumentDate(data.invoiceDate, 'en')],
          ['Due Date', formatDocumentDate(data.dueDate, 'en')],
          ['Status', clientStatus],
        ];

  const lineItemHeading = lang === 'ar' ? 'تفاصيل الفاتورة' : 'Invoice Details';
  const lineRows: [string, string][] =
    lang === 'ar'
      ? [
          [
            'القسط',
            formatDocumentMoney(data.premiumAmount, 'ar', data.currency),
          ],
          ['الضريبة', formatDocumentMoney(data.taxAmount, 'ar', data.currency)],
          ['الرسوم', formatDocumentMoney(data.feesAmount, 'ar', data.currency)],
          [
            'الإجمالي المستحق',
            formatDocumentMoney(data.totalAmount, 'ar', data.currency),
          ],
        ]
      : [
          [
            'Premium',
            formatDocumentMoney(data.premiumAmount, 'en', data.currency),
          ],
          ['Tax', formatDocumentMoney(data.taxAmount, 'en', data.currency)],
          ['Fees', formatDocumentMoney(data.feesAmount, 'en', data.currency)],
          [
            'Total Due',
            formatDocumentMoney(data.totalAmount, 'en', data.currency),
          ],
        ];

  /*
   * ONE BLOCK PER INSTALMENT, and the wording is deliberately left alone.
   *
   * The heading is kept SINGULAR and repeated, rather than made plural, because every block is one
   * true statement about one payment — «الدفعة المستلمة» over a single amount, method and date is
   * exactly what it says. A plural or itemised heading would read better over three blocks and
   * would be a NEW Arabic string, which this batch may not write. Recorded as owed.
   *
   * No new words are introduced: the three row labels are the ones that already shipped, reused
   * per instalment, and the only change is that all of them now render instead of the first.
   */
  const receiptHeading = lang === 'ar' ? 'الدفعة المستلمة' : 'Payment Received';
  const receiptSection = data.receipts
    .map(
      (receipt) => `
    <h2>${escapeHtml(receiptHeading)}</h2>
    <table>
      <tr><th>${escapeHtml(lang === 'ar' ? 'المبلغ' : 'Amount')}</th><td>${formatDocumentMoney(
        receipt.amount,
        lang,
        data.currency,
      )}</td></tr>${
        receipt.paidIn
          ? `
      <tr><th>${escapeHtml(lang === 'ar' ? 'المدفوع' : 'Paid')}</th><td>${formatDocumentMoney(
        receipt.paidIn.amount,
        lang,
        receipt.paidIn.currency,
      )} × ${escapeHtml(receipt.paidIn.exchangeRate.toString())}</td></tr>`
          : ''
      }
      <tr><th>${escapeHtml(lang === 'ar' ? 'طريقة الدفع' : 'Method')}</th><td>${escapeHtml(
        receiptMethodLabel(receipt.method, lang),
      )}</td></tr>
      <tr><th>${escapeHtml(lang === 'ar' ? 'تاريخ الاستلام' : 'Received')}</th><td>${formatDocumentDate(
        receipt.receivedAt,
        lang,
      )}</td></tr>
    </table>`,
    )
    .join('');

  const schedule =
    data.instalments && data.instalments.length > 1
      ? `<h2>${escapeHtml(lang === 'ar' ? 'الدفعات' : 'Instalments')}</h2>
      <table>
        ${data.instalments
          .map(
            (n) =>
              `<tr><th>${escapeHtml(
                lang === 'ar'
                  ? `الدفعة ${n.sequence}`
                  : `Instalment ${n.sequence}`,
              )}</th><td>${formatDocumentMoney(n.amount, lang, data.currency)}</td><td>${formatDocumentDate(n.dueDate, lang)}</td></tr>`,
          )
          .join('')}
      </table>`
      : '';

  const body = lang === 'ar' ? data.bodyAr : data.bodyEn;

  return `
    <section dir="${dir}" lang="${lang}">
      <h1>${title}</h1>
      <p class="meta">${formatDocumentDate(new Date(), lang)}</p>
      <table>
        ${metaRows.map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${v}</td></tr>`).join('')}
      </table>
      ${body
        .split('\n')
        .filter((line) => line.trim().length > 0)
        .map((line) => `<p>${escapeHtml(line)}</p>`)
        .join('')}
      <h2>${escapeHtml(lineItemHeading)}</h2>
      <table>
        ${lineRows.map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${v}</td></tr>`).join('')}
      </table>
      ${
        data.commissionAmount
          ? `<p class="meta">${escapeHtml(
              lang === 'ar'
                ? 'عمولة المكتب من شركة التأمين، وهي داخل القسط ولا تُضاف إليه:'
                : "The office's commission from the insurer, included in the premium and not added to it:",
            )} ${formatDocumentMoney(data.commissionAmount, lang, data.currency)}</p>`
          : ''
      }
      ${schedule}
      ${receiptSection}
    </section>
  `;
}

export function buildInvoiceHtml(
  data: InvoiceDocumentData,
  language: DocumentLanguage,
): string {
  const sections =
    language === 'DUAL'
      ? `${renderSection(data, 'ar')}<div class="page-break"></div>${renderSection(data, 'en')}`
      : renderSection(data, language === 'AR' ? 'ar' : 'en');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>${DOCUMENT_BASE_CSS}
  h2 { font-size: 16px; margin: 20px 0 8px; }
</style>
</head>
<body>${sections}</body>
</html>`;
}
