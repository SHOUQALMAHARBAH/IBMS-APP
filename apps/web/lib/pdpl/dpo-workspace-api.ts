// Backlog Part D §5.1 item #9 — the DPO Workspace aggregate screen.
// dpo-workspace.view (DPO) gates the whole surface.

import { apiGet } from '../auth/api-client';
import type { BreachClocks } from '../compliance-risk/incident-api';
import { formatNumber } from '../i18n/format';
import type { Language, TranslationKey } from '../i18n/translations';

export type DsrType = 'ACCESS' | 'CORRECTION' | 'DELETION' | 'OBJECTION';

export type DsrStatus =
  | 'RECEIVED'
  | 'IDENTITY_VERIFIED'
  | 'IN_PROGRESS'
  | 'PARTIALLY_FULFILLED'
  | 'FULFILLED'
  | 'REJECTED'
  | 'CLOSED';

export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';

export type IncidentStatus =
  | 'REPORTED'
  | 'CONTAINED'
  | 'IMPACT_ASSESSED'
  | 'CLASSIFIED'
  | 'NOTIFIED'
  | 'RECOVERED'
  | 'CLOSED';

export type DpiaOutcome =
  'AUTO_APPROVED' | 'DPO_REVIEW_REQUIRED' | 'ESCALATED_FULL_DPIA';

export interface DsrQueueItem {
  id: string;
  recordNumber: string | null;
  type: DsrType;
  status: DsrStatus;
  slaDueAt: string;
  daysUntilDue: number;
  isOverdue: boolean;
}
export interface IncidentRegisterItem {
  id: string;
  title: string;
  severity: IncidentSeverity;
  status: IncidentStatus;
  /** MODULE 11 item 10 — an open notice period is open work for the officer. */
  breachClocks: BreachClocks;
}
export interface DpiaRegisterItem {
  id: string;
  subjectDescription: string;
  outcome: DpiaOutcome;
  dpoReviewDueAt: string | null;
}
export interface LegalHoldRegisterItem {
  id: string;
  scope: string;
  nextReviewDueAt: string;
  isActive: boolean;
}
export interface CrossBorderTransferRegisterItem {
  id: string;
  destinationCountry: string;
  legalBasis: string;
  transferredAt: string;
}

export interface DpoWorkspaceSummary {
  /** Of the last thirty days; `averageMinutes` is null while none was referred. */
  dsrReferral: {
    referred: number;
    waiting: number;
    averageMinutes: number | null;
  };
  generatedAt: string;
  consentStatus: {
    activeCount: number;
    withdrawnCount: number;
    declinedCount: number;
  };
  dsrQueue: DsrQueueItem[];
  incidentRegister: IncidentRegisterItem[];
  dpiaRegister: DpiaRegisterItem[];
  legalHoldRegister: LegalHoldRegisterItem[];
  crossBorderTransferRegister: CrossBorderTransferRegisterItem[];
}

export function getDpoWorkspaceSummary(): Promise<DpoWorkspaceSummary> {
  return apiGet('/dpo-workspace/summary');
}

/** «35 دقيقة», «6 ساعة», «3 يوم»: one unit, the one a person would say it in. */
export function spelledWait(
  minutes: number | null,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
  language: Language,
): string {
  if (minutes === null) return t('commonEmptyField');
  const [key, value] =
    minutes < 60
      ? (['c1pMinutes', minutes] as const)
      : minutes < 48 * 60
        ? (['c1pHours', Math.round(minutes / 60)] as const)
        : (['c1pDays', Math.round(minutes / 1440)] as const);
  return t(key, { العدد: formatNumber(value, language) });
}
