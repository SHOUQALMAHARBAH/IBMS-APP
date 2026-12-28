// Process 1 — Lead Management. Talks to apps/api's lead module
// (lead.controller.ts). Mirrors lib/auth/auth-api.ts's conventions (thin
// typed wrappers over apiGet/apiPost).

import { apiGet, apiPost } from '../auth/api-client';
import type { TranslationKey } from '../i18n/translations';

// Mirrors apps/api/src/modules/lead/lead.constants.ts's LEAD_SOURCES — kept
// in sync by hand (no shared package between web and api for this), same as
// access-recertification-api.ts's CAN_START_CYCLE_ROLES being a client-side
// hint the backend independently re-validates.
export const LEAD_SOURCES = [
  'referral',
  'website',
  'social_media',
  'campaign',
  'tender',
  'bank_partner',
  'strategic_partner',
  'ex_customer',
  'renewal',
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

export type LeadStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'CONVERTED_TO_PROSPECT' | 'DISQUALIFIED';

// Pipeline-board column order. Mirrors apps/api's WORKFLOW_TRANSITIONS.Lead
// (workflow-transitions.config.ts) for which forward move is offered per
// column — kept in sync by hand, same caveat as LEAD_SOURCES above.
export const LEAD_STATUSES: LeadStatus[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'CONVERTED_TO_PROSPECT', 'DISQUALIFIED'];

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Qualified',
  CONVERTED_TO_PROSPECT: 'Converted to prospect',
  DISQUALIFIED: 'Disqualified',
};

/** The next status a Sales Officer can move a lead to from each stage —
 * mirrors WORKFLOW_TRANSITIONS.Lead server-side; the backend independently
 * re-validates every move regardless of what this offers in the UI. */
export const LEAD_NEXT_STATUSES: Record<LeadStatus, LeadStatus[]> = {
  NEW: ['CONTACTED', 'DISQUALIFIED'],
  CONTACTED: ['QUALIFIED', 'DISQUALIFIED'],
  QUALIFIED: ['CONVERTED_TO_PROSPECT', 'DISQUALIFIED'],
  CONVERTED_TO_PROSPECT: [],
  DISQUALIFIED: [],
};

