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
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  SkeletonList,
  Table,
  Td,
  Th,
  Tr,
} from '../../../components/ui';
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


export default function RetentionCasesPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const { t, language } = useLanguage();
  const canManage = hasPermission(user, 'retention-case.manage');

  const [rows, setRows] = useState<RetentionCase[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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
      <PageHeader
        title={t('retHeading')}
        description={t('retIntro')}
      />

      {canManage ? (
        <>
          <form
            onSubmit={submit}
            style={{
              margin: '1rem 0',
              display: 'grid',
              gap: 'var(--space-2)',
              maxWidth: '30rem',
            }}
          >
            <EntitySearch
            kind="customer"
              value={customerId}
              onChange={setCustomerId}
              label={t('retCustomerIdLabel')}
              required
            />
            <label
              style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}
            >
              {t('retReasonLabel')}
              <select
                aria-label={t('retReasonLabel')}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                {RETENTION_CASE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {t(ENUM_LABEL.RetentionCaseReason[r])}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" disabled={busy} style={{ marginTop: '0.3rem' }}>
              {busy ? t('retSavingButton') : t('retOpenButton')}
            </button>
          </form>
          <button type="button" disabled={busy} onClick={() => void sweep()}>
            {t('retSweepButton')}
          </button>
          {sweepMessage ? <p style={{ opacity: 0.75 }}>{sweepMessage}</p> : null}
        </>
      ) : null}

      {actionError ? (
        <ErrorState title={actionError} />
      ) : null}
      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {rows ? (
        rows.length === 0 ? (
          <EmptyState title={t('retNone')} />
        ) : (
          <Card padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>{t('retColCustomer')}</Th>
                  <Th>{t('retColReason')}</Th>
                  <Th>{t('retColStatus')}</Th>
                  <Th>{t('retColOpened')}</Th>
                  <Th>{t('retColAction')}</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <Tr key={r.id}>
                    {/* RULE 2 — the name, never the id. */}
                    <Td>
                      <bdi>{r.customerName}</bdi>
                    </Td>
                    <Td>
                      {REASON_LABEL_KEY[r.reason] ? t(REASON_LABEL_KEY[r.reason]) : r.reason}
                    </Td>
                    <Td>
                      {STATUS_LABEL_KEY[r.status] ? t(STATUS_LABEL_KEY[r.status]) : r.status}
                    </Td>
                    <Td>{formatDate(r.createdAt, language)}</Td>
                    <Td>
                      {canManage && !r.isClosed ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void run(() => closeRetentionCase(r.id))}
                        >
                          {t('retCloseButton')}
                        </button>
                      ) : null}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )
      ) : loadError ? null : (
        <SkeletonList rows={4} label={t('retLoading')} />
      )}
    </main>
  );
}
