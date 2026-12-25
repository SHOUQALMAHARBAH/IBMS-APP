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
  ActForm,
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
import { Button, Field, TextInput } from '../../../components/ui';
import { ListPage } from '../../../components/templates';
import { PIPELINE_ALL_OPEN } from '../../../components/ui/Pipeline';
import { useLanguage } from '../../../lib/i18n/language-context';
import { formatDate } from '../../../lib/i18n/format';
import { hasPermission } from '../../../lib/auth/permissions';
import { permissionRefusal } from '../../../lib/i18n/permission-refusal';
import { actionErrorText } from '../../../lib/i18n/action-error';
import { refusalSentence } from '../../../lib/i18n/field-error';
import { ChooseCustomerFirst } from '../../../components/customer/ChooseCustomerFirst';

/*
 * ⚠️ WHAT WAS A CARD IS NOW THE ROW'S ACTION, AND ONLY THAT. The name, the status and the flagged
 * date all moved into the row itself, where the list draws them under their own headings; this
 * keeps the one thing that genuinely belongs beside a row — the step the reader may take on it.
 *
 * ⛔ ITS OWN `busy` AND `error` STAY LOCAL. Converting one opportunity must not grey out every
 * other row's button, and a refusal belongs beside the row that was refused.
 */
function OpportunityActions({
  opportunity,
  canConvert,
  onChanged,
  onDismissRequested,
}: {
  opportunity: CrossSellOpportunity;
  canConvert: boolean;
  onChanged: (updated: CrossSellOpportunity) => void;
  onDismissRequested: () => void;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (opportunity.status !== 'OPEN' || !canConvert) return null;

  async function run(fn: () => Promise<CrossSellOpportunity>, fallback: string) {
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
            () => convertCrossSellOpportunity(opportunity.id),
            t('xsConvertError'),
          )
        }
      >
        {busy ? t('xsWorking') : t('xsConvertButton')}
      </Button>
      <Button variant="ghost" disabled={busy} onClick={onDismissRequested}>
        {t('xsdDismissReason')}
      </Button>
      {error ? <ErrorState title={error} /> : null}
    </>
  );
}

