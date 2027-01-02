import { apiGet, apiPost } from '../auth/api-client';

/** The lists the provider keeps, by the word each has in the address, in the order they are offered. */
export const REFERENCE_LIST_LABEL_KEY = {
  'insurance-lines': 'c2RefListInsuranceLines',
  countries: 'c2RefListCountries',
  cities: 'c2RefListCities',
  banks: 'c2RefListBanks',
  currencies: 'c2RefListCurrencies',
  'legal-forms': 'c2RefListLegalForms',
  'licensing-authorities': 'c2RefListAuthorities',
  'business-models': 'c2RefListModels',
  'business-sizes': 'c2RefListSizes',
  'rating-agencies': 'c2RefListAgencies',
  'financial-ratings': 'c2RefListRatings',
  'decline-reasons': 'c2RefListDecline',
  'loss-causes': 'c2RefListCauses',
} as const;

export type ReferenceListName = keyof typeof REFERENCE_LIST_LABEL_KEY;
export const REFERENCE_LIST_NAMES = Object.keys(
  REFERENCE_LIST_LABEL_KEY,
) as ReferenceListName[];

export interface ReferenceListRow {
  id: string;
  nameAr: string;
  nameEn: string;
  /** A grade's agency by its Arabic name, a line's type by its stored word, or nothing. */
  under: string | null;
  stopped: boolean;
  stoppedAt: string | null;
  stoppedByName: string | null;
  neverStopped: boolean;
}

export function listReferenceRows(
  list: ReferenceListName,
): Promise<ReferenceListRow[]> {
  return apiGet(`/reference-rows/${list}`);
}

/** How many records of every office carry the row. */
export function referenceRowUse(
  list: ReferenceListName,
  id: string,
): Promise<{ records: number }> {
  return apiGet(`/reference-rows/${list}/${encodeURIComponent(id)}/use`);
}

export function stopReferenceRow(
  list: ReferenceListName,
  id: string,
): Promise<ReferenceListRow> {
  return apiPost(`/reference-rows/${list}/${encodeURIComponent(id)}/stop`, {});
}

export function restartReferenceRow(
  list: ReferenceListName,
  id: string,
): Promise<ReferenceListRow> {
  return apiPost(
    `/reference-rows/${list}/${encodeURIComponent(id)}/restart`,
    {},
  );
}

/** The rows a name and a state leave, by either name. */
export function narrowedRows(
  rows: readonly ReferenceListRow[],
  search: string,
  state: '' | 'USED' | 'STOPPED',
): ReferenceListRow[] {
  const wanted = search.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (state === '' || row.stopped === (state === 'STOPPED')) &&
      (wanted === '' ||
        row.nameAr.toLowerCase().includes(wanted) ||
        row.nameEn.toLowerCase().includes(wanted)),
  );
}
