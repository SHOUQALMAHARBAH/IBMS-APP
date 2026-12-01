// A record's file — owner decisions 182 and 183.
// `GET /customers/:id/file` and `GET /opportunities/:id/file`.
//
// The payload carries stable `kind`s, COUNTS, hrefs and ONE name — ⛔ never a sentence and never a
// record. The records themselves come from the sections already on each screen, every one of
// which does its own gated read and writes its own audit row; a second, ungated path to the same
// rows would be the hole owner decision 182 ruling 6 is about.
//
// ⚠️ AND `href: null` ON A JOURNEY STEP IS INFORMATION, not a missing value: it means THIS reader
// cannot open that stage, and 182 ruling 6 renders it as plain text so they never press a control
// and get refused.

import { apiGet } from '../auth/api-client';

export const JOURNEY_STAGES = [
  'customer',
  'needs_assessment',
  'opportunity',
  'rfq',
  'quotations',
  'comparison',
] as const;

export type JourneyStage = (typeof JOURNEY_STAGES)[number];
export type JourneyState = 'done' | 'current' | 'todo';

export interface JourneyStep {
  stage: JourneyStage;
  state: JourneyState;
  href: string | null;
}

export const FILE_TAB_KINDS = [
  'opportunities',
  'needs_assessments',
  'needs_assessment',
  'rfqs',
  'quotations',
  'comparison',
  'consents',
  'documents',
  'activity',
] as const;

export type FileTabKind = (typeof FILE_TAB_KINDS)[number];

export interface FileTab {
  kind: FileTabKind;
  count: number;
  href: string;
}

export interface RecordFile {
  /** The responsible employee, BY NAME (decision 183 ruling 2). ⛔ Never an id. */
  ownerName: string | null;
  tabs: FileTab[];
  journey: JourneyStep[];
  /** The ONE primary act, or null when there is none or the reader lacks its code. */
  nextStep: JourneyStage | null;
}

export function getCustomerFile(customerId: string): Promise<RecordFile> {
  return apiGet<RecordFile>(`/customers/${customerId}/file`);
}

export function getOpportunityFile(opportunityId: string): Promise<RecordFile> {
  return apiGet<RecordFile>(`/opportunities/${opportunityId}/file`);
}
