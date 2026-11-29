'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { SentenceWithLink } from '../../../components/ui/SentenceWithLink';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  convertCrossSellOpportunity,
  detectCrossSell,
  dismissCrossSellOpportunity,
  listCrossSellOpportunities,
  type CrossSellDetectionResult,
  type CrossSellOpportunity,
} from '../../../lib/cross-sell/cross-sell-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  buttonStyle,
  errorStyle,
} from '../../../components/auth/auth-form.styles';
import {
  ErrorState,
  PageHeader,
  SkeletonList,
} from '../../../components/ui';
import { cardMetaStyle, pageStackStyle } from '../../../components/lead/lead.styles';
import {
  crossSellActionsStyle,
  crossSellBadgeStyle,
  crossSellCardStyle,
  crossSellPanelStyle,
} from '../../../components/cross-sell/cross-sell.styles';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { refusalSentence } from '../../../lib/i18n/field-error';

function OpportunityRow({
  opportunity,
  canConvert,
  onChanged,
}: {
  opportunity: CrossSellOpportunity;
  canConvert: boolean;
  onChanged: (updated: CrossSellOpportunity) => void;
}) {
  const { language, t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function run(
    fn: () => Promise<CrossSellOpportunity>,
    fallback: string,
  ) {
    setError(null);
    setBusy(true);
    try {
      onChanged(await fn());
    } catch (err) {
      /*
       * OWNER DECISION 172. `fallback` is a RESOLVED STRING (each caller passes its own sentence), so
       * `actionErrorText` cannot take it — it wants a `TranslationKey`. Same ordering.
       */
      setError(refusalSentence(err, t) ?? fallback);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={crossSellCardStyle}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 'var(--space-4)',
          flexWrap: 'wrap',
        }}
      >
        <strong>{opportunity.gapLine}</strong>
        <span style={crossSellBadgeStyle}>
          {t(ENUM_LABEL.UpSellStatus[opportunity.status])}
        </span>
      </div>
      <div style={cardMetaStyle}>
        Flagged {formatDate(opportunity.detectedAt, language)}
      </div>
      {opportunity.status === 'DISMISSED' && opportunity.dismissReason ? (
        <div style={cardMetaStyle}>
          {t('commonReasonLabel')} {opportunity.dismissReason}
        </div>
      ) : null}

      {opportunity.status === 'OPEN' && canConvert ? (
        <div style={crossSellActionsStyle}>
          <button
            type="button"
            disabled={busy}
            style={{ ...buttonStyle, width: 'auto' }}
            onClick={() =>
              void run(
                () => convertCrossSellOpportunity(opportunity.id),
                t('xsConvertError'),
              )
            }
          >
            {busy ? t('xsWorking') : t('xsConvertButton')}
          </button>
          {dismissing ? (
            <>
              <label htmlFor={`reason-${opportunity.id}`} style={cardMetaStyle}>
                {t('xsWhyNotPursued')}
              </label>
              <input
                id={`reason-${opportunity.id}`}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t('xsDismissPlaceholder')}
                style={{ minWidth: '18rem' }}
              />
              <button
                type="button"
                disabled={busy || reason.trim().length < 3}
                style={{ ...buttonStyle, width: 'auto' }}
                onClick={() =>
                  void run(
                    () =>
                      dismissCrossSellOpportunity(
                        opportunity.id,
                        reason.trim(),
                      ),
                    t('xsDismissError'),
                  )
                }
              >
                {t('xsConfirmDismiss')}
              </button>
              <button
                type="button"
                style={{ ...buttonStyle, width: 'auto' }}
                onClick={() => setDismissing(false)}
              >
                {t('commonCancel')}
              </button>
            </>
          ) : (
            <button
              type="button"
              style={{ ...buttonStyle, width: 'auto' }}
              onClick={() => setDismissing(true)}
            >
              Dismiss…
            </button>
          )}
        </div>
      ) : null}

      {error ? (
        <ErrorState title={error} />
      ) : null}
    </div>
  );
}

