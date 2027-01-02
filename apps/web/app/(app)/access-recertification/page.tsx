'use client';

import { Ltr } from '../../../components/ui/Ltr';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { Button, ErrorState, PageHeader, Tabs } from '../../../components/ui';
import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  listMyRecertificationItems,
  type RecertificationDecisionResult,
  type RecertificationItem,
} from '../../../lib/access-recertification/access-recertification-api';
import { isPermissionRefused } from '../../../lib/auth/api-client';
import { StartCyclePanel } from '../../../components/access-recertification/StartCyclePanel';
import {
  RecertificationDecisionCell,
  RecertificationRoles,
} from '../../../components/access-recertification/RecertificationItemsTable';
import { CyclesTab } from '../../../components/access-recertification/CyclesTab';
import { ListPage } from '../../../components/templates';
import { hasPermission } from '../../../lib/auth/permissions';
import { AdminAccessRecord } from '../../../components/access-recertification/AdminAccessRecord';
import { useLanguage } from '../../../lib/i18n/language-context';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

// Roles the seeded permission grid grants `access-recertification.cycle.start`
// to (packages/db/prisma/seed-data/permissions.ts) — a client-side hint only,
// so the t('acrStartCycleButton') form isn't offered to someone who'll just get a 403.
// The backend remains the sole source of truth.

