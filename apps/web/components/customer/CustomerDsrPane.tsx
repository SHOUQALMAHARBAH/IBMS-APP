'use client';

/**
 * MESSAGE 74 ROW 2 — THIS CUSTOMER'S DATA-SUBJECT REQUESTS, INSIDE THE CUSTOMER FILE.
 *
 * Message 70, verbatim: *«consents and DSRs live as tabs in the customer file, with the office-wide
 * queue under «حماية البيانات».»*
 *
 * ## ⛔ THIS PANE READS, AND THE QUEUE ACTS — WHICH IS HER SENTENCE'S OWN SPLIT
 *
 * Row 2 names the acts for CONSENTS («with capture and withdraw») and names none for DSRs; the
 * second half of her sentence puts the queue under «حماية البيانات». ⟶ So the file answers «what
 * has this customer asked of us, and is any of it late», and `/dsr` stays where a request is
 * verified, started, assigned, extended and closed.
 *
 * 🔴 AND THAT IS NOT MERELY FOLLOWING THE SENTENCE. A DSR's acts are a maker/checker lifecycle —
 * `DsrRowActions` takes the viewer, two separate permission answers, a legal-hold confirmation and
 * a duty-segregation declaration. Rebuilding that beside a customer's identity fields would be a
 * SECOND implementation of a statutory workflow, free to disagree with the first about who may
 * close a request. ⛔ One register, one place it is worked.
 *
 * ## ⛔ NO NEW ARABIC
 *
 * Every string is a key `/dsr` already ships, including its own «لا توجد طلبات لأصحاب البيانات»
 * and its load-failure sentence.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate } from '../../lib/i18n/format';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { listDsrs, type DataSubjectRequest } from '../../lib/pdpl/dsr-api';
import { Card } from '../ui/Card';
import { EmptyState, ErrorState } from '../ui/EmptyState';
import { SkeletonList } from '../ui/Skeleton';
import { Table, Td, Th } from '../ui/Table';

export function CustomerDsrPane({ customerId }: { customerId: string }) {
  const { t, language } = useLanguage();
  const [requests, setRequests] = useState<DataSubjectRequest[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRequests(await listDsrs({ customerId }));
      setLoadError(null);
    } catch (err) {
      /*
       * ⚠️ «NOTHING RECORDED» AND «THE READ FAILED» ARE DIFFERENT ANSWERS, and on this register the
       * difference is PDPL-significant: telling an office this customer has made no request, when
       * what is true is that nobody could look, is an answer somebody could act on.
       */
      setRequests([]);
      setLoadError(actionErrorText(err, t, 'dsrLoadError'));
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

  if (requests === null) {
    return (
      <div data-testid="customer-pane-dsr">
        <SkeletonList rows={3} label={t('dsrLoading')} />
      </div>
    );
  }

  return (
    <div data-testid="customer-pane-dsr">
      {loadError ? (
        <ErrorState data-testid="customer-dsr-error" title={loadError} />
      ) : requests.length === 0 ? (
        <EmptyState data-testid="customer-dsr-empty" title={t('dsrNone')} />
      ) : (
        <Card>
          <Table data-testid="customer-dsr-table">
            <thead>
              <tr>
                <Th>{t('c1pDsrNumber')}</Th>
                <Th>{t('dsrTypeLabel')}</Th>
                <Th>{t('dsrColStatus')}</Th>
                <Th>{t('dsrColSlaDue')}</Th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.id}>
                  <Td>
                    {request.recordNumber === null
                      ? t('commonEmptyField')
                      : ltrIsolate(request.recordNumber)}
                  </Td>
                  <Td>{t(ENUM_LABEL.DsrType[request.type])}</Td>
                  <Td>{t(ENUM_LABEL.DsrStatus[request.status])}</Td>
                  {/* The same composed cell `/dsr` renders, overdue marker and all. */}
                  <Td>
                    {`${formatDate(request.slaDueAt, language)}${
                      request.isOverdue ? ` ${t('statusOverdue')}` : ''
                    }`}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {/*
            ⚠️ ONE LINK UNDER THE TABLE, NOT ONE PER ROW — and the first capture is what said so.
            Every row's action cell carried the same href to the same place, so a file with six
            requests drew six identical links in a column headed «الإجراء», which reads as six
            different acts. The destination is the REGISTER, so it belongs to the table rather than
            to any row in it.

            ⛔ And the href carries the CUSTOMER rather than a request id, because `/dsr` is a
            filtered register and not a record screen — pointing at an id it does not route would be
            the «dead without being broken» link `api-hrefs-resolve.py` cannot see.
          */}
          <p>
            <Link
              href={`/dsr?customerId=${encodeURIComponent(customerId)}`}
              data-testid="customer-dsr-queue-link"
            >
              {t('dsrHeading')}
            </Link>
          </p>
        </Card>
      )}
    </div>
  );
}
