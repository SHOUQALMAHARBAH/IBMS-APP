'use client';

import { LtrOr } from '../../../components/ui/Ltr';
import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { lineDisplayName } from '../../../lib/i18n/names';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
/*
 * ⚠️ THE THREE WRITE CALLS AND THE TRANSITION MAP MOVED WITH THE CONTROLS THAT USE THEM — they
 * are `RenewalRowActions`' imports now.
 */
import {
  listRenewalCases,
  runRenewalSweep,
  type RenewalCase,
} from '../../../lib/renewal/renewal-api';
import { ApiError } from '../../../lib/auth/api-client';
import { ActionStatus, Button } from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { RenewalRowActions } from '../../../components/renewal/RenewalRowActions';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';


export default function RenewalCasesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();
  const isArabic = language === 'AR';
  const canManage = hasPermission(user, 'renewal.manage');

  const [rows, setRows] = useState<RenewalCase[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sweepMessage, setSweepMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listRenewalCases());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'renRefusalAct', 'renewal.read')
          : actionErrorText(err, t, 'renCouldNotLoadRenewalCases'),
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
        actionErrorText(err, t, 'renThatActionFailedTryAgain'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function sweep() {
    setSweepMessage(null);
    await run(async () => {
      const result = await runRenewalSweep();
      setSweepMessage(
        isArabic
          ? `تم فحص ${result.scanned} وثيقة — فُتحت ${result.opened} حالة تجديد، وتم تخطي ${result.skippedAlreadyOpen}، وفشلت ${result.failed}.`
          : t('renScanSummary', {
              scanned: result.scanned,
              opened: result.opened,
              skipped: result.skippedAlreadyOpen,
              failed: result.failed,
            }),
      );
    });
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1.
        *
        * ⚠️ THE SWEEP IS A HEADER ACTION, not a create: it opens renewal cases for every policy
        * inside the window, so putting it behind a create panel would say it is a way of making
        * ONE case. ⛔ And its result line was a `<p>` faded with `opacity: 0.75` — the sentence
        * saying how many cases a sweep opened, made the least legible thing on the screen, which
        * is the same defect `/transaction-monitoring` carried. `ActionStatus` now.
        *
        * ⛔ AND NO CREATE BUTTON AT ALL: this screen's own intro says a renewal case «opens
        * automatically», so there is no «+ new case» act to name.
        *
        * ⛔ NO STAGES, measured: `GET /renewal-cases` takes no status filter, and the allowed next
        * statuses are per CASE (`RENEWAL_NEXT_STATUSES[row.status]`) rather than a path this
        * screen walks — so a strip would promise a switch nothing answers.
        */}
      <ListPage
        title={t('renRenewalCases')}
        description={t('renARenewalCaseOpensAutomatically')}
        createAction={
          canManage ? (
            <Button
              variant="secondary"
              loading={busy}
              onClick={() => void sweep()}
              data-testid="renewal-sweep"
            >
              {t('renRunRenewalSweepNow')}
            </Button>
          ) : null
        }
        above={
          <ActionStatus
            outcome={sweepMessage ?? undefined}
            error={actionError ?? undefined}
            testId="renewal-action"
          />
        }
        list={{
          testId: 'renewal-cases',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('renPolicy'),
            t('renLine'),
            t('renExpires'),
            t('renStatus'),
            t('renLossRatio'),
            t('renReMarketing'),
          ],
          rows:
            rows === null
              ? null
              : rows.map((r) => ({
                  id: r.id,
                  name: r.customerLegalName,
                  cells: [
                    <LtrOr
                      key="policy"
                      value={r.policyNumber}
                      fallback={t('commonEmptyField')}
                    />,
                    /* 🔴 THE SERVICE SENDS THE ARABIC NOW — walk finding ن٦, closed on the live
                       run's own reading of this screen («Motor Fleet», «Public Liability»,
                       «Group Life»). The comment that stood here said wording it needed the
                       SERVICE to send `insuranceLineAr`, which was true and is what was done:
                       the join is the SHARED include, and all 32 seeded lines carry `nameAr`. */
                    lineDisplayName(r, language),
                    r.expiryDate
                      ? formatDate(r.expiryDate, language)
                      : t('commonEmptyField'),
                    t(ENUM_LABEL.RenewalStatus[r.status]),
                    r.lossRatio?.ratio ?? t('commonEmptyField'),
                    r.requiresRemarketing
                      ? t('renRequired')
                      : t('commonEmptyField'),
                  ],
                  action: (
                    <RenewalRowActions
                      row={r}
                      canManage={canManage}
                      busy={busy}
                      run={run}
                    />
                  ),
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /renewal-cases` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          labels: {
            name: t('renCustomer'),
            /* ⛔ NO `stage` AND NO `daysInStage` — see the note above. */
            action: t('renAction'),
            empty: t('renNoRenewalCasesNothingIs'),
            stripLabel: t('renRenewalCases'),
            terminalStripLabel: t('renRenewalCases'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('renLoading'),
          },
        }}
      />
    </main>
  );
}
