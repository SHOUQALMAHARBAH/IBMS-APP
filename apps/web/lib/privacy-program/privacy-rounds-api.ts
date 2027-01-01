import { apiGet, apiPost } from '../auth/api-client';
import type { ENUM_LABEL } from '../i18n/enum-labels';
import type { PageEnvelope } from '../access-request/access-request-api';

export const ROUND_KINDS = [
  'CABINET_INSPECTION',
  'ELECTRONIC_RECORDS_REVIEW',
  'PAPER_RECORDS_REVIEW',
  'RETENTION_SCHEDULE_REVIEW',
  'NOTICES_REVIEW',
  'DATA_INVENTORY_REVIEW',
  'PROCESSING_REGISTER_REVIEW',
  'STANDARDS_REVIEW',
] as const;
export type RoundKind = (typeof ROUND_KINDS)[number];
export type RoundUnit = 'BRANCH' | 'DEPARTMENT' | 'OFFICE';
export type RoundState = 'LATE' | 'TODAY' | 'COMING' | 'NO_PERIOD';
export type CheckResult = 'IN_ORDER' | 'FAULT_FOUND';
export type SampleKind = 'APPLICATION_FORMS' | 'DATA_SHARES';

export interface RoundPlace {
  id: string | null;
  name: string | null;
  last: { doneOn: string; result: CheckResult; by: string | null } | null;
  dueOn: string | null;
  state: RoundState;
}
export interface Round {
  kind: RoundKind;
  unit: RoundUnit;
  dueOn: string | null;
  state: RoundState;
  places: RoundPlace[];
}
export interface RoundsView {
  rounds: Round[];
  due: number;
  branches: { id: string; name: string | null }[];
  departments: { id: string; name: string | null }[];
}
export interface PastRound {
  id: string;
  doneOn: string;
  place: string | null;
  result: CheckResult;
  findings: string | null;
  actionTaken: string | null;
  by: string | null;
}

/** The name of a customer whose file is closed does not leave the api. */
export interface SampledCustomer {
  number: number;
  name: string | null;
}
export type SampleThing =
  | {
      type: 'FORM';
      id: string;
      number: string;
      name: string;
      applicationKind: 'NEW' | 'RENEWAL' | 'CHANGE' | 'CANCELLATION' | null;
      line: { nameAr: string; nameEn: string } | null;
      customer: SampledCustomer | null;
      by: string | null;
      day: string;
    }
  | {
      type: 'TRANSFER';
      kind:
        | 'REQUEST_PACKAGE'
        | 'INFORMATION_ANSWER'
        | 'POLICY_CHANGE'
        | 'APPLICATION_FORM';
      channel: 'DOWNLOADED_BY_EMPLOYEE' | 'OFFICE_MAILBOX' | 'PORTAL';
      insurerName: string;
      customer: SampledCustomer;
      by: string | null;
      day: string;
    }
  | {
      type: 'APPROVAL';
      description: string;
      classification: keyof typeof ENUM_LABEL.DataClassification;
      channel: keyof typeof ENUM_LABEL.DataSharingChannel;
      vendorName: string | null;
      by: string | null;
      day: string | null;
    };
export interface SampleItem {
  id: string;
  thing: SampleThing | null;
  result: CheckResult | null;
  note: string | null;
  checkedBy: string | null;
  checkedOn: string | null;
}
export interface Sample {
  id: string;
  periodStart: string;
  periodEnd: string;
  outOf: number;
  items: SampleItem[];
}
export interface SamplesView extends PageEnvelope<Sample> {
  nextOn: string | null;
  hasPeriod: boolean;
  mayDraw: boolean;
  size: number;
  waiting: number;
  year: { clean: number; faults: number };
}

export const getPrivacyRounds = (): Promise<RoundsView> =>
  apiGet('/privacy-rounds');
export const getRoundHistory = (
  kind: RoundKind,
  page: number,
): Promise<PageEnvelope<PastRound>> =>
  apiGet(`/privacy-rounds/history?kind=${kind}&page=${page}`);
export const recordRound = (input: {
  kind: RoundKind;
  doneOn: string;
  branchId?: string;
  departmentId?: string;
  result: CheckResult;
  findings?: string;
  actionTaken?: string;
}): Promise<{ id: string }> => apiPost('/privacy-rounds', input);

export const getSamples = (
  kind: SampleKind,
  page: number,
): Promise<SamplesView> =>
  apiGet(`/privacy-rounds/samples?kind=${kind}&page=${page}`);
export const drawSample = (kind: SampleKind): Promise<unknown> =>
  apiPost('/privacy-rounds/samples', { kind });
export const checkSampleItem = (
  id: string,
  input: { result: CheckResult; note?: string },
): Promise<unknown> =>
  apiPost(
    `/privacy-rounds/samples/items/${encodeURIComponent(id)}/check`,
    input,
  );
