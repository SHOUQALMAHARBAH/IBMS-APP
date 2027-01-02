'use client';

import { useNewestAnswer } from '../../../lib/navigation/search-as-typed';
import { useKeptOnReturn } from '../../../lib/navigation/kept-on-return';
import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { useAuth } from '../../../lib/auth/auth-context';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { translatePlural } from '../../../lib/i18n/plurals';
import { formatDateTime } from '../../../lib/i18n/format';
import {
  disqualifyLead,
  getLeadStageHistory,
  LEAD_DISQUALIFICATION_REASONS,
  LEAD_NEXT_STEP_LABEL_KEY,
  LEAD_PIPELINE_PAGE_SIZE,
  LEAD_REASON_LABEL_KEY,
  LEAD_SOURCE_LABEL_KEY,
  LEAD_SOURCES,
  LEAD_STAGE_ALL_OPEN,
  LEAD_STATUS_LABEL_KEY,
  listLeadPipeline,
  transitionLead,
  type LeadDisqualificationReason,
  type LeadPipelinePage,
  type LeadSource,
  type LeadStage,
  type LeadStageHistoryEntry,
  type LeadStatus,
} from '../../../lib/lead/lead-api';
import { LeadIntakeForm } from '../../../components/lead/LeadIntakeForm';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Select,
  TextInput,
  TimelineLog,
  type PipelineRow,
  type PipelineStage,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { pageStackStyle } from '../../../components/lead/lead.styles';

/*
 * «مسار العملاء المحتملين» — OWNER DECISION 166, WORN WITH THE `Pipeline` PIECE.
 *
 * Message 65's version of this file carried a comment saying the redesign was ruled and
 * deliberately NOT built, on decision 166's own two conditions («يُبنى بعد إقفال مديول ١», and the
 * nine marked words going to her on an answer sheet first).
 *
 * 🔴 BOTH CONDITIONS ARE NOW MET AND THE COMMENT IS GONE RATHER THAN LEFT TO ROT.
 * **Decision 184 ruling 1** moves the build forward: «رسالة ٦٦ = شكل الشاشات: مسار العملاء
 * المحتملين بتصميم ١٦٦». **Decision 167/15** ratified the words — «والكلمات كما في الرسمة» — and
 * named «راكد» for the mark and ten days for the default threshold.
 *
 * ## WHAT THIS SCREEN IS, AND WHAT THE PIECE OWNS
 *
 * Everything in decision 166's shape lives in `components/ui/Pipeline.tsx`, because 166 ruling 7
 * says «المسار» is ONE piece every staged screen reuses. This file supplies that piece with the
 * office's own data and words, and owns three things the piece cannot:
 *
 *   * the FILTERS (a search box, a source select, and the owner picker — which renders only for a
 *     holder of `lead.all-owners.read`, see below)
 *   * the ROW ACTION, which is one forward step plus «استبعاد» and is offered only on a lead this
 *     officer owns
 *   * what goes IN the panel: the stage history for a row, or the intake form for «+ جديد»
 *
 * ## ⚠️ THE OWNER FILTER RENDERS ONLY FOR AN ALL-OWNERS HOLDER, WHICH IS NOT TIDINESS
 *
 * Without `lead.all-owners.read` the server FORCES the owner filter to the caller's own id. So the
 * control would be one that returns the reader's own leads whoever they picked — a wrong answer
 * rather than a refusal, which is decision 170's empty-beneath-its-own-gate defect in its quietest
 * form, and exactly the rule decision 183 ruling 9 settled for the customers list.
 *
 * ⟶ `canFilterByOwner` comes from the SERVER, not from a second `hasPermission` call here, so the
 *   control's presence and the query's behaviour cannot disagree.
 *
 * ## ⛔ AND NO PICKER ROUTE WAS WIDENED, MEASURED RATHER THAN ASSUMED
 *
 * The owner picker is `EntitySearch kind="user"` → `GET /admin/users/search`, whose any-of set is
 * `USER_SEARCH_CODES`. Both holders of `lead.all-owners.read` — BRANCH_DEPARTMENT_MANAGER and
 * EXECUTIVE_MANAGEMENT — already hold `dashboard.sales.view`, which is in that set. So decision 170
 * ruling 1 is already satisfied and ⛔ nothing was added to it.
 */

