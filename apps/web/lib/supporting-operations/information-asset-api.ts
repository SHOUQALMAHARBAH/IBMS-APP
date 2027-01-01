// Process 69 — Cybersecurity (backlog Part C #69, Domain H). Calls apps/api's
// /information-assets routes — the ISO 27001 Clause 8.1 asset inventory.
// information-asset.manage (a NEW permission this process needed — unlike
// #66/#67, no pre-seeded grant existed).

import { apiGet, apiPatch, apiPost } from '../auth/api-client';

export const ASSET_TYPES = [
  'customer_data',
  'policy_data',
  'document_store',
  'backup',
  'integration',
  'other',
] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

export const DATA_CLASSIFICATIONS = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
] as const;
export type DataClassification = (typeof DATA_CLASSIFICATIONS)[number];

export interface InformationAsset {
  id: string;
  name: string;
  /**
   * ⚠️ `AssetType`, NOT `string` — AND ITS SIBLING TWO LINES DOWN IS THE ARGUMENT.
   *
   * `classification` is declared as the `DataClassification` enum on exactly the same guarantee:
   * `CreateInformationAssetDto` pins this field with `@IsIn(ASSET_TYPES)`, so the column can only
   * ever hold one of the six. Declaring one of the pair loosely and the other tightly is two
   * descriptions of one fact, and the loose one is what let the screen render `customer_data` raw
   * at an Arabic reader while the form's own `<select>` translated the identical values.
   *
   * ⟶ Tightening it makes `ENUM_LABEL.InformationAssetType` a TOTAL lookup, so a seventh asset
   *   type is a COMPILE ERROR until somebody gives it a word — which is the failure this product
   *   wants (message 66 §36's own lesson) rather than a raw token on screen.
   *
   * ⚠️ `apiGet<T>` is a CAST and not a check, so this is a claim about the api rather than a
   * runtime guarantee — the same standing as `classification`'s, and the DTO is what backs both.
   */
  assetType: AssetType;
  ownerUserId: string;
  /* Item 1 — the accountable colleague's NAME, resolved by the api through decision 48's resolver.
   * NULL means that account has since been deleted — `ownerUserId` carries no foreign key on this
   * model, so it is a real state — and never the uuid. */
  ownerName: string | null;
  classification: DataClassification;
  createdAt: string;
}

export function listInformationAssets(filter?: {
  assetType?: string;
  classification?: string;
}): Promise<InformationAsset[]> {
  const params = new URLSearchParams();
  if (filter?.assetType) params.set('assetType', filter.assetType);
  if (filter?.classification) params.set('classification', filter.classification);
  const query = params.toString();
  return apiGet(`/information-assets${query ? `?${query}` : ''}`);
}

export function createInformationAsset(input: {
  name: string;
  assetType: AssetType;
  ownerUserId: string;
  classification: DataClassification;
}): Promise<InformationAsset> {
  return apiPost('/information-assets', input);
}

export function updateInformationAsset(
  id: string,
  input: {
    name?: string;
    assetType?: AssetType;
    classification?: DataClassification;
    /** It leaves this list for the inventory of personal data, and does not come back. */
    holdsPersonalData?: true;
  },
): Promise<InformationAsset> {
  return apiPatch(`/information-assets/${id}`, input);
}
