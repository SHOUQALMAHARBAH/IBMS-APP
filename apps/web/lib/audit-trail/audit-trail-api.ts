// Process 57's second checkbox — the External Auditor's read-only lens
// over the audit log, document history, and workflow history. Reads
// apps/api's /audit-trail endpoints. audit-log.read /
// document-history.read / workflow-history.read.

import type { Paginated } from '../api/paginated';
import { apiGet } from '../auth/api-client';

export type AuditAction =
  | 'CREATE'
  | 'READ'
  | 'UPDATE'
  | 'DELETE'
  // THREE values were missing from this union, not one, and a truncated grep said one.
  //
  // `DISCARD` came with Class B piece 1; `SLA_ESCALATED` and `ENCRYPTION_KEY_USED` are older. All three
  // were harmless while nothing rendered a list of actions — TypeScript does not check a value arriving
  // over HTTP against a union, so rows simply flowed through. They stopped being harmless the moment the
  // audit screen gained an action FILTER built from this list: a compliance officer could not have
  // searched for a withdrawn record, an SLA escalation, or a use of the encryption key.
  //
  // `packages/db/prisma/audit-action-parity.spec.ts` reads the GENERATED enum and refuses the drift in
  // both directions. It is what found the two beyond `DISCARD`.
  | 'DISCARD'
  | 'SLA_ESCALATED'
  /*
   * OWNER DECISION 168 — the platform operator takes an office or an insurance company off the
   * platform, or puts it back. ⛔ NOT an UPDATE, for the reason `DISCARD` is not one: a
   * deactivation recorded as an update is indistinguishable from a change of name in a filtered
   * list, and «when did this office leave, and why» is the question a reader of this trail asks.
   */
  | 'DEACTIVATE'
  | 'REACTIVATE'
  /*
   * 🔴 Owner decisions 185 and 187 — a Customer, Lead or Prospect changes responsible employee.
   * ⛔ NOT an UPDATE, for the reason `DEACTIVATE` is not one: «to whom did this customer belong,
   * and why did they move» is a question asked by filtering a trail, and an update cannot be
   * told apart from a change of address.
   */
  | 'TRANSFER'
  | 'ENCRYPTION_KEY_USED'
  | 'APPROVE'
  | 'REJECT'
  | 'TRANSITION'
  | 'EXPORT'
  | 'PRINT'
  | 'LOGIN'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'PASSWORD_RESET_REQUESTED'
  | 'PASSWORD_RESET_COMPLETED'
  | 'MFA_ENROLLED'
  | 'MFA_VERIFIED'
  | 'MFA_FAILED'
  | 'STEP_UP_VERIFIED'
  | 'ACCESS_WINDOW_EXPIRED';

export type DocumentCategory =
  | 'APPLICATION_PROPOSAL'
  | 'RISK_SURVEY'
  | 'QUOTATION'
  | 'COMPARISON'
  | 'RECOMMENDATION'
  | 'CLIENT_APPROVAL'
  | 'POLICY'
  | 'ENDORSEMENT'
  | 'INVOICE'
  | 'RECEIPT'
  | 'CLAIM'
  | 'CORRESPONDENCE'
  | 'OTHER';

export type DataClassification =
  'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL';

/** One person who appears as an actor in the audit log — the actor picker's option shape. */
export interface AuditActor {
  id: string;
  fullName: string;
}

/** Whose record a row is about, from the live file: `name` is null once his identity was erased. */
export interface AuditCustomer {
  id: string;
  customerNumber: number;
  name: string | null;
  erased: boolean;
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  /** Who that id is. Nullable because it is a lookup; unreachable in practice because the actor FK is
   *  ON DELETE RESTRICT and `userId` is NOT NULL. The screen falls back to the id anyway. */
  actorName: string | null;
  action: AuditAction;
  entityType: string;
  entityId: string;
  beforeValue: unknown;
  afterValue: unknown;
  isSensitiveDataAccess: boolean;
  occurredAt: string;
  /** Null when the record is nobody's, or when this reader may not be told whose it is. */
  customer: AuditCustomer | null;
  /** The names of the fields the act changed, as the api names them. */
  changedFields: string[];
}

