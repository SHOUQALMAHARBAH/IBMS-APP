'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { hasAnyPermission, hasPermission } from '../../lib/auth/permissions';
import { useAuth } from '../../lib/auth/auth-context';
import {
  officeCustomerAgreed,
  officeIssuance,
  type ArrivedPolicy,
  type OfficeIssuance,
} from '../../lib/gate/gate-policy-office-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ltrIsolate } from '../../lib/i18n/bidi';
import {
  DOMAIN_REFUSAL_SENTENCE,
  isDomainRefusalCode,
} from '../../lib/i18n/domain-refusal';
import { formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  m6HeadingStyle,
  m6ListStyle,
  m6QuietStyle,
  m6RowStyle,
  m6StackStyle,
} from '../module6/module6.styles';
import { Button, Note } from '../ui';
import { OfficeReceivePanel } from './OfficeReceivePanel';
import { OfficeReturnPanel } from './OfficeReturnPanel';
import { OfficeStatedPolicy } from './OfficeStatedPolicy';

/** Who may read what the company issued — the codes of `GET /rfq-gate/rfq-insurers/:id/issuance`. */
const READS_ISSUANCE = ['rfq.read', 'rfq.insurer.update', 'policy.issue'];

/**
 * FROM THE CUSTOMER'S CHOICE TO A POLICY IN THE OFFICE (module 19 part 2 items 1, 3, 5 and 6), on the line of
 * the company that issues it. What waits for this office is said first; the policy opens under it.
 */
