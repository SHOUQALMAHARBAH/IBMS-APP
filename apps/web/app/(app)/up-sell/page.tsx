'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { ENUM_LABEL } from '../../../lib/i18n/enum-labels';
import { SentenceWithLink } from '../../../components/ui/SentenceWithLink';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../lib/auth/auth-context';
import {
  convertUpSellRecommendation,
  detectUpSell,
  dismissUpSellRecommendation,
  listUpSellRecommendations,
  type UpSellDetectionResult,
  type UpSellRecommendation,
} from '../../../lib/up-sell/up-sell-api';
import { ApiError } from '../../../lib/auth/api-client';
import {
  buttonStyle,
  errorStyle,
} from '../../../components/auth/auth-form.styles';
import {
  ActForm,
  ErrorState,
  PageHeader,
  SkeletonList,
} from '../../../components/ui';
import { cardMetaStyle, pageStackStyle } from '../../../components/lead/lead.styles';
import {
  upSellActionsStyle,
  upSellBadgeStyle,
  upSellCardStyle,
  upSellFigureRowStyle,
  upSellPanelStyle,
} from '../../../components/up-sell/up-sell.styles';
import { Button, Field, TextInput } from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate, formatMoney } from '../../../lib/i18n/format';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { refusalSentence } from '../../../lib/i18n/field-error';
import { ChooseCustomerFirst } from '../../../components/customer/ChooseCustomerFirst';

/*
 * ⚠️ WHAT WAS A CARD IS NOW THE ROW'S ACTION, AND ONLY THAT. The flagged sentence, the status, the
 * designed sum insured, the asset value and the flagged date all moved into the row itself, where
 * the list draws them under their own headings.
 *
 * ⛔ ITS OWN `busy` AND `error` STAY LOCAL — converting one recommendation must not grey out every
 * other row's button, and a refusal belongs beside the row that was refused.
 */
