'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ENUM_LABEL,
  isDeclaredTransactionPattern,
} from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
/*
 * ⚠️ THE THREE ROW WRITES AND THE PATTERN LIST MOVED WITH THE CONTROLS THAT USE THEM — they
 * are `AlertControls`' imports now. eslint is what names a stale one.
 */
import {
  TRANSACTION_MONITORING_PATTERN_TYPES,
  createTransactionMonitoringAlert,
  listTransactionMonitoringAlerts,
  runTransactionMonitoringSweep,
  type TransactionMonitoringAlert,
} from '../../../lib/compliance-risk/transaction-monitoring-api';
import { ApiError } from '../../../lib/auth/api-client';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { ActionStatus, Button } from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import {
  AlertRowActions,
  NewAlertForm,
} from '../../../components/compliance/AlertControls';
import { machineTextStyle } from '../../../components/compliance/audit-finding.styles';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';


export default function TransactionMonitoringPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canMonitor = hasPermission(user, 'aml.alert.open');
  const canClose = hasPermission(user, 'aml.alert.close');
  const canEscalate = hasPermission(user, 'aml.escalate');

  const [rows, setRows] = useState<TransactionMonitoringAlert[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sweepMessage, setSweepMessage] = useState<string | null>(null);

  const [customerId, setCustomerId] = useState('');
  const [patternType, setPatternType] = useState<string>(
    TRANSACTION_MONITORING_PATTERN_TYPES[4], // 'other'
  );
  const [detailText, setDetailText] = useState('');
  const [panelOpen, setPanelOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await listTransactionMonitoringAlerts());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'tmRefusalAct', 'aml.alert.open')
          : actionErrorText(err, t, 'tmLoadError'),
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
        actionErrorText(err, t, 'tmActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  /*
   * ⚠️ NO `FormEvent`: `components/ui/Form.tsx` prevents the browser's submit for every submit
   * now, so a handler taking an event only to prevent it is a handler the next caller writes
   * without one — which three shipped screens already had.
   */
  async function submit() {
    await run(async () => {
      await createTransactionMonitoringAlert({
        customerId: customerId.trim() || undefined,
        patternType,
        detailText: detailText.trim() || undefined,
      });
      setCustomerId('');
      setDetailText('');
      setPanelOpen(false);
    });
  }

  async function sweep() {
    setSweepMessage(null);
    await run(async () => {
      const result = await runTransactionMonitoringSweep();
      setSweepMessage(
        t('tmSweepSummary', {
          scanned: result.scanned,
          created: result.created,
          skipped: result.skippedExisting,
          failed: result.failed,
        }),
      );
    });
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        * `ListPage` — owner decision 195 ruling 1, on a STAGE-LESS alert queue.
        *
        * ## 🔴 THE LOG FORM AND THE SWEEP BUTTON WERE BOTH ABOVE THE QUEUE
        *
        * A three-control `<form>` in its own `maxWidth: 30rem` grid, then a bare sweep button,
        * then the sweep's own message — so an AML officer opening the queue to see what had been
        * detected met the form for logging something by hand. ⟶ The queue comes first, «تسجيل
        * تنبيه» opens the form in the row panel, and the sweep is a second header action.
        *
        * ⚠️ AND THE SWEEP IS THE HEADER'S, NOT THE PANEL'S, because it is not a create: it runs
        * the detector over the book and writes whatever it finds. Putting it behind the same panel
        * as the manual log would say they are two ways of doing one thing.
        *
        * ⚠️ AND ITS MESSAGE IS `ActionStatus`, where it was a `<p>` faded with `opacity: 0.75` —
        * the sentence reporting how many alerts a sweep raised, made the least legible thing on
        * the screen.
        */}
      <ListPage
        title={t('tmHeading')}
        description={t('tmIntro')}
        createAction={
          canMonitor ? (
            <>
              <Button onClick={() => setPanelOpen(true)} data-testid="tm-new">
                {t('tmLogButton')}
              </Button>
              <Button
                variant="secondary"
                loading={busy}
                onClick={() => void sweep()}
              >
                {t('tmRunSweepButton')}
              </Button>
            </>
          ) : null
        }
        above={
          <ActionStatus
            outcome={sweepMessage ?? undefined}
            error={actionError ?? undefined}
            testId="tm-action"
          />
        }
        list={{
          testId: 'transaction-monitoring',
          stages: [],
          selected: '',
          onSelectStage: () => undefined,
          columns: [
            t('tmPatternLabel'),
            t('tmColStatus'),
            t('tmColEscalated'),
            t('tmColReported'),
            t('tmColDetected'),
          ],
          rows:
            rows === null
              ? null
              : rows.map((r) => ({
                  id: r.id,
                  /*
                   * RULE 2 — the customer's NAME, resolved by the api. This rendered eight
                   * characters of a uuid, which on an AML queue is the one column the screen is
                   * about: an officer could not tell two alerts apart. The absence word is the
                   * real absent case — an alert raised against a pattern with no single customer
                   * behind it — and NOT a name the api failed to send.
                   */
                  name: r.customerName ?? t('commonNameNotResolved'),
                  cells: [
                    /*
                     * Decision 59 — and the vocabulary cost NOTHING: all five
                     * `TransactionMonitoringPattern` labels have shipped in both languages for
                     * months, and this cell rendered `third_party_payment_source` at an Arabic
                     * reader on an AML alert queue regardless.
                     *
                     * BUT NOT A TOTAL MAP, because this one genuinely is not closed:
                     * `patternType` is a free `String` in the database whose five values live only
                     * in a schema doc comment, so a sixth is representable TODAY and
                     * `ENUM_LABEL.TransactionMonitoringPattern[x]` would be `undefined` for it.
                     * `t(undefined)` is the notification-bell defect — an AML alert with no words
                     * at all. So it takes OWNER DECISION 49's declared fallback: narrowed by a
                     * type predicate, and the unlisted case rendered AS STORED in monospace under
                     * its own tooltip, visibly machine text rather than dressed up as a name.
                     * `/audit-trail`'s `entityType` is the worked example and this follows it
                     * exactly, down to the two custom properties.
                     */
                    isDeclaredTransactionPattern(r.patternType) ? (
                      t(ENUM_LABEL.TransactionMonitoringPattern[r.patternType])
                    ) : (
                      <span
                        key="pattern"
                        title={t('tmPatternUnlabelled')}
                        style={machineTextStyle}
                      >
                        {r.patternType}
                      </span>
                    ),
                    t(ENUM_LABEL.TransactionMonitoringStatus[r.status]),
                    r.escalatedToSuspiciousActivity ? t('commonYes') : t('commonNo'),
                    r.reportedToAuthorityAt ? t('commonYes') : t('commonNo'),
                    formatDate(r.detectedAt, language),
                  ],
                  action:
                    (canClose || canEscalate) && !r.isClosed ? (
                      <AlertRowActions
                        alert={r}
                        busy={busy}
                        run={run}
                        canClose={canClose}
                        canEscalate={canEscalate}
                      />
                    ) : undefined,
                })),
          loadError,
          /* ⚠️ ONE PAGE, STATED: `GET /transaction-monitoring` returns the array. */
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          panel: {
            open: panelOpen,
            heading: t('tmLogButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <NewAlertForm
                customerId={customerId}
                onCustomerId={setCustomerId}
                patternType={patternType}
                onPatternType={setPatternType}
                detailText={detailText}
                onDetailText={setDetailText}
                busy={busy}
                onSubmit={() => void submit()}
              />
            ),
          },
          labels: {
            name: t('tmColCustomer'),
            /* ⛔ NO `stage` AND NO `daysInStage`: an alert's progress is the three yes/no columns
               — escalated, reported, closed — and the api records no stage-entry timestamp. */
            action: canClose || canEscalate ? t('tmColAction') : undefined,
            empty: t('tmNone'),
            stripLabel: t('tmHeading'),
            terminalStripLabel: t('tmHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('tmLoading'),
          },
        }}
      />
    </main>
  );
}
