import { compareMoney, sumMoney } from '../../common/money.util';
import { printedInvoiceNumber, type InvoiceNumberView } from './finance.config';
import { officePaper, paperRows } from './office-paper';
import { meansInWords } from './voucher-document.template';
import {
  escapeHtml,
  formatDocumentDate,
  formatDocumentMoney,
  notRecorded,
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
  /** The endorsement this invoice bills (owner decision 250/1), or null for the policy's own premium. */
  endorsement?: { effectiveFrom: Date | null } | null;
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
 * 🔴 OWNER DECISION 155 RULING 3 — how the money arrived, in words, from the ten means the vouchers
 * print too. `Receipt.method` is a free string, so a value outside them prints as it is stored: the
 * alternative is a paper that omits how the customer paid.
 */
const receiptMethodLabel = (
  method: string | null | undefined,
  lang: 'en' | 'ar',
): string => (method ? meansInWords(method, lang) : notRecorded(lang));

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

  // An endorsement's invoice says so: the policy's number alone would read as a second bill for the policy.
  const endorsedOn = data.endorsement?.effectiveFrom;
  const endorsementRow: [string, string][] = !data.endorsement
    ? []
    : lang === 'ar'
      ? [
          [
            'عن ماذا',
            endorsedOn
              ? `ملحق زاد المبلغ، ساري من ${formatDocumentDate(endorsedOn, 'ar')}`
              : 'ملحق زاد المبلغ',
          ],
        ]
      : [
          [
            'What for',
            endorsedOn
              ? `Endorsement that raised the amount, effective ${formatDocumentDate(endorsedOn, 'en')}`
              : 'Endorsement that raised the amount',
          ],
        ];

  const metaRows: [string, string][] =
    lang === 'ar'
      ? [
          ...numberRow,
          ['العميل', escapeHtml(data.customerLegalName)],
          ['رقم الوثيقة', escapeHtml(data.policyNumber ?? notRecorded(lang))],
          ...endorsementRow,
          // 🔴 «خط التأمين» -> «فرع التأمين», decision 150 ruling 5, as on the certificate.
          ['فرع التأمين', escapeHtml(line ?? notRecorded(lang))],
          ['شركة التأمين', escapeHtml(insurer ?? notRecorded(lang))],
          ['تاريخ الفاتورة', formatDocumentDate(data.invoiceDate, 'ar')],
          ['تاريخ الاستحقاق', formatDocumentDate(data.dueDate, 'ar')],
          ['الحالة', clientStatus],
        ]
      : [
          ...numberRow,
          ['Customer', escapeHtml(data.customerLegalName)],
          ['Policy Number', escapeHtml(data.policyNumber ?? notRecorded(lang))],
          ...endorsementRow,
          ['Insurance Line', escapeHtml(line ?? notRecorded(lang))],
          ['Insurer', escapeHtml(insurer ?? notRecorded(lang))],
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
      <tr><th scope="row">${escapeHtml(lang === 'ar' ? 'المبلغ' : 'Amount')}</th><td>${formatDocumentMoney(
        receipt.amount,
        lang,
        data.currency,
      )}</td></tr>${
        receipt.paidIn
          ? `
      <tr><th scope="row">${escapeHtml(lang === 'ar' ? 'المدفوع' : 'Paid')}</th><td>${formatDocumentMoney(
        receipt.paidIn.amount,
        lang,
        receipt.paidIn.currency,
      )} × ${escapeHtml(receipt.paidIn.exchangeRate.toString())}</td></tr>`
          : ''
      }
      <tr><th scope="row">${escapeHtml(lang === 'ar' ? 'طريقة الدفع' : 'Method')}</th><td>${escapeHtml(
        receiptMethodLabel(receipt.method, lang),
      )}</td></tr>
      <tr><th scope="row">${escapeHtml(lang === 'ar' ? 'تاريخ الاستلام' : 'Received')}</th><td>${formatDocumentDate(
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
              `<tr><th scope="row">${escapeHtml(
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
        ${paperRows(metaRows)}
      </table>
      ${body
        .split('\n')
        .filter((line) => line.trim().length > 0)
        .map((line) => `<p>${escapeHtml(line)}</p>`)
        .join('')}
      <h2>${escapeHtml(lineItemHeading)}</h2>
      <table>
        ${paperRows(lineRows)}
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
  return officePaper((lang) => renderSection(data, lang), language);
}
