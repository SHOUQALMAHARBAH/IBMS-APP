'use client';

/**
 * MESSAGE 74 ROW 2 — THIS CUSTOMER'S CONSENTS, INSIDE THE CUSTOMER FILE.
 *
 * Message 70, verbatim: *«consents and DSRs live as tabs in the customer file, with the office-wide
 * queue under «حماية البيانات».»*
 *
 * ## 🔴 WHAT MESSAGE 71 BUILT, AND WHY IT WAS ONLY HALF
 *
 * It made the counted `consents` tab a LINK to `/consent?customerId=…`, and said so in the customer
 * screen's own comment: *«the half of her «consents and DSRs become tabs here» that can be answered
 * without building a second, ungated path to rows `/consent` gates»*. That caution named the real
 * hazard and drew the wrong conclusion — the answer is not to leave the file without the rows, it
 * is to gate the PANE on the same code the rows are gated on.
 *
 * ⟶ This pane renders only for a reader holding `consent.manage`, which is exactly what
 *   `GET /consent-records` requires. A reader without it never sees the tab (decision 182 ruling 6:
 *   a tab the reader may not open never arrives), and a reader with it was always entitled to these
 *   rows — they were three clicks and a filter away.
 *
 * ## ⛔ AND THE OFFICE-WIDE SCREEN IS NOT REPLACED
 *
 * `/consent` stays as the QUEUE, which is her sentence's second half. This is the same rows through
 * the same route under the same gate, filtered to one customer.
 *
 * ## ⛔ NOT ONE WORD OF NEW ARABIC
 *
 * Every string here is a key `/consent` already ships — the headings, the four state words, the
 * «لا توجد سجلات موافقة بعد» and `consPreviouslyWithdrawn`'s dated sentence. ⚠️ A pane showing the
 * same rows in different words would be a second vocabulary for one register, which is how two
 * screens start disagreeing about what a row says.
 */

import { useCallback, useEffect, useState } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { consentVersionText } from '../../lib/pdpl/consent-version';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import {
  listConsentRecords,
  requestConsentWithdrawal,
  type ConsentRecord,
} from '../../lib/pdpl/consent-api';
import { ConsentCaptureWidget } from '../pdpl/ConsentCaptureWidget';
import { Card } from '../ui/Card';
import { EmptyState, ErrorState } from '../ui/EmptyState';
import { SkeletonList } from '../ui/Skeleton';
import { Table, Td, Th } from '../ui/Table';
import { ConsentRowActions } from '../pdpl/ConsentRowActions';
import {
  ConsentStanding,
  ConsentWithdrawalPanel,
  WithdrawAllAct,
  type ConsentAct,
} from '../pdpl/ConsentWithdrawal';