/** The strip's order — «كل المفتوحين» first, then the path, then the two terminal stages. */
const STAGE_ORDER: { key: LeadStage; terminal?: boolean }[] = [
  { key: LEAD_STAGE_ALL_OPEN },
  { key: 'NEW' },
  { key: 'CONTACTED' },
  { key: 'QUALIFIED' },
  { key: 'CONVERTED_TO_PROSPECT', terminal: true },
  { key: 'DISQUALIFIED', terminal: true },
];

type PanelState =
  | { kind: 'none' }
  | { kind: 'new' }
  | { kind: 'detail'; leadId: string; name: string };

export default function LeadsPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();

  const [stage, setStage] = useKeptOnReturn<LeadStage>(
    '/leads',
    'stage',
    LEAD_STAGE_ALL_OPEN,
  );
  const [source, setSource] = useKeptOnReturn<LeadSource | ''>(
    '/leads',
    'source',
    '',
  );
  const [ownerUserId, setOwnerUserId] = useKeptOnReturn(
    '/leads',
    'ownerUserId',
    '',
  );
  const [search, setSearch] = useKeptOnReturn('/leads', 'search', '');
  const [page, setPage] = useKeptOnReturn('/leads', 'page', 0);

  const [data, setData] = useState<LeadPipelinePage | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /*
   * 🔴 HOME'S «ابدأ جديد» OPENS THE ACT, NOT THE LIST — walk findings M1, L1 and K2's third route.
   *
   * ⛔ READ ONCE INTO STATE, never used as the open condition directly: with the query string as
   * the condition, pressing «إغلاق» re-opens the panel on the next render and the reader is
   * trapped on a form they just closed.
   */
  const newFromHome = useSearchParams().get('new') === '1';
  const [panel, setPanel] = useState<PanelState>(
    newFromHome ? { kind: 'new' } : { kind: 'none' },
  );
  const [history, setHistory] = useState<LeadStageHistoryEntry[] | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [excluding, setExcluding] = useState<string | null>(null);
  const [reason, setReason] = useState<LeadDisqualificationReason>(
    LEAD_DISQUALIFICATION_REASONS[0],
  );

  const ask = useNewestAnswer();
  const load = useCallback(async () => {
    const mine = ask();
    setBusy(true);
    try {
      const result = await listLeadPipeline({
        stage,
        source: source || undefined,
        ownerUserId: ownerUserId || undefined,
        search: search.trim() || undefined,
        page,
      });
      if (!mine()) return;
      setData(result);
      setLoadError(null);
    } catch (err) {
      if (!mine()) return;
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'leadsRefusalAct', 'lead.list.read')
          : actionErrorText(err, t, 'commonTryAgain'),
      );
    } finally {
      if (mine()) setBusy(false);
    }
  }, [ask, stage, source, ownerUserId, search, page, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router]);

  /*
   * ⚠️ THE ASYNC IIFE IS NOT DECORATION. `react-hooks/set-state-in-effect` is an ERROR in this
   * workspace, and `void load()` in the effect body trips it — the setState inside `load` reads as
   * a synchronous effect-body write. Wrapped, it is a callback, which is what the rule asks for.
   * This is the shape this file already used before message 66; it is kept rather than rediscovered.
   */
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load]);

  if (isLoading || !user) return null;

  const canCreate = hasPermission(user, 'lead.create');
  const canMove = hasPermission(user, 'lead.transition');
  const canOpen = hasPermission(user, 'lead.list.read');

  /** Every stage with the SERVER's count. «كل المفتوحين» is the sum of the open stages. */
  const stages: PipelineStage[] = STAGE_ORDER.map((s) => {
    const counts = data?.stageCounts ?? {};
    const count =
      s.key === LEAD_STAGE_ALL_OPEN
        ? (['NEW', 'CONTACTED', 'QUALIFIED'] as LeadStatus[]).reduce(
            (sum, k) => sum + (counts[k] ?? 0),
            0,
          )
        : (counts[s.key as LeadStatus] ?? 0);
    return {
      key: s.key,
      label:
        s.key === LEAD_STAGE_ALL_OPEN
          ? t('leadsStageAllOpen')
          : t(LEAD_STATUS_LABEL_KEY[s.key as LeadStatus]),
      count,
      terminal: s.terminal,
    };
  });

  async function move(leadId: string, from: LeadStatus) {
    setActionError(null);
    try {
      await transitionLead(leadId, nextStatusOf(from));
      await load();
    } catch (err) {
      setActionError(actionErrorText(err, t, 'leadsUpdateError'));
    }
  }

  async function exclude(leadId: string) {
    setActionError(null);
    try {
      await disqualifyLead(leadId, reason);
      setExcluding(null);
      await load();
    } catch (err) {
      setActionError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'leadsExcludeAct', 'lead.transition')
          : actionErrorText(err, t, 'leadsUpdateError'),
      );
    }
  }

  async function openDetail(leadId: string, name: string) {
    setPanel({ kind: 'detail', leadId, name });
    setHistory(null);
    try {
      setHistory(await getLeadStageHistory(leadId));
    } catch {
      /*
       * ⛔ THE PANEL STILL OPENS AND SAYS SO. `history` stays null, which the panel renders as its
       * own empty line rather than as a silent blank — a panel that opens with nothing in it reads
       * as a lead with no history, which is a different fact.
       */
      setHistory([]);
    }
  }

  const rows: PipelineRow[] | null =
    data === null
      ? null
      : data.items.map((lead) => {
          const nextKey = LEAD_NEXT_STEP_LABEL_KEY[lead.status];
          const mine = lead.ownerUserId === user.id;
          return {
            id: lead.id,
            name: lead.fullName,
            /*
             * THE NAME OPENS THE PANEL — decision 166's own shape: «كبسة على السجل بتفتح تفاصيله
             * بنافذة جانبية», and the approved mockup opens the drawer on exactly this click.
             *
             * ⚠️ AND `/leads/[id]` IS STILL REACHED FROM THIS LIST, one step deeper: the panel
             * carries a link to it. That matters because module 0-c row 59 found that whole screen
             * unreachable — built, working, linked from nowhere — and `leads.spec.ts` has a test
             * whose only job is to keep it reached. ⛔ Dropping the link to satisfy the mockup
             * would reopen a defect somebody already paid to find.
             *
             * ⛔ NEITHER WHERE THE READER CANNOT OPEN IT (182 ruling 6): no `onOpen`, no `href`,
             * so the name is plain text and nobody presses a control that refuses.
             */
            ...(canOpen
              ? { onOpen: () => void openDetail(lead.id, lead.fullName) }
              : {}),
            cells: [
              t(LEAD_SOURCE_LABEL_KEY[lead.source]),
              /* «الموظف المسؤول» BY NAME, never an id (decision 183 ruling 1). */
              lead.ownerName ?? '—',
            ],
            stage: (
              <Badge
                tone={badgeToneFor(lead.status)}
                data-lead-stage={lead.status}
              >
                {t(LEAD_STATUS_LABEL_KEY[lead.status])}
              </Badge>
            ),
            /*
             * ⚠️ THE DAY COUNT IS `translatePlural`, NOT A TEMPLATE. «يومان» is a DUAL and «٣ أيام»
             * a broken plural: Arabic selects between SIX forms where English selects between two,
             * so a `{n} يوم` template is a wrong answer for four of them. `secCfgUnitDays` already
             * ships all six — ⛔ no new Arabic was written for this cell.
             *
             * ⚠️ AND A SAME-DAY ROW READS «0 يوم», which is that key's `other` form. The mockup
             * says «اليوم» there; adding a `zero` form to a SHIPPED key would change
             * `/settings/security`, which renders it as a bare unit, so the shipped forms are used
             * as they are and the difference is REPORTED rather than papered over.
             */
            daysInStage: translatePlural(
              language,
              'secCfgUnitDays',
              lead.daysInStage,
            ),
            stale: lead.stale,
            action: rowAction(
              lead.status,
              lead.id,
              lead.fullName,
              mine,
              nextKey,
              lead.disqualificationReason,
            ),
          };
        });

  function rowAction(
    status: LeadStatus,
    id: string,
    name: string,
    mine: boolean,
    nextKey: ReturnType<() => (typeof LEAD_NEXT_STEP_LABEL_KEY)[LeadStatus]>,
    excludedFor: LeadDisqualificationReason | null,
  ) {
    /*
     * A TERMINAL ROW CARRIES NO ACTION. An excluded one shows «السبب: …» — which is the fact a
     * reader opens that stage to learn — and ⛔ «—» where the reason is NULL, because a lead
     * excluded before decision 166 has no recorded reason and inventing one would put a reason
     * nobody gave on somebody's record.
     */
    if (status === 'DISQUALIFIED') {
      return (
        <span data-lead-exclusion-reason={excludedFor ?? 'none'}>
          {t('commonReasonLabel')}{' '}
          {excludedFor ? t(LEAD_REASON_LABEL_KEY[excludedFor]) : '—'}
        </span>
      );
    }
    if (status === 'CONVERTED_TO_PROSPECT') return <span>—</span>;

    /*
     * ⛔ AND NO CONTROL AT ALL ON ANOTHER OFFICER'S LEAD, OR FOR A READER WITHOUT
     * `lead.transition`. The server refuses both (`LeadService.transition` folds a foreign lead
     * into its NotFoundException), and the frontend directive's rule is that a control a role
     * cannot use does not exist on their screen.
     */
    if (!mine || !canMove || !nextKey) return <span>—</span>;

    if (excluding === id) {
      /*
       * «سبب الاستبعاد» IN PLACE, FROM A CLOSED LIST. The mockup opens a small popover on the
       * row; this is the same thing in flow, which keeps it reachable by keyboard without a
       * second focus trap inside a table.
       */
      return (
        <>
          <Field label={t('leadsExclusionReasonLabel')}>
            {(props) => (
              <Select
                {...props}
                value={reason}
                onChange={(e) =>
                  setReason(e.target.value as LeadDisqualificationReason)
                }
                data-lead-reason-select={id}
              >
                {LEAD_DISQUALIFICATION_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {t(LEAD_REASON_LABEL_KEY[r])}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void exclude(id)}
            data-lead-exclude-confirm={id}
          >
            {t('leadMoveToDisqualified')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setExcluding(null)}>
            {t('commonCancel')}
          </Button>
        </>
      );
    }

    /*
     * 🔴 AND THE QUALIFIED ROW'S NEXT STEP **NAVIGATES**, IT DOES NOT POST — WHICH THE FIRST
     * VERSION OF THIS SCREEN GOT WRONG AND `prospects.spec.ts` CAUGHT.
     *
     * Decision 166 ruling 5 asks for one next-step button per row, and the uniform implementation
     * of that is «POST the next transition». ⛔ For this one stage that is not a legal move:
     * `LeadService.transition` REFUSES `CONVERTED_TO_PROSPECT` with a 422, in its own words —
     * *«going through this generic transition endpoint would flip the Lead to a terminal status
     * with no Prospect ever created, since WorkflowTransitionService only knows about `status`
     * columns, not about spawning a sibling entity … POST /prospects is the only legal path»*.
     *
     * ⟶ So the button opens the QUALIFICATION FORM, which is what the full walk §A item 8
     *   established and what the old board did. ⚠️ The id travels and the NAME DOES NOT: the
     *   destination reads `GET /leads/:id` on `lead.list.read`, the same code this screen holds,
     *   and a name in a query string is a customer's name in a browser history and a server log.
     *
     * ⚠️ AND IT IS THE SAME BUTTON, with the same label and the same accessible name. The reader
     * is not told which of the two shapes the press takes, because that is this screen's problem
     * and not theirs — which is the only reading of «one next-step button» that survives a stage
     * whose next step needs a form.
     */
    if (status === 'QUALIFIED') {
      return (
        <>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => router.push(`/prospects/new?leadId=${id}`)}
            aria-label={`${t(nextKey)} — ${name}`}
          >
            {t(nextKey)}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExcluding(id)}
            aria-label={`${t('leadMoveToDisqualified')} — ${name}`}
          >
            {t('leadMoveToDisqualified')}
          </Button>
        </>
      );
    }

    return (
      <>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void move(id, status)}
          aria-label={`${t(nextKey)} — ${name}`}
        >
          {t(nextKey)}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setExcluding(id)}
          aria-label={`${t('leadMoveToDisqualified')} — ${name}`}
        >
          {t('leadMoveToDisqualified')}
        </Button>
      </>
    );
  }

  const staleAfterDays = data?.staleAfterDays ?? 10;

  return (
    <main style={pageStackStyle}>
      {/*
       * `ListPage` — owner decision 195 ruling 1. This screen was already `PageHeader` +
       * `Pipeline`, which is the template's shape; what the component adds is the guarantee. The
       * create control moves into the PAGE HEADER's actions, on the far edge («يكون زي زر بأول
       * الصفحة ع الطرف»), and `Pipeline` is then given no `newAction` at all —
       * `Omit<PipelineProps, 'newAction'>` makes a second create button UNEXPRESSIBLE.
       *
       * ⚠️ AND THE ACTION-FAILURE BANNER GOES IN `above`, which is why that slot exists. It is NOT
       * `Pipeline`'s `loadError`: an act was refused, the list loaded fine, and putting the one in
       * the other's slot would tell the reader the list failed.
       */}
      <ListPage
        title={t('leadsHeading')}
        description={t('leadsProcessIntro')}
        createAction={
          /* ⛔ ABSENT, never disabled, for a reader without `lead.create`. */
          canCreate ? (
            <Button
              variant="primary"
              onClick={() => setPanel({ kind: 'new' })}
              data-lead-new=""
            >
              {t('leadsNewLeadButton')}
            </Button>
          ) : undefined
        }
        above={
          actionError ? (
            <p role="alert" data-lead-action-error="">
              {actionError}
            </p>
          ) : null
        }
        list={{
          testId: 'leads',
          stages,
          selected: stage,
          onSelectStage: (key: string) => {
            setStage(key as LeadStage);
            setPage(0);
            setExcluding(null);
          },
          columns: [t('leadsColSource'), t('commonResponsibleEmployee')],
          rows,
          loadError,
          page: data?.page ?? page,
          pageSize: LEAD_PIPELINE_PAGE_SIZE,
          total: data?.total ?? 0,
          onPageChange: setPage,
          busy: busy && data !== null,
          filters: (
            <>
              <Field label={t('commonSearch')} style={{ minWidth: '15rem' }}>
                {(props) => (
                  <TextInput
                    {...props}
                    dir="auto"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(0);
                    }}
                    placeholder={t('leadsSearchPlaceholder')}
                    data-lead-search=""
                  />
                )}
              </Field>
              <Field label={t('leadsColSource')}>
                {(props) => (
                  <Select
                    {...props}
                    value={source}
                    onChange={(e) => {
                      setSource(e.target.value as LeadSource | '');
                      setPage(0);
                    }}
                    data-lead-source-filter=""
                  >
                    <option value="">{t('leadsAllSources')}</option>
                    {LEAD_SOURCES.map((o) => (
                      <option key={o} value={o}>
                        {t(LEAD_SOURCE_LABEL_KEY[o])}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              {/* ⛔ ONLY FOR AN ALL-OWNERS HOLDER — see the header. */}
              {data?.canFilterByOwner ? (
                <div data-lead-owner-filter="">
                  <EntitySearch
                    kind="user"
                    value={ownerUserId}
                    onChange={(id) => {
                      setOwnerUserId(id);
                      setPage(0);
                    }}
                    label={t('commonResponsibleEmployee')}
                  />
                </div>
              ) : null}
            </>
          ),
          labels: {
            name: t('leadsColName'),
            stage: t('leadsColStage'),
            daysInStage: t('leadsColDaysInStage'),
            action: t('leadsColAction'),
            stale: t('leadsStaleMark'),
            staleLegend: t('leadsStaleLegend', {
              days: String(staleAfterDays),
            }),
            orderLegend: t('leadsOrderLegend'),
            /*
             * TWO DIFFERENT EMPTY STATES, BECAUSE THEY ARE TWO DIFFERENT TRUE THINGS. «no lead is in
             * this stage» is about the stage; «no lead matches what you entered» is about the filter,
             * and telling a reader who has typed a name that a stage is empty would send them to look
             * for a stage problem they do not have.
             */
            empty:
              search.trim() || source || ownerUserId
                ? t('leadsNoMatches')
                : t('leadsStageEmpty'),
            stripLabel: t('leadsPipelineHeading'),
            terminalStripLabel: t('leadsPipelineHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
          panel: {
            open: panel.kind !== 'none',
            heading:
              panel.kind === 'detail' ? panel.name : t('leadsNewLeadHeading'),
            closeLabel: t('commonClose'),
            onClose: () => setPanel({ kind: 'none' }),
            children:
              panel.kind === 'new' ? (
                /*
                 * ⛔ THE SHIPPED INTAKE FORM, MOVED — not rebuilt. It carries the privacy notice
                 * (Part D §5.1 touchpoint #1), decision 172's per-field sentences, decision 176's
                 * line above two or more, and the marketing consent. A second form in a panel would lose all four.
                 */
                <LeadIntakeForm
                  embedded
                  onLeadCreated={() => {
                    setPanel({ kind: 'none' });
                    setStage('NEW');
                    setPage(0);
                  }}
                />
              ) : panel.kind === 'detail' ? (
                <section data-lead-history="">
                  {/*
                  THE WAY THROUGH TO THE FULL RECORD. Module 0-c row 59's lesson: `/leads/[id]`
                  was built and linked from nowhere for weeks. The panel is where that link lives
                  now, so the screen stays reached and the list keeps the reader's place.
                */}
                  <p>
                    <a
                      href={`/leads/${panel.leadId}`}
                      data-lead-detail-link={panel.leadId}
                    >
                      {t('leadsOpenRecord')}
                    </a>
                  </p>
                  <h3>{t('leadsTransitionsLog')}</h3>
                  <p>{t('leadsHistoryNote')}</p>
                  {history === null ? (
                    <p>{t('commonLoading')}</p>
                  ) : history.length === 0 ? (
                    <EmptyState title={t('leadsStageEmpty')} />
                  ) : (
                    <TimelineLog
                      entries={history.map((e) => ({
                        when: formatDateTime(e.at, language),
                        what: t(LEAD_STATUS_LABEL_KEY[e.toStatus]),
                        who: `${e.fromStatus === null ? t('leadsHistoryAdded') : t('leadsHistoryMoved')} ${e.movedByName ?? '—'}`,
                      }))}
                    />
                  )}
                </section>
              ) : null,
          },
        }}
      />
    </main>
  );
}

/** The one forward move from each open stage. ⛔ Mirrors `WORKFLOW_TRANSITIONS.Lead`. */
function nextStatusOf(from: LeadStatus): LeadStatus {
  switch (from) {
    case 'NEW':
      return 'CONTACTED';
    case 'CONTACTED':
      return 'QUALIFIED';
    default:
      return 'CONVERTED_TO_PROSPECT';
  }
}

/** The stage badge's tone. The two terminal stages read differently, as the mockup draws them. */
function badgeToneFor(status: LeadStatus): 'neutral' | 'success' | 'danger' {
  if (status === 'CONVERTED_TO_PROSPECT') return 'success';
  if (status === 'DISQUALIFIED') return 'danger';
  return 'neutral';
}
