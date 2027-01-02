import { apiGet, apiPost, apiPut } from '../auth/api-client';

/** ط١٢١ — a request that waits for its approval: its stages, and whom it waits for. */
export interface RoleWord {
  name: string;
  ar: string | null;
  en: string | null;
}
export interface ApprovalStage {
  position: number;
  role: RoleWord;
  state: 'APPROVED' | 'WAITING' | 'NOT_YET';
  byName: string | null;
  at: string | null;
  standInReason: string | null;
}
export interface Approval {
  constraint: string;
  entityType: string;
  pairLabel: string;
  entityId: string;
  recordName: { reference: string | null; at: string | null };
  /** The screen that decides it. */
  opens: string;
  askedAt: string | null;
  askedByName: string | null;
  askedByMe: boolean;
  done: boolean;
  /** Empty: one second person, as ever. */
  stages: ApprovalStage[];
  waitsFor: {
    role: RoleWord | null;
    names: string[];
    since: string | null;
    standInFrom: string | null;
  } | null;
  /** Everybody who may approve has approved a stage or asked for it: one who approved decides. */
  nobodyLeft?: boolean;
  /** What the reader may do on it now. */
  act: 'DECIDE' | 'APPROVE_STAGE' | 'STAND_IN' | null;
  myTurn: boolean;
}
export interface ApprovalList {
  items: Approval[];
  mine: number;
  total: number;
}

export const getApprovals = () => apiGet<ApprovalList>('/approvals');

export const approveStage = (row: Approval, standInReason?: string) =>
  apiPost<Approval>(
    `/approvals/${encodeURIComponent(row.constraint)}/${encodeURIComponent(row.entityId)}/stage`,
    standInReason === undefined ? {} : { standInReason },
  );

export interface ApprovalChainKind {
  constraint: string;
  entityType: string;
  pairLabel: string;
  checkerPermission: string;
  standInAfterDays: number;
  stages: { position: number; roleId: string; role: RoleWord }[];
  changedAt: string | null;
  changedByName: string | null;
  versions: number;
  roles: { id: string; role: RoleWord; people: number }[];
}
export interface ApprovalChainSettings {
  combined: boolean;
  days: { least: number; most: number; usual: number };
  kinds: ApprovalChainKind[];
}
export const getApprovalChains = () =>
  apiGet<ApprovalChainSettings>('/approvals/chains');
export const saveApprovalChain = (
  constraint: string,
  body: { roleIds: string[]; standInAfterDays: number },
) =>
  apiPut<ApprovalChainSettings>(
    `/approvals/chains/${encodeURIComponent(constraint)}`,
    body,
  );
