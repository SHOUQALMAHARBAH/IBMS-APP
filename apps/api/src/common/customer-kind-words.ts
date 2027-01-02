import { fileKindOf, type CustomerFileKind } from '@ibms/db';

/** What a customer is, on a paper or in a file of the office (request 185). */
export const CUSTOMER_KIND_WORDS: Readonly<Record<CustomerFileKind, string>> = {
  INDIVIDUAL: 'فرد',
  COMPANY: 'شركة',
  GOVERNMENT: 'جهة حكومية',
  NON_PROFIT: 'جهة غير ربحية',
  OTHER: 'جهة أخرى',
};

export function customerKindWord(customer: {
  customerType: string;
  entityKind?: string | null;
}): string {
  return CUSTOMER_KIND_WORDS[fileKindOf(customer)];
}
