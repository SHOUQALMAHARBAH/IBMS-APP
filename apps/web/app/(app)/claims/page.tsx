'use client';

import { useNewestAnswer } from '../../../lib/navigation/search-as-typed';
import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import { ClaimMoney } from '../../../components/claim/ClaimMoney';
import { LtrOr } from '../../../components/ui/Ltr';
import { claimName, claimStateKey } from '../../../lib/claim/claim-name';
import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import {
  Badge,
  Button,
  Field,
  Icon,
  Select,
  TextInput,
  TimelineLog,
  type PipelineRow,
  type PipelineStage,
  useToast,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { NotifyClaimPanel } from '../../../components/claim/NotifyClaimPanel';
import {
  listClaims,
  type Claim,
  type ClaimStage,
  type ClaimStatus,
} from '../../../lib/claim/claim-api';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { formatDateTime } from '../../../lib/i18n/format';
import { nullableLegalDisplayName } from '../../../lib/i18n/names';
import { translatePlural } from '../../../lib/i18n/plurals';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

/**
 * The claims queue, WEARING «المسار» — owner decision 187 ruling 4: *«المطالبات أول شاشة بعد
 * المحتملين تلبس "المسار" في ٦٦»*.
 *
 * This screen exists because a Claims Officer had nowhere to land. The role
 * holds `claim.read`/`claim.register`/`claim.assess`/`claim.settle.approve`
 * and its entire job is this book, but every route to a claim went through
 * `/opportunities/[id]` — a screen behind `opportunity.read`, which the role
 * does not hold. The API accepted them; no screen offered it. Exactly the
 * Policy Checking Officer gap, and fixed the same way: give the role its own
 * screen rather than widen the role.
 *
 * ## WHAT CHANGED IN MESSAGE 66 §4, AND WHAT DID NOT
 *
 * ⛔ **NO CLAIM RULE CHANGED.** §4 says so, and it is worth stating against this file in
 * particular: the visibility rule, the two triage signals, the search, the alert filter and the
 * pagination are the same decisions. The 32 cards became ONE table under a stage strip.
 *
 * ⟶ **AND THE STRIP MAKES ONE OLD COMPLAINT VISIBLE.** The full walk's «المطالبة بتعلق للأبد» is
 *   what `WORKFLOW_TRANSITIONS.Claim` already says: `CLOSED` is the ONLY terminal status, so a
 *   DECLINED or SETTLED claim is not finished — somebody still has to close it. Those two
 *   therefore sit in the OPEN half of the strip with their own counts, on the screen the officer
 *   works all day. ⛔ That is the whole of what this screen does about it; the rule is untouched
 *   and `claim-pipeline.config.spec.ts` pins the measurement.
 *
 * ## 🔴 AND THERE IS NO «راكد» MARK HERE, WHICH IS AN INSTRUCTION RATHER THAN AN OMISSION
 *
 * Owner message 66 §4: *«use a claims follow-up threshold the office already has, if one exists;
 * if none exists, do not show a stale mark on claims and do not invent a threshold»*.
 *
 * MEASURED — **the office has none.** What exists is `Claim.followUpAlertThresholdDays`
 * (`Int @default(9)`), and it is the wrong thing twice over:
 *
 *   * it is **per CLAIM**, snapshotted onto the row at notification per line family, not an
 *     office setting the way `Organization.leadStaleAfterDays` is; and
 *   * it measures a **different question** — its own docblock says the clock runs from the
 *     claim's `REGISTERED` `ClaimStatusHistory.changedAt` and it is about INSURER NON-RESPONSE,
 *     where «راكد» is about how long a record has sat in its CURRENT stage.
 *
 * ⟶ So no mark is drawn, and `Pipeline`'s stale machinery is simply not switched on (omitting
 *   `labels.stale` turns it off wholesale, so half a list cannot carry it).
 *
 * ⚠️ AND THE SYSTEM ALREADY KNOWS WHICH CLAIMS HAVE STALLED, which is reported rather than
 *   substituted: an UNRESOLVED `ClaimFollowUpAlert` is this product's own standing verdict that a
 *   claim has gone unanswered past its own threshold, it is already rendered as the
 *   `claimsQueueAlertBadge` triage signal below, and it is already a filter. ⛔ It is NOT relabelled
 *   «راكد»: her word means one thing and that alert means another, and quietly pointing her word
 *   at a different fact is worse than leaving the mark off.
 */

/** The strip's order — «كل المفتوحين» first, the path next, `CLOSED` after the rule. */
/*
 * MODULE 10 — the light states («قرارات ٩ تشرين الأول» رقم ٤٣). The nine stages this strip used to carry
 * were the office's own assessment and settlement path, which it no longer performs; every row
 * was mapped to one of these six by the migration.
 */
const STAGE_ORDER: { key: ClaimStage; terminal?: boolean }[] = [
  { key: 'ALL_OPEN' },
  { key: 'REPORTED' },
  { key: 'SENT_TO_COMPANY' },
  { key: 'COMPANY_ASKED_FOR_PAPERS' },
  { key: 'COMPANY_DECIDED' },
  { key: 'CUSTOMER_TOLD' },
  { key: 'CLOSED', terminal: true },
];

/** The open half, for the «كل المفتوحين» total. ⛔ Mirrors `CLAIM_OPEN_STATUSES` on the api. */
const OPEN_STATUSES = STAGE_ORDER.filter(
  (s) => !s.terminal && s.key !== 'ALL_OPEN',
).map((s) => s.key as ClaimStatus);

export default function ClaimsQueuePage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const urlParams = useSearchParams();
  /* The day home's three claim rows open this list ALREADY FILTERED to what each one counted
     (`?stage=`, `?late=1`, `?responsible=me`), so the figure and the screen cannot disagree. */
  const urlStage = urlParams.get('stage');
  const [stage, setStage] = useKeptOnReturn<ClaimStage>(
    '/claims',
    'stage',
    STAGE_ORDER.some((s) => s.key === urlStage)
      ? (urlStage as ClaimStage)
      : 'ALL_OPEN',
  );
  const [mineOnly, setMineOnly] = useKeptOnReturn(
    '/claims',
    'mineOnly',
    urlParams.get('responsible') === 'me',
  );
  const [search, setSearch] = useKeptOnReturn('/claims', 'search', '');
  const [alertOnly, setAlertOnly] = useKeptOnReturn(
    '/claims',
    'alertOnly',
    urlParams.get('late') === '1',
  );
  const [page, setPage] = useKeptOnReturn('/claims', 'page', 0);

  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [stageCounts, setStageCounts] = useState<
    Partial<Record<ClaimStatus, number>>
  >({});
  const [total, setTotal] = useState(0);
  const [pageSize, setPageSize] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openClaim, setOpenClaim] = useState<Claim | null>(null);

  /*
   * 🔴 WALK FINDING K2 — THE NOTIFICATION PANEL OPENS HERE, AND FROM HOME.
   *
   * `?notify=1` is read ONCE into state rather than used as the open condition directly, because
   * the panel has to be closable: with the query string as the condition, pressing «إغلاق» would
   * re-open it on the next render and the reader would be trapped. Home's «ابدأ جديد: مطالبة»
   * lands here with that parameter; the button below sets the same state without navigating.
   */
  const params = useSearchParams();
  const notified = useToast('claim-notified');
  const [notifyOpen, setNotifyOpen] = useState(params.get('notify') === '1');
  const urlCustomerId = params.get('customerId') ?? '';

  const ask = useNewestAnswer();
  const load = useCallback(async () => {
    const mine = ask();
    setBusy(true);
    try {
      const result = await listClaims({
        /*
         * 🔴 WALK FINDING M19 — the customer file's claims tab links here with
         * `?customerId=`, and this screen ignored it until this row. ⚠️ The api has always
         * taken it; the screen simply never asked.
         */
        ...(urlCustomerId ? { customerId: urlCustomerId } : {}),
        stage,
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(alertOnly ? { late: true } : {}),
        ...(mineOnly ? { responsible: 'me' as const } : {}),
        ...(page ? { page } : {}),
      });
      if (!mine()) return;
      setClaims(result.items);
      setTotal(result.total);
      // The server's size, not a constant repeated here: it clamps what was
      // asked for, so this is the only honest source for the range label.
      setPageSize(result.pageSize);
      setPage(result.page);
      setStageCounts(result.stageCounts ?? {});
      setLoadError(null);
    } catch (err) {
      if (!mine()) return;
      setClaims(null);
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'claimsQueueRefusalAct', 'claim.read')
          : actionErrorText(err, t, 'claimsQueueLoadError'),
      );
    } finally {
      if (mine()) setBusy(false);
    }
  }, [ask, stage, search, alertOnly, mineOnly, page, t, urlCustomerId]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load]);

  if (isLoading || !user) return null;

  /* ⚠️ `claim.notify` AND NOT `claim.register` — walk finding K2. Notifying is the act this
     screen's create control performs; registering is the step after it, on the claim's own
     record. The old gate showed the button to the wrong set in both directions. */
  const canNotify = hasPermission(user, 'claim.notify');
  const isFiltered = Boolean(search.trim() || alertOnly || mineOnly);

  const stages: PipelineStage[] = STAGE_ORDER.map((s) => ({
    key: s.key,
    label:
      s.key === 'ALL_OPEN'
        ? t('m10StageAllOpen')
        : t(ENUM_LABEL.ClaimStatus[s.key as ClaimStatus]),
    count:
      s.key === 'ALL_OPEN'
        ? OPEN_STATUSES.reduce((sum, k) => sum + (stageCounts[k] ?? 0), 0)
        : (stageCounts[s.key as ClaimStatus] ?? 0),
    terminal: s.terminal,
  }));

  const rows: PipelineRow[] | null =
    claims === null
      ? null
      : claims.map((claim) => {
          const label = claimName(claim, t);
          return {
            id: claim.id,
            name: label,
            onOpen: () => setOpenClaim(claim),
            /* Part 3 — company · customer · policy · responsible employee. The company's name
               goes through the one resolver: the office-local column is empty for a registry
               company (module 6's finding). */
            cells: [
              <span key="company">
                {(claim.follow
                  ? nullableLegalDisplayName(
                      {
                        legalName: claim.follow.insurerLegalName,
                        legalNameAr: claim.follow.insurerLegalNameAr,
                      },
                      language,
                    )
                  : null) ?? t('commonNameNotResolved')}
                <ClaimMoney claim={claim} quiet />
              </span>,
              claim.customerLegalName ?? t('commonNameNotResolved'),
              <LtrOr
                key="policy"
                value={claim.policyNumber}
                fallback={t('commonNameNotResolved')}
              />,
              claim.follow?.responsible?.name ?? t('m10NoResponsible'),
            ],
            stage: (
              <>
                <Badge tone="neutral" data-claim-status={claim.status}>
                  {t(claimStateKey(claim))}
                </Badge>
                {/*
                  THE TWO TRIAGE SIGNALS, kept exactly as they were and still `warning` where the
                  status is neutral. A desk is INFORMED of a claim's status and must ACT on these
                  two. Both keep their WORDS — the colour is a second carrier, never the only one.
                */}
                {claim.follow?.late ? (
                  <Badge tone="warning" data-claim-late="">
                    <Icon name="clock" size={11} />
                    {t('m10LateBadge')}
                  </Badge>
                ) : null}
              </>
            ),
            /*
             * ⛔ THE SERVER'S FIGURE. The first version derived it here from `statusHistory` and
             * `react-hooks/purity` refused the render: a `Date.now()` during render is impure and
             * a hydration mismatch. ⟶ `ClaimView.daysInStage` now carries it, computed where the
             * leads pipeline's equivalent is, so the two screens cannot disagree about a day.
             *
             * ⚠️ NO NEW ROUTE AND NO MIGRATION FOR ANY OF THIS: `ClaimStatusHistory` has existed
             * since Process 24 and `CLAIM_INCLUDE` has always carried it.
             */
            /* «أيام الانتظار» — how long the claim has been WITH THE COMPANY, which is what the
               office waits on; a claim that is not there says so rather than showing a zero. */
            daysInStage:
              claim.follow?.daysWaiting != null
                ? translatePlural(
                    language,
                    'secCfgUnitDays',
                    claim.follow.daysWaiting,
                  )
                : t('m10NotWaiting'),
            /* ⛔ NEVER SET — see the header: this office has no claims stale threshold, and
               `labels.stale` is omitted below so the mechanism is off wholesale. */
            action: (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => router.push(`/claims/${claim.id}`)}
                aria-label={t('claimsQueueViewAria', { name: label })}
              >
                {t('claimsOpenRecord')}
              </Button>
            ),
          };
        });

  return (
    <main style={pageStackStyle}>
      {/*
       * `ListPage` — owner decision 195 ruling 1. This screen was already `PageHeader` +
       * `Pipeline`, which is the template's own shape; what the component adds is the one thing
       * the shape alone cannot guarantee. The create control moves into the PAGE HEADER's
       * actions, on the far edge («يكون زي زر بأول الصفحة ع الطرف»), and `Pipeline` is then given
       * no `newAction` at all — `Omit<PipelineProps, 'newAction'>` makes a second create button
       * on one screen UNEXPRESSIBLE rather than merely discouraged.
       */}
      <ListPage
        title={t('claimsQueueHeading')}
        /* The «late» filter's own sentence is said HERE and not under its box: under the box it made
           one of three filters taller than its neighbours, so the row's labels sat on two lines. */
        description={`${t('m10ListIntro')} ${t('m10LateOnlyHint')}`}
        createAction={
          /*
           * ⛔ ABSENT, never disabled, for a reader who cannot raise a claim.
           *
           * 🔴 AND IT OPENS A PANEL HERE — WALK FINDING K2. It used to `router.push('/opportunities')`,
           * on the reasoning that «a claim needs its POLICY and this list does not have one». That
           * reasoning stands and the destination did not: `/opportunities` is behind
           * `opportunity.read`, which the CLAIMS_OFFICER does not hold, so the one create control
           * on the one screen that role lives in answered «ليست لديك صلاحية عرض الفرص». ⟶ The
           * panel asks for the policy, which is what the old comment said was missing.
           *
           * ⚠️ AND THE GATE IS `claim.notify`, NOT `claim.register`. They are different codes and
           * the panel's act is the first one; gating the button on the second would show it to a
           * reader whose submit then refuses, and hide it from one who could have used it.
           *
           * ⛔ AND NO NEW ARABIC: `claimNotifySubmitButton` is the shipped label on the form the
           * panel opens, so the button and its panel say the same thing.
           */
          canNotify ? (
            <Button
              variant="primary"
              onClick={() => {
                setOpenClaim(null);
                setNotifyOpen(true);
              }}
              data-claim-new=""
            >
              {t('claimNotifySubmitButton')}
            </Button>
          ) : undefined
        }
        list={{
          testId: 'claims',
          stages,
          selected: stage,
          onSelectStage: (key: string) => {
            setStage(key as ClaimStage);
            setPage(0);
          },
          columns: [
            t('m10ColCompany'),
            t('policiesCustomerLabel'),
            t('claimsQueuePolicyLabel'),
            t('m10ColResponsible'),
          ],
          columnKinds: ['name', 'name', 'code', 'person'],
          rows,
          loadError,
          page,
          pageSize,
          total,
          onPageChange: setPage,
          busy: busy && claims !== null,
          filters: (
            <>
              <Field
                label={t('claimsQueueSearchLabel')}
                style={{ minWidth: '15rem' }}
              >
                {(props) => (
                  <TextInput
                    {...props}
                    dir="auto"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(0);
                    }}
                    placeholder={t('claimsQueueSearchPlaceholder')}
                    data-claim-search=""
                  />
                )}
              </Field>
              <Field label={t('m10ResponseFilterLabel')}>
                {(props) => (
                  <Select
                    {...props}
                    value={alertOnly ? 'true' : ''}
                    onChange={(e) => {
                      setAlertOnly(e.target.value === 'true');
                      setPage(0);
                    }}
                    data-claim-alert-filter=""
                  >
                    <option value="">{t('m10ResponseFilterAll')}</option>
                    <option value="true">{t('m10LateBadge')}</option>
                  </Select>
                )}
              </Field>
              <Field label={t('m10MineOnlyLabel')}>
                {(props) => (
                  <Select
                    {...props}
                    value={mineOnly ? 'me' : ''}
                    onChange={(e) => {
                      setMineOnly(e.target.value === 'me');
                      setPage(0);
                    }}
                    data-claim-mine-filter=""
                  >
                    <option value="">{t('m10MineOnlyAll')}</option>
                    <option value="me">{t('m10MineOnlyMine')}</option>
                  </Select>
                )}
              </Field>
            </>
          ),
          labels: {
            name: t('claimsQueueColNumber'),
            stage: t('claimsQueueColStage'),
            daysInStage: t('m10ColWaiting'),
            action: t('leadsColAction'),
            /* ⛔ NO `stale` AND NO `staleLegend` — see the header. Omitting them is what turns the
             mark off, rather than a per-row `false` that would leave a legend explaining a mark
             nothing carries. */
            orderLegend: t('m10ListOrder'),
            empty: isFiltered
              ? t('claimsQueueNoneMatch')
              : t('claimsQueueNoneYet'),
            stripLabel: t('claimsQueueHeading'),
            terminalStripLabel: t('claimsQueueHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
          /*
           * ⚠️ ONE PANEL SLOT, TWO THINGS IT CAN HOLD — and the notification wins when both are
           * asked for, because it is the one the reader just pressed a button for. ⛔ Not two
           * `SidePanel`s stacked (two Escape listeners, one keystroke, the half-typed claim gone) —
           * the defect walk 22 recorded against the users pane, answered the same way.
           */
          panel: {
            open: notifyOpen || openClaim !== null,
            heading: notifyOpen
              ? t('claimNotifySubmitButton')
              : claimName(openClaim ?? {}, t),
            closeLabel: t('commonClose'),
            onClose: () => {
              setNotifyOpen(false);
              setOpenClaim(null);
            },
            children: notifyOpen ? (
              <NotifyClaimPanel
                canNotify={canNotify}
                onDone={async () => {
                  setNotifyOpen(false);
                  notified.say(t('c1ClaimNotified'));
                  await load();
                }}
              />
            ) : openClaim ? (
              <section data-claim-history="">
                <p>
                  <a
                    href={`/claims/${openClaim.id}`}
                    data-claim-detail-link={openClaim.id}
                  >
                    {t('claimsOpenRecord')}
                  </a>
                </p>
                <h3>{t('leadsTransitionsLog')}</h3>
                <p>{t('leadsHistoryNote')}</p>
                {/*
                ⛔ THE TRAIL WAS ALREADY ON THE WIRE. `ClaimView.statusHistory` has carried
                from/to/when since Process 24; what message 66 added is the actor's NAME, because
                `changedByUserId` is a uuid and the design system forbids rendering one.
              */}
                <TimelineLog
                  entries={openClaim.statusHistory.map((h) => ({
                    when: formatDateTime(h.changedAt, language),
                    what: t(ENUM_LABEL.ClaimStatus[h.toStatus]),
                    who: `${h.fromStatus === null ? t('leadsHistoryAdded') : t('leadsHistoryMoved')} ${h.changedByName ?? '—'}`,
                  }))}
                />
              </section>
            ) : null,
          },
        }}
      />
      {notified.node}
    </main>
  );
}
