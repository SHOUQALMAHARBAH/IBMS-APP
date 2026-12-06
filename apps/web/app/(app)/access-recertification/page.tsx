'use client';

import { pageStackStyle } from '../../../components/lead/lead.styles';
import {
  ErrorState,
  PageHeader,
  SkeletonList,
} from '../../../components/ui';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  listMyRecertificationItems,
  type RecertificationDecisionResult,
  type RecertificationItem,
} from '../../../lib/access-recertification/access-recertification-api';
import { ApiError } from '../../../lib/auth/api-client';
import { StartCyclePanel } from '../../../components/access-recertification/StartCyclePanel';
import { acrSectionStyle } from '../../../components/access-recertification/access-recertification.styles';
import { RecertificationItemsTable } from '../../../components/access-recertification/RecertificationItemsTable';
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

  const [items, setItems] = useState<RecertificationItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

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
        err instanceof ApiError && err.status === 403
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
      <PageHeader
        title={t('acrHeading')}
        description={t('acrIntro')}
      />

      {canStartCycle ? <StartCyclePanel onCycleStarted={() => void loadItems()} /> : null}

      {/*
        Gated on the SAME code as the start-cycle panel, because it is the same route's
        permission: `access-recertification.cycle.start` gates both POST /cycles and
        GET /cycles/:id/admin-items. Whoever opens a cycle is who has to be able to show the
        administrator accounts were covered by it.
      */}
      {canStartCycle ? <AdminAccessRecord /> : null}

      {/*
        🔴 ITEM 37 — «قائمة المراجعة الخاصة بك» IS THE REVIEWER'S, so it renders for a reviewer
        and for nobody else. The heading claims the list belongs to the reader; showing it to
        somebody who reviews nothing made that claim false and then explained itself with a
        refusal.

        ⚠️ A reader who holds NEITHER code still gets the page head and its intro, which is
        correct: the screen's own gate is what decides whether they arrive at all, and a page that
        renders only a title is a truthful answer to "you can see this screen and act on nothing
        in it" — the four-states rule's own empty case, not a blank.
      */}
      {canReview ? (
        <section style={acrSectionStyle}>
          <h2>{t('acrQueueHeading')}</h2>
          {items === null && !loadError ? <SkeletonList rows={4} label={t('acrLoading')} /> : null}
          {loadError ? (
            <ErrorState title={loadError} />
          ) : null}
          {items !== null && !loadError ? (
            <RecertificationItemsTable items={items} onItemDecided={handleItemDecided} />
          ) : null}
        </section>
      ) : canStartCycle ? null : (
        /*
         * ⚠️ THE THIRD READER, AND WHY THIS BRANCH EXISTS RATHER THAN A BLANK.
         *
         * This screen's permission set is an ANY-OF — `screen-permission-sets.generated.ts` lists
         * `cycle.start` and `review` — so there are THREE readers, not two, and item 37 is only
         * about the middle one:
         *
         *   holds `review`              -> the queue above; the list really is theirs
         *   holds `cycle.start` ONLY    -> no queue (ITEM 37), and their own two panels are above
         *   holds NEITHER               -> here
         *
         * The third reader gets no sidebar link and arrives by typing the URL, so they are not
         * owed a review list — but they ARE owed a reason, which is the permission-refusal state
         * of the four. Gating the section without this branch would have left them a page with a
         * heading and nothing under it, which reads as a broken screen rather than a refused one.
         *
         * ⛔ ONE CODE NAMED, NOT BOTH: this screen's subject is reviewing, and
         * `permissionRefusalAnyOf` would list both codes in one parenthesis — a reader with
         * neither is not helped by being told there are two ways in.
         */
        <section style={acrSectionStyle}>
          <ErrorState
            title={permissionRefusal(
              t,
              'acrRefusalAct',
              'access-recertification.review',
            )}
          />
        </section>
      )}
    </main>
  );
}
