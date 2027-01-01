import { apiFetchBlob, apiGet, apiPost } from '../auth/api-client';
import type {
  FormAnswer,
  FormTemplate,
} from '../operation-form/operation-form';
import type { CombinedDutyActOnRecord } from '../../components/ui/CombinedDutyOnRecord';

// MODULE 11 item 5 — the erasure of a customer whose period ended: named, approved twice, left for the
// days in which it may be cancelled, then done record by record (owner decision 240).

export type DisposalBatchStatus =
  'NOMINATED' | 'MANAGER_APPROVED' | 'DPO_APPROVED' | 'EXECUTED' | 'CLOSED';

export interface DisposalItem {
  id: string;
  /**
   * OWNER DECISION 242/1 — whom the line names: a customer whose period ended, or a lead who never
   * became a customer. A line names one of the two, never both: the other half is null.
   */
  kind: 'CUSTOMER' | 'LEAD';
  customerId: string | null;
  customerNumber: number | null;
  /** Null once his identity is erased, and on a lead's line. */
  customerName: string | null;
  leadId: string | null;
  /** Null once his identity is erased, and on a customer's line. */
  leadName: string | null;
  state: 'OPEN' | 'CANCELLED' | 'ERASED';
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancelReason: string | null;
  executedAt: string | null;
  /** For whoever approves erasures alone; null for everybody else. */
  oldAuditRowsRemaining: number | null;
}

/** PRIV-FRM-10: what was destroyed, by whom, and the two who signed it. */
export interface DestructionCertificate {
  serialYear: number | null;
  serialNumber: number | null;
  issuedAt: string;
  issuedByName: string | null;
  issuedByUserId: string;
  secondSignedAt: string | null;
  secondSignedByName: string | null;
  /** The outside party's own certificate. Null where the office destroyed it itself. */
  vendorPaperName: string | null;
  answers: FormAnswer[];
}

export interface CertificateForm {
  form: FormTemplate;
  outsideParties: { id: string; name: string }[];
}

export interface IssueCertificate {
  answers: { key: string; value: string }[];
  vendorId?: string;
  paperId?: string;
}

export interface DisposalBatch {
  id: string;
  status: DisposalBatchStatus;
  nominatedByUserId: string;
  nominatedByName: string | null;
  managerApprovedAt: string | null;
  managerApprovedByName: string | null;
  dpoApprovedByUserId: string | null;
  dpoApprovedByName: string | null;
  combinedDutyAct: CombinedDutyActOnRecord | null;
  dpoApprovedAt: string | null;
  executedAt: string | null;
  slaDueAt: string | null;
  createdAt: string;
  hasCertificateOfDestruction: boolean;
  certificate: DestructionCertificate | null;
  /** From when the erasure may run. Until then any record may be taken out. Null before approval. */
  runsAt: string | null;
  items: DisposalItem[];
}

export interface DueCustomer {
  customerId: string;
  customerNumber: number;
  legalName: string;
  endedOn: string;
}

/** OWNER DECISION 242/1 — a lead who may be offered today, with the day of the last contact with him. */
export interface DueLead {
  leadId: string;
  fullName: string;
  lastContactOn: string;
}

/** Whether the list of erased ids is kept outside the database, and how many it still lacks. */
export interface ErasedListStanding {
  kept: boolean;
  waiting: number;
  /** Orders of a court that name nobody: while one stands, nobody is due. */
  holdsOnEveryone: number;
}

export function listDisposalBatches(): Promise<DisposalBatch[]> {
  return apiGet('/disposal-batches');
}
export function listDueForErasure(): Promise<DueCustomer[]> {
  return apiGet('/disposal-batches/due');
}
export function getErasedListStanding(): Promise<ErasedListStanding> {
  return apiGet('/disposal-batches/erased-list');
}
export function listLeadsDueForErasure(): Promise<DueLead[]> {
  return apiGet('/disposal-batches/due-leads');
}
export function nominateForErasure(
  customerIds: readonly string[],
): Promise<DisposalBatch> {
  return apiPost('/disposal-batches', { customerIds });
}
/** The same act and the same batch as a customer's (owner decision 242/1). */
export function nominateLeadsForErasure(
  leadIds: readonly string[],
): Promise<DisposalBatch> {
  return apiPost('/disposal-batches', { leadIds });
}
export function managerApproveDisposalBatch(
  id: string,
): Promise<DisposalBatch> {
  return apiPost(`/disposal-batches/${id}/manager-approve`, {});
}
/** `combinedDutyReason` only when one person nominated and approves, in an office that declared it. */
export function dpoApproveDisposalBatch(
  id: string,
  combinedDutyReason?: string,
): Promise<DisposalBatch> {
  return apiPost(
    `/disposal-batches/${id}/dpo-approve`,
    combinedDutyReason ? { combinedDutyReason } : {},
  );
}
export function cancelDisposalItem(
  id: string,
  itemId: string,
  reason: string,
): Promise<DisposalBatch> {
  return apiPost(`/disposal-batches/${id}/items/${itemId}/cancel`, { reason });
}
export function executeDisposalBatch(id: string): Promise<DisposalBatch> {
  return apiPost(`/disposal-batches/${id}/execute`, {});
}
export const getCertificateForm = (): Promise<CertificateForm> =>
  apiGet('/disposal-batches/certificate-form');
export function issueCertificateOfDestruction(
  id: string,
  body: IssueCertificate,
): Promise<DisposalBatch> {
  return apiPost(`/disposal-batches/${id}/certificate`, body);
}
export function signCertificateOfDestruction(
  id: string,
): Promise<DisposalBatch> {
  return apiPost(`/disposal-batches/${id}/certificate/sign`, {});
}
export const openOutsideCertificate = (id: string) =>
  apiFetchBlob(`/disposal-batches/${id}/vendor-certificate`);
export function closeDisposalBatch(id: string): Promise<DisposalBatch> {
  return apiPost(`/disposal-batches/${id}/close`, {});
}