function CrossSellForCustomer({ customerId }: { customerId: string }) {
  const { language, t } = useLanguage();
  const { user } = useAuth();
  const canConvert = hasPermission(user, 'cross-sell.convert');
  const canScan = hasPermission(user, 'cross-sell.detect');

  const [opportunities, setOpportunities] = useState<
    CrossSellOpportunity[] | null
  >(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scan, setScan] = useState<CrossSellDetectionResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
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
      applyUpdate(await dismissCrossSellOpportunity(id, reason.trim()));
      setDismissId(null);
      setReason('');
    } catch (err) {
      setDismissError(refusalSentence(err, t) ?? t('xsDismissError'));
    } finally {
      setDismissBusy(false);
    }
  }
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

  const dismissing =
    dismissId === null ? null : (opportunities?.find((o) => o.id === dismissId) ?? null);

  return (
    <ListPage
      title={t('xsHeading')}
      description={t('xsIntro')}
      /*
       * ⛔ NO CREATE CONTROL. Nothing here is created by hand — an opportunity is FLAGGED by the
       * scan, which is why the scan is a control over the list rather than a named create button.
       */
      createAction={null}
      above={
        <>
          {scanError ? <ErrorState title={scanError} /> : null}
          {scan ? (
            <div style={crossSellPanelStyle}>
              <strong>{t('xsLastScan')}</strong>
              {/*
                ⚠️ THIS LABEL IS STILL ENGLISH, AND LEAVING IT IS THE RECORDED CALL.
                `check:hardcoded-ui-english` REPORTS rather than fails on this screen in so many
                words -- «what these still find is OFF the demo path -- cross-sell, up-sell, ... and
                no ruling covers those screens. Failing them would be enforcing a decision the
                owner has not made, over screens she has not walked.»
                ⛔ And no shipped Arabic fits «lines held in force»: the nearest words are about
                POLICIES rather than lines, so using one would make the panel claim something the
                scan does not measure. Decision 180 ruling 1 covers refusals and errors, not
                labels -- so this one is hers to write, and the gate's count keeps it visible.
              */}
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
        </>
      }
      list={{
        stages: [],
        selected: PIPELINE_ALL_OPEN,
        onSelectStage: () => undefined,
        columns: [t('xsdFlagged'), t('commonReasonLabel')],
        rows:
          opportunities?.map((o) => ({
            id: o.id,
            name: o.gapLine,
            stage: t(ENUM_LABEL.UpSellStatus[o.status]),
            cells: [
              formatDate(o.detectedAt, language),
              o.status === 'DISMISSED' && o.dismissReason ? o.dismissReason : '—',
            ],
            action: (
              <OpportunityActions
                opportunity={o}
                canConvert={canConvert}
                onChanged={applyUpdate}
                onDismissRequested={() => {
                  setDismissId(o.id);
                  setReason('');
                }}
              />
            ),
          })) ?? null,
        loadError,
        page: 0,
        pageSize: opportunities?.length ?? 0,
        total: opportunities?.length ?? 0,
        onPageChange: () => undefined,
        filters: canScan ? (
          <Button variant="ghost" disabled={scanning} onClick={() => void runScan()}>
            {scanning ? t('xsScanning') : t('xsScanButton')}
          </Button>
        ) : undefined,
        labels: {
          name: t('dashInsuranceLineLabel'),
          stage: t('commonStatusLabel'),
          action: t('commonActions'),
          empty: t('xsNoOpportunities'),
          stripLabel: t('xsHeading'),
          terminalStripLabel: t('xsHeading'),
          stageStates: {
            done: t('commonStageDone'),
            current: t('commonStageCurrent'),
            todo: t('commonStageTodo'),
          },
          busy: t('xsLoading'),
        },
        panel: {
          open: dismissing !== null,
          heading: dismissing ? dismissing.gapLine : t('xsdDismissReason'),
          closeLabel: t('commonClose'),
          onClose: () => setDismissId(null),
          /*
           🔴 WALK 2 ROW 14 — THE `required` ON THE FIELD ABOVE REACHED NOBODY.
           `Field required` draws the asterisk and sets the label's mark; the CONSTRAINT that
           refuses an empty box is the control's own `required`, and only a form reads it. ⟶
           `ActForm`, so the button works and the field earns «{الخانة} مطلوبة.» with focus
           on it. ⚠️ The three-character floor moves to `minLength`, where the browser reads
           it, from an expression only the button could see.
           */
          children: dismissing ? (
            <ActForm
              labels={{ reason: t('xsWhyNotPursued') }}
              onValidSubmit={() => void confirmDismiss(dismissing.id)}
              submitLabel={t('xsConfirmDismiss')}
              busyLabel={t('xsWorking')}
              busy={dismissBusy}
              style={crossSellDismissFormStyle}
              submitTestId="cross-sell-confirm-dismiss"
            >
              <Field label={t('xsWhyNotPursued')} name="reason" required>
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
              {dismissError ? <ErrorState title={dismissError} /> : null}
            </ActForm>
          ) : null,
        },
        testId: 'cross-sell',
      }}
    />
  );
}

function CrossSellFlow() {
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
        headingKey="xsHeading"
        introKey="xsIntro"
        sentenceKey="xsNoCustomerSelected"
        basePath="/cross-sell"
        testId="cross-sell"
      />
    );
  }

  return <CrossSellForCustomer customerId={customerId} />;
}

/*
 * 🔴 §5 — THIS SCREEN IS A قائمة, AND BEFORE MESSAGE 74 ROW 9c IT WORE NO BOARD AT ALL.
 *
 * ⚠️ AND NOTHING WENT RED ABOUT IT. `check:section-5-worklist` carried a DECLARED list of 76
 * routes that did not include this one, so «76 of 76» was true while thirty-five screens wore no
 * board and were absent from the list that would have said so. That gate reads the FILESYSTEM now.
 */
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
      {/*
        ⚠️ NO `PageHeader` HERE ANY MORE — `ListPage` draws the screen's name and sentence itself,
        and drawing both put two headings in one viewport (153/1). The «choose a customer first»
        state keeps one, because no list exists to head it.
      */}
      <Suspense fallback={null}>
        <CrossSellFlow />
      </Suspense>
    </main>
  );
}

/** The dismiss panel's own column. */
const crossSellDismissFormStyle = {
  display: 'grid',
  gap: 'var(--space-3)',
} as const;
