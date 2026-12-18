'use client';

import { useCallback, useEffect, useState } from 'react';
import { EntitySearch } from '../../../components/ui/EntitySearch';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  RETENTION_CASE_REASONS,
  closeRetentionCase,
  createRetentionCase,
  listRetentionCases,
  runRetentionSweep,
  type RetentionCase,
} from '../../../lib/customer-service/retention-case-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  Button,
  ErrorState,
  Field,
  Select,
  Form,
} from '../../../components/ui';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { ListPage } from '../../../components/templates';
import { pageStackStyle } from '../../../components/lead/lead.styles';
import { hasPermission } from '../../../lib/auth/permissions';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import type { TranslationKey } from '../../../lib/i18n/translations';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';

const REASON_LABEL_KEY: Record<string, TranslationKey> = {
  renewal_inactivity: 'retReasonRenewalInactivity',
  lapse_risk: 'retReasonLapseRisk',
};
const STATUS_LABEL_KEY: Record<string, TranslationKey> = {
  open: 'retStatusOpen',
  closed: 'retStatusClosed',
};


/*
 * 🔴 §5 — THIS SCREEN IS A قائمة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 */
export default function RetentionCasesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canManage = hasPermission(user, 'retention-case.manage');

  const [rows, setRows] = useState<RetentionCase[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [sweepMessage, setSweepMessage] = useState<string | null>(null);

  const [customerId, setCustomerId] = useState('');
  const [reason, setReason] = useState<string>(RETENTION_CASE_REASONS[0]);

  const load = useCallback(async () => {
    try {
      setRows(await listRetentionCases());
      setLoadError(null);
    } catch (err) {
      setRows(null);
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'retRefusalAct', 'retention-case.manage')
          : actionErrorText(err, t, 'retLoadError'),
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
        actionErrorText(err, t, 'retActionError'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    await run(async () => {
      await createRetentionCase({ customerId: customerId.trim(), reason });
      setCustomerId('');
      setPanelOpen(false);
    });
  }

  async function sweep() {
    setSweepMessage(null);
    await run(async () => {
      const result = await runRetentionSweep();
      setSweepMessage(
        t('retScanSummary', {
          scanned: result.scanned,
          inactivity: result.openedRenewalInactivity,
          lapse: result.openedLapseRisk,
          failed: result.failed,
        }),
      );
    });
  }

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <ListPage
        title={t('retHeading')}
        description={t('retIntro')}
        createAction={
          canManage ? (
            <Button onClick={() => setPanelOpen(true)} data-new-retention-case="">
              {t('retOpenButton')}
            </Button>
          ) : null
        }
        above={
          <>
            {actionError ? <ErrorState title={actionError} /> : null}
            {sweepMessage ? (
              /*
               * ⚠️ `--ink-secondary` RATHER THAN `opacity: 0.75`. This is the only report the
               * sweep makes, and muting it by opacity dims it against whatever is behind it
               * instead of naming a colour the design system owns — `check:opacity-muting`'s
               * own subject, at a budget that may only fall.
               */
              <p role="status" style={retSweepMessageStyle}>
                {sweepMessage}
              </p>
            ) : null}
          </>
        }
        list={{
          stages: [],
          selected: PIPELINE_ALL_OPEN,
          onSelectStage: () => undefined,
          columns: [t('retColReason'), t('retColStatus'), t('retColOpened')],
          rows:
            rows?.map((r) => ({
              id: r.id,
              /* RULE 2 — the name, never the id. */
              name: r.customerName,
              cells: [
                REASON_LABEL_KEY[r.reason] ? t(REASON_LABEL_KEY[r.reason]) : r.reason,
                STATUS_LABEL_KEY[r.status] ? t(STATUS_LABEL_KEY[r.status]) : r.status,
                formatDate(r.createdAt, language),
              ],
              action:
                canManage && !r.isClosed ? (
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => void run(() => closeRetentionCase(r.id))}
                  >
                    {t('retCloseButton')}
                  </Button>
                ) : undefined,
            })) ?? null,
          loadError,
          page: 0,
          pageSize: rows?.length ?? 0,
          total: rows?.length ?? 0,
          onPageChange: () => undefined,
          filters: canManage ? (
            /*
             * ⚠️ THE SWEEP IS A CONTROL OVER THE LIST, NOT A SECOND CREATE BUTTON. `createAction`
             * is the one named create control (195/2); detecting cases that should be open is an
             * act on the list below, so it sits on the list's own control line.
             */
            <Button variant="ghost" disabled={busy} onClick={() => void sweep()}>
              {t('retSweepButton')}
            </Button>
          ) : undefined,
          labels: {
            name: t('retColCustomer'),
            action: t('retColAction'),
            empty: t('retNone'),
            stripLabel: t('retHeading'),
            terminalStripLabel: t('retHeading'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('retLoading'),
          },
          panel: {
            open: panelOpen,
            heading: t('retOpenButton'),
            closeLabel: t('commonClose'),
            onClose: () => setPanelOpen(false),
            children: (
              <Form
                labels={{ reason: t('retReasonLabel') }}
                onValidSubmit={submit} style={retPanelFormStyle}>
                <EntitySearch
                  kind="customer"
                  value={customerId}
                  onChange={setCustomerId}
                  label={t('retCustomerIdLabel')}
                  required
                />
                <Field label={t('retReasonLabel')} name="reason">
                  {(p) => (
                    <Select
                      {...p}
                      name="reason"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    >
                      {RETENTION_CASE_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {t(ENUM_LABEL.RetentionCaseReason[r])}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
                <Button type="submit" disabled={busy}>
                  {busy ? t('retSavingButton') : t('retOpenButton')}
                </Button>
              </Form>
            ),
          },
          testId: 'retention-cases',
        }}
      />
    </main>
  );
}

/** The panel's own column, and the sweep report's own colour. */
const retPanelFormStyle = { display: 'grid', gap: 'var(--space-3)' } as const;
const retSweepMessageStyle = { color: 'var(--ink-secondary)' } as const;
