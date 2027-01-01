import {
  documentPage,
  escapeHtml,
  type DocumentLanguage,
} from '../document-generation/document-html.util';

/**
 * WHAT EVERY PAPER OF THE OFFICE'S MONEY IS DRAWN WITH — the invoice, the receipt, the payment voucher
 * and the notice of a cheque received. One page, one table, one pair of languages, so that they look
 * like one office's papers.
 */
export type PaperLanguage = 'ar' | 'en';

/** The page round one section, or round both with the Arabic one first. */
export function officePaper(
  section: (language: PaperLanguage) => string,
  language: DocumentLanguage,
  extraCss = '',
): string {
  const sections =
    language === 'DUAL'
      ? `${section('ar')}<div class="page-break"></div>${section('en')}`
      : section(language === 'AR' ? 'ar' : 'en');

  return documentPage({
    language,
    body: sections,
    css: `
  h2 { font-size: 1rem; margin: 20px 0 8px; }
${extraCss}`,
  });
}

/** The rows of a two-column table. ⚠️ The value is HTML already: whoever builds a row escapes it. */
export function paperRows(
  rows: readonly (readonly [string, string])[],
): string {
  return rows
    .map(
      ([k, v]) => `<tr><th scope="row">${escapeHtml(k)}</th><td>${v}</td></tr>`,
    )
    .join('');
}
