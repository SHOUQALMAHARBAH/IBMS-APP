'use client';

import { errorStyle } from '../../../components/auth/auth-form.styles';
import {
  ActForm,
  Button,
  Card,
  ErrorState,
  KpiTile,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
import { DashboardPage } from '../../../components/templates';
import { useCallback, useEffect, useState } from 'react';
import {
  slaProcessName,
  slaUnitWord,
} from '../../../lib/sla/sla-process-names';
import { ReportProvenance } from '../../../components/ui/ReportProvenance';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { useLanguage } from '../../../lib/i18n/language-context';
import type { Language, TranslationKey } from '../../../lib/i18n/translations';
import { formatDate } from '../../../lib/i18n/format';
import {
  formatSlaDuration,
  getSlaDashboardSummary,
  getSlaDashboardTimers,
  SLA_TIMER_STATE_FILTERS,
  type SlaDashboardSummary,
  type SlaTimerRow,
  type SlaTimerStateFilter,
} from '../../../lib/sla/sla-dashboard-api';
import {
  pauseSlaTimer,
  resumeSlaTimer,
  slaPauseReasonIsValid,
  SLA_PAUSE_REASON_MIN_LENGTH,
} from '../../../lib/sla/sla-timer-api';
import { hasPermission } from '../../../lib/auth/permissions';
import { ApiError } from '../../../lib/auth/api-client';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { permissionRefusal, reducedCapability } from '../../../lib/i18n/permission-refusal';
import { slaEntityLabel } from '../../../lib/audit-trail/record-entity-types';
import { refusalSentence } from '../../../lib/i18n/field-error';
import { Select } from '../../../components/ui/Select';

/*
 * 🔴 `Stat` IS GONE — THE COPY THAT PROVES THE OTHER FIVE WERE COPIES.
 *
 * Six screens each declared a private figure box, and hashing the helper out of each file showed
 * two byte-identical PAIRS plus this one, which differed in exactly one property:
 * `minWidth: 7.5rem` where the others read `9rem`. ⟶ **One component, written out six times,
 * and already drifting** — which is «كل وحدة تصميم ومش ع قريد واحد» with a measurement under it.
 */

/** Timer state / filter -> label key. These were English constants in
 * lib/sla/sla-dashboard-api.ts; this page is their only consumer, so the
 * labelling moved here where a translator is in scope. */
// TOTAL over the union, not `Record<string, ...>`. As a loose map, adding a
// leaf state compiled fine and rendered the raw word `paused` to an Arabic
// reader; the total form makes the missing key a build error instead
// (IMPROVEMENTS § 1.45 — prefer the form that cannot express the mistake).
const STATE_FILTER_LABEL_KEY: Record<SlaTimerStateFilter, TranslationKey> = {
  on_track: 'slaDashStateOnTrack',
  due_soon: 'slaDashStateDueSoon',
  breached: 'slaDashStateBreached',
  escalated: 'slaDashStateEscalated',
  resolved_on_time: 'slaDashStateResolvedOnTime',
  paused: 'slaDashStatePaused',
  resolved_late: 'slaDashStateResolvedLate',
  open: 'slaDashStateOpen',
  open_breached: 'slaDashStateOpenBreached',
  at_risk: 'slaDashStateAtRisk',
  resolved: 'slaDashStateResolved',
};

/*
 * 🔴 ITEM 14 — «المهل» is one of the six screen groups her row names. A module-level helper, so
 * the language is threaded; an SLA due date is an INSTANT, so `formatDate` (the browser's zone) is
 * the right one — ⛔ not `formatWholeDay`, which is for a stored whole day.
 */
function fmtDate(iso: string, language: Language): string {
  return formatDate(iso, language);
}

/**
 * The escalation target in the reader's language, or the stored value itself.
 *
 * ⚠️ FOUR OF THE EIGHT TARGETS NAME A ROLE AND FOUR NAME A FUNCTION WITH NO ROLE —
 * `notification.config.ts` is the measurement, and its own comment is why those four cannot be
 * delivered through the bell at all. ⛔ So this resolves the roles and hands the rest back
 * unchanged rather than inventing a name for a function the owner has not named.
 */
/**
 * The escalation targets that name a FUNCTION this system has no role for — owner decision 214,
 * answer 17. ⛔ Not `RoleName`: nothing can be granted to any of these.
 */
const ESCALATION_FUNCTION_LABEL: Record<string, TranslationKey> = {
  GENERAL_MANAGER: 'slaEscalationGeneralManager',
  IT_MANAGEMENT: 'slaEscalationItManagement',
  CUSTOMER_RETENTION: 'slaEscalationCustomerRetention',
  DPO_AND_LEGAL_COUNSEL: 'slaEscalationDpoAndLegalCounsel',
};

function escalationTargetWord(
  target: string | null,
  t: (key: TranslationKey) => string,
): string {
  if (target === null) return t('commonEmptyField');
  const key = (ENUM_LABEL.RoleName as Record<string, TranslationKey | undefined>)[
    target
  ];
  if (key) return t(key);
  /*
   * 🔴 OWNER DECISION 214, ANSWER 17 — THE FOUR THAT NAME A FUNCTION RATHER THAN A ROLE.
   *
   * These were reported as a question and printed as stored; she has named them, so they resolve
   * here. ⛔ A SEPARATE MAP rather than four rows added to `ENUM_LABEL.RoleName`: they are not
   * roles, nothing may grant them, and putting them in the role map is how a reader — or a
   * future grant screen — comes to believe they are.
   */
  const fn = ESCALATION_FUNCTION_LABEL[target];
  return fn ? t(fn) : target;
}

export default function SlaDashboardPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  // Aliased: this page already binds `t` to the per-workflow totals row
  // (`t!.onTrack`), so the translator cannot take that name here.
  const { t: tr, language } = useLanguage();

  const [summary, setSummary] = useState<SlaDashboardSummary | null>(null);
  const [timers, setTimers] = useState<SlaTimerRow[] | null>(null);
  const [stateFilter, setStateFilter] = useState<SlaTimerStateFilter>('open');
  const [loadError, setLoadError] = useState<string | null>(null);
  // Which row's pause form is open, the reason typed into it, and which row has
  // a request in flight. Three separate pieces of state rather than one object
  // because only the third disables buttons on OTHER rows.
  const [pausingId, setPausingId] = useState<string | null>(null);
  const [pauseReason, setPauseReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // useCallback so the two loaders below can depend on it honestly: it closes
  // over `tr`, which changes when the language does.
  const messageFor = useCallback(
    (err: unknown, fallback: string) =>
      err instanceof ApiError && err.status === 403
        ? permissionRefusal(tr, 'slaDashRefusalAct', 'sla-dashboard.view')
        // OWNER DECISION 172 — `fallback` is a resolved string, so `refusalSentence` directly.
        : (refusalSentence(err, tr) ?? fallback),
    [tr],
  );

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await getSlaDashboardSummary());
      setLoadError(null);
    } catch (err) {
      setSummary(null);
      setLoadError(messageFor(err, tr('slaDashLoadError')));
    }
  }, [messageFor, tr]);

  const loadTimers = useCallback(
    async (state: SlaTimerStateFilter) => {
      try {
        setTimers(await getSlaDashboardTimers({ state }));
      } catch (err) {
        setTimers(null);
        setLoadError(
          (prev) => prev ?? messageFor(err, tr('slaDashTimerLoadError')),
        );
      }
    },
    [messageFor, tr],
  );

  const doPause = useCallback(
    async (timerId: string, reason: string) => {
      setBusyId(timerId);
      setActionError(null);
      try {
        await pauseSlaTimer(timerId, reason);
        setPausingId(null);
        setPauseReason('');
        await loadTimers(stateFilter);
        await loadSummary();
      } catch (err) {
        setActionError(messageFor(err, tr('slaDashPauseError')));
      } finally {
        setBusyId(null);
      }
    },
    [loadTimers, loadSummary, stateFilter, messageFor, tr],
  );

  const doResume = useCallback(
    async (timerId: string) => {
      setBusyId(timerId);
      setActionError(null);
      try {
        await resumeSlaTimer(timerId);
        await loadTimers(stateFilter);
        // The summary is reloaded too: resuming moves a timer out of the
        // `paused` bucket and can move it straight into `breached`, so leaving
        // the totals stale would contradict the row the reader is looking at.
        await loadSummary();
      } catch (err) {
        setActionError(messageFor(err, tr('slaDashResumeError')));
      } finally {
        setBusyId(null);
      }
    },
    [loadTimers, loadSummary, stateFilter, messageFor, tr],
  );

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);
  useEffect(() => {
    if (!user) return;
    void loadSummary();
  }, [user, loadSummary]);
  useEffect(() => {
    if (!user) return;
    void loadTimers(stateFilter);
  }, [user, stateFilter, loadTimers]);

  if (isLoading || !user) return null;

  const canPause = hasPermission(user, 'sla.timer.pause');
  const t = summary?.totals;

  return (
    <main style={pageStackStyle}>
      <DashboardPage
        title={tr('slaDashHeading')}
        /*
         * ⚠️ THE INTRO WAS A `<p style={{ opacity: 0.75, maxWidth: '46rem' }}>` BESIDE A BARE
         * `<h1>`, so this screen's head agreed with no other screen's. `PageHeader` inside the
         * template owns both, and the faded sentence reads on a token.
         */
        description={tr('slaDashIntro')}
        periodControl={null}
        filters={null}
        /*
         * ⚠️ `peers`. These are eight STATES of one population of clocks — on track, due soon,
         * breached, escalated, paused, resolved — and the board's hero track would have made
         * «total» 40% wider than the states that sum to it. The total is not the subject here;
         * the breaches are, and promoting a denominator over them would say the opposite.
         */
        kpiLayout="peers"
        kpis={
          summary ? (
            <>
              <KpiTile label={tr('slaDashColTimers')} value={String(t!.total)} />
              <KpiTile label={tr('slaDashOnTrack')} value={String(t!.onTrack)} />
              <KpiTile label={tr('slaDashDueSoon')} value={String(t!.dueSoon)} />
              {/*
                🔴 WALK 2 ROW 3 — THE FIGURE THE BELL COUNTS, DRAWN AT LAST.

                  > «الجرس: «المتجاوزة ٨»، ولوحة المهل: «تجاوزت المهلة ٠» و«مصعّدة ١٩»»

                `openBreached` is «unresolved and past its deadline» — the two leaf states below
                this tile added together — and the api has computed it since this screen was
                written. It was on the wire and nothing drew it, so a reader comparing the bell
                with the dashboard had to add two tiles in their head and had no reason to know
                that is the sum they wanted: «تجاوزت المهلة» read ZERO because the sweep escalates
                every past-due timer, and `classifyTimer` puts `escalated` ahead of `breached`.

                ⛔ NO NEW ARABIC. `slaDashStateOpenBreached` — «متجاوزة أو مُصعَّدة» — already ships
                as the name of the `open_breached` FILTER on this very screen, which is the same
                set by the same definition. ⟶ The tile and the filter cannot disagree about what
                the word means, because it is one word.

                ⚠️ AND IT IS A ROLL-UP AMONG LEAF STATES, which the `peers` note above this block
                does not anticipate: the other seven tiles sum to `total` and this one does not
                join that sum. It is FIRST of the three so it reads as the headline and the two
                leaves read as its parts — the breaches are this board's subject, and the number a
                compliance officer is asked about is this one.
              */}
              <KpiTile
                label={tr('slaDashStateOpenBreached')}
                value={String(t!.openBreached)}
              />
              <KpiTile label={tr('slaDashBreached')} value={String(t!.breached)} />
              <KpiTile label={tr('slaDashEscalated')} value={String(t!.escalated)} />
              {/* Shown unconditionally, including at zero. A paused clock is an
               * exceptional state and "0 paused" is itself the reassurance a
               * compliance reader wants; hiding the tile when empty would make
               * its absence and the value 0 indistinguishable. */}
              <KpiTile label={tr('slaDashStatePaused')} value={String(t!.paused)} />
              <KpiTile
                label={tr('slaDashResolved')}
                value={String(t!.resolvedOnTime + t!.resolvedLate)}
              />
              <KpiTile
                label={tr('slaDashBreachRate')}
                value={`${(Number(t!.breachRate) * 100).toFixed(1)}%`}
              />
            </>
          ) : null
        }
      >
        {loadError ? <ErrorState title={loadError} /> : null}

        {!summary ? (
          loadError ? null : (
            <p>{tr('slaDashLoading')}</p>
          )
        ) : (
          <>
            <div>
            {/*
              Item 5 batch 1. This paragraph was entirely hardcoded ENGLISH — not just the provenance
              stamp my first sweep caught, but the two DEFINITIONS with it, which are the sentences that
              make the two figures above readable at all. An Arabic reader got the numbers and none of the
              explanation. Now two translated sentences plus the shared provenance line.
            */}
            <p
              style={{
                color: 'var(--ink-secondary)',
                fontSize: '0.85rem',
                marginTop: '0.5rem',
              }}
            >
              {tr('slaDashDueSoonMeaning', {
                window: formatSlaDuration(summary.dueSoonWindow, tr),
              })}{' '}
              {tr('slaDashBreachRateMeaning')}
            </p>
            <ReportProvenance kind="generatedAt" at={summary.generatedAt} />
            </div>

            <Card title={tr('slaDashByWorkflow')} padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>{tr('slaDashColWorkflow')}</Th>
                  <Th>{tr('slaDashColEntity')}</Th>
                  <Th>{tr('slaDashColSla')}</Th>
                  <Th>{tr('slaDashOnTrack')}</Th>
                  <Th>{tr('slaDashDueSoon')}</Th>
                  <Th>{tr('slaDashBreached')}</Th>
                  <Th>{tr('slaDashEscalated')}</Th>
                  <Th>{tr('slaDashResolved')}</Th>
                  <Th>{tr('slaDashOldestOverdue')}</Th>
                </tr>
              </thead>
              <tbody>
                {summary.byWorkflow.length === 0 ? (
                  <Tr>
                    <Td colSpan={9}>
                      {tr('slaDashNoTimers')}
                    </Td>
                  </Tr>
                ) : (
                  summary.byWorkflow.map((w) => (
                    <Tr key={w.workflowName}>
                      <Td>
                        {/*
                          🔴 WALK FINDING M14, PATTERN ن٦ — «أسماء سير العمل إنجليزية
                          («Customer complaint resolution» · «Renewal workflow start» · «Data
                          sharing decision»)».

                          This printed `w.label`, which is `SLA_REGISTRY`'s own English label —
                          and ⚠️ THE ARABIC WAS ALREADY THERE. `SLA_PROCESS_LABEL_KEY` carries
                          twenty names written under decision 191, keyed on exactly this
                          `workflowName`, and `/sla-policies` has resolved through it since it
                          shipped. ⛔ Nothing is written here; the fifth instance in this product
                          of a screen printing the Latin name beside an Arabic one that existed.
                        */}
                        {slaProcessName(w.workflowName, tr)}
                        {w.drafted ? (
                          <span
                            title={tr('slaDashDraftNote')}
                            style={{ color: 'var(--ink-secondary)' }}
                          >
                            {' '}
                            {tr('statusNoRegulatorySource')}
                          </span>
                        ) : null}
                      </Td>
                      {/* Decision 53 — the TYPE'S WORD, with no number: this row is about a
                          WORKFLOW, not one record, so there is nothing to number. Found by this
                          screen's own Playwright assertion, which asserted the member name was
                          gone and found TWO cells still rendering it — the timer list had been
                          switched and these two tables had not, which is precisely the
                          half-built state the sequencing rule refuses. Neither cell carries a
                          uuid, so the rendered-identifier budget could never have seen them. */}
                      <Td>
                        {slaEntityLabel(w.entityType)
                          ? tr(slaEntityLabel(w.entityType)!)
                          : w.entityType}
                      </Td>
                      <Td>
                        {formatSlaDuration(w.configuredDuration, tr)}
                      </Td>
                      <Td>{w.onTrack}</Td>
                      <Td>{w.dueSoon}</Td>
                      <Td>{w.breached}</Td>
                      <Td>{w.escalated}</Td>
                      <Td>
                        {w.resolvedOnTime + w.resolvedLate}
                      </Td>
                      <Td>
                        {w.oldestOverdueDays == null
                          ? '—'
                          : /* 🔴 WALK FINDING M14 — this was `${…}d`, an English suffix on an
                               Arabic screen. The unit words all ship. */
                            `${w.oldestOverdueDays} ${slaUnitWord('CALENDAR_DAYS', tr)}`}
                      </Td>
                    </Tr>
                  ))
                )}
              </tbody>
            </Table>
            </Card>

            <Card title={tr('slaDashByEntityType')} padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>{tr('slaDashColEntityType')}</Th>
                  <Th>{tr('slaDashColTimers')}</Th>
                  <Th>{tr('slaDashColEntities')}</Th>
                  <Th>{tr('slaDashBreached')}</Th>
                  <Th>{tr('slaDashEscalated')}</Th>
                </tr>
              </thead>
              <tbody>
                {summary.byEntityType.map((e) => (
                  <Tr key={e.entityType}>
                    {/* The same word, in the by-entity-type breakdown. The KEY stays the stored
                        member name — a React key must be stable and language-independent, and
                        keying on a translated word would re-key every row on a language
                        switch. */}
                    <Td>
                      {slaEntityLabel(e.entityType)
                        ? tr(slaEntityLabel(e.entityType)!)
                        : e.entityType}
                    </Td>
                    <Td>{e.total}</Td>
                    <Td>{e.entityCount}</Td>
                    <Td>{e.breached}</Td>
                    <Td>{e.escalated}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
            </Card>

            <Card title={tr('slaDashColTimers')}>
            <label
              style={{
                display: 'inline-flex',
                gap: '0.5rem',
                margin: '0.5rem 0',
              }}
            >
              {tr('slaDashShow')}
              <Select
                aria-label={tr('slaDashStateFilterAria')}
                value={stateFilter}
                onChange={(ev) =>
                  setStateFilter(ev.target.value as SlaTimerStateFilter)
                }
              >
                {SLA_TIMER_STATE_FILTERS.map((s) => (
                  <option key={s} value={s}>
                    {tr(STATE_FILTER_LABEL_KEY[s])}
                  </option>
                ))}
              </Select>
            </label>
            {actionError && (
              <p style={errorStyle} role="alert">
                {actionError}
              </p>
            )}
            {!canPause && (
              <p style={{ fontSize: '0.8rem', opacity: 0.75 }}>
                {reducedCapability(tr, 'slaDashPauseCanAct', 'slaDashPauseCannotAct', 'sla.timer.pause')}
              </p>
            )}
            <Table>
              <thead>
                <tr>
                  <Th>{tr('slaDashColWorkflow')}</Th>
                  <Th>{tr('slaDashColEntity')}</Th>
                  <Th>{tr('slaDashColState')}</Th>
                  <Th>{tr('slaDashColDue')}</Th>
                  <Th>{tr('slaDashOverdue')}</Th>
                  <Th>{tr('slaDashEscalatesTo')}</Th>
                  <Th>{tr('slaDashColClock')}</Th>
                  {canPause && (
                    <Th>{tr('slaDashColActions')}</Th>
                  )}
                </tr>
              </thead>
              <tbody>
                {timers == null ? (
                  <Tr>
                    <Td colSpan={canPause ? 8 : 7}>
                      {tr('slaDashLoading')}
                    </Td>
                  </Tr>
                ) : timers.length === 0 ? (
                  <Tr>
                    <Td colSpan={canPause ? 8 : 7}>
                      {tr('slaDashNoTimersInState')}
                    </Td>
                  </Tr>
                ) : (
                  timers.map((r) => (
                    <Tr key={r.id}>
                      {/*
                        🔴 WALK FINDING ن٦ — THIS CELL PRINTED THE REGISTRY'S ENGLISH LABEL.
                        «Renewal workflow start», «Customer service request fulfilment», «Incident
                        containment» — read off the live screen, in a table whose own workflow
                        column one section up was already Arabic.

                        ⚠️ THE API SENDS `label` FROM `SLA_REGISTRY`, which is an ENGLISH field
                        («Renewal workflow start»), and the row ALSO carries `baseWorkflowName` —
                        the machine key the Arabic register is keyed by. So the Arabic was one
                        property away the whole time: `SLA_PROCESS_LABEL_KEY` carries all twenty
                        and `/sla-policies` has resolved through it since it shipped.

                        ⛔ `label` is not deleted from the payload here: the api's own report
                          snapshot and its e2e read it, and the screen choosing the key it
                          resolves is the narrower change.
                      */}
                      <Td>{slaProcessName(r.baseWorkflowName, tr)}</Td>
                      {/*
                        * OWNER DECISION 53 — the tracked workflow's type in Arabic plus its
                        * number. Sixteen SLA-tracked entity types, closed by the registry's own
                        * inventory spec, so decision 49's test says NAME; all sixteen derived.
                        *
                        * The id stays for the same reason as on `/internal-controls`: an SLA
                        * timer's subject has no readable handle, so the number is the honest
                        * answer to WHICH record rather than an approximation of a name.
                        */}
                      <Td>
                        {slaEntityLabel(r.entityType) ? (
                          tr('atEntityRef', {
                            type: tr(slaEntityLabel(r.entityType)!),
                            ref: r.entityId,
                          })
                        ) : (
                          <span
                            title={tr('atEntityTypeUnlabelled')}
                            style={{
                              fontFamily: 'var(--font-mono, monospace)',
                              color: 'var(--ink-secondary)',
                            }}
                          >
                            {r.entityType} · {r.entityId}
                          </span>
                        )}
                      </Td>
                      <Td>
                        {tr(STATE_FILTER_LABEL_KEY[r.state])}
                      </Td>
                      <Td>
                        {fmtDate(r.dueAt, language)}
                        {r.isRegulatory && (
                          <>
                            {' '}
                            <span
                              data-testid={`sla-regulatory-${r.id}`}
                              title={tr('slaDashRegulatoryTitle')}
                              style={{
                                fontSize: '0.7rem',
                                border: '1px solid var(--border-default)',
                                borderRadius: 4,
                                padding: '0 0.3rem',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {tr('slaDashRegulatory')}
                            </span>
                          </>
                        )}
                      </Td>
                      <Td>
                        {r.overdueDays == null
                          ? '—'
                          : `${r.overdueDays} ${slaUnitWord('CALENDAR_DAYS', tr)}`}
                      </Td>
                      {/*
                        🔴 AND THE ESCALATION TARGET WAS A MACHINE NAME: «CUSTOMER_RETENTION»,
                        «BRANCH_DEPARTMENT_MANAGER», «DATA_PROTECTION_OFFICER», «LEGAL_COUNSEL».

                        ⚠️ `SlaTimer.escalatedTo` IS FREE TEXT, and `notification.config.ts` says
                        in as many words which half is which: four of these name a real `RoleName`
                        and four name a FUNCTION this system has no role for — `GENERAL_MANAGER`,
                        `IT_MANAGEMENT`, `CUSTOMER_RETENTION`, `DPO_AND_LEGAL_COUNSEL`.

                        ⟶ The four that are roles resolve through `ENUM_LABEL.RoleName`, which is
                          shipped Arabic. ⛔ The four that are not are NOT given a name here: that
                          is writing a label, which decision 180 ruling 1 does not authorise —
                          recorded in `docs/questions-for-owner-after-77.md` with this measurement.

                        ⚠️ Guarded rather than indexed, for the `vendorTypeWord` reason: the column
                        is free text, so an unknown value falls back to ITSELF instead of crashing
                        the row.
                      */}
                      <Td>{escalationTargetWord(r.escalatedTo, tr)}</Td>
                      <Td data-testid={`sla-clock-${r.id}`}>
                        {r.pausedAt == null ? (
                          '—'
                        ) : (
                          <>
                            {tr('slaDashPausedSince')} {fmtDate(r.pausedAt, language)}
                            {r.pauseReason && (
                              <div style={{ opacity: 0.75 }}>
                                {r.pauseReason}
                              </div>
                            )}
                          </>
                        )}
                      </Td>
                      {canPause && (
                        <Td>
                          {r.resolvedAt != null ? (
                            '—'
                          ) : r.slaStatus === 'PAUSED' ? (
                            <button
                              type="button"
                              data-testid={`sla-resume-${r.id}`}
                              disabled={busyId === r.id}
                              onClick={() => void doResume(r.id)}
                            >
                              {tr('slaDashResume')}
                            </button>
                          ) : pausingId === r.id ? (
                            /*
                             * 🔴 WALK 2 ROW 14 — the confirm button was disabled until the
                             * reason was long enough, with nothing said. The floor was ALREADY on
                             * the box as `minLength`; nothing read it, because there was no form.
                             */
                            <ActForm
                              labels={{
                                reason: tr('slaDashPauseReasonLabel'),
                              }}
                              onValidSubmit={() => void doPause(r.id, pauseReason)}
                              submitLabel={tr('slaDashConfirmPause')}
                              busy={busyId === r.id}
                              style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.35rem',
                                minWidth: '18rem',
                              }}
                              submitTestId={`sla-pause-confirm-${r.id}`}
                              footer={
                                <Button
                                  type="button"
                                  data-testid={`sla-pause-cancel-${r.id}`}
                                  onClick={() => {
                                    setPausingId(null);
                                    setPauseReason('');
                                    setActionError(null);
                                  }}
                                >
                                  {tr('slaDashCancel')}
                                </Button>
                              }
                            >
                              <label
                                htmlFor={`sla-pause-reason-${r.id}`}
                                style={{ fontSize: '0.8rem' }}
                              >
                                {tr('slaDashPauseReasonLabel')}
                              </label>
                              <textarea
                                id={`sla-pause-reason-${r.id}`}
                                data-testid={`sla-pause-reason-${r.id}`}
                                rows={3}
                                name="reason"
                                required
                                minLength={SLA_PAUSE_REASON_MIN_LENGTH}
                                value={pauseReason}
                                onChange={(ev) =>
                                  setPauseReason(ev.target.value)
                                }
                              />
                              <p
                                style={{
                                  fontSize: '0.75rem',
                                  opacity: 0.75,
                                  margin: 0,
                                }}
                              >
                                {tr('slaDashPauseReasonHint')}
                              </p>
                            </ActForm>
                          ) : (
                            <button
                              type="button"
                              data-testid={`sla-pause-${r.id}`}
                              disabled={busyId === r.id}
                              onClick={() => {
                                setPausingId(r.id);
                                setPauseReason('');
                                setActionError(null);
                              }}
                            >
                              {tr('slaDashPause')}
                            </button>
                          )}
                        </Td>
                      )}
                    </Tr>
                  ))
                )}
              </tbody>
            </Table>
          </Card>
          </>
        )}
      </DashboardPage>
    </main>
  );
}
