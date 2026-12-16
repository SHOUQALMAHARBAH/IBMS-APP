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
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import {
  confirmConsentWithdrawal,
  listConsentRecords,
  requestConsentWithdrawal,
  type ConsentRecord,
} from '../../lib/pdpl/consent-api';
import { Card } from '../ui/Card';
import { EmptyState, ErrorState } from '../ui/EmptyState';
import { SkeletonList } from '../ui/Skeleton';
import { Table, Td, Th } from '../ui/Table';
import { ConsentRowActions } from '../pdpl/ConsentRowActions';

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
  const { t, language } = useLanguage();
  const [records, setRecords] = useState<ConsentRecord[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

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

  async function act(
    id: string,
    fn: (id: string) => Promise<unknown>,
    fallback: 'consRequestError' | 'consWithdrawError',
  ): Promise<void> {
    setActionError(null);
    setBusyId(id);
    try {
      await fn(id);
      await load();
    } catch (err) {
      setActionError(actionErrorText(err, t, fallback));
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
          <Table data-testid="customer-consents-table">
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
                  <Td>{t(ENUM_LABEL.ConsentPurpose[record.purpose])}</Td>
                  <Td>{record.isMarketing ? t('commonYes') : t('commonNo')}</Td>
                  {/* The same three-way branch `/consent` renders, in the same order. */}
                  <Td>
                    {record.withdrawnAt
                      ? t('consPreviouslyWithdrawn', {
                          التاريخ: formatDate(record.withdrawnAt, language),
                        })
                      : record.isActive
                        ? t('consStatusActive')
                        : t('consStatusNeverGranted')}
                  </Td>
                  <Td>{record.consentTextVersion}</Td>
                  <Td>
                    <ConsentRowActions
                      record={record}
                      canManage={canManage}
                      busyId={busyId}
                      onRequestWithdrawal={(id) =>
                        void act(id, requestConsentWithdrawal, 'consRequestError')
                      }
                      onConfirmWithdrawal={(id) =>
                        void act(id, confirmConsentWithdrawal, 'consWithdrawError')
                      }
                    />
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </div>
  );
}
