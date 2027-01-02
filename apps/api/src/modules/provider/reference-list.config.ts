/** The lists the provider keeps for every office, by the word each has in an address. */
export const REFERENCE_LISTS = {
  'insurance-lines': 'InsuranceLine',
  countries: 'Country',
  cities: 'City',
  banks: 'Bank',
  currencies: 'Currency',
  'legal-forms': 'LegalForm',
  'licensing-authorities': 'LicensingAuthority',
  'business-models': 'BusinessModel',
  'business-sizes': 'BusinessSize',
  'rating-agencies': 'RatingAgency',
  'financial-ratings': 'FinancialRating',
  'decline-reasons': 'DeclineReason',
  'loss-causes': 'LossCause',
} as const;

export type ReferenceListSlug = keyof typeof REFERENCE_LISTS;
export type ReferenceList = (typeof REFERENCE_LISTS)[ReferenceListSlug];

export function referenceListOf(slug: string): ReferenceList | null {
  return Object.hasOwn(REFERENCE_LISTS, slug)
    ? REFERENCE_LISTS[slug as ReferenceListSlug]
    : null;
}

/** The dinar holds every figure, and Jordan decides which number a customer is asked for. */
const THE_SYSTEM_RESTS_ON: readonly { list: ReferenceList; code: string }[] = [
  { list: 'Currency', code: 'JOD' },
  { list: 'Country', code: 'JO' },
];

export function theSystemRestsOn(list: ReferenceList, code: string): boolean {
  return THE_SYSTEM_RESTS_ON.some((r) => r.list === list && r.code === code);
}
