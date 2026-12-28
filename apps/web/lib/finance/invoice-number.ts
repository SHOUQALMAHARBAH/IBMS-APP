import type { TranslationKey } from '../i18n/translations';
import { ltrIsolate } from '../i18n/bidi';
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

/** The name the paper is saved under — the invoice's own number, never an id. */
export function invoiceDocumentFileName(
  number: InvoiceNumber | null | undefined,
): string {
  return number
    ? `invoice-${number.series.toLowerCase()}-${number.year}-${number.sequence}.pdf`
    : 'invoice.pdf';
}
