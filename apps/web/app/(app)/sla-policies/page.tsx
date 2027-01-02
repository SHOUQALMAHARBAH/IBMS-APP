'use client';

import { type CSSProperties, useCallback, useEffect, useState } from 'react';
import { NewSlaPolicyForm } from '../../../components/sla/NewSlaPolicyForm';
import {
  SlaDurationField,
  SlaRowActions,
} from '../../../components/sla/SlaPolicyRowControls';
import { SlaDurationChain } from '../../../components/sla/SlaDurationChain';
import { ListPage } from '../../../components/templates';
import { slaMetaStyle } from '../../../components/sla/sla.styles';
import { StatutoryDeadlinePlaces } from '../../../components/sla/StatutoryDeadlinePlaces';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { Button, ErrorState, Note, Tabs } from '../../../components/ui';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
/*
 * ⚠️ THE THREE WRITE CALLS MOVED WITH THE CONTROLS THAT MAKE THEM — `activateSlaPolicy`,
 * `deactivateSlaPolicy` and `updateSlaPolicy` are `SlaPolicyRowControls`' imports now. eslint named
 * all three as unused, which is the right way to find out: an import left behind reads as «this
 * screen still writes» to the next person deciding what it can do.
 */
import {
  listSlaPolicies,
  type SlaPolicy,
  type SlaPolicyStatus,
} from '../../../lib/sla/sla-policy-api';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import {
  slaProcessName,
  slaUnitWord,
} from '../../../lib/sla/sla-process-names';

const STATUSES: (SlaPolicyStatus | 'ALL')[] = [
  'ALL',
  'ACTIVE',
  'DRAFT',
  'INACTIVE',
];

/** Regulatory is visually distinct from every other source, deliberately. The
 * whole point of the feature is that a reader can tell at a glance whether
 * missing a deadline breaks the law or misses an internal target. */
function sourceBadgeStyle(isRegulatory: boolean): CSSProperties {
  return {
    display: 'inline-block',
    padding: '0.1rem 0.45rem',
    borderRadius: 4,
    fontSize: '0.78rem',
    fontWeight: 600,
    border: '1px solid currentColor',
    opacity: isRegulatory ? 1 : 0.75,
  };
}