/** What stood in a field. A value this reader is not given says why, and carries nothing. */
export type AuditShown =
  | { kind: 'TEXT' | 'WORD' | 'DATE' | 'AMOUNT'; value: string }
  | { kind: 'NUMBER'; value: number }
  | { kind: 'YES_NO'; value: boolean }
  | { kind: 'NOT_PERMITTED' | 'ERASED' | 'NOT_KEPT' };

export interface AuditChange {
  field: string;
  before: AuditShown[];
  after: AuditShown[];
}

export interface AuditEntryDetail extends AuditLogEntry {
  changes: AuditChange[];
}

/** `customer` answers a search by customer number: null when nobody in the office has it. */
export type AuditLogPage = Paginated<AuditLogEntry> & {
  customer?: AuditCustomer | null;
};

export interface DocumentVersion {
  id: string;
  versionNumber: number;
  fileName: string;
  category: DocumentCategory;
  classification: DataClassification;
  uploadedByUserId: string;
  /** Item 1 — who filed this version, by name, resolved by the api. Null when the account is gone:
   *  `Document.uploadedByUserId` has no foreign key (register entry 127). */
  uploadedByName: string | null;
  deletionLocked: boolean;
  deletionOverrideByUserId: string | null;
  createdAt: string;
  isRequestedVersion: boolean;
}

export interface DocumentHistory {
  requestedDocumentId: string;
  versions: DocumentVersion[];
  auditTrail: AuditLogEntry[];
}

/**
 * The people who appear in this office's audit log, by name.
 *
 * Gated by `audit-log.read`, the same permission as the log — NOT `user.manage`. Compliance and the
 * external auditor read the audit trail and hold no user-administration permission at all, so the admin
 * user list would have refused exactly the people this control is for.
 */
export function listAuditActors(search?: string): Promise<AuditActor[]> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  return apiGet(`/audit-trail/actors${qs}`);
}

/**
 * The entity TYPES this office's log actually holds — the browse filter's own vocabulary.
 *
 * ## 🔴 WHY THE LIST IS FETCHED RATHER THAN WRITTEN HERE
 *
 * Message 72 drove this filter from `WORKFLOW_ENTITY_TYPES`, the eighteen worded workflow types,
 * through a `<datalist>`. Two things were wrong with that and the coordinator photographed the
 * first: a datalist puts the OPTION'S VALUE in the box, so a reader who chose «وثيقة التأمين» was
 * then looking at `Policy` — English, on an Arabic screen. And `AuditLogEntry.entityType` is a
 * bare `String` with no enum, so **measured, the log holds 77 distinct types against those
 * eighteen** — a closed list of eighteen hides fifty-nine kinds of record.
 *
 * ⟶ The list comes from the data, through `audit-log.read`, the screen's own code.
 *
 * ⚠️ Worded where the product has a word and shown AS STORED where it has none — decision 49's
 * declared fallback, which this screen already applies to this same column in its table.
 */
export function listAuditEntityTypes(): Promise<string[]> {
  return apiGet('/audit-trail/entity-types');
}

export function browseAuditTrail(filters: {
  entityType?: string;
  entityId?: string;
  userId?: string;
  action?: string;
  from?: string;
  to?: string;
  customerNumber?: string;
  /** 0-based. Omitted on the first page, so the common request keeps the URL
   *  it has always had. */
  page?: number;
}): Promise<AuditLogPage> {
  const params = new URLSearchParams();
  if (filters.entityType) params.set('entityType', filters.entityType);
  if (filters.entityId) params.set('entityId', filters.entityId);
  if (filters.userId) params.set('userId', filters.userId);
  if (filters.action) params.set('action', filters.action);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.customerNumber)
    params.set('customerNumber', filters.customerNumber);
  if (filters.page) params.set('page', String(filters.page));
  const qs = params.toString();
  return apiGet(`/audit-trail${qs ? `?${qs}` : ''}`);
}

/** One entry with what stood in each field. The api records that it was opened. */
export function getAuditEntry(id: string): Promise<AuditEntryDetail> {
  return apiGet(`/audit-trail/entries/${id}`);
}

export function getWorkflowHistory(
  entityType: string,
  entityId: string,
): Promise<AuditLogEntry[]> {
  const params = new URLSearchParams({ entityType, entityId });
  return apiGet(`/audit-trail/workflow-history?${params.toString()}`);
}

export function getDocumentHistory(
  documentId: string,
): Promise<DocumentHistory> {
  return apiGet(`/audit-trail/documents/${documentId}/history`);
}
