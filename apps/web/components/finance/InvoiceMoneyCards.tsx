'use client';

import Link from 'next/link';
import type { Invoice, InvoiceInstalment } from '../../lib/finance/invoice-api';
import {
  MONEY_SIDE_LABEL,
  MOVEMENT_KIND_LABEL,
  leftToPayDirect,
} from '../../lib/finance/instalments';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { CARRIED_LABEL } from '../../lib/finance/money-words';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Table, Td, Th, Tr } from '../ui/Table';
import { PrintVoucherButton } from './MoneyPaperButtons';
import { cardLinesStyle, quietBlockStyle } from './invoice.styles';

/** The invoice's instalments with their three dates, and every movement of money with its two sides. */
/** What the customer may still have paid the insurer himself of an instalment. */
export const directlyPayable = (n: InvoiceInstalment) =>
  leftToPayDirect(n.amount, [
    { amount: n.collectedAmount },
    ...n.paidDirect,
    ...n.chequesWaiting,
  ]);

export function InvoiceMoneyCards({
  invoice,
  onPaidDirect,
}: {
  invoice: Invoice;
  /** Offered to the holder of `receipt.record`: the customer paid the insurer himself (module 8 item 2). */
  onPaidDirect?: (instalment: InvoiceInstalment) => void;
}) {
  const { t, language } = useLanguage();
  const money = (amount: string, currency = invoice.currency) =>
    formatMoney(amount, language, currency);

  /** Something of it is left, so the customer may have paid that to the insurer himself. */
  const mayBeDirect = (n: InvoiceInstalment) =>
    invoice.status !== 'CANCELLED' &&
    n.collectedAt === null &&
    Number(directlyPayable(n)) > 0;

  const collected = (n: InvoiceInstalment) => {
    if (Number(n.collectedAmount) > 0) {
      return n.collectedAt !== null && n.paidDirect.length === 0
        ? formatDate(n.collectedAt, language)
        : t('m7InsPartly', { المبلغ: money(n.collectedAmount) });
    }
    return n.paidDirect.length > 0 ? null : t('m7InsNotCollected');
  };

  return (
    <>
      <Card title={t('m7InsTitle')}>
        <Table data-testid="invoice-instalments" data-pipeline-table="">
          <thead>
            <Tr>
              <Th>{t('m7InsTitle')}</Th>
              <Th numeric>{t('m7InsColAmount')}</Th>
              <Th numeric>{t('m7InsColPremium')}</Th>
              <Th>{t('m7InsColDue')}</Th>
              <Th>{t('m7InsColCollected')}</Th>
              <Th>{t('m7InsColRemitted')}</Th>
            </Tr>
          </thead>
          <tbody>
            {invoice.instalments.map((n) => (
              <Tr key={n.id} data-instalment-row={String(n.sequence)}>
                <Td data-cell-label={t('m7InsTitle')}>
                  {t('m7InsOne', { الرقم: String(n.sequence) })}
                </Td>
                <Td numeric data-cell-label={t('m7InsColAmount')}>
                  {money(n.amount)}
                </Td>
                <Td
                  numeric
                  data-cell-label={t('m7InsColPremium')}
                  data-instalment-share={n.insurerShare.total}
                >
                  {money(n.insurerShare.total)}
                </Td>
                <Td data-cell-label={t('m7InsColDue')}>
                  {formatDate(n.dueDate, language)}
                </Td>
                <Td data-cell-label={t('m7InsColCollected')}>
                  {collected(n)}
                  {n.paidDirect.map((d, i) => (
                    <span
                      key={i}
                      style={quietBlockStyle}
                      data-instalment-paid-direct={d.amount}
                    >
                      {t('m9mPaidDirect', {
                        المبلغ: money(d.amount),
                        التاريخ: formatDate(d.paidOn, language),
                      })}
                    </span>
                  ))}
                  {n.closedUncollectedAt ? (
                    <strong style={quietBlockStyle} data-instalment-closed="">
                      {t('m8UpClosedName')}{' '}
                      {formatDate(n.closedUncollectedAt, language)}
                    </strong>
                  ) : null}
                  {n.carriedByOffice ? (
                    <span style={quietBlockStyle} data-instalment-carried="">
                      {t(CARRIED_LABEL[n.carriedByOffice.way])}{' '}
                      {formatDate(n.carriedByOffice.occurredOn, language)}
                    </span>
                  ) : null}
                  {Number(n.carriedByOffice?.paidToInsurer ?? 0) > 0 ? (
                    <span
                      style={quietBlockStyle}
                      data-instalment-paid-by-office=""
                    >
                      {t('c1cpInvoiceLine', {
                        المبلغ: money(n.carriedByOffice?.paidToInsurer ?? '0'),
                      })}
                    </span>
                  ) : null}
                  {Number(n.carriedByOffice?.takenToOffice ?? 0) > 0 ? (
                    <span style={quietBlockStyle} data-instalment-to-office="">
                      {t('m14oTookLine', {
                        المبلغ: money(n.carriedByOffice?.takenToOffice ?? '0'),
                      })}
                    </span>
                  ) : null}
                  {Number(n.carriedByOffice?.owedToOffice ?? 0) > 0 ? (
                    <Link
                      href="/insurer-transfers"
                      style={quietBlockStyle}
                      data-instalment-for-office=""
                    >
                      {t('m14oOwedLine', {
                        المبلغ: money(n.carriedByOffice?.owedToOffice ?? '0'),
                      })}
                    </Link>
                  ) : null}
                  {n.chequesWaiting.map((c) => (
                    <Link
                      key={c.id}
                      href="/cheques"
                      style={quietBlockStyle}
                      data-instalment-cheque={c.id}
                    >
                      {t('m8InvChequeWaits', {
                        الرقم: ltrIsolate(c.chequeNumber),
                        المبلغ: money(c.amount),
                        التاريخ: formatDate(c.dueDate, language),
                      })}
                    </Link>
                  ))}
                  {onPaidDirect && mayBeDirect(n) ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onPaidDirect(n)}
                      data-paid-direct={String(n.sequence)}
                    >
                      {t('m8DpHeading')}
                    </Button>
                  ) : null}
                </Td>
                <Td data-cell-label={t('m7InsColRemitted')}>
                  {n.remittedAt
                    ? formatDate(n.remittedAt, language)
                    : n.partlyRemitted
                      ? null
                      : t('m7InsNotRemitted')}
                  {n.partlyRemitted ? (
                    <strong data-instalment-left={n.insurerShare.left}>
                      {t('m8ShareLeft')} {money(n.insurerShare.left)}
                    </strong>
                  ) : null}
                  {n.remittances.map((sent) =>
                    sent.voucherNumber ? (
                      <span
                        key={sent.id}
                        style={quietBlockStyle}
                        data-remittance-paper={sent.voucherNumber}
                      >
                        {sent.returned
                          ? t('m9mRemittanceBack', {
                              الرقم: ltrIsolate(sent.voucherNumber),
                              التاريخ: sent.remittedAt
                                ? formatDate(sent.remittedAt, language)
                                : '—',
                            })
                          : t('m8RemOnPaper', {
                              الرقم: ltrIsolate(sent.voucherNumber),
                              المرجع: ltrIsolate(sent.reference ?? '—'),
                            })}
                      </span>
                    ) : null,
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        {invoice.splitReason ? (
          <p style={quietBlockStyle} data-split-reason>
            {t('m7InsSplitReason')}: <bdi>{invoice.splitReason}</bdi>
          </p>
        ) : null}
      </Card>
      <Card title={t('m7MovTitle')}>
        {invoice.movements.length === 0 ? (
          <p style={quietBlockStyle}>{t('m7MovEmpty')}</p>
        ) : (
          <Table data-testid="invoice-movements" data-pipeline-table="">
            <thead>
              <Tr>
                <Th>{t('m7MovWhat')}</Th>
                <Th>{t('m7MovFrom')}</Th>
                <Th>{t('m7MovTo')}</Th>
                <Th numeric>{t('m7InsColAmount')}</Th>
                <Th>{t('m7MovWhen')}</Th>
                <Th>{t('m7MovBy')}</Th>
              </Tr>
            </thead>
            <tbody>
              {invoice.movements.map((m) => (
                <Tr key={m.id} data-movement={m.kind}>
                  <Td data-cell-label={t('m7MovWhat')}>
                    <div style={cardLinesStyle}>
                      <span>{t(MOVEMENT_KIND_LABEL[m.kind])}</span>
                      {m.instalmentSequence !== null &&
                      invoice.instalments.length > 1 ? (
                        <span style={quietBlockStyle}>
                          {t('m7InsOne', {
                            الرقم: String(m.instalmentSequence),
                          })}
                        </span>
                      ) : null}
                      {m.voucherId ? (
                        <PrintVoucherButton
                          voucherId={m.voucherId}
                          number={m.voucherNumber}
                        />
                      ) : null}
                    </div>
                  </Td>
                  <Td data-cell-label={t('m7MovFrom')}>
                    {t(MONEY_SIDE_LABEL[m.fromSide])}
                  </Td>
                  <Td data-cell-label={t('m7MovTo')}>
                    {t(MONEY_SIDE_LABEL[m.toSide])}
                  </Td>
                  <Td numeric data-cell-label={t('m7InsColAmount')}>
                    <div style={cardLinesStyle}>
                      <strong>
                        {m.amountInJod === null
                          ? money(m.amount, m.currency)
                          : money(m.amountInJod)}
                      </strong>
                      {m.exchangeRate !== null && m.rateDate !== null ? (
                        <span
                          style={quietBlockStyle}
                          dir={language === 'AR' ? 'rtl' : 'ltr'}
                          data-movement-rate
                        >
                          {t('m7MovRate', {
                            المبلغ: ltrIsolate(money(m.amount, m.currency)),
                            السعر: m.exchangeRate,
                            التاريخ: formatDate(m.rateDate, language),
                            المصدر: m.rateSource ?? '',
                          })}
                        </span>
                      ) : null}
                    </div>
                  </Td>
                  <Td data-cell-label={t('m7MovWhen')}>
                    {formatDate(m.occurredAt, language)}
                  </Td>
                  <Td data-cell-label={t('m7MovBy')}>
                    <bdi>{m.recordedByName ?? t('m7InvUnknownPerson')}</bdi>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