export function CustomerConsentsPane({
  customerId,
  canManage,
}: {
  customerId: string;
  /**
   * `consent.manage`, read by the caller.
   *
   * ⚠️ A PROP RATHER THAN A READ OF ITS OWN. The customer screen already decides whether the TAB
   * exists from the same value, and two reads of one permission are two places for them to
   * disagree — which on this screen would mean a tab that opens onto a refusal.
   */
  canManage: boolean;
}) {
  const { t } = useLanguage();
  const [records, setRecords] = useState<ConsentRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  /* What the table changed is read again by the three boxes above it. */
  const [round, setRound] = useState(0);
  const [openAct, setOpenAct] = useState<ConsentAct | null>(null);

  const load = useCallback(async () => {
    try {
      setRecords(await listConsentRecords({ customerId }));
      setLoadError(null);
    } catch (err) {
      /*
       * ⚠️ THE LIST BECOMES `[]` AND THE ERROR IS KEPT, so the render can tell «nothing is
       * recorded» from «the read failed». `check:four-states`' own subject, and decision 170's
       * defect when the two are confused: telling an office there is no consent on a file when
       * what is true is that nobody could look.
       */
      setRecords([]);
      setLoadError(actionErrorText(err, t, 'consLoadError'));
    }
  }, [customerId, t]);

  useEffect(() => {
    /*
     * ⚠️ WRAPPED, BECAUSE `react-hooks/set-state-in-effect` REFUSES THE BARE CALL. A `void load()`
     * whose body sets state synchronously is a setState inside the effect body; the async wrapper
     * is the shape every other loader here uses (`ConsentCaptureWidget`, the screens) and it is
     * what defers the write past the effect's own run.
     */
    void (async () => {
      await load();
    })();
  }, [load]);

  async function askedBack(id: string): Promise<void> {
    setActionError(null);
    setBusyId(id);
    try {
      await requestConsentWithdrawal(id);
      await load();
    } catch (err) {
      setActionError(actionErrorText(err, t, 'consRequestError'));
    } finally {
      setBusyId(null);
    }
  }

  if (records === null) {
    return (
      <div data-testid="customer-pane-consents">
        <SkeletonList rows={3} label={t('consLoading')} />
      </div>
    );
  }

  return (
    <div data-testid="customer-pane-consents">
      {/*
        🔴 WALK FINDING L9 — A CONSENT IS RECORDED FROM THE CUSTOMER FILE.
        ══════════════════════════════════════════════════════════════════════════════════════

        This pane LISTED consents and could withdraw one, and there was no way to take a new one:
        the capture control existed and was mounted at five touchpoints, every one of them a
        screen further along a chain. ⚠️ So an officer with the customer in front of them — on the
        phone, at a counter — had to find a cross-sell or an assessment to record a consent
        against, which is the step her sentence is about.

        ⛔ AND THIS IS NOT A SECOND IMPLEMENTATION. It is the SAME `ConsentCaptureWidget` those
        five screens mount: it reads the office's published text, shows it, records the CHANNEL,
        and points the record at the version that was shown (decision 189). A second capture
        written here would be a second home for the one act that must be provable.

        ⚠️ ABOVE THE LIST, AND OUTSIDE THE EMPTY/ERROR BRANCH BELOW, which is the whole point: a
        file with no consent on it is exactly the file a consent most needs taking on, and a
        capture control that appeared only once a consent existed would be unreachable on the
        first one.

        ⛔ AND IT IS NOT ONE WIDGET PER PURPOSE-IN-THE-ENUM. `CLAIMS` is a claims touchpoint and
        `OTHER` names nothing a reader could act on; the three here are the purposes an office
        takes at the customer level — underwriting, sharing with the insurer, and marketing —
        and decision 189's own source forbids bundling contract consent with marketing consent in
        one box, which three separate widgets honour by construction.
      */}
      {canManage ? (
        <Card data-testid="customer-consents-capture">
          {(
            [
              'UNDERWRITING',
              'SHARING_WITH_INSURER',
              'MARKETING',
            ] as const
          ).map((purpose) => (
            <ConsentCaptureWidget
              key={`${purpose}-${round}`}
              onChanged={load}
              customerId={customerId}
              formAddress={`/customers/${customerId}?pane=consents`}
              purpose={purpose}
              /* ⛔ The purpose's own shipped word, from the register's total map. No label is
                 written here — decision 180 ruling 1 covers refusals and errors, not names. */
              label={t(ENUM_LABEL.ConsentPurpose[purpose])}
            />
          ))}
        </Card>
      ) : null}

      {loadError ? (
        <ErrorState data-testid="customer-consents-error" title={loadError} />
      ) : records.length === 0 ? (
        <EmptyState
          data-testid="customer-consents-empty"
          title={t('consNone')}
        />
      ) : (
        <Card>
          {actionError ? (
            <ErrorState
              data-testid="customer-consents-action-error"
              title={actionError}
            />
          ) : null}
          {canManage ? (
            <WithdrawAllAct
              customerId={customerId}
              records={records}
              onAct={setOpenAct}
            />
          ) : null}
          <Table data-testid="customer-consents-table" data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('consPurposeLabel')}</Th>
                <Th>{t('consColMarketing')}</Th>
                <Th>{t('consColStatus')}</Th>
                <Th>{t('consColTextVersion')}</Th>
                <Th>{t('consColActions')}</Th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id}>
                  {/* ⛔ The ENUM's label, not the stored value — `/consent` records why: the raw
                      member shipped here once, beside two cells that were already translated. */}
                  <Td data-cell-label={t('consPurposeLabel')}>
                    {t(ENUM_LABEL.ConsentPurpose[record.purpose])}
                  </Td>
                  <Td data-cell-label={t('consColMarketing')}>{record.isMarketing ? t('commonYes') : t('commonNo')}</Td>
                  <Td data-cell-label={t('consColStatus')}>
                    <ConsentStanding record={record} />
                  </Td>
                  <Td data-cell-label={t('consColTextVersion')}>{consentVersionText(record.consentTextVersion)}</Td>
                  <Td>
                    <ConsentRowActions
                      record={record}
                      canManage={canManage}
                      busyId={busyId}
                      onRequestWithdrawal={(id) =>
                        void askedBack(id)
                      }
                      onAct={setOpenAct}
                    />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
      <ConsentWithdrawalPanel
        act={openAct}
        records={records}
        onClose={() => setOpenAct(null)}
        onSaved={async () => {
          await load();
          setRound((n) => n + 1);
        }}
      />
    </div>
  );
}
