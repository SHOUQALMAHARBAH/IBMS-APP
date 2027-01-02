import { apiGet, apiPatch, apiPost } from '../auth/api-client';

// Configurable SLA policies (task Part A).
//
// The field that matters most on this screen is `isRegulatory`. It is computed
// SERVER-side from `sourceType` and must never be re-derived here: presenting
// an internal target as a legal requirement is the failure the whole feature
// exists to prevent, and that decision should have exactly one home.

export type SlaSourceType =
  'REGULATORY' | 'INTERNAL_POLICY' | 'CONTRACTUAL' | 'OPERATIONAL' | 'OTHER';

export type SlaPolicyStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE';

export type SlaDurationUnit =
  'MINUTES' | 'HOURS' | 'BUSINESS_DAYS' | 'CALENDAR_DAYS' | 'MONTHS';

/** One closed link: the figure, its last day, and who ended it. */
export interface ClosedDuration {
  id: string;
  durationValue: number;
  durationUnit: SlaDurationUnit;
  effectiveFrom: string;
  effectiveTo: string;
  fromTheBeginning: boolean;
  /** Stopped and not changed: nothing was in force when it ended. */
  stopped: boolean;
  endedByName: string | null;
}

export interface SlaPolicy {
  id: string;
  policyCode: string;
  policyName: string;
  processType: string;
  workflowState: string | null;
  description: string | null;
  durationValue: number;
  durationUnit: SlaDurationUnit;
  calendarType: 'JORDAN_STANDARD' | 'CONTINUOUS_24_7' | 'CUSTOM';
  customWeekendDays: number[];
  workingHoursStart: string | null;
  workingHoursEnd: string | null;
  timezone: string;
  sourceType: SlaSourceType;
  sourceReference: string | null;
  sourceDocument: string | null;
  sourceSection: string | null;
  /** Server-computed. TRUE only for `sourceType === 'REGULATORY'`. */
  isRegulatory: boolean;
  /** Ready-to-render, e.g. "Regulatory — PRIV-STD-01 §6.4". */
  sourceLabel: string;
  /**
   * 🔴 OWNER DECISION 137 — is this figure the office's to change? Message 73 row 15.
   *
   * TRUE when the citation names a statute ARTICLE. ⚠️ Measured FALSE for every shipped row: the
   * twelve rows classified REGULATORY all cite a `PRIV-STD-*` section, which is the office's own
   * document rather than a law.
   */
  durationLocked: boolean;
  /** The article that locks it, for the sentence beside the figure. */
  lockedByArticle: string | null;
  /** The fewest calendar days the office may write here; NULL or absent where there is no floor. */
  durationFloorDays?: number | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  /** Nobody has changed it: it stands from the beginning. */
  fromTheBeginning?: boolean;
  /** What it was before, newest first (owner decision 137 rule 5). */
  chain?: ClosedDuration[];
  escalationEnabled: boolean;
  warningThreshold: number;
  status: SlaPolicyStatus;
  escalations: {
    stageOrder: number;
    offsetValue: number;
    offsetUnit: SlaDurationUnit;
    escalateTo: string | null;
  }[];
  createdByUserId: string;
  updatedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export function listSlaPolicies(filter?: {
  processType?: string;
  status?: SlaPolicyStatus;
}): Promise<SlaPolicy[]> {
  const params = new URLSearchParams();
  if (filter?.processType) params.set('processType', filter.processType);
  if (filter?.status) params.set('status', filter.status);
  const query = params.toString();
  return apiGet(`/sla/policies${query ? `?${query}` : ''}`);
}

/**
 * Define a new SLA policy — `sla.policy.create`, which had no web caller, so an office could
 * only edit the seeded policies and never state a target of its own.
 *
 * The body carries the essential fields only. Working hours, timezone, the warning threshold and
 * the escalation stages all have server defaults and are deliberately not on the create form:
 * they are refinements of a policy that exists, and a fifteen-field form to state "answer a quote
 * request within two business days" is a form nobody completes.
 *
 * `sourceType` is the field that decides whether this SLA claims LEGAL FORCE. The API gates the
 * whole route on `sla.policy.create` alone, while CHANGING an existing policy's source type needs
 * `sla.policy.regulatory` on top — so the screen, not the server, is what keeps the two paths
 * consistent. See the note on the form.
 */
export function createSlaPolicy(input: {
  policyCode: string;
  policyName: string;
  processType: string;
  workflowState?: string;
  description?: string;
  durationValue: number;
  durationUnit: SlaDurationUnit;
  calendarType?: SlaPolicy['calendarType'];
  sourceType: SlaSourceType;
  sourceReference?: string;
  sourceDocument?: string;
  sourceSection?: string;
}): Promise<SlaPolicy> {
  return apiPost('/sla/policies', input);
}

export function getSlaPolicy(id: string): Promise<SlaPolicy> {
  return apiGet(`/sla/policies/${encodeURIComponent(id)}`);
}

/** Duration/calendar/escalation edits. Needs `sla.policy.update`. A new figure is for what begins from now on:
 * the old one stays in `chain`.
 *
 * Deliberately CANNOT change the source/citation — that is a different route
 * behind `sla.policy.regulatory` (see `updateSlaPolicySource`), because
 * "shorten this deadline" and "declare this deadline legally required" are
 * different decisions. */
export function updateSlaPolicy(
  id: string,
  patch: Partial<
    Pick<
      SlaPolicy,
      | 'policyName'
      | 'description'
      | 'durationValue'
      | 'durationUnit'
      | 'calendarType'
      | 'timezone'
      | 'escalationEnabled'
      | 'warningThreshold'
    >
  >,
): Promise<SlaPolicy> {
  return apiPatch(`/sla/policies/${encodeURIComponent(id)}`, patch);
}

export function activateSlaPolicy(id: string): Promise<SlaPolicy> {
  return apiPost(`/sla/policies/${encodeURIComponent(id)}/activate`, {});
}

export function deactivateSlaPolicy(id: string): Promise<SlaPolicy> {
  return apiPost(`/sla/policies/${encodeURIComponent(id)}/deactivate`, {});
}

/** Human-readable duration, e.g. "3 business days". Unit labels are
 * translated by the caller; this only handles the shape. */
export function durationUnitKey(unit: SlaDurationUnit): string {
  return `slaUnit${unit
    .split('_')
    .map((p) => p.charAt(0) + p.slice(1).toLowerCase())
    .join('')}`;
}

/** Change what the system CLAIMS about an SLA's legal force. Needs
 * `sla.policy.regulatory` on top of `sla.policy.update`. `REGULATORY` still
 * requires a named instrument — a 422, not a silent downgrade. */
export function updateSlaPolicySource(
  id: string,
  source: {
    sourceType: SlaSourceType;
    sourceReference?: string;
    sourceDocument?: string;
    sourceSection?: string;
  },
): Promise<SlaPolicy> {
  return apiPatch(`/sla/policies/${encodeURIComponent(id)}/source`, source);
}

/**
 * MESSAGE 74 ROW 8 — one of module 2 §٤.٥'s four deadlines, with whatever the owner has entered.
 *
 * ⚠️ `value` IS A STRING AND MAY BE `null`. A legal figure is a `Decimal(18,3)` on the api, so a
 * JSON number would round «15» and «15.000» together; and `null` is «nobody has entered it yet»,
 * which the screen says in words rather than with a dash.
 */
export interface StatutoryDeadlinePlace {
  code: string;
  nameAr: string;
  nameEn: string;
  unitFromThePaper: string | null;
  /**
   * 🔴 WALK 2 ROW 55 — the same unit as a `LegalValueKind`, so the entry panel can open on it.
   *
   * `unitFromThePaper` is for a person to read («ساعة سنوياً»); this is for a `<select>` to
   * select. ⛔ The screen does NOT derive one from the other: «ساعة سنوياً» is hours per year, and
   * deciding which half of that phrase is the unit is the transcription's own job.
   *
   * ⚠️ `null` where the instrument states no unit. No place is in that state today, and the type
   * keeps it reachable because `unitFromThePaper`'s own contract does.
   */
  kindFromThePaper: string | null;
  clock: { startsAt: string | null; wiredAt: string };
  value: string | null;
  kind: string | null;
  article: string | null;
  instrument: string | null;
  readOnly: boolean;
}

export function listStatutoryDeadlinePlaces(): Promise<
  StatutoryDeadlinePlace[]
> {
  return apiGet('/sla/policies/statutory-places');
}
