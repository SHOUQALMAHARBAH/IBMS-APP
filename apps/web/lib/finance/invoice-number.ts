import type { TranslationKey } from '../i18n/translations';
import { ltrIsolate } from '../i18n/bidi';
import { paperFileName } from '../documents/paper-file-name';
import type { InvoiceNumber } from './invoice-api';

/** «عام 2026/14». The figure is isolated, so an Arabic line does not turn it round. */
export function invoiceNumberText(
  number: InvoiceNumber | null | undefined,
  t: (key: TranslationKey, values?: Record<string, string>) => string,
): string {
  if (!number) return t('m7InvNoNumber');
  return t(
    number.series === 'LIFE' ? 'm7InvSeriesLife' : 'm7InvSeriesGeneral',
    { الرقم: ltrIsolate(`${number.year}/${number.sequence}`) },
  );
}

/** What the reader calls one row: its number, or «opening balance» with the old paper's number. */
export function invoiceNameText(
  invoice: {
    invoiceNumber: InvoiceNumber | null;
    openingBalance?: { oldReference: string | null } | null;
  },
  t: (key: TranslationKey, values?: Record<string, string>) => string,
): string {
  if (!invoice.openingBalance)
    return invoiceNumberText(invoice.invoiceNumber, t);
  const { oldReference } = invoice.openingBalance;
  return oldReference
    ? t('m7ObNameRef', { الرقم: ltrIsolate(oldReference) })
    : t('m7ObName');
}

/** The same for a row that carries the number alone: only an old debt has none. */
export function invoiceOfRowText(
  row: { invoiceNumber: InvoiceNumber | null },
  t: (key: TranslationKey, values?: Record<string, string>) => string,
): string {
  return row.invoiceNumber
    ? invoiceNumberText(row.invoiceNumber, t)
    : t('m7ObName');
}

/** What a bank difference is about: the invoice, and its instalment when it has several. */
export function differenceName(
  difference: {
    invoiceNumber?: InvoiceNumber | null;
    instalmentSequence?: number | null;
    policyNumber?: string | null;
  },
  t: (key: TranslationKey, values?: Record<string, string>) => string,
): string {
  const { invoiceNumber, instalmentSequence, policyNumber } = difference;
  if (!invoiceNumber) {
    return policyNumber
      ? ltrIsolate(policyNumber)
      : t('brNoPolicyOnThisDifference');
  }
  const invoice = invoiceNumberText(invoiceNumber, t);
  return instalmentSequence
    ? `${invoice} · ${t('m7InsOne', { الرقم: String(instalmentSequence) })}`
    : invoice;
}

/** The name the paper is saved under — the invoice's own number, never an id. */
export function invoiceDocumentFileName(
  number: InvoiceNumber | null | undefined,
  t: (key: TranslationKey, values?: Record<string, string>) => string,
): string {
  return paperFileName(
    t('m17FileInvoice'),
    number ? invoiceNumberText(number, t) : null,
  );
}
