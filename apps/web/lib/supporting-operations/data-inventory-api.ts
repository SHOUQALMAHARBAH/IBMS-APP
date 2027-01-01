import type { OwnerDepartment } from '../../components/pdpl/OwnerDepartment';
import { apiGet, apiPatch, apiPost } from '../auth/api-client';
import type { DataClassification } from './information-asset-api';

/** PRIV-STD-02, annex B — a set of data the office holds. Kept apart from the office's other assets. */
export interface DataSet {
  id: string;
  /** Its place in the register. */
  serial: number;
  name: string;
  ownerDepartment: OwnerDepartment | null;
  classification: DataClassification;
  storageLocation: string | null;
  approximateSize: string | null;
  lastReviewedOn: string | null;
  lastReviewedByName: string | null;
  reviewDue: boolean;
}

export interface DataSetBody {
  name: string;
  ownerDepartmentId?: string;
  classification: DataClassification;
  storageLocation: string;
  approximateSize: string;
}

export const listDataSets = (): Promise<DataSet[]> => apiGet('/data-inventory');

export const createDataSet = (body: DataSetBody): Promise<DataSet> =>
  apiPost('/data-inventory', body);

export const updateDataSet = (
  id: string,
  body: DataSetBody,
): Promise<DataSet> => apiPatch(`/data-inventory/${id}`, body);

export const reviewDataSet = (id: string): Promise<DataSet> =>
  apiPost(`/data-inventory/${id}/review`, {});