export function OfficeIssuancePart({
  rfqInsurerId,
  rfqId,
  reloadSignal,
  onChanged,
}: {
  rfqInsurerId: string;
  rfqId: string;
  reloadSignal: number;
  /** The line's state moved: its card reads itself again. */
  onChanged: () => Promise<void> | void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [view, setView] = useState<OfficeIssuance | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<'receive' | 'return' | null>(null);

  const mayRead = hasAnyPermission(user, READS_ISSUANCE);
  const load = useCallback(async () => {
    if (!mayRead) return;
    try {
      setView((await officeIssuance(rfqInsurerId)) ?? null);
      setLoadError(null);
    } catch (err) {
      setLoadError(actionErrorText(err, t, 'm19OiLoadError'));
    }
  }, [mayRead, rfqInsurerId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, reloadSignal]);

  if (loadError) return <p role="alert">{loadError}</p>;
  if (view === null) return null;

  const [latest, ...earlier] = view.policies;
  const arrived: ArrivedPolicy | null = latest?.arrived ? latest : null;
  const received = arrived?.acceptedAt ?? null;
  const returned = arrived?.returnedAt ?? null;
  const when = (at: string) => formatDateTime(at, language);

  async function agree(quotationId: string) {
    setBusy(true);
    setError(null);
    try {
      setView(await officeCustomerAgreed(quotationId));
      setSaid(t('m19OiAgreeSaved'));
      await onChanged();
    } catch (err) {
      setError(actionErrorText(err, t, 'm19OiAgreeError'));
    } finally {
      setBusy(false);
    }
  }

  async function finished(sentence: string) {
    setPanel(null);
    setSaid(sentence);
    await load();
    await onChanged();
  }

  const waitsFor = (code: string | null) =>
    code === null
      ? t('m19OiReceiveSaved')
      : `${t('m19OiInvoiceWaits', {
          السبب: t(
            isDomainRefusalCode(code)
              ? DOMAIN_REFUSAL_SENTENCE[code]
              : 'm19OiInvoiceUnknown',
          ),
        })} ${t('m19OiInvoiceWaitsWhere')}`;

  return (
    <section
      style={m6StackStyle}
      data-testid={`gate-issuance-${rfqInsurerId}`}
      data-state={view.state}
    >
      <h4 style={m6HeadingStyle}>{t('m19OiHeading')}</h4>

      {view.amendmentToAgreeTo !== null ? (
        <Note tone="warning" data-testid="gate-amendment-to-agree">
          <div style={m6StackStyle}>
            <strong>{t('m19OiAgreeTitle')}</strong>
            <span>{t('m19OiAgreeWhat')}</span>
            {hasPermission(user, 'client-decision.capture') ? (
              <Button
                variant="primary"
                disabled={busy}
                onClick={() => void agree(view.amendmentToAgreeTo ?? '')}
                data-testid="gate-customer-agreed"
              >
                {t('m19OiAgree')}
              </Button>
            ) : null}
          </div>
        </Note>
      ) : null}

      {latest === undefined ? (
        <p style={m6QuietStyle}>
          {t(
            view.state === 'ISSUANCE_PENDING'
              ? 'm19OiCompanyIsIssuing'
              : 'm19OiWaitsForCompany',
          )}
        </p>
      ) : null}

      {latest !== undefined && !latest.arrived ? (
        <p data-testid="gate-policy-on-its-way">
          {t('m19OiOnItsWay', {
            الرقم: ltrIsolate(latest.policyNumber),
            الوقت: when(latest.issuedAt),
          })}
        </p>
      ) : null}
      {latest !== undefined && latest.failedDeliveries.length > 0 ? (
        <Note
          tone={latest.arrived ? 'neutral' : 'warning'}
          data-testid="gate-failed-deliveries"
        >
          <ul style={m6ListStyle}>
            {latest.failedDeliveries.map((attempt) => (
              <li key={attempt.id}>
                {t('m19OiFailedDelivery', { الوقت: when(attempt.attemptedAt) })}
              </li>
            ))}
          </ul>
          {latest.arrived ? null : <p>{t('m19OiFailedWhat')}</p>}
        </Note>
      ) : null}

      {arrived !== null ? (
        <>
          {returned !== null ? (
            <Note tone="warning" data-testid="gate-policy-returned">
              {t('m19OiReturned', {
                الوقت: when(returned),
                السبب: arrived.returnReason ?? '',
              })}
            </Note>
          ) : received !== null ? (
            <p style={m6QuietStyle} data-testid="gate-policy-received">
              {t('m19OiReceived', { الوقت: when(received) })}
            </p>
          ) : (
            <Note tone="info" data-testid="gate-policy-arrived">
              {t('m19OiArrived')}
            </Note>
          )}
          <div style={m6RowStyle}>
            {view.canReceive && hasPermission(user, 'policy.issue') ? (
              <Button
                variant="primary"
                onClick={() => setPanel('receive')}
                data-testid="gate-receive"
              >
                {t('m19OiReceive')}
              </Button>
            ) : null}
            <Button
              aria-expanded={open}
              onClick={() => setOpen((now) => !now)}
              data-testid="gate-show-policy"
            >
              {t(open ? 'm19OiHidePolicy' : 'm19OiShowPolicy')}
            </Button>
            {view.canReturn &&
            hasAnyPermission(user, ['policy.issue', 'policy.check']) ? (
              <Button
                onClick={() => setPanel('return')}
                data-testid="gate-return"
              >
                {t('m19OiReturn')}
              </Button>
            ) : null}
            {view.officePolicy !== null &&
            received !== null &&
            hasPermission(user, 'policy.read') ? (
              <Link href={`/policies/${view.officePolicy.id}`}>
                {t('m19OiOpenPolicy')}
              </Link>
            ) : null}
          </div>
          {open ? (
            <OfficeStatedPolicy policy={arrived} coverage={view.coverage} />
          ) : null}
        </>
      ) : null}

      {earlier.length > 0 ? (
        <details>
          <summary>{t('m19OiEarlier')}</summary>
          <ul style={m6ListStyle}>
            {earlier.map((version) => (
              <li key={version.id}>
                {t('m19OiVersion', { الرقم: version.versionNumber })}
                {version.arrived && version.returnedAt !== null
                  ? ` — ${t('m19OiReturned', {
                      الوقت: when(version.returnedAt),
                      السبب: version.returnReason ?? '',
                    })}`
                  : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {said ? (
        <p role="status" data-testid="gate-issuance-said">
          {said}
        </p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}

      {panel === 'receive' && arrived !== null ? (
        <OfficeReceivePanel
          policy={arrived}
          issuance={view}
          rfqId={rfqId}
          onClose={() => setPanel(null)}
          onRefused={load}
          onReceived={(code) => finished(waitsFor(code))}
        />
      ) : null}
      {panel === 'return' && arrived !== null ? (
        <OfficeReturnPanel
          gatePolicyId={arrived.id}
          onClose={() => setPanel(null)}
          onReturned={() => finished(t('m19OiReturnSaved'))}
        />
      ) : null}
    </section>
  );
}
