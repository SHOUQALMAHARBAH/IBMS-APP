'use client';

import type { Invoice, InvoiceInstalment } from '../../lib/finance/invoice-api';
import {
  MONEY_SIDE_LABEL,
  MOVEMENT_KIND_LABEL,
} from '../../lib/finance/instalments';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { Card } from '../ui/Card';
import { Table, Td, Th, Tr } from '../ui/Table';
import { cardLinesStyle, quietLineStyle } from './invoice.styles';

/** The invoice's instalments with their three dates, and every movement of money with its two sides. */
export function InvoiceMoneyCards({ invoice }: { invoice: Invoice }) {
  const { t, language } = useLanguage();
  const money = (amount: string, currency = invoice.currency) =>
    formatMoney(amount, language, currency);

  const collected = (n: InvoiceInstalment) => {
    if (n.collectedAt !== null) return formatDate(n.collectedAt, language);
    return Number(n.collectedAmount) > 0
      ? t('m7InsPartly', { المبلغ: money(n.collectedAmount) })
      : t('m7InsNotCollected');
  };

  return (
    <>
      <Card title={t('m7InsTitle')}>
        <Table data-testid="invoice-instalments">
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
                <Td>{t('m7InsOne', { الرقم: String(n.sequence) })}</Td>
                <Td numeric>{money(n.amount)}</Td>
                <Td numeric data-instalment-share={n.insurerShare.total}>
                  {money(n.insurerShare.total)}
                </Td>
                <Td>{formatDate(n.dueDate, language)}</Td>
                <Td>{collected(n)}</Td>
                <Td>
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
                        style={quietLineStyle}
                        data-remittance-paper={sent.voucherNumber}
                      >
                        {t('m8RemOnPaper', {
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
          <p style={quietLineStyle} data-split-reason>
            {t('m7InsSplitReason')}: <bdi>{invoice.splitReason}</bdi>
          </p>
        ) : null}
      </Card>
      <Card title={t('m7MovTitle')}>
        {invoice.movements.length === 0 ? (
          <p style={quietLineStyle}>{t('m7MovEmpty')}</p>
        ) : (
          <Table data-testid="invoice-movements">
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
                  <Td>
                    <div style={cardLinesStyle}>
                      <span>{t(MOVEMENT_KIND_LABEL[m.kind])}</span>
                      {m.instalmentSequence !== null &&
                      invoice.instalments.length > 1 ? (
                        <span style={quietLineStyle}>
                          {t('m7InsOne', {
                            الرقم: String(m.instalmentSequence),
                          })}
                        </span>
                      ) : null}
                    </div>
                  </Td>
                  <Td>{t(MONEY_SIDE_LABEL[m.fromSide])}</Td>
                  <Td>{t(MONEY_SIDE_LABEL[m.toSide])}</Td>
                  <Td numeric>
                    <div style={cardLinesStyle}>
                      <strong>
                        {m.amountInJod === null
                          ? money(m.amount, m.currency)
                          : money(m.amountInJod)}
                      </strong>
                      {m.exchangeRate !== null && m.rateDate !== null ? (
                        <span
                          style={quietLineStyle}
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
                  <Td>{formatDate(m.occurredAt, language)}</Td>
                  <Td>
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
