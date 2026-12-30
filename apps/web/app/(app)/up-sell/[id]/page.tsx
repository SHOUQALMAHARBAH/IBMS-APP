'use client';

import { useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../../lib/i18n/enum-labels';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '../../../../lib/auth/auth-context';
import {
  convertUpSellRecommendation,
  dismissUpSellRecommendation,
  getUpSellRecommendation,
  type UpSellRecommendation,
} from '../../../../lib/up-sell/up-sell-api';
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import {
  buttonStyle,
} from '../../../../components/auth/auth-form.styles';
import {
  ActForm,
  ErrorState,
  PageHeader,
} from '../../../../components/ui';
import { pageStackStyle } from '../../../../components/lead/lead.styles';
import {
  profileFieldLabelStyle,
  profileFieldValueStyle,
} from '../../../../components/prospect/prospect.styles';
import {
  upSellActionsStyle,
  upSellBadgeStyle,
  upSellFigureRowStyle,
} from '../../../../components/up-sell/up-sell.styles';
import { ConsentCaptureWidget } from '../../../../components/pdpl/ConsentCaptureWidget';
import { PrivacyNoticeDisplay } from '../../../../components/pdpl/PrivacyNoticeDisplay';
import { Button, Field, TextInput } from '../../../../components/ui';
import { RecordPage } from '../../../../components/templates';
import { useLanguage } from '../../../../lib/i18n/language-context';
import { formatDateTime, formatMoney } from '../../../../lib/i18n/format';
import { hasPermission } from '../../../../lib/auth/permissions';
import { WorkflowHistoryLink } from '../../../../components/ui/WorkflowHistoryLink';
import { actionErrorText } from '../../../../lib/i18n/action-error';
import { refusalSentence } from '../../../../lib/i18n/field-error';


export default function UpSellRecommendationDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { user, isLoading } = useAuth();
  const { language, t } = useLanguage();

  const [recommendation, setRecommendation] =
    useState<UpSellRecommendation | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [dismissing, setDismissing] = useState(false);

  const load = useCallback(async () => {
    try {
      setRecommendation(await getUpSellRecommendation(params.id));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        (isPermissionRefused(err) || (err instanceof ApiError && err.status === 404))
          ? t('upsdNotFound')
          : actionErrorText(err, t, 'upsdLoadError'),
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
    fn: () => Promise<UpSellRecommendation>,
    fallback: string,
  ) {
    setActionError(null);
    setBusy(true);
    try {
      setRecommendation(await fn());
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

  const canConvert = hasPermission(user, 'up-sell.convert');

  return (
    <main style={pageStackStyle}>
      <RecordPage
        monogram={t('upsdHeading').trim().slice(0, 2)}
        name={t('upsdHeading')}
        status={
          recommendation
            ? {
                label: t(ENUM_LABEL.UpSellStatus[recommendation.status]),
                tone: 'neutral',
              }
            : null
        }
        /*
         * ⚠️ THE FIGURES AND THE DATES WERE TWO FLEX ROWS OF `<div>`s UNDER THE WIDGETS. They are
         * facts about the record, which is what this slot is.
         *
         * 🔴 AND THE TWO MONEY FIGURES WERE PRINTED RAW — `{recommendation.currentSumInsured}`,
         * the api's own decimal STRING, with no currency and no locale digits, on the one screen
         * whose whole subject is that one figure is smaller than the other. Its own list two
         * routes away has always used `formatMoney`; this detail screen never did.
         */
        facts={
          recommendation
            ? [
                {
                  label: t('upsDesignedSumInsured'),
                  value: formatMoney(recommendation.currentSumInsured, language),
                },
                {
                  label: t('upsCurrentAssetValue'),
                  value: formatMoney(recommendation.currentAssetValue, language),
                },
                {
                  label: t('upsdFlagged'),
                  value: formatDateTime(recommendation.detectedAt, language),
                },
                ...(recommendation.resolvedAt
                  ? [
                      {
                        label: t('upsdResolved'),
                        value: formatDateTime(recommendation.resolvedAt, language),
                      },
                    ]
                  : []),
                ...(recommendation.dismissReason
                  ? [
                      {
                        label: t('upsdDismissReason'),
                        value: recommendation.dismissReason,
                      },
                    ]
                  : []),
              ]
            : []
        }
        primaryAction={
          recommendation && recommendation.status === 'OPEN' && canConvert ? (
            <Button
              disabled={busy}
              onClick={() =>
                void run(
                  () => convertUpSellRecommendation(recommendation.id),
                  t('upsConvertError'),
                )
              }
            >
              {busy ? t('upsWorking') : t('upsConvertButton')}
            </Button>
          ) : null
        }
        moreActions={
          recommendation && recommendation.status === 'OPEN' && canConvert ? (
            /* 🔴 WALK 2 ROW 14 — see the list screen's own note. */
            dismissing ? (
              <ActForm
                labels={{ reason: t('upsdWhyNotPursued') }}
                onValidSubmit={() =>
                  void run(
                    () =>
                      dismissUpSellRecommendation(recommendation.id, reason.trim()),
                    t('upsDismissError'),
                  )
                }
                submitLabel={t('upsConfirmDismiss')}
                busyLabel={t('upsWorking')}
                busy={busy}
                style={upsdDismissRowStyle}
                submitTestId="up-sell-record-dismiss"
              >
                <Field label={t('upsdWhyNotPursued')} name="reason" required>
                  {(p) => (
                    <TextInput
                      {...p}
                      name="reason"
                      required
                      minLength={3}
                      dir="auto"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={t('upsDismissPlaceholder')}
                    />
                  )}
                </Field>
                {/* ⚠️ `type="button"` ON THE CANCEL — see the sibling screen's note. */}
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setDismissing(false)}
                >
                  {t('commonCancel')}
                </Button>
              </ActForm>
            ) : (
              /*
               * 🔴 THIS BUTTON SAID «Dismiss…» IN ENGLISH ON AN ARABIC SCREEN — the fourth copy of
               * that literal across this feature. ⛔ No Arabic was invented: «سبب الاستبعاد» is
               * this feature's own shipped word and it is what the button collects.
               */
              <Button variant="ghost" onClick={() => setDismissing(true)}>
                {t('upsdDismissReason')}
              </Button>
            )
          ) : null
        }
        journey={[]}
        journeyLabels={null}
        alerts={
          <>
            {loadError ? <ErrorState title={loadError} /> : null}
            {actionError ? <ErrorState title={actionError} /> : null}
          </>
        }
        tabs={[]}
        activeTab={null}
        onSelectTab={() => undefined}
        tabStripLabel={t('upsdHeading')}
      >
        {recommendation ? (
          <>
            <p>
              <WorkflowHistoryLink
                entityType="UpSellRecommendation"
                entityId={recommendation.id}
              />
            </p>
            <ConsentCaptureWidget
              customerId={recommendation.customerId}
              formAddress={`/up-sell/${recommendation.id}`}
              purpose="MARKETING"
              label={t('upsdConsent')}
            />
            <PrivacyNoticeDisplay
              touchpoint="renewal_cross_sell"
              canRead={hasPermission(user, 'privacy-notice.read')}
            />
            <Button
              variant="secondary"
              onClick={() =>
                router.push(`/up-sell?customerId=${recommendation.customerId}`)
              }
            >
              {t('upsdBackToList')}
            </Button>
          </>
        ) : loadError ? null : (
          <p>{t('upsLoading')}</p>
        )}
      </RecordPage>
    </main>
  );
}

/** The dismiss row's own line — one declaration where three buttons each carried their own. */
const upsdDismissRowStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-3)',
  alignItems: 'flex-end',
} as const;
