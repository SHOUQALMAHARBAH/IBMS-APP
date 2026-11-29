'use client';

import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  convertCrossSellOpportunity,
  dismissCrossSellOpportunity,
  getCrossSellOpportunity,
  type CrossSellOpportunity,
} from '../../../../lib/cross-sell/cross-sell-api';
import { ApiError } from '../../../../lib/auth/api-client';
import {
  buttonStyle,
} from '../../../../components/auth/auth-form.styles';
import {
  ErrorState,
} from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  profileFieldLabelStyle,
  profileFieldValueStyle,
} from '../../../../components/prospect/prospect.styles';
import {
  crossSellActionsStyle,
  crossSellBadgeStyle,
} from '../../../../components/cross-sell/cross-sell.styles';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatDateTime } from '../../../../lib/i18n/format';
import { ConsentCaptureWidget } from '../../../../components/pdpl/ConsentCaptureWidget';
import { PrivacyNoticeDisplay } from '../../../../components/pdpl/PrivacyNoticeDisplay';
import { hasPermission } from '../../../../lib/auth/permissions';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { refusalSentence } from '../../../../lib/i18n/field-error';


export default function CrossSellOpportunityDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [opportunity, setOpportunity] = useState<CrossSellOpportunity | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [dismissing, setDismissing] = useState(false);

  const load = useCallback(async () => {
    try {
      setOpportunity(await getCrossSellOpportunity(params.id));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && (err.status === 403 || err.status === 404)
          ? t('xsdNotFound')
          : actionErrorText(err, t, 'xsdLoadError'),
      );
    }
  }, [params.id, t]);

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      await load();
    })();
  }, [user, load, t]);

  async function run(
    fn: () => Promise<CrossSellOpportunity>,
    fallback: string,
  ) {
    setActionError(null);
    setBusy(true);
    try {
      setOpportunity(await fn());
      setDismissing(false);
    } catch (err) {
      /*
       * OWNER DECISION 172. `fallback` is a RESOLVED STRING (each caller passes its own sentence), so
       * `actionErrorText` cannot take it — it wants a `TranslationKey`. Same ordering.
       */
      setActionError(refusalSentence(err, t) ?? fallback);
    } finally {
      setBusy(false);
    }
  }

  if (isLoading || !user) return null;

  const canConvert = hasPermission(user, 'cross-sell.convert');

  return (
    <main style={pageStackStyle}>
      <button
        type="button"
        onClick={() =>
          router.push(
            opportunity
              ? `/cross-sell?customerId=${opportunity.customerId}`
              : '/cross-sell',
          )
        }
        style={{ cursor: 'pointer' }}
      >
        {t('xsdBackToList')}
      </button>

      {loadError ? (
        <ErrorState title={loadError} />
      ) : null}

      {opportunity ? (
        <>
          <h1>{opportunity.gapLine}</h1>
          <p style={{ margin: '0 0 1rem' }}>
            <WorkflowHistoryLink entityType='CrossSellOpportunity' entityId={opportunity.id} />
          </p>
          <p style={{ opacity: 0.8 }}>
            <span style={crossSellBadgeStyle}>{t(ENUM_LABEL.UpSellStatus[opportunity.status])}</span>
          </p>

          <ConsentCaptureWidget
            customerId={opportunity.customerId}
            purpose="MARKETING"
            label={t('xsdConsent')}
            defaultConsentTextVersion="privacy-notice-v1.2"
          />
          <PrivacyNoticeDisplay
            touchpoint="renewal_cross_sell"
            canRead={hasPermission(user, 'privacy-notice.read')}
          />

          <div
            style={{
              display: 'flex',
              gap: '2rem',
              flexWrap: 'wrap',
              marginTop: '1rem',
            }}
          >
            <div>
              <div style={profileFieldLabelStyle}>{t('xsdFlagged')}</div>
              <div style={profileFieldValueStyle}>
                {formatDateTime(opportunity.detectedAt, language)}
              </div>
            </div>
            {opportunity.resolvedAt ? (
              <div>
                <div style={profileFieldLabelStyle}>{t('xsdResolved')}</div>
                <div style={profileFieldValueStyle}>
                  {formatDateTime(opportunity.resolvedAt, language)}
                </div>
              </div>
            ) : null}
            {opportunity.dismissReason ? (
              <div>
                <div style={profileFieldLabelStyle}>{t('xsdDismissReason')}</div>
                <div style={profileFieldValueStyle}>
                  {opportunity.dismissReason}
                </div>
              </div>
            ) : null}
          </div>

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
                  <input
                    aria-label={t('xsdWhyNotPursued')}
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

          {actionError ? (
            <ErrorState title={actionError} />
          ) : null}
        </>
      ) : null}
    </main>
  );
}