function CrossSellForCustomer({ customerId }: { customerId: string }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const canConvert = hasPermission(user, 'cross-sell.convert');
  const canScan = hasPermission(user, 'cross-sell.detect');

  const [opportunities, setOpportunities] = useState<
    CrossSellOpportunity[] | null
  >(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scan, setScan] = useState<CrossSellDetectionResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const load = useCallback(async () => {
    try {
      setOpportunities(await listCrossSellOpportunities(customerId));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'xsRefusalAct', 'cross-sell.read')
          : err instanceof ApiError && err.status === 404
            ? t('xsCustomerNotFound')
            : actionErrorText(err, t, 'xsLoadError'),
      );
    }
  }, [customerId, t]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, t]);

  async function runScan() {
    setScanError(null);
    setScanning(true);
    try {
      const result = await detectCrossSell(customerId);
      setScan(result);
      await load();
    } catch (err) {
      setScanError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'xsDetectRefusalAct', 'cross-sell.detect')
          : actionErrorText(err, t, 'xsScanError'),
      );
    } finally {
      setScanning(false);
    }
  }

  function applyUpdate(updated: CrossSellOpportunity) {
    setOpportunities((prev) =>
      (prev ?? []).map((o) => (o.id === updated.id ? updated : o)),
    );
  }

  if (loadError) {
    return (
      <ErrorState title={loadError} />
    );
  }
  if (!opportunities) return <SkeletonList rows={4} label={t('xsLoading')} />;

  return (
    <div style={{ marginTop: '1rem' }}>
      {canScan ? (
        <button
          type="button"
          disabled={scanning}
          style={{ ...buttonStyle, width: 'auto' }}
          onClick={() => void runScan()}
        >
          {scanning ? t('xsScanning') : t('xsScanButton')}
        </button>
      ) : null}
      {scanError ? (
        <ErrorState title={scanError} />
      ) : null}

      {scan ? (
        <div style={crossSellPanelStyle}>
          <strong>{t('xsLastScan')}</strong>
          <div style={cardMetaStyle}>
            In-force lines held:{' '}
            {scan.heldLines.length ? scan.heldLines.join(', ') : 'none'}
          </div>
          <div style={cardMetaStyle}>
            {t('xsBenchmarkLabel')} {scan.benchmarkLines.join(', ')}
          </div>
          <div style={cardMetaStyle}>
            {scan.heldLines.length === 0
              ? t('xsNoInForceCover')
              : t('xsScanGaps', {
                  gaps: scan.gapLines.length
                    ? scan.gapLines.join(', ')
                    : t('xsScanNoGaps'),
                  count: scan.newlyFlagged.length,
                })}
          </div>
        </div>
      ) : null}

      {opportunities.length === 0 ? (
        <p style={{ color: 'var(--ink-secondary)', marginTop: '1rem' }}>
          {t('xsNoOpportunities')}
        </p>
      ) : (
        <div style={{ marginTop: '1rem' }}>
          {opportunities.map((opportunity) => (
            <OpportunityRow
              key={opportunity.id}
              opportunity={opportunity}
              canConvert={canConvert}
              onChanged={applyUpdate}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CrossSellFlow() {
  const router = useRouter();
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const customerId = searchParams.get('customerId') ?? '';

  if (!customerId) {
    return (
      <p role="alert" style={errorStyle}>
        <SentenceWithLink
          sentence={t('xsNoCustomerSelected')}
          linkLabel={t('navCustomers')}
          onLinkClick={() => router.push('/customers')}
        />
      </p>
    );
  }

  return <CrossSellForCustomer customerId={customerId} />;
}

export default function CrossSellPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      <PageHeader
        title={t('xsHeading')}
        description={t('xsIntro')}
      />
      <Suspense fallback={null}>
        <CrossSellFlow />
      </Suspense>
    </main>
  );
}
