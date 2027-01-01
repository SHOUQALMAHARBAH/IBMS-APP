// Process 39 — Bank Reconciliation (backlog Part C #39, Domain D). Reads
// apps/api's /reconciliation-exceptions endpoints: run the insurer-statement-
// vs-broker-record variance check (reconciliation-exception.investigate), then
// investigate and resolve each ReconciliationException
// (reconciliation-exception.resolve to close).

import type { InvoiceNumber } from './invoice-api';
import { apiGet, apiPost } from '../auth/api-client';

export type ReconciliationExceptionStatus =
  'open' | 'investigating' | 'resolved';

export interface ReconciliationException {
  id: string;
  invoiceId: string | null;
  /** The instalment it is about; null when the invoice was paid at once. */
  instalmentId: string | null;
  insurerStatementAmount: string;
  brokerRecordAmount: string;
  varianceAmount: string;
  status: ReconciliationExceptionStatus;
  isResolved: boolean;
  raisedByUserId: string | null;
  investigatedByUserId: string | null;
  resolvedByUserId: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  /** Module 7 item 17 — the invoice by its number, and which instalment when it has several. */
  invoiceNumber?: InvoiceNumber | null;
  instalmentSequence?: number | null;
  createdAt: string;
  /**
   * 🔴 WHOSE DIFFERENCE, AND ON WHICH POLICY — WALK 2 ROW 20.
   *
   *   > «عمود «رقم الوثيقة» مبني وفارغ «—» في كل الصفوف، ولا اسم عميل: لا يُعرَف الفرق على أي
   *   >  وثيقة»
   *
   * The screen resolved the policy number by looking `invoiceId` up among the OPEN invoices it had
   * loaded for another purpose — and an exception is raised against an invoice the insurer's
   * statement covers, which is normally one already collected and therefore NOT in that list. ⟶
   * Every row read «—», on the one screen whose whole subject is «this amount differs».
   *
   * ⚠️ BOTH NULL ON THE LIST ROUTE ONLY WHERE THERE IS GENUINELY NOTHING: no invoice on the
   * exception, no policy on the invoice, or no number on the policy. The screen says which.
   * ⛔ And both are ABSENT (rather than null) on `GET /reconciliation-exceptions/:id` and on the
   * act routes, which return the bare view — a field declared everywhere and filled in one place
   * is the defect decision 174 ruling 3 removed from `/policies/[id]`.
   */
  customerLegalName?: string | null;
  policyNumber?: string | null;
}

export interface DetectLineResult {
  invoiceId: string;
  instalmentId?: string;
  outcome: string;
  varianceAmount?: string;
  exceptionId?: string;
  invoiceStatus?: string;
}

export interface DetectResult {
  lineCount: number;
  reconciled: number;
  exceptionsRaised: number;
  results: DetectLineResult[];
}

export function listReconciliationExceptions(
  opts: { invoiceId?: string; status?: string } = {},
): Promise<ReconciliationException[]> {
  const params = new URLSearchParams();
  if (opts.invoiceId) params.set('invoiceId', opts.invoiceId);
  if (opts.status) params.set('status', opts.status);
  const qs = params.toString();
  return apiGet(`/reconciliation-exceptions${qs ? `?${qs}` : ''}`);
}

export function detectReconciliation(
  lines: {
    invoiceId: string;
    instalmentId: string;
    insurerStatementAmount: string;
  }[],
): Promise<DetectResult> {
  return apiPost('/reconciliation-exceptions/detect', { lines });
}

export function investigateReconciliationException(
  id: string,
): Promise<ReconciliationException> {
  return apiPost(`/reconciliation-exceptions/${id}/investigate`, {});
}

export function resolveReconciliationException(
  id: string,
  body: { resolutionNote: string; resumeInvoiceAs?: string },
): Promise<ReconciliationException> {
  return apiPost(`/reconciliation-exceptions/${id}/resolve`, body);
}