export default function AccessRecertificationPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const askedTab = useSearchParams().get('tab');

  const [items, setItems] = useState<RecertificationItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const loadItems = useCallback(async () => {
    // Item 37: guarded HERE rather than at the effect, because `StartCyclePanel`'s
    // `onCycleStarted` calls this too — a cycle-starter who reviews nothing would otherwise fire
    // the certain-403 read the moment they opened a cycle.
    if (!user || !hasPermission(user, 'access-recertification.review')) return;
    try {
      const result = await listMyRecertificationItems();
      setItems(result);
      setLoadError(null);
    } catch (err) {
      setLoadError(
        isPermissionRefused(err)
          ? permissionRefusal(t, 'acrRefusalAct', 'access-recertification.review')
          : actionErrorText(err, t, 'acrLoadError'),
      );
    }
  }, [t, user]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await loadItems();
    })();
  }, [user, loadItems, t]);

  if (isLoading || !user) return null;

  const canStartCycle = hasPermission(user, 'access-recertification.cycle.start');
  /*
   * 🔴 OWNER DECISION 191 — closure B item 37 (§R7-1): «قسم «قائمة المراجعة الخاصة بك» يظهر لمن
   * لا يراجع».
   *
   * The queue section rendered for EVERY visitor, and the two sections above it were already
   * gated on `canStartCycle`. So somebody who may open a cycle but reviews nothing got a heading
   * calling the list THEIRS, with a permission refusal underneath it — a control a role cannot
   * use, on their screen, which `docs/frontend-ux-directive.md` §1 forbids by name.
   *
   * ⚠️ AND THE FETCH WAS THE WORSE HALF: `listMyRecertificationItems()` ran unconditionally, so
   * every page load by a non-reviewer sent a request certain to 403 and then rendered the refusal
   * it earned. The gate goes on the READ as well as the section, or the refusal branch is still
   * reachable and the request is still sent.
   */
  const canReview = hasPermission(user, 'access-recertification.review');

  // The cycles and their closing: whoever keeps the privacy rounds closes them, and whoever starts them sees them.
  const canClose = hasPermission(user, 'privacy-round.record');
  const seesQueue = canReview || canStartCycle;
  const seesCycles = canStartCycle || canClose;
  const tabs =
    seesQueue && seesCycles ? (
      <Tabs
        label={t('acrHeading')}
        active={askedTab === 'cycles' ? 'cycles' : 'queue'}
        onSelect={(next) => {
          const url = new URL(window.location.href);
          url.searchParams.set('tab', next);
          window.history.replaceState(null, '', url);
        }}
        tabs={[
          { key: 'queue', label: t('acrQueueHeading'), count: null },
          { key: 'cycles', label: t('c1rReviews'), count: null },
        ]}
      />
    ) : null;

  if (seesCycles && (askedTab === 'cycles' || !seesQueue)) {
    return (
      <main style={pageStackStyle}>
        <PageHeader title={t('acrHeading')} description={t('acrIntro')} />
        {tabs}
        <CyclesTab canClose={canClose} />
      </main>
    );
  }

  function handleItemDecided(result: RecertificationDecisionResult) {
    // Only patch the fields the decision endpoint actually returns — it's
    // the raw AccessRecertificationItem, not the enriched GET .../items
    // shape, so replacing the whole row here would wipe subjectFullName/
    // subjectRoles/etc. and crash the next render.
    setItems((prev) =>
      prev
        ? prev.map((i) =>
            i.id === result.id ? { ...i, decision: result.decision, reviewedAt: result.reviewedAt } : i,
          )
        : prev,
    );
  }

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS review queue.
        *
        * ## 🔴 THE QUEUE WAS THIRD ON THE PAGE AND WAS A RAW `<table>`
        *
        * Two gated panels came first — starting a cycle, and the administrator-access record — and
        * only below them, under an `<h2>` the page drew itself, the list of people this reviewer
        * has to decide about. ⟶ The queue IS the list; «بدء دورة» opens the cycle form in the row
        * panel, and the administrator record is a second header action.
        *
        * ⚠️ AND BOTH REMAIN GATED ON `cycle.start`, WHICH IS THE SAME ROUTE'S PERMISSION:
        * `access-recertification.cycle.start` gates both `POST /cycles` and
        * `GET /cycles/:id/admin-items`. Whoever opens a cycle is who has to be able to show the
        * administrator accounts were covered by it.
        *
        * ## 🔴 ITEM 37 IS UNCHANGED AND IS WHY `labels.name` IS CONDITIONAL
        *
        * «قائمة المراجعة الخاصة بك» IS THE REVIEWER'S, so the queue renders for a reviewer and for
        * nobody else — the heading claims the list belongs to the reader, and showing it to
        * somebody who reviews nothing made that claim false and then explained itself with a
        * refusal.
        *
        * ⚠️ THREE READERS, NOT TWO, because this screen's permission set is an ANY-OF:
        *
        *   holds `review`            ⟶ the queue; the list really is theirs
        *   holds `cycle.start` ONLY  ⟶ no queue (ITEM 37), and their two controls are in the header
        *   holds NEITHER             ⟶ the refusal below
        *
        * The third reader gets no sidebar link and arrives by typing the URL, so they are not owed
        * a review list — but they ARE owed a reason, which is the permission-refusal state of the
        * four. ⛔ ONE CODE NAMED, NOT BOTH: this screen's subject is reviewing, and
        * `permissionRefusalAnyOf` would list both codes in one parenthesis — a reader with neither
        * is not helped by being told there are two ways in.
        */}
      <ListPage
        title={t('acrHeading')}
        description={t('acrIntro')}
        createAction={
          canStartCycle ? (
            <>
              <Button onClick={() => setPanelOpen(true)} data-testid="acr-new">
                {t('acrStartCycleButton')}
              </Button>
            </>
          ) : null
        }
        above={
          <>
            {tabs}
            {/*
              ⚠️ THE ADMINISTRATOR RECORD RENDERS WHENEVER THE READER MAY OPEN A CYCLE, which is
              where it shipped — and the first version of this conversion put it behind a header
              control instead. The measurement reversed that: one of this screen's three readers
              holds `cycle.start` and NOT `review`, so they get no queue, and behind a button their
              screen would open with nothing on it.

              ⛔ It is also not a side panel: it is EVIDENCE read beside the queue, and a panel
              would put it over the list it is evidence about.
            */}
            {canStartCycle ? <AdminAccessRecord /> : null}
            {canReview || canStartCycle ? null : (
              <ErrorState
                title={permissionRefusal(
                  t,
                  'acrRefusalAct',
                  'access-recertification.review',
                )}
              />
            )}
          </>
        }
        list={
          canReview
            ? {
                testId: 'recertification-items',
                stages: [],
                selected: '',
                onSelectStage: () => undefined,
                columns: [
                  t('acrCurrentRoles'),
                  t('acrColCycle'),
                  t('acrStatusDecision'),
                ],
                rows:
                  items === null
                    ? null
                    : items.map((item) => ({
                        id: item.id,
                        name: item.subjectFullName,
                        /*
                         * 🔴 THE E-MAIL IS THE `meta` LINE AND IS NO LONGER FADED. It was
                         * `opacity: 0.75` — the one line telling a reviewer WHICH person's access
                         * they are about to confirm or revoke, made the faintest thing in the row.
                         */
                        meta: <Ltr>{item.subjectEmail}</Ltr>,
                        cells: [
                          <RecertificationRoles key="roles" item={item} />,
                          item.cycleLabel,
                          <RecertificationDecisionCell
                            key="decision"
                            item={item}
                            onItemDecided={handleItemDecided}
                          />,
                        ],
                      })),
                loadError,
                /* ⚠️ ONE PAGE, STATED: the route returns this reviewer's whole queue. */
                page: 0,
                pageSize: items?.length ?? 0,
                total: items?.length ?? 0,
                onPageChange: () => undefined,
                panel: {
                  open: panelOpen,
                  heading: t('acrStartCycleButton'),
                  closeLabel: t('commonClose'),
                  onClose: () => setPanelOpen(false),
                  children: (
                    <StartCyclePanel
                      onCycleStarted={() => {
                        setPanelOpen(false);
                        void loadItems();
                      }}
                    />
                  ),
                },
                labels: {
                  name: t('acrColSubject'),
                  /* ⛔ NO `stage`, NO `daysInStage` AND NO `action`: an item is decided or it is
                     not, and the DECISION column holds both the tag and the three acts — they
                     belong together because the tag is what replaces them. */
                  empty: t('acrNone'),
                  stripLabel: t('acrQueueHeading'),
                  terminalStripLabel: t('acrQueueHeading'),
                  stageStates: {
                    done: t('commonStageDone'),
                    current: t('commonStageCurrent'),
                    todo: t('commonStageTodo'),
                  },
                  busy: t('acrLoading'),
                }
              }
            : /*
               * ⚠️ A READER WHO REVIEWS NOTHING GETS NO LIST AT ALL — item 37 — and `Pipeline`
               * cannot express «no list», so the EMPTY shape is passed with its sentence being
               * this screen's own absence word. ⛔ Their two controls are in the header above and
               * the administrator record opens there, so the screen is not blank for them.
               */
              {
                testId: 'recertification-items',
                stages: [],
                selected: '',
                onSelectStage: () => undefined,
                columns: [],
                rows: [],
                page: 0,
                pageSize: 0,
                total: 0,
                onPageChange: () => undefined,
                panel: {
                  open: panelOpen,
                  heading: t('acrStartCycleButton'),
                  closeLabel: t('commonClose'),
                  onClose: () => setPanelOpen(false),
                  children: (
                    <StartCyclePanel
                      onCycleStarted={() => {
                        setPanelOpen(false);
                        void loadItems();
                      }}
                    />
                  ),
                },
                labels: {
                  name: t('acrColSubject'),
                  empty: t('acrNone'),
                  stripLabel: t('acrQueueHeading'),
                  terminalStripLabel: t('acrQueueHeading'),
                  stageStates: {
                    done: t('commonStageDone'),
                    current: t('commonStageCurrent'),
                    todo: t('commonStageTodo'),
                  },
                  busy: t('acrLoading'),
                }
              }
        }
      />
    </main>
  );
}
