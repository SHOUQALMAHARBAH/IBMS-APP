import {
  ENTITY_PAPERS,
  type CustomerPaperKind,
  type DocumentCategory,
} from '@ibms/db';

/** What a paper of the customer's file is, in the order the list offers them. */
export const CUSTOMER_PAPER_KINDS = [
  'IDENTITY_CARD',
  'PASSPORT',
  'COMMERCIAL_REGISTER',
  ...ENTITY_PAPERS,
  'OTHER',
] as const satisfies readonly CustomerPaperKind[];

/**
 * OWNER DECISION 241/6 — «صورة الهوية: تحتاج الصلاحية والسبب نفسيهما اللذين يحتاجهما كشف الرقم الوطني
 * كاملاً، لأن الصورة تُظهر الرقم.»
 *
 * The one place that says which papers show the number. A paper nobody has said the kind of is opened
 * as an identity paper until somebody does: it was filed before the kind existed, and it may be one.
 */
export function showsTheNationalNumber(paper: {
  category: DocumentCategory;
  customerPaperKind: CustomerPaperKind | null;
}): boolean {
  // A row from before papers were uploaded is a typed reference with no file behind it: nothing to show.
  if (paper.category !== 'CUSTOMER_PAPER') return false;
  const kind = paper.customerPaperKind;
  return kind === null || kind === 'IDENTITY_CARD' || kind === 'PASSPORT';
}
