// Process 43 — SLA Management (backlog Part C #43, Domain E). Reads apps/api's
// GET /sla-dashboard/summary + /sla-dashboard/timers: the cross-module
// monitoring view over the generic SlaTimer engine — book-wide totals and a
// per-workflow / per-entity-type / per-escalation-target breakdown of live
// timer state, plus a filterable per-timer drill-down. `sla-dashboard.view`.

import type { RecordName } from '../audit-trail/record-name';
import { apiGet } from '../auth/api-client';
import type { TranslationKey } from '../i18n/translations';
import { slaUnitWord } from './sla-process-names';

export const SLA_TIMER_LEAF_STATES = [
  'on_track',
  'due_soon',
  'breached',
  'escalated',
  // A deliberately stopped clock. Its own state rather than a flag, because
  // 'on_track' would claim it is running and 'breached' would report a breach
  // that has not happened — which is what this screen used to show.
  'paused',
  'resolved_on_time',
  'resolved_late',
] as const;
export type SlaTimerLeafState = (typeof SLA_TIMER_LEAF_STATES)[number];

export const SLA_TIMER_STATE_FILTERS = [
  ...SLA_TIMER_LEAF_STATES,
  'open',
  'open_breached',
  'at_risk',
  'resolved',
] as const;
export type SlaTimerStateFilter = (typeof SLA_TIMER_STATE_FILTERS)[number];

export interface SlaDuration {
  value: number;
  unit: string;
}

export interface SlaStateCounts {
  total: number;
  onTrack: number;
  dueSoon: number;
  breached: number;
  escalated: number;
  paused: number;
  resolvedOnTime: number;
  resolvedLate: number;
  openBreached: number;
}

export interface SlaWorkflowRow extends SlaStateCounts {
  workflowName: string;
  label: string;
  entityType: string;
  drafted: boolean;
  configuredDuration: SlaDuration | null;
  entityCount: number;
  oldestOverdueDays: number | null;
}

export interface SlaEntityTypeRow extends SlaStateCounts {
  entityType: string;
  entityCount: number;
  oldestOverdueDays: number | null;
}

export interface SlaEscalationTargetRow {
  escalatedTo: string | null;
  open: number;
  openBreached: number;
  oldestOverdueDays: number | null;
}

export interface SlaDashboardSummary {
  generatedAt: string;
  dueSoonWindow: SlaDuration;
  totals: SlaStateCounts & { breachRate: string };
  byWorkflow: SlaWorkflowRow[];
  byEntityType: SlaEntityTypeRow[];
  byEscalationTarget: SlaEscalationTargetRow[];
}

export interface SlaTimerRow {
  id: string;
  entityType: string;
  entityId: string;
  /** Its own number or its day; what the screen shows in the place of the id. */
  recordName?: RecordName;
  workflowName: string;
  baseWorkflowName: string;
  label: string;
  drafted: boolean;
  state: SlaTimerLeafState;
  dueAt: string;
  /** Owner decision 200/5 — a holiday the office declared moved that day. */
  extendedByOfficeHoliday: boolean;
  escalatedAt: string | null;
  escalatedTo: string | null;
  resolvedAt: string | null;
  createdAt: string;
  ageDays: number;
  overdueDays: number | null;

  /* The API has returned all of the following since SLA policies landed and
   * this interface omitted every one of them, so the screen could not show
   * them and TypeScript could not say so: an interface that simply lacks a
   * field the payload carries is a silent drop, not an error. `isRegulatory`
   * is the sharpest — its own comment on the API side reads "a screen
   * reporting a breach must be able to say whether what was breached is the
   * law", and this screen could not. */

  /** Pause-aware lifecycle status. `PAUSED` is the one `state` cannot express
   * as anything but a guess. */
  slaStatus:
    | 'NOT_STARTED'
    | 'ON_TRACK'
    | 'APPROACHING_DUE'
    | 'BREACHED'
    | 'COMPLETED_WITHIN_SLA'
    | 'COMPLETED_AFTER_SLA'
    | 'PAUSED';
  /** Milliseconds to the pause-adjusted deadline; negative once overdue, null
   * while paused (a stopped clock has no countdown). */
  remainingMs: number | null;
  /** `dueAt` shifted by accumulated pause; `dueAt` itself never moves. */
  effectiveDueAt: string;
  pausedAt: string | null;
  pauseReason: string | null;
  /** TRUE only when the deadline came from a REGULATORY policy. */
  isRegulatory: boolean;
  sourceType: string | null;
  policyCode: string | null;
}

export function getSlaDashboardSummary(): Promise<SlaDashboardSummary> {
  return apiGet('/sla-dashboard/summary');
}

export interface SlaDashboardTimersFilters {
  state?: SlaTimerStateFilter;
  entityType?: string;
  workflowName?: string;
}

export function getSlaDashboardTimers(
  filters: SlaDashboardTimersFilters = {},
): Promise<SlaTimerRow[]> {
  const params = new URLSearchParams();
  if (filters.state) params.set('state', filters.state);
  if (filters.entityType) params.set('entityType', filters.entityType);
  if (filters.workflowName) params.set('workflowName', filters.workflowName);
  const qs = params.toString();
  return apiGet(`/sla-dashboard/timers${qs ? `?${qs}` : ''}`);
}

/**
 * 🔴 WALK FINDING ن6 — THIS FUNCTION WAS THE «2 business days» AN ARABIC OFFICER READ.
 *
 * It composed its own English unit word and PLURALISED it — `business day` + `s` — on a screen
 * whose workflow names, states and «أقدم متأخر» figure were all already Arabic. The live
 * reading of `/sla-dashboard` is what found it: five duration cells, every one Latin.
 *
 * ⚠️ AND THE ARABIC WAS ALREADY THERE, which is this finding's shape every single time:
 * `SLA_UNIT_LABEL_KEY` carries all five units and `/sla-policies` has resolved through it since
 * it shipped. The only thing missing was the hop from this payload's camelCase `unit` to that
 * map's `UPPER_SNAKE` key.
 *
 * ⛔ AND NO PLURAL RULE. Arabic does not add an `s`, and the two sibling cells on this very
 * screen already read `${value} ${slaUnitWord(...)}` — so this now says what they say.
 */
const DURATION_UNIT_KEY: Record<string, string> = {
  minutes: 'MINUTES',
  hours: 'HOURS',
  businessDays: 'BUSINESS_DAYS',
  calendarDays: 'CALENDAR_DAYS',
  months: 'MONTHS',
};

export function formatSlaDuration(
  d: SlaDuration | null,
  t: (key: TranslationKey) => string,
): string {
  if (!d) return t('commonEmptyField');
  return `${d.value} ${slaUnitWord(DURATION_UNIT_KEY[d.unit] ?? d.unit, t)}`;
}

/* The English `STATE_LABEL` / `slaStateLabel` / `slaStateFilterLabel` trio was
 * REMOVED here, not left dormant. The dashboard screen translates these through
 * `STATE_FILTER_LABEL_KEY` and was the only consumer of `slaStateLabel`;
 * `slaStateFilterLabel` had no consumer at all. On an Arabic-first platform a
 * helper that returns hardcoded English is a trap a future screen would reach
 * for exactly once, and the failure — an Arabic reader seeing "Resolved late" —
 * is one no type or test catches. The vocabulary lives in the dictionary. */
