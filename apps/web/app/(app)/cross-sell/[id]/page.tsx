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
import { ApiError, isPermissionRefused } from '../../../../lib/auth/api-client';
import {
  buttonStyle,
} from '../../../../components/auth/auth-form.styles';
import {
  ActForm,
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
import { Button, Field, TextInput } from '../../../../components/ui';
import { RecordPage } from '../../../../components/templates';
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
        (isPermissionRefused(err) || (err instanceof ApiError && err.status === 404))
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
      <RecordPage
        monogram={(opportunity?.gapLine ?? '—').trim().slice(0, 2)}
        name={opportunity?.gapLine ?? t('commonNameNotResolved')}
        status={
          opportunity
            ? {
                label: t(ENUM_LABEL.UpSellStatus[opportunity.status]),
                tone: 'neutral',
              }
            : null
        }
        /*
         * ⚠️ THE THREE PAIRS WERE A FLEX ROW OF `<div>`s UNDER THE WIDGETS. They are facts about
         * the record, which is what this slot is, and the board draws them beside the name where a
         * reader looks for them.
         */
        facts={
          opportunity
            ? [
                {
                  label: t('xsdFlagged'),
                  value: formatDateTime(opportunity.detectedAt, language),
                },
                ...(opportunity.resolvedAt
                  ? [
                      {
                        label: t('xsdResolved'),
                        value: formatDateTime(opportunity.resolvedAt, language),
                      },
                    ]
                  : []),
                ...(opportunity.dismissReason
                  ? [
                      {
                        label: t('xsdDismissReason'),
                        value: opportunity.dismissReason,
                      },
                    ]
                  : []),
              ]
            : []
        }
        primaryAction={
          opportunity && opportunity.status === 'OPEN' && canConvert ? (
            <Button
              disabled={busy}
              onClick={() =>
                void run(
                  () => convertCrossSellOpportunity(opportunity.id),
                  t('xsConvertError'),
                )
              }
            >
              {busy ? t('xsWorking') : t('xsConvertButton')}
            </Button>
          ) : null
        }
        moreActions={
          opportunity && opportunity.status === 'OPEN' && canConvert ? (
            /* 🔴 WALK 2 ROW 14 — see the list screen's own note: `Field required` draws the
               mark and only a FORM enforces it. */
            dismissing ? (
              <ActForm
                labels={{ reason: t('xsdWhyNotPursued') }}
                onValidSubmit={() =>
                  void run(
                    () =>
                      dismissCrossSellOpportunity(opportunity.id, reason.trim()),
                    t('xsDismissError'),
                  )
                }
                submitLabel={t('xsConfirmDismiss')}
                busyLabel={t('xsWorking')}
                busy={busy}
                style={xsdDismissRowStyle}
                submitTestId="cross-sell-record-dismiss"
              >
                <Field label={t('xsdWhyNotPursued')} name="reason" required>
                  {(p) => (
                    <TextInput
                      {...p}
                      name="reason"
                      required
                      minLength={3}
                      dir="auto"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder={t('xsDismissPlaceholder')}
                    />
                  )}
                </Field>
                {/* ⚠️ `type="button"` ON THE CANCEL, inside a form: a `<button>` with no type
                    defaults to SUBMIT, so a reader pressing «إلغاء» would have posted the form. */}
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
               * 🔴 THIS BUTTON SAID «Dismiss…» IN ENGLISH ON AN ARABIC SCREEN, and it is the THIRD
               * copy of that literal — `/cross-sell`, `/up-sell` and here. `check:hardcoded-english`
               * REPORTS rather than fails on these screens by name, so nothing went red.
               * ⛔ No Arabic was invented for it: «سبب الاستبعاد» is this feature's own shipped
               * word (`xsdDismissReason`) and it is what the button collects.
               */
              <Button variant="ghost" onClick={() => setDismissing(true)}>
                {t('xsdDismissReason')}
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
        tabStripLabel={opportunity?.gapLine ?? t('xsHeading')}
      >
        {opportunity ? (
          <>
            <p>
              <WorkflowHistoryLink
                entityType="CrossSellOpportunity"
                entityId={opportunity.id}
              />
            </p>
            <ConsentCaptureWidget
              customerId={opportunity.customerId}
              formAddress={`/cross-sell/${opportunity.id}`}
              purpose="MARKETING"
              label={t('xsdConsent')}
            />
            <PrivacyNoticeDisplay
              touchpoint="renewal_cross_sell"
              canRead={hasPermission(user, 'privacy-notice.read')}
            />
            <Button
              variant="secondary"
              onClick={() =>
                router.push(`/cross-sell?customerId=${opportunity.customerId}`)
              }
            >
              {t('xsdBackToList')}
            </Button>
          </>
        ) : loadError ? null : (
          <p>{t('xsLoading')}</p>
        )}
      </RecordPage>
    </main>
  );
}

/** The dismiss row's own line — one declaration where three buttons each carried their own. */
const xsdDismissRowStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 'var(--space-3)',
  alignItems: 'flex-end',
} as const;
