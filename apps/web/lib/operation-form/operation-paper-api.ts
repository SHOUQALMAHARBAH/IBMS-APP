import { apiGet, apiPost, apiPut } from '../auth/api-client';
import type { FormBox } from './operation-form';

/** The ten privacy forms, each by the record it prints from. */
export type PaperOperation =
  | 'ACCESS_REQUEST'
  | 'CORRECTION_REQUEST'
  | 'ERASURE_REQUEST'
  | 'CONSENT'
  | 'CONSENT_WITHDRAWAL'
  | 'INCIDENT'
  | 'THIRD_PARTY'
  | 'IMPACT_ASSESSMENT'
  | 'DATA_SHARING'
  | 'DESTRUCTION';

export interface PaperBox extends FormBox {
  value: string | null;
  /** What the record says is never written over here. */
  from: 'RECORD' | 'PAPER' | null;
  sealed: boolean;
  /** A number of which only the last digits are shown. */
  masked: boolean;
}

export interface OperationPaper {
  operation: PaperOperation;
  name: string;
  version: number;
  signed: {
    fileName: string | null;
    at: string | null;
    /** It may hold top-grade answers, so it is opened by its permission and a reason. */
    needsReason: boolean;
  } | null;
  /** When somebody last wrote on it; null where nobody has. */
  updatedAt: string | null;
  filledOnItsOwnScreen: boolean;
  mayFill: boolean;
  maySign: boolean;
  mayOpenTop: boolean;
  boxes: PaperBox[];
}

export const getOperationPaper = (operation: PaperOperation, id: string) =>
  apiGet<OperationPaper>(`/operation-papers/${operation}/${id}`);

export const saveOperationPaper = (
  operation: PaperOperation,
  id: string,
  body: { openedAt: string | null; answers: { key: string; value: string }[] },
) => apiPut<OperationPaper>(`/operation-papers/${operation}/${id}`, body);

export const printOperationPaper = (
  operation: PaperOperation,
  id: string,
  body: { format: 'pdf' | 'docx'; reason?: string },
) =>
  apiPost(`/operation-papers/${operation}/${id}/print`, body, {
    answer: 'file',
  });

export const fileSignedOperationPaper = (
  operation: PaperOperation,
  id: string,
  paperId: string,
) =>
  apiPost<OperationPaper>(`/operation-papers/${operation}/${id}/signed`, {
    paperId,
  });

export const openSignedOperationPaper = (
  operation: PaperOperation,
  id: string,
  reason: string,
) =>
  apiPost(
    `/operation-papers/${operation}/${id}/signed/open`,
    reason === '' ? {} : { reason },
    { answer: 'file' },
  );
