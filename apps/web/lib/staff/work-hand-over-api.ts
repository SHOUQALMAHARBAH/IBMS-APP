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
  colleagues: { id: string; name: string }[];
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

const BASE = '/work-hand-overs';
const at = (id: string) => `${BASE}/${encodeURIComponent(id)}`;

export const getWorkHandOvers = () => apiGet<WorkHandOverList>(BASE);
export const getHandOverOptions = (userId?: string) =>
  apiGet<HandOverOptions>(
    userId === undefined
      ? `${BASE}/options`
      : `${BASE}/options?userId=${encodeURIComponent(userId)}`,
  );
export const getHandedWork = (id: string) =>
  apiGet<WorkHandOver & { work: HandedWork }>(at(id));
export const createWorkHandOver = (body: NewHandOver) =>
  apiPost<WorkHandOverList>(BASE, body);
export const endWorkHandOver = (id: string) =>
  apiPost<WorkHandOverList>(`${at(id)}/end`, {});