function RecommendationActions({
  recommendation,
  canConvert,
  onChanged,
  onDismissRequested,
}: {
  recommendation: UpSellRecommendation;
  canConvert: boolean;
  onChanged: (updated: UpSellRecommendation) => void;
  onDismissRequested: () => void;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (recommendation.status !== 'OPEN' || !canConvert) return null;

  async function run(fn: () => Promise<UpSellRecommendation>, fallback: string) {
    setError(null);
    setBusy(true);
    try {
      onChanged(await fn());
    } catch (err) {
      setError(refusalSentence(err, t) ?? fallback);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        variant="ghost"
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
      <Button variant="ghost" disabled={busy} onClick={onDismissRequested}>
        {t('upsdDismissReason')}
      </Button>
      {error ? <ErrorState title={error} /> : null}
    </>
  );
}

function UpSellForCustomer({ customerId }: { customerId: string }) {
  const { language, t } = useLanguage();
  const { user } = useAuth();
  const canConvert = hasPermission(user, 'up-sell.convert');
  const canScan = hasPermission(user, 'up-sell.detect');

  const [recommendations, setRecommendations] = useState<
    UpSellRecommendation[] | null
  >(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scan, setScan] = useState<UpSellDetectionResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  /*
   * ⚠️ LIFTED OUT OF THE CARD. The dismiss reason used to be the card's own state, so a panel
   * owned by the LIST could not know which row it was collecting a reason for.
   */
  const [dismissId, setDismissId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [dismissBusy, setDismissBusy] = useState(false);
  const [dismissError, setDismissError] = useState<string | null>(null);

  async function confirmDismiss(id: string) {
    setDismissError(null);
    setDismissBusy(true);
    try {
      applyUpdate(await dismissUpSellRecommendation(id, reason.trim()));
      setDismissId(null);
      setReason('');
    } catch (err) {
      setDismissError(refusalSentence(err, t) ?? t('upsDismissError'));
    } finally {
      setDismissBusy(false);
    }
  }

  const load = useCallback(async () => {
    try {
      setRecommendations(await listUpSellRecommendations(customerId));
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'upsRefusalAct', 'up-sell.read')
          : err instanceof ApiError && err.status === 404
            ? t('upsCustomerNotFound')
            : actionErrorText(err, t, 'upsLoadError'),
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
      setScan(await detectUpSell(customerId));
      await load();
    } catch (err) {
      setScanError(
        err instanceof ApiError && err.status === 403
          ? permissionRefusal(t, 'upsDetectRefusalAct', 'up-sell.detect')
          : actionErrorText(err, t, 'upsScanError'),
      );
    } finally {
      setScanning(false);
    }
  }

  function applyUpdate(updated: UpSellRecommendation) {
    setRecommendations((prev) =>
      (prev ?? []).map((r) => (r.id === updated.id ? updated : r)),
    );
  }

  if (loadError) {
    return (
      <ErrorState title={loadError} />
    );
  }
  if (!recommendations) return <SkeletonList rows={4} label={t('upsLoading')} />;

  const dismissing =
    dismissId === null
      ? null
      : (recommendations?.find((r) => r.id === dismissId) ?? null);

  return (
    <ListPage
      title={t('upsHeading')}
      description={t('upsIntro')}
      /*
       * ⛔ NO CREATE CONTROL. Nothing here is written by hand — a recommendation is FLAGGED by the
       * scan when a survey outgrows its designed sum insured, which is why the scan is a control
       * over the list rather than a named create button.
       */
      createAction={null}
      above={
        <>
          {scanError ? <ErrorState title={scanError} /> : null}
          {scan ? (
            <div style={upSellPanelStyle}>
              <strong>{t('upsLastScan')}</strong>
              <div style={upSellFigureRowStyle}>
                <span>
                  {t('upsDesignedSi')}:{' '}
                  {formatMoney(scan.currentSumInsured, language)}
                </span>
                <span>
                  {t('upsAssetValue')}:{' '}
                  {formatMoney(scan.currentAssetValue, language)}
                </span>
                <span>
                  {t('upsShortfall')}: {formatMoney(scan.shortfall, language)}
                </span>
              </div>
              <div style={cardMetaStyle}>
                {scan.currentSumInsured === '0.000'
                  ? t('upsNoDesignedSi')
                  : scan.isUnderinsured
                    ? scan.flagged
                      ? t('upsUnderinsuredRaised', {
                          percent: scan.thresholdPercent,
                        })
                      : scan.suppressedByPriorResolution
                        ? t('upsAlreadyActioned')
                        : t('upsAlreadyOpen')
                    : t('upsAdequate', { percent: scan.thresholdPercent })}
              </div>
            </div>
          ) : null}
        </>
      }
      list={{
        stages: [],
        selected: PIPELINE_ALL_OPEN,
        onSelectStage: () => undefined,
        columns: [
          t('upsDesignedSi'),
          t('upsAssetValue'),
          t('upsdFlagged'),
          t('upsdDismissReason'),
        ],
        rows:
          recommendations?.map((r) => ({
            id: r.id,
            name: t('upsUnderInsuranceFlagged'),
            stage: t(ENUM_LABEL.UpSellStatus[r.status]),
            cells: [
              formatMoney(r.currentSumInsured, language),
              formatMoney(r.currentAssetValue, language),
              formatDate(r.detectedAt, language),
              r.status === 'DISMISSED' && r.dismissReason ? r.dismissReason : '—',
            ],
            action: (
              <RecommendationActions
                recommendation={r}
                canConvert={canConvert}
                onChanged={applyUpdate}
                onDismissRequested={() => {
                  setDismissId(r.id);
                  setReason('');
                }}
              />
            ),
          })) ?? null,
        loadError,
        page: 0,
        pageSize: recommendations?.length ?? 0,
        total: recommendations?.length ?? 0,
        onPageChange: () => undefined,
        filters: canScan ? (
          <Button variant="ghost" disabled={scanning} onClick={() => void runScan()}>
            {scanning ? t('upsScanning') : t('upsScanButton')}
          </Button>
        ) : undefined,
        labels: {
          name: t('upsdHeading'),
          stage: t('commonStatusLabel'),
          action: t('commonActions'),
          empty: t('upsEmptyForCustomer'),
          stripLabel: t('upsHeading'),
          terminalStripLabel: t('upsHeading'),
          stageStates: {
            done: t('commonStageDone'),
            current: t('commonStageCurrent'),
            todo: t('commonStageTodo'),
          },
          busy: t('upsLoading'),
        },
        panel: {
          open: dismissing !== null,
          heading: t('upsdDismissReason'),
          closeLabel: t('commonClose'),
          onClose: () => setDismissId(null),
          /*
           🔴 WALK 2 ROW 14 — THE `required` ON THE FIELD BELOW REACHED NOBODY.
           `Field required` draws the asterisk; the CONSTRAINT that refuses an empty box is
           the control's own `required`, and only a FORM reads it. ⟶ `ActForm`, so the button
           works and the field earns «{الخانة} مطلوبة.» with focus on it.
           */
          children: dismissing ? (
            <ActForm
              labels={{ reason: t('upsWhyNotPursued') }}
              onValidSubmit={() => void confirmDismiss(dismissing.id)}
              submitLabel={t('upsConfirmDismiss')}
              busyLabel={t('upsWorking')}
              busy={dismissBusy}
              style={upSellDismissFormStyle}
              submitTestId="up-sell-confirm-dismiss"
            >
              <Field label={t('upsWhyNotPursued')} name="reason" required>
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
              {dismissError ? <ErrorState title={dismissError} /> : null}
            </ActForm>
          ) : null,
        },
        testId: 'up-sell',
      }}
    />
  );
}

function UpSellFlow() {
  const router = useRouter();
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const customerId = searchParams.get('customerId') ?? '';

  if (!customerId) {
    /*
     * 🔴 WALK FINDING M18 — «أبواب لا تؤدّي». This returned a sentence telling the reader
     * to open the screen from `/customers` and come back, which made the nav item a door
     * that leads nowhere — pattern ن١٠, «شاشات في القائمة لا تُستعمَل منها».
     *
     * ⟶ The reader chooses the customer HERE now. ⛔ Not an office-wide list: that is a
     *   list widening and decision 170 ruling 1 reserves it to the owner — and this
     *   message's own walk finding K2 was answered the same way, with a picker rather
     *   than a widened `/policies`.
     *
     * ⚠️ AND THE OLD SENTENCE IS KEPT, demoted under the picker: arriving from a
     *   customer's own file is still a route, and it was never wrong — only lonely.
     */
    return (
      <ChooseCustomerFirst
        headingKey="upsHeading"
        introKey="upsIntro"
        sentenceKey="upsNoCustomerSelected"
        basePath="/up-sell"
        testId="up-sell"
      />
    );
  }

  return <UpSellForCustomer customerId={customerId} />;
}

/*
 * 🔴 §5 — THIS SCREEN IS A قائمة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 */
export default function UpSellPage() {
  const { t } = useLanguage();
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !user) router.push('/login');
  }, [isLoading, user, router, t]);

  if (isLoading || !user) return null;

  return (
    <main style={pageStackStyle}>
      {/*
        ⚠️ NO `PageHeader` HERE ANY MORE — `ListPage` draws the screen's name and sentence itself,
        and drawing both put two headings in one viewport (153/1). The «choose a customer first»
        state keeps one, because no list exists to head it.
      */}
      <Suspense fallback={null}>
        <UpSellFlow />
      </Suspense>
    </main>
  );
}

/** The dismiss panel's own column. */
const upSellDismissFormStyle = {
  display: 'grid',
  gap: 'var(--space-3)',
} as const;