export interface Lead {
  id: string;
  fullName: string;
  source: LeadSource;
  ownerUserId: string;
  status: LeadStatus;
  contactPhone: string | null;
  contactEmail: string | null;
  marketingConsentGranted: boolean;
  firstContactAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLeadInput {
  fullName: string;
  source: LeadSource;
  contactPhone?: string;
  contactEmail?: string;
  marketingConsentGranted: boolean;
  /** How the marketing consent was obtained; sent only when he agreed. The text's version is the
   * server's to resolve (owner decision 189/1). */
  marketingConsentChannel?: string;
}

export interface ListLeadsFilter {
  source?: LeadSource;
  ownerUserId?: string;
  status?: LeadStatus;
}

// POST .../transition returns only { id, status } (WorkflowTransitionService's
// generic return shape) — NOT the full Lead. Deliberately narrower than Lead
// so a caller can't assume fields it doesn't have; see
// access-recertification-api.ts's RecertificationDecisionResult for the same
// lesson learned the hard way there.
export interface LeadTransitionResult {
  id: string;
  status: LeadStatus;
}

export function createLead(input: CreateLeadInput): Promise<Lead> {
  return apiPost('/leads', input);
}

export function listLeads(filter: ListLeadsFilter = {}): Promise<Lead[]> {
  const params = new URLSearchParams();
  if (filter.source) params.set('source', filter.source);
  if (filter.ownerUserId) params.set('ownerUserId', filter.ownerUserId);
  if (filter.status) params.set('status', filter.status);
  const qs = params.toString();
  return apiGet(`/leads${qs ? `?${qs}` : ''}`);
}

/**
 * 🔴 THE FULL WALK §A ITEM 8 — ONE LEAD, READ BY ID, SO THE NAME NEED NOT TRAVEL IN A URL.
 *
 * `/prospects/new` took `?leadId=…&leadFullName=<the person's name>` as a display prefill. A URL is
 * the least private place a name can sit: it is in the browser history, in the referrer header of
 * anything the next page loads, and in the address bar of a shared screen — and this one is a
 * customer's name on a screen a broker demonstrates to an audience.
 *
 * `GET /leads/:id` is gated on `lead.list.read`, the SAME code `listLeads` carries — so ⛔ no code
 * was minted and no gate widened: anybody who could see the name on the pipeline board to put it in
 * the URL can read the record it came from.
 */
export function getLead(leadId: string): Promise<Lead> {
  return apiGet(`/leads/${encodeURIComponent(leadId)}`);
}

export function transitionLead(leadId: string, toStatus: LeadStatus): Promise<LeadTransitionResult> {
  return apiPost(`/leads/${leadId}/transition`, { toStatus });
}

/* ─────────────────────────────────────────────────────────────────────────────────────────────
 * OWNER DECISION 166's PIPELINE («المسار»), built in message 66 by decision 184 ruling 1.
 * ───────────────────────────────────────────────────────────────────────────────────────────── */

/** The five, mirroring `LeadDisqualificationReason` in `packages/db/prisma/schema.prisma`. */
export const LEAD_DISQUALIFICATION_REASONS = [
  'NO_INSURANCE_NEED_NOW',
  'CHOSE_ANOTHER_BROKER',
  'COULD_NOT_REACH',
  'OUTSIDE_OFFICE_LICENCE',
  'OTHER',
] as const;

export type LeadDisqualificationReason =
  (typeof LEAD_DISQUALIFICATION_REASONS)[number];

/**
 * Each reason's word, keyed on the CODE.
 *
 * ⚠️ A TOTAL `Record`, which is the mechanism rather than the style: the moment a sixth reason is
 * added to the enum, this file stops compiling until somebody supplies its word. A partial map
 * would render the raw `OUTSIDE_OFFICE_LICENCE` on a broker's screen, which the design system
 * forbids in as many words — and which message 65 §4 shipped once before the compiler was asked
 * to care.
 */
export const LEAD_REASON_LABEL_KEY: Record<
  LeadDisqualificationReason,
  TranslationKey
> = {
  NO_INSURANCE_NEED_NOW: 'leadReasonNoInsuranceNeedNow',
  CHOSE_ANOTHER_BROKER: 'leadReasonChoseAnotherBroker',
  COULD_NOT_REACH: 'leadReasonCouldNotReach',
  OUTSIDE_OFFICE_LICENCE: 'leadReasonOutsideOfficeLicence',
  OTHER: 'leadReasonOther',
};

/** Every stage word, keyed on the status. Total, for the same reason. */
export const LEAD_STATUS_LABEL_KEY: Record<LeadStatus, TranslationKey> = {
  NEW: 'leadStatusNew',
  CONTACTED: 'leadStatusContacted',
  QUALIFIED: 'leadStatusQualified',
  CONVERTED_TO_PROSPECT: 'leadStatusConvertedToProspect',
  DISQUALIFIED: 'leadStatusDisqualified',
};

/**
 * The word on the button that moves a lead ONE stage on — keyed on the status it moves FROM.
 *
 * ⛔ The two terminal statuses map to `null` rather than to a word: there is no next stage, so a
 * button would be one that refuses. A total `Record` with an explicit `null` says that, where
 * omitting the keys would let a caller read `undefined` and render an empty button.
 */
export const LEAD_NEXT_STEP_LABEL_KEY: Record<
  LeadStatus,
  TranslationKey | null
> = {
  NEW: 'leadMoveToContacted',
  CONTACTED: 'leadMoveToQualified',
  QUALIFIED: 'leadMoveToConvertedToProspect',
  CONVERTED_TO_PROSPECT: null,
  DISQUALIFIED: null,
};

/** Each source's word. Total — a tenth source added server-side is a build failure here. */
export const LEAD_SOURCE_LABEL_KEY: Record<LeadSource, TranslationKey> = {
  referral: 'leadSourceReferral',
  website: 'leadSourceWebsite',
  social_media: 'leadSourceSocialMedia',
  campaign: 'leadSourceCampaign',
  tender: 'leadSourceTender',
  bank_partner: 'leadSourceBankPartner',
  strategic_partner: 'leadSourceStrategicPartner',
  ex_customer: 'leadSourceExCustomer',
  renewal: 'leadSourceRenewal',
};

/**
 * «كل المفتوحين» — the strip's first stage and the list's default.
 *
 * ⚠️ IT IS A VALUE ON THE WIRE, and the server's `LEAD_STAGE_ALL_OPEN` is the same literal. Two
 * spellings would make the default stage fall through to «no filter» on the server, which puts
 * converted and excluded leads back into the open list — the exact shape decision 166 removes.
 */
export const LEAD_STAGE_ALL_OPEN = 'ALL_OPEN';

export type LeadStage = typeof LEAD_STAGE_ALL_OPEN | LeadStatus;

/** One page of the pipeline table — owner message 66 §2.2. */
export const LEAD_PIPELINE_PAGE_SIZE = 25;

export interface LeadPipelineRow {
  id: string;
  fullName: string;
  source: LeadSource;
  status: LeadStatus;
  ownerUserId: string;
  /** «الموظف المسؤول» BY NAME — decision 183 ruling 1. Null when the user is gone. */
  ownerName: string | null;
  daysInStage: number;
  /** The SERVER's verdict against this office's own threshold. ⛔ Never re-derived here. */
  stale: boolean;
  disqualificationReason: LeadDisqualificationReason | null;
}

export interface LeadPipelinePage {
  items: LeadPipelineRow[];
  total: number;
  page: number;
  pageSize: number;
  /** Per stage, under the same filters minus the stage. Keyed by `LeadStatus`. */
  stageCounts: Partial<Record<LeadStatus, number>>;
  /** The office's «راكد» threshold, so the legend can name the number. */
  staleAfterDays: number;
  /** Whether this reader may filter by owner — see `canFilterByOwner` on the server. */
  canFilterByOwner: boolean;
}

export interface LeadStageHistoryEntry {
  fromStatus: LeadStatus | null;
  toStatus: LeadStatus;
  at: string;
  movedByUserId: string;
  movedByName: string | null;
}

export interface ListLeadPipelineFilter {
  stage?: LeadStage;
  source?: LeadSource;
  ownerUserId?: string;
  search?: string;
  page?: number;
}

/**
 * The pipeline page.
 *
 * ⚠️ A SEPARATE FUNCTION FROM `listLeads`, which is kept. That one returns a bare `Lead[]` and is
 * still what `/prospects/new` and the dashboards read; this returns the paged envelope with the
 * stage counts and the threshold. Changing `listLeads`' return type would be a change to every
 * existing caller for the benefit of one new screen.
 */
export function listLeadPipeline(
  filter: ListLeadPipelineFilter = {},
): Promise<LeadPipelinePage> {
  const params = new URLSearchParams();
  if (filter.stage) params.set('stage', filter.stage);
  if (filter.source) params.set('source', filter.source);
  if (filter.ownerUserId) params.set('ownerUserId', filter.ownerUserId);
  if (filter.search) params.set('search', filter.search);
  params.set('page', String(filter.page ?? 0));
  params.set('pageSize', String(LEAD_PIPELINE_PAGE_SIZE));
  return apiGet(`/leads?${params.toString()}`);
}

/** «سجلّ التنقّلات» — the side panel's log, on `lead.list.read` like the list itself. */
export function getLeadStageHistory(
  leadId: string,
): Promise<LeadStageHistoryEntry[]> {
  return apiGet(`/leads/${encodeURIComponent(leadId)}/history`);
}

/**
 * «استبعاد» with its reason — owner decision 166.
 *
 * ⛔ A SEPARATE ROUTE FROM `transitionLead`, because that one carries no reason and the server
 * refuses DISQUALIFIED through it (`LEAD_DISQUALIFICATION_NEEDS_A_REASON`). The split is what
 * makes «a lead cannot leave the pipeline without saying why» structural rather than a rule a
 * caller can forget.
 */
export function disqualifyLead(
  leadId: string,
  reason: LeadDisqualificationReason,
): Promise<LeadTransitionResult> {
  return apiPost(`/leads/${encodeURIComponent(leadId)}/disqualify`, { reason });
}
