import { apiGet, apiPost } from '../auth/api-client';

/** ط١٧٨ — work in a colleague's hand from one day to another. */
export const HANDED_KINDS = [
  'customers',
  'leads',
  'claims',
  'complaints',
  'serviceRequests',
] as const;
export type HandedKind = (typeof HANDED_KINDS)[number];

export interface HandedItem {
  id: string;
  label: string | null;
  customerName: string | null;
  blocked: boolean;
}
export type HandedWork = Record<HandedKind, HandedItem[]>;

export interface WorkHandOver {
  id: string;
  fromName: string | null;
  toName: string | null;
  startsOn: string;
  endsOn: string;
  everything: boolean;
  counts: Record<HandedKind, number>;
  note: string | null;
  state: 'TO_COME' | 'RUNNING' | 'ENDED';
  endedAt: string | null;
  endedByName: string | null;
  writtenByName: string | null;
  mine: boolean;
  toMe: boolean;
}
export interface WorkHandOverList {
  today: string;
  mayForAnother: boolean;
  given: WorkHandOver[];
  received: WorkHandOver[];
  others: WorkHandOver[];
}
export interface HandOverOptions {
  fromUserId: string;
  work: HandedWork;
  /** `cannotOpen`: the kinds of record his own permissions do not open. */
  colleagues: { id: string; name: string; cannotOpen: HandedKind[] }[];
  people: { id: string; name: string }[];
}
export interface NewHandOver {
  fromUserId?: string;
  toUserId: string;
  startsOn: string;
  endsOn: string;
  everything: boolean;
  records?: { kind: HandedKind; recordId: string }[];
  note?: string;
}

export const getWorkHandOvers = () =>
  apiGet<WorkHandOverList>('/work-hand-overs');
export const getHandOverOptions = (userId?: string) =>
  apiGet<HandOverOptions>(
    userId === undefined
      ? '/work-hand-overs/options'
      : `/work-hand-overs/options?userId=${encodeURIComponent(userId)}`,
  );
export const getHandedWork = (id: string) =>
  apiGet<WorkHandOver & { work: HandedWork }>(
    `/work-hand-overs/${encodeURIComponent(id)}`,
  );
export const createWorkHandOver = (body: NewHandOver) =>
  apiPost<WorkHandOverList>('/work-hand-overs', body);
export const endWorkHandOver = (id: string) =>
  apiPost<WorkHandOverList>(
    `/work-hand-overs/${encodeURIComponent(id)}/end`,
    {},
  );
