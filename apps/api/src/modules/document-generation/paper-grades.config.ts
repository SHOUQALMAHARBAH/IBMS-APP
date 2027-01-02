import type { DataClassification } from '@ibms/db';

/**
 * PRIV-STD-02, 6.4 (a, c) and 6.7 (c): EVERY FILE THAT LEAVES THE SYSTEM SAYS HOW CONFIDENTIAL IT IS, and a
 * file that holds several levels carries the strictest. The two engines ask for the kind, so a new paper
 * does not compile without one.
 */
export const PAPER_GRADES = {
  // Given to the customer, and about him.
  CERTIFICATE_OF_INSURANCE: 'CONFIDENTIAL',
  COMPLAINT_ACKNOWLEDGEMENT: 'CONFIDENTIAL',
  /** The whole of what is held about him, his health with it. */
  CUSTOMER_DATA_COPY: 'HIGHLY_CONFIDENTIAL',
  CUSTOMER_STATEMENT: 'CONFIDENTIAL',
  /** The answer to whoever asked about his own data. */
  DATA_SUBJECT_REPLY: 'CONFIDENTIAL',
  INVOICE: 'CONFIDENTIAL',
  NEEDS_ASSESSMENT: 'CONFIDENTIAL',
  POLICY_SUMMARY: 'CONFIDENTIAL',
  QUOTATION_COMPARISON: 'CONFIDENTIAL',
  RECOMMENDATION_REPORT: 'CONFIDENTIAL',
  VOUCHER: 'CONFIDENTIAL',
  // The office's own figures, its partners and its insurers.
  BROKERAGE_STATEMENT: 'CONFIDENTIAL',
  COMMISSION_STATEMENT: 'CONFIDENTIAL',
  IMPORT_ROWS_REFUSED: 'CONFIDENTIAL',
  IMPACT_ASSESSMENT: 'CONFIDENTIAL',
  LEDGER_STATEMENT: 'CONFIDENTIAL',
  /** Every table of the office. */
  OFFICE_EXPORT: 'HIGHLY_CONFIDENTIAL',
  /** Its own first page says «داخلي – سري». */
  OFFICE_STANDARD: 'CONFIDENTIAL',
  PARTNER_STATEMENT: 'CONFIDENTIAL',
  PRIVACY_REPORT: 'INTERNAL',
  /** The seven registers of the privacy workbook: the consents and the requests are of people. */
  PRIVACY_REGISTER: 'CONFIDENTIAL',
  // No person in them.
  ACCOUNTS_TEMPLATE: 'INTERNAL',
  COMPLAINT_MECHANISM: 'PUBLIC',
  FIELD_GRADES: 'INTERNAL',
  IMPORT_TEMPLATE: 'INTERNAL',
} as const satisfies Record<string, DataClassification>;

/** A kind of paper, or the grade itself where it depends on what was written in the paper. */
export type PaperKind = keyof typeof PAPER_GRADES | DataClassification;

export const GRADE_WORD: Readonly<
  Record<DataClassification, { AR: string; EN: string }>
> = {
  PUBLIC: { AR: 'عام', EN: 'Public' },
  INTERNAL: { AR: 'داخلي', EN: 'Internal' },
  CONFIDENTIAL: { AR: 'سرّي', EN: 'Confidential' },
  HIGHLY_CONFIDENTIAL: { AR: 'سرّي جداً', EN: 'Highly confidential' },
};

export const gradeOf = (kind: PaperKind): DataClassification =>
  kind in PAPER_GRADES
    ? PAPER_GRADES[kind as keyof typeof PAPER_GRADES]
    : (kind as DataClassification);

export function gradeLine(kind: PaperKind, language: 'AR' | 'EN' = 'AR') {
  const word = GRADE_WORD[gradeOf(kind)][language];
  return language === 'EN'
    ? `Classification: ${word}`
    : `مستوى التصنيف: ${word}`;
}

/** Printed in the margin of every page: outside the paper's own text, which no reader of it compares. */
export function withGradeLine(html: string, kind: PaperKind): string {
  const language = /<html[^>]*\blang="en/i.test(html) ? 'EN' : 'AR';
  const style = `<style>@page { margin-bottom: 1.25cm; @bottom-center { content: "${gradeLine(kind, language)}"; font: 8pt 'Noto Naskh Arabic', Arial, sans-serif; color: #555; } }</style>`;
  const at = html.search(/<\/head>/i);
  if (at < 0) throw new Error('A paper is a whole page, with a head.');
  return html.slice(0, at) + style + html.slice(at);
}