export default function SlaPoliciesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const isArabic = language === 'AR';
  // Four-action Phase 4 (owner-ruled) — editing an SLA's duration and switching it off are separate
  // capabilities. There is no create control on this screen to gate; see IMPROVEMENTS § 1.57.
  const canUpdate = hasPermission(user, 'sla.policy.update');
  const canDeactivate = hasPermission(user, 'sla.policy.deactivate');
  /*
   * ⚠️ THE PAGE READS `sla.policy.create` TOO, which it did not before — `NewSlaPolicyForm`
   * gated itself and returned `null`. That was right while the form was an always-present block;
   * it is wrong behind a button, because a reader without the code would meet a named create
   * control that opens an EMPTY panel, which is decision 170's empty-beneath-its-own-gate defect.
   * ⛔ The form KEEPS its own gate: a second caller must not be able to render it ungated.
   */
  const canCreate = hasPermission(user, 'sla.policy.create');
  const [panelOpen, setPanelOpen] = useState(false);

  const [status, setStatus] = useState<SlaPolicyStatus | 'ALL'>('ACTIVE');
  const [rows, setRows] = useState<SlaPolicy[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(
    async (next: SlaPolicyStatus | 'ALL') => {
      try {
        setRows(
          await listSlaPolicies(next === 'ALL' ? undefined : { status: next }),
        );
        setLoadError(null);
      } catch (err) {
        setRows(null);
        setLoadError(
          isPermissionRefused(err)
            ? permissionRefusal(t, 'slapRefusalAct', 'sla.policy.read')
            : actionErrorText(err, t, 'slapCouldNotLoadSlaPolicies'),
        );
      }
    },
    [t],
  );

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load(status);
    })();
  }, [user, status, load, t]);

  /** `settled` runs once the new list is here: before it, the box would show the figure of the old one. */
  async function run(
    action: () => Promise<unknown>,
    settled?: () => void,
  ): Promise<void> {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      await load(status);
      settled?.();
    } catch (err) {
      setActionError(actionErrorText(err, t, 'slapThatActionFailedTryAgain'));
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  /*
   * 🔴 CLOSURE B ITEM 5 — THE SCREEN HELD A SECOND COPY OF THESE WORDS, AND ITS COPY
   * CONTRADICTED THE RATIFIED ONE.
   *
   * Two hand-written maps lived here, Arabic and English, and the dictionary already carried both:
   * `slapUnitMinutes` … `slapUnitMonths`. ⚠️ AND THE TWO DISAGREED — the dictionary says «دقائق»
   * (plural) where this said «دقيقة», and `slapUnitCalendarDays` is «أيام» WITH NO QUALIFIER,
   * which that key's own comment records as HER decision, where this said «يوم تقويمي».
   *
   * ⟶ So this was not merely a duplicate: it was the unratified answer winning on the screen,
   *   which is exactly what decision 146 ruling 8's «تُنقَل إلى القاموس بحرفها» prevents.
   *
   * ⛔ A TOTAL `Record` over the five units, so a sixth unit is a COMPILE ERROR here rather than a
   * raw `MINUTES` rendered at a reader — the `?? unit` fallback this replaced was how that would
   * have shipped silently.
   */
  /*
   * ⟶ THE MAP MOVED TO `lib/sla/sla-process-names.ts` (walk finding M14): `/sla-dashboard` needed
   *   the same five words and was rendering its own `${n}d` instead. ⛔ A copy here would be one
   *   fact in two places; the reasoning above is unchanged and lives with it.
   */
  const unitLabel = (unit: string): string => slaUnitWord(unit, t);

  const sourceText = (policy: SlaPolicy): string => {
    if (!isArabic) return policy.sourceLabel;
    /*
     * 🔴 CLOSURE B ITEM 5 — AND THE SAME DEFECT AGAIN, against `ENUM_LABEL.SlaSourceType`, which
     * has carried these five since decision 153.
     *
     * ⚠️ AND ITS `REGULATORY` IS «نظامي» WHILE THIS SAID «تنظيمي» — that label's own comment
     * records «REGULATORY's label pre-dates this decision and is UNCHANGED», so the screen was
     * showing a word the register does not carry.
     */
    const base =
      policy.sourceType in ENUM_LABEL.SlaSourceType
        ? t(
            ENUM_LABEL.SlaSourceType[
              policy.sourceType as keyof typeof ENUM_LABEL.SlaSourceType
            ],
          )
        : policy.sourceType;
    if (!policy.isRegulatory) return base;
    const cite = [policy.sourceDocument, policy.sourceSection]
      .filter(Boolean)
      .join(' ');
    return cite ? `${base} — ${cite}` : base;
  };

  return (
    <main style={pageStackStyle}>
      {/*
       * `ListPage` — owner decision 195 ruling 1, and this one gets a REAL STAGE STRIP.
       *
       * ## ⚠️ THE STATUS FILTER WAS A HAND-ROLLED STRIP, WHICH IS WHAT `Pipeline` DRAWS
       *
       * It was a flex row of bare `<button>`s, each setting its own `fontWeight` inline to say
       * which one is selected — so the selected state was a weight nobody could see at a glance
       * and the row sized itself. ⟶ These three really ARE this list's stages: the api takes the
       * status as its filter, every row carries exactly one, and the counts come off the same
       * response. ⛔ Not a `FilterBar` select, which would hide the chosen state inside a closed
       * control on the one screen whose whole subject is which deadlines are live.
       *
       * ## 🔴 AND THE CREATE FORM WAS ABOVE THE TABLE, UNDER A COMMENT CITING THE RULE THAT HAS
       * SINCE BEEN REVERSED
       *
       * Its note read «ABOVE the list, per B.7 rule 1: a create form below the table it adds to is
       * a control the reader scrolls past» — true of the choice it was defending, and **decision
       * 195 ruling 2 settles the question the other way**: «المعلومات قبل النموذج», the form in a
       * side panel behind a button that names its object. ⟶ The form moved into the panel and the
       * stale citation is CORRECTED rather than left standing beside the opposite behaviour.
       *
       * ## ⚠️ AND THE HEAD WAS A BARE `<h1>` WITH A FADED `<p>`
       *
       * `opacity: 0.75` on the one sentence explaining what the screen is — the fifth screen in
       * this message wearing that shape, and the class `check:opacity-muting` exists for.
       */}
      {/*
       * 🔴 THE SCREEN IS NAMED FOR WHAT IT HOLDS — message 73-b row 21.
       *
       * It was «سياسات مستوى الخدمة», which names a POLICY DOCUMENT; what this table holds is the
       * DURATIONS an office sets. ⚠️ And «مُدَد» rather than «مُهَل» is decision 138's own
       * distinction, already argued in `legal-value-names.config.ts`: a «مهلة» is the window one
       * record has, which the deadline screens show row by row, and what an office SETS is the
       * duration that window is cut from. The VALUE is that file's ratified phrase so the
       * office's legal-values entry and the screen it points at say one thing; ⛔ its KEY is not
       * borrowed (157/2).
       */}
      <ListPage
        title={t('slapSlaPolicies')}
        description={t('slapEveryDeadlineInTheSystem')}
        createAction={
          canCreate ? (
            <Button
              onClick={() => setPanelOpen(true)}
              data-testid="new-sla-policy"
            >
              {t('slapCreateOpen')}
            </Button>
          ) : null
        }
        above={
          <>
            {/*
              🔴 MODULE 2 §٤.٥ — the four deadlines the law states, above the ones this office
              sets. ⚠️ ABOVE rather than in the table: `/sla-policies` is «مُدَدُ الخدمةِ التي
              يضعها مكتبك», and these are the opposite — numbers the office does not decide. One
              table meaning two things would leave a COLUMN as the only thing saying which.
            */}
            {/*
              OWNER DECISION 137 §9 — «تنبيه في أعلى شاشة المُدد أنها قيم افتراضية يمكنه تغييرها».
              The sentence is the decision's own RATIFIED one, byte for byte. Every office starts
              on the system's default rows (a registration writes them all), and without this
              line a manager reading «9 أيام عمل» has no way to know whether the number is the
              law's, the insurer's or ours. It is ours, and theirs to change.
            */}
            <Note tone="info" data-testid="sla-defaults-notice">
              {t('slapDefaultsNotice')}
            </Note>
            <StatutoryDeadlinePlaces />
            {actionError ? <ErrorState title={actionError} /> : null}
          </>
        }
        list={{
          testId: 'sla-policies',
          /*
           * 🔴 A STATUS HERE IS A FILTER, NOT A STAGE — message 73-b row 21.
           *
           * `Pipeline`'s strip is a `Stepper`, and a stepper asserts a PATH: this one drew four
           * numbered dots reading «4 · 3 · 1» beside «غير سارية · مسودة · الكل» — step ORDINALS
           * that read as counts on a screen whose other numbers are durations. And the path it
           * asserted is false: a policy does not walk ACTIVE → DRAFT → INACTIVE, and «الكل» is
           * not a stage of anything at all.
           *
           * ⟶ `Tabs`, in the `filters` slot: a real `role="tablist"` whose items are genuinely
           *   alternative views of ONE list. ⛔ Not a `FilterBar` select, which would hide the
           *   chosen state inside a closed control on the one screen whose subject is which
           *   deadlines are live — that half of this screen's old note was right and is kept.
           *
           * ⚠️ AND NO COUNTS. The response holds only the rows for the status ASKED FOR, so
           *   there is no count for the other three, and computing one client-side would be a
           *   figure the server never sent.
           */
          stages: [],
          filters: (
            <Tabs
              tabs={STATUSES.map((s) => ({
                key: s,
                label:
                  s === 'ALL'
                    ? t('slaPolFilterAll')
                    : t(ENUM_LABEL.SlaPolicyStatus[s]),
                count: null,
              }))}
              active={status}
              onSelect={(key) => setStatus(key as (typeof STATUSES)[number])}
              label={t('slapStatus')}
              data-testid="sla-status-tabs"
            />
          ),
          columns: [
            t('slapDuration'),
            t('slapSource'),
            t('slapCalendar'),
            t('slapStatus'),
          ],
          rows:
            rows === null
              ? null
              : rows.map((p) => ({
                  id: p.id,
                  /*
                   * 🔴 §3 FINDING 12 — «عمود العملية بطلع انجليزي مش بالعربي».
                   *
                   * Measured, the WHOLE first column was English and not one cell of it:
                   * `policyName` an English sentence, `policyCode` a machine code, and
                   * `processType` a `snake_case` identifier. ⟶ The process NAME leads, from
                   * `slaProcessName` — twenty names written under decision 191 from the product's
                   * OWN nouns and registered in §١٥.
                   *
                   * ⛔ `policyName` IS NOT RENDERED BESIDE IT. The two say the same thing in two
                   * languages, so showing both would be decision 153 ruling 1's two-copies defect
                   * — and in Arabic the second copy would be the English one.
                   */
                  name: slaProcessName(p.processType, t),
                  /*
                   * 🔴 ONE ARABIC NAME PER DURATION, AND NO CODE — message 73-b row 21.
                   *
                   * This printed `policyCode` under every name — `dsr_access_deletion`,
                   * `SLA-SANCTIONS-MATCH-REVIEW` — on the argument that it is «what an inspector
                   * cites and what the api filters by». Both halves are true of the DATA and
                   * neither is a reason to put it on this screen: the api filters by it without a
                   * reader seeing it, and an inspector reading a deadline register needs to know
                   * WHICH deadline, which the Arabic name says.
                   *
                   * ⚠️ AND IT WAS ACTIVELY MISLEADING HERE, because the code and the name do not
                   * answer the same question: two rows can carry one `processType` — and so one
                   * Arabic name — under two different codes, which is exactly what the row 15
                   * capture showed. A machine code under a repeated name reads as the
                   * disambiguator and is not one.
                   *
                   * ⚠️ `workflowState` IS NULL ON ALL TWENTY ROWS — measured — so this line renders
                   * only where there is one rather than drawing an empty muted line under
                   * every row.
                   */
                  meta: p.workflowState ?? undefined,
                  cells: [
                    /*
                     * 🔴 A LOCKED FIGURE GETS THE PLAIN NUMBER — owner decision 137, message 73
                     * row 15, and this file's own header already stated the rule: *«a reader who
                     * may NOT change it gets a plain string — not this component with its input
                     * disabled, because a disabled number box reads as «you could change this if
                     * you tried harder» where the figure alone reads as what it is: a fact»*.
                     *
                     * ⛔ The api refuses a locked duration by name, so leaving the box on screen
                     * would be a control whose every use is refused — the frontend directive's
                     * own rule, and the defect `SlaRowActions` below would otherwise inherit.
                     */
                    <div key="duration">
                      {canUpdate && !p.durationLocked ? (
                        <SlaDurationField
                          policy={p}
                          draft={drafts[p.id]}
                          onDraft={(value) =>
                            setDrafts((d) => ({ ...d, [p.id]: value }))
                          }
                          unitLabel={unitLabel(p.durationUnit)}
                          label={t('slapDurationAria', {
                            name: slaProcessName(p.processType, t),
                          })}
                        />
                      ) : (
                        `${String(p.durationValue)} ${unitLabel(p.durationUnit)}`
                      )}
                      <SlaDurationChain policy={p} />
                    </div>,
                    <span key="source">
                      <span
                        style={sourceBadgeStyle(p.isRegulatory)}
                        data-regulatory={p.isRegulatory ? 'true' : 'false'}
                      >
                        {sourceText(p)}
                      </span>
                      {!p.isRegulatory ? (
                        <span style={slaMetaStyle}>
                          {' '}
                          {t('slapNotALegalRequirement')}
                        </span>
                      ) : null}
                      {/*
                       * 🔴 WHO MAY CHANGE THIS FIGURE — owner decision 137, message 73 row 15.
                       *
                       * ⛔ IT READS THE CITATION, NOT THE CLASSIFICATION. The badge above says
                       * where the figure came from; this says whether an ARTICLE states it, which
                       * is the question «may I change this» actually turns on.
                       *
                       * ⚠️ AND MEASURED, EVERY SHIPPED ROW SAYS «the office's». Twelve rows are
                       * classified regulatory and not one cites a statute — their reference is a
                       * `PRIV-STD-*` section, which this office wrote. Saying «read-only» on those
                       * would take twelve figures away from the people who set them.
                       */}
                      <span
                        style={slaMetaStyle}
                        data-duration-locked={
                          p.durationLocked ? 'true' : 'false'
                        }
                      >
                        {' · '}
                        {p.durationLocked
                          ? `${t('slapDurationLocked')}${p.lockedByArticle ? ` (${p.lockedByArticle})` : ''}`
                          : t('slapDurationOffice')}
                      </span>
                    </span>,
                    p.calendarType === 'CONTINUOUS_24_7'
                      ? t('slap247')
                      : p.calendarType === 'CUSTOM'
                        ? t('slapCustom')
                        : t('slapJordanWorkingDays'),
                    t(ENUM_LABEL.SlaPolicyStatus[p.status]),
                  ],
                  action:
                    canUpdate || canDeactivate ? (
                      <SlaRowActions
                        policy={p}
                        draft={drafts[p.id]}
                        busy={busy}
                        canUpdate={canUpdate && !p.durationLocked}
                        canDeactivate={canDeactivate}
                        onSaved={(savedDraft) =>
                          setDrafts((d) => {
                            if (d[p.id] !== savedDraft) return d;
                            const next = { ...d };
                            delete next[p.id];
                            return next;
                          })
                        }
                        run={run}
                      />
                    ) : (
                      /* ⚠️ A SENTENCE AND NOT AN EMPTY CELL: a reader holding only the read needs
                         to know the figures are not editable, rather than meeting a blank column
                         that reads as a control that failed to draw. */
                      <span style={{ color: 'var(--ink-secondary)' }}>
                        {t('slapReadOnly')}
                      </span>
                    ),
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /sla-policies` returns the array for the chosen status. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('slapCreateOpen'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <NewSlaPolicyForm
                onCreated={() => {
                  setPanelOpen(false);
                  void load(status);
                }}
                onCancel={() => setPanelOpen(false)}
              />
            ),
          },
          labels: {
            name: t('slapProcess'),
            /* ⛔ NO `stage` COLUMN, and that is not an oversight: the STRIP above is the status,
               and a column repeating it would be decision 153 ruling 1's two copies in one
               viewport. The `slapStatus` column stays because it is the row's own stored status
               while the strip is the FILTER — and with `ALL` selected those are different facts.
               ⛔ And no `daysInStage`: an SLA policy has no stage-entry timestamp. */
            action: t('slapAction'),
            empty: t('slapNoPolicies'),
            stripLabel: t('slapStatus'),
            terminalStripLabel: t('slapStatus'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />

      {/*
       * 🔴 THE HOLIDAY CALENDAR IS GONE FROM THIS SCREEN — message 73-b row 21.
       *
       * It was here with a reason that was true when it was written: every role holding
       * `sla.holiday.create` also holds `sla.policy.read`, so the control had nowhere else to
       * live. **Message 73 row 11 built it somewhere else** — `/settings/working-calendar` has
       * an «العطل الرسمية» tab and an «عطل مكتبك» tab over `GET /calendar/holidays`, which is the
       * subject's own screen. ⟶ So this block became a SECOND home for one subject, and the
       * reason that justified it had expired without the block being revisited.
       *
       * ⚠️ AND IT IS WHAT MADE THIS PAGE RUN PAST ITS OWN TEMPLATE. The durations are a list;
       * the holiday calendar is a year picker, a table and an alert stacked under it, so a
       * reader scrolled past the thing they came for. ⛔ And it rendered the occasion names
       * through `nameEn` — «Islamic New Year» on an Arabic screen — which the calendar screen
       * does not do.
       */}
    </main>
  );
}
