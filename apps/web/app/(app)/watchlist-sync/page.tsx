'use client';

import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  getWatchlistSyncStatus,
  runRecurringScreeningBatch,
  runWatchlistSync,
  type WatchlistSyncRun,
} from '../../../lib/compliance-risk/watchlist-sync-api';
import { WatchlistGenerations } from '../../../components/compliance-risk/WatchlistGenerations';
import { ActionStatus } from '../../../components/ui';
import { ApiError } from '../../../lib/auth/api-client';
import {
  Button,
} from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDateTime } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';


export default function WatchlistSyncPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, tPlural, language } = useLanguage();
  const canManage = hasPermission(user, 'sanctions-pep.screen');

  const [runs, setRuns] = useState<WatchlistSyncRun[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRuns(await getWatchlistSyncStatus());
      setLoadError(null);
    } catch (err) {
      setRuns(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'wsRefusalAct', 'sanctions-pep.screen')
          : actionErrorText(err, t, 'wsLoadError'),
      );
    }
  }, [t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);
  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setActionError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setActionError(
        actionErrorText(err, t, 'wsActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function sync() {
    setMessage(null);
    await run(async () => {
      const outcomes = await runWatchlistSync();
      // A template literal hides raw enum values from any scan that looks at
      // JSX, which is how `OFAC_SDN: succeeded (19329 records)` survived the
      // sweep of the tables on this same screen.
      setMessage(
        outcomes
          .map((o) => {
            const source = t(ENUM_LABEL.WatchlistSource[o.source]);
            if (o.status === 'skipped') {
              return `${source}: ${t('shSyncAlreadyRunning')}`;
            }
            const head = `${source}: ${t(
              ENUM_LABEL.WatchlistSyncRunStatus[o.status],
            )}`;
            const count =
              o.recordCount !== undefined
                ? ` (${tPlural('wlsRecordsSynced', o.recordCount)})`
                : '';
            // The technical text is evidence and it is in the log and on the run's own row in
            // `/screening-health`; an Arabic reader is told what it means for the list.
            const error =
              o.status === 'failed' ? ` — ${t('shSyncDidNotFinish')}` : '';
            return `${head}${count}${error}`;
          })
          .join(' · '),
      );
    });
  }

  async function batch() {
    setMessage(null);
    await run(async () => {
      const result = await runRecurringScreeningBatch();
      setMessage(
        t('wsRescreenSummary', {
          screened: result.screened,
          hits: result.hits,
          failed: result.failed,
        }),
      );
    });
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS list. A sync run's `status` is
        * the outcome of a job that has already finished, not a position in a pipeline somebody
        * walks it along — so this list carries no stage strip, no stage column and no «days in
        * stage» figure, which `Pipeline` made optional in this same message for exactly this case.
        *
        * ⚠️ THE TWO ACTS GO IN THE HEADER, which is where `createAction` puts them — «زر بأول
        * الصفحة ع الطرف» — and they were two bare `<button>`s in a hand-spaced flex row.
        *
        * ⚠️ AND `ActionStatus` STAYS ABOVE THE LIST, in `above`. Its own header records why it
        * exists: the sync fetches two public lists with a 120-second timeout and two retries each,
        * so `disabled` alone left the screen silent for minutes. ⛔ It is NOT the list's
        * `loadError`: it reports an ACT, and the list loaded fine.
        */}
      <ListPage
        title={t('wsHeading')}
        description={t('wsIntro')}
        createAction={
          canManage ? (
            <>
              <Button
                variant="primary"
                loading={busy}
                onClick={() => void sync()}
                data-ws-sync=""
              >
                {t('wsSyncButton')}
              </Button>
              <Button variant="secondary" loading={busy} onClick={() => void batch()}>
                {t('wsRunBatchButton')}
              </Button>
            </>
          ) : null
        }
        above={
          <ActionStatus
            pending={busy ? t('commonWorking') : undefined}
            outcome={message ?? undefined}
            error={actionError ?? undefined}
            testId="ws-action"
          />
        }
        list={{
          testId: 'watchlist-runs',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('wsColStatus'),
            t('wsColRecords'),
            t('wsColStarted'),
            t('wsColCompleted'),
          ],
          rows:
            runs === null
              ? null
              : runs.map((r) => ({
                  id: r.id,
                  /* ⛔ NO `href` AND NO `onOpen`: a sync run has no record screen, and decision 182
                     ruling 6 is explicit that a name without a destination stays plain text rather
                     than becoming a control that refuses. */
                  name: t(ENUM_LABEL.WatchlistSource[r.source]),
                  cells: [
                    t(ENUM_LABEL.WatchlistSyncRunStatus[r.status]),
                    r.recordCount ?? t('commonEmptyField'),
                    formatDateTime(r.startedAt, language),
                    r.completedAt
                      ? formatDateTime(r.completedAt, language)
                      : t('commonEmptyField'),
                  ],
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /watchlist-sync-runs` returns the array, so the figures say
             «showing 1-N of N» truthfully rather than implying a second page. */
          page: 0,
          pageSize: runs?.length ?? 0,
          total: runs?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('wsColSource'),
            /* ⛔ NO `stage`, NO `daysInStage` AND NO `orderLegend` — see the note above. */
            action: t('leadsColAction'),
            empty: t('wsNone'),
            stripLabel: t('wsHeading'),
            terminalStripLabel: t('wsHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
          },
        }}
      />

      {/* The generations behind the runs above, and the way back to an earlier
        * one. Same permission as the rest of this screen (`sanctions-pep.screen`
        * gates all four routes), so no separate gate is needed — which is why
        * this is a section here rather than a screen of its own. */}
      <WatchlistGenerations />
    </main>
  );
}
