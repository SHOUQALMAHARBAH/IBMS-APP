'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { invoiceNumberText } from '../../lib/finance/invoice-number';
import type { NumberSeries } from '../../lib/finance/money-api';
import { meansText } from '../../lib/finance/payment-means';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { insurerDisplayName } from '../../lib/i18n/names';
import type { TranslationKey } from '../../lib/i18n/translations';
import { usePickedSinceArrival } from '../../lib/navigation/arrival';
import {
  downloadPartnerStatement,
  getPartnerStatement,
  openPartnerInvoice,
  payPartner,
  recordPartnerGaveBack,
  recordPartnerInvoice,
  savePartnerTaxNumber,
  type PartnerLine,
  type PartnerLineKind,
} from '../../lib/partner-share/partner-share-api';
import {
  cfCardStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { BookSwitch, PolicyCell } from '../commission/shared';
import { useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyList,
  MONEY_PAGE_SIZE,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import { PrintVoucherButton } from '../finance/MoneyPaperButtons';
import { moneyFigureStyle } from '../finance/money.styles';
import { StoredFileButton } from '../module12/Module12bShared';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { RecordPage } from '../templates';
import { PartnerReader } from './PartnerReader';
import { Badge, Button, SidePanel, Table, Td, Th, Tr } from '../ui';
import { Ltr } from '../ui/Ltr';
import {
  PartnerInvoiceForm,
  PartnerMoneyForm,
  PartnerTaxNumberForm,
} from './partner-forms';

const KIND_LABEL: Record<PartnerLineKind, TranslationKey> = {
  DUE: 'm13sKind_DUE',
  REVERSED: 'm13sKind_REVERSED',
  PARTNER_SHARE_PAID: 'm13sKind_PARTNER_SHARE_PAID',
  PARTNER_SHARE_PAID_RETURNED: 'm13sKind_PARTNER_SHARE_PAID_RETURNED',
  PARTNER_SHARE_GIVEN_BACK: 'm13sKind_PARTNER_SHARE_GIVEN_BACK',
  PARTNER_SHARE_GIVEN_BACK_CANCELLED:
    'm13sKind_PARTNER_SHARE_GIVEN_BACK_CANCELLED',
};
type Panel =
  | { of: 'pay'; withInvoice?: boolean }
  | { of: 'given-back' }
  | { of: 'tax-number' }
  | { of: 'invoice'; paymentId: string };
const HEADING: Record<Panel['of'], TranslationKey> = {
  pay: 'm13sPay',
  'given-back': 'm13sGaveBack',
  'tax-number': 'm13sTaxNumber',
  invoice: 'm13sInvoiceRecord',
};

/** MODULE 13 part 2 item 5 — one partner's statement, from the movements, and his payments. */
function Statement({ partnerId }: { partnerId: string }) {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const address = useSearchParams();
  const [picked, setPicked] = usePickedSinceArrival<NumberSeries>();
  // A paper left in a form comes back by an address in small letters.
  const series: NumberSeries =
    picked ??
    (address.get('series')?.toUpperCase() === 'LIFE' ? 'LIFE' : 'GENERAL');
  const [search, setSearch] = useState('');
  const [page, setPage] = usePageOf(`${series}|${search}`);
  const fetcher = useCallback(
    () =>
      getPartnerStatement(partnerId, {
        series,
        search: search || undefined,
        page,
        pageSize: MONEY_PAGE_SIZE,
      }),
    [partnerId, series, search, page],
  );
  const { data, current, failed, busy, reload } = useMoneyData(
    fetcher,
    'm13sLoadError',
  );
  const act = useMoneyAct('m13sActFailed');
  const [panel, setPanel] = useState<Panel | null>(null);
  const open = (next: Panel) => {
    act.start();
    setPanel(next);
  };
  const send = (step: () => Promise<string>) =>
    void act.run(async () => {
      const said = await step();
      setPanel(null);
      act.say(said);
      await reload();
    });

  const money = (amount: string) => formatMoney(amount, language);
  const name = data?.partner.name ?? null;
  const hasTaxNumber = Boolean(data?.partner.taxNumber);
  const mayPay = hasPermission(user, 'partner-share.pay');
  const owes = Number(data?.totals.toGiveBack ?? 0) > 0;
  const left = Number(data?.totals.left ?? 0) > 0;
  const file = (format: 'xlsx' | 'pdf') => () =>
    downloadPartnerStatement(partnerId, series, format);
  const fileName = `${t('m13sStatement')}-${name ?? ''}`;
  const here = `/partner-shares/${partnerId}?series=${series.toLowerCase()}`;

  return (
    <div style={cfStackStyle} data-testid="partner-statement">
      <OpenForUnsavedPaper
        onArrive={(arrived) => {
          if (!mayPay) return;
          const paymentId = arrived.get('invoice');
          open(
            paymentId
              ? { of: 'invoice', paymentId }
              : { of: 'pay', withInvoice: true },
          );
        }}
      />
      <RecordPage
        monogram={(name ?? t('m13sStatement')).slice(0, 2)}
        name={
          name === null
            ? t('m13sStatement')
            : t('m13sStatementOf', { الوسيط: name })
        }
        status={owes ? { label: t('m13sGiveBackOwed'), tone: 'warning' } : null}
        facts={
          data
            ? [
                {
                  label: null,
                  value: t('m9cAsOf', {
                    التاريخ: formatDate(data.asOf, language),
                  }),
                },
                {
                  label: t('m13sLicence'),
                  value: data.partner.licenseNumber ? (
                    <Ltr>{data.partner.licenseNumber}</Ltr>
                  ) : (
                    t('m13NotRecorded')
                  ),
                },
                {
                  label: t('m13sTaxNumber'),
                  value: data.partner.taxNumber ? (
                    <Ltr>{data.partner.taxNumber}</Ltr>
                  ) : (
                    t('m13NotRecorded')
                  ),
                },
              ]
            : []
        }
        primaryAction={
          mayPay && (left || owes) ? (
            <Button
              variant="primary"
              onClick={() => open({ of: owes ? 'given-back' : 'pay' })}
              data-testid={
                owes ? 'partner-given-back-open' : 'partner-pay-open'
              }
            >
              {t(owes ? 'm13sGaveBack' : 'm13sPay')}
            </Button>
          ) : null
        }
        moreActions={
          <span style={cfRowStyle}>
            {data ? (
              <>
                <StoredFileButton
                  label={t('m9cExcel')}
                  fileName={fileName}
                  fetchFile={file('xlsx')}
                  testId="partner-statement-xlsx"
                />
                <StoredFileButton
                  label={t('m9cPdf')}
                  fileName={fileName}
                  fetchFile={file('pdf')}
                  testId="partner-statement-pdf"
                />
              </>
            ) : null}
            {mayPay && data ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => open({ of: 'tax-number' })}
                data-testid="partner-tax-number-open"
              >
                {t(hasTaxNumber ? 'm13sTaxNumberChange' : 'm13sTaxNumberEdit')}
              </Button>
            ) : null}
          </span>
        }
        journey={[]}
        journeyLabels={null}
        tabs={[]}
        activeTab={null}
        onSelectTab={() => undefined}
        tabStripLabel={t('m13sStatement')}
      >
        <div style={cfStackStyle}>
          <BookSwitch value={series} onChange={setPicked} />
          {data && current ? (
            <section style={cfCardStyle} data-partner-figures={data.series}>
              <span style={cfQuietStyle}>
                {t(owes ? 'm13sGiveBackOwed' : 'm13sLeft')}
              </span>
              <span style={moneyFigureStyle}>
                {money(owes ? data.totals.toGiveBack : data.totals.left)}
              </span>
              <MoneyFacts
                facts={[
                  {
                    term: t('m13sReceived'),
                    value: money(data.totals.commissionReceived),
                    key: 'received',
                  },
                  {
                    term: t('m13sOfficeShare'),
                    value: money(data.totals.officeShare),
                    key: 'office',
                  },
                  {
                    term: t('m13sOwed'),
                    value: money(data.totals.owed),
                    key: 'owed',
                  },
                  {
                    term: t('m13sPaid'),
                    value: money(data.totals.paid),
                    key: 'paid',
                  },
                  data.totals.withoutInvoice === 0
                    ? null
                    : {
                        term: t('m13sWithoutInvoice'),
                        value: formatNumber(
                          data.totals.withoutInvoice,
                          language,
                        ),
                        key: 'without-invoice',
                      },
                ]}
              />
            </section>
          ) : null}
          <MoneyList
            page={current ? data : null}
            failed={failed}
            busy={busy}
            onRetry={() => void reload()}
            onPage={setPage}
            onSearch={setSearch}
            searchKey="m13sSearch"
            searched={search}
            empty={{ title: t('m13sRowsEmpty'), next: t('m13sRowsEmptyNext') }}
            testId="partner-statement-rows"
          >
            {(rows) => (
              <Table data-pipeline-table="">
                <thead>
                  <tr>
                    <Th>{t('m8ColDay')}</Th>
                    <Th>{t('m13sColMovement')}</Th>
                    <Th>{t('m13sColFrom')}</Th>
                    <Th numeric>{t('m13sColChange')}</Th>
                    <Th numeric>{t('m13sColBalance')}</Th>
                    <Th>{t('m13sColInvoice')}</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <Tr
                      key={row.id}
                      data-partner-line={row.id}
                      data-kind={row.kind}
                    >
                      <Td data-cell-label={t('m8ColDay')}>
                        {formatDate(row.occurredOn, language)}
                      </Td>
                      <Td data-cell-label={t('m13sColMovement')}>
                        <LineCell line={row} />
                      </Td>
                      <Td data-cell-label={t('m13sColFrom')}>
                        <FromCell line={row} />
                      </Td>
                      <Td numeric data-cell-label={t('m13sColChange')}>
                        <strong>{money(row.change)}</strong>
                      </Td>
                      <Td numeric data-cell-label={t('m13sColBalance')}>
                        {money(row.balance)}
                      </Td>
                      <Td data-cell-label={t('m13sColInvoice')}>
                        <InvoiceCell
                          line={row}
                          onRecord={
                            mayPay
                              ? (paymentId) =>
                                  open({ of: 'invoice', paymentId })
                              : null
                          }
                        />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            )}
          </MoneyList>
        </div>
      </RecordPage>
      <SidePanel
        open={panel !== null}
        heading={panel ? t(HEADING[panel.of]) : ''}
        closeLabel={t('commonClose')}
        onClose={() => {
          act.start();
          setPanel(null);
        }}
        error={act.error}
        testId="partner-panel"
      >
        {panel === null || data === null ? null : panel.of === 'tax-number' ? (
          <PartnerTaxNumberForm
            now={data.partner.taxNumber ?? ''}
            busy={act.busy}
            onSend={(taxNumber) =>
              send(async () => {
                await savePartnerTaxNumber(partnerId, taxNumber);
                return t('m13sSaved');
              })
            }
          />
        ) : panel.of === 'invoice' ? (
          <PartnerInvoiceForm
            formAddress={`${here}&invoice=${panel.paymentId}`}
            busy={act.busy}
            onSend={(input) =>
              send(async () => {
                await recordPartnerInvoice(panel.paymentId, input);
                return t('m13sInvoiceDone');
              })
            }
          />
        ) : (
          <PartnerMoneyForm
            key={panel.of}
            way={panel.of}
            due={money(
              panel.of === 'pay' ? data.totals.left : data.totals.toGiveBack,
            )}
            amount={
              panel.of === 'pay' ? data.totals.left : data.totals.toGiveBack
            }
            formAddress={`${here}&form=pay`}
            startWithInvoice={panel.of === 'pay' && panel.withInvoice}
            busy={act.busy}
            onSend={(input) =>
              send(async () => {
                const paying = panel.of === 'pay';
                const { voucherNumber } = await (
                  paying ? payPartner : recordPartnerGaveBack
                )(partnerId, { series, ...input });
                return t(paying ? 'm13sPaidDone' : 'm13sGaveBackDone', {
                  الرقم: ltrIsolate(voucherNumber),
                });
              })
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </div>
  );
}

/** What moved, on which paper, and what became of that paper. */
function LineCell({ line }: { line: PartnerLine }) {
  const { t } = useLanguage();
  const { payment } = line;
  return (
    <>
      <strong>{t(KIND_LABEL[line.kind])}</strong>
      {line.voucherNumber ? (
        <p style={cfQuietStyle}>
          {t('m13sVoucher', { الرقم: ltrIsolate(line.voucherNumber) })}
          {line.means ? ` · ${meansText(t, line.means)}` : null}
          {line.reference ? (
            <>
              {' · '}
              <Ltr>{line.reference}</Ltr>
            </>
          ) : null}
        </p>
      ) : null}
      {payment?.cancelled ? (
        <Badge tone="neutral">{t('m13sCancelled')}</Badge>
      ) : null}
      {payment?.returned ? (
        <Badge tone="warning">{t('m13sReturned')}</Badge>
      ) : null}
      {payment?.cancellationWaits ? (
        <Badge tone="info">{t('m13sWaits')}</Badge>
      ) : null}
      {payment && line.voucherId ? (
        <div>
          <PrintVoucherButton
            voucherId={line.voucherId}
            number={line.voucherNumber}
          />
        </div>
      ) : null}
    </>
  );
}

const isOfAPolicy = (
  line: PartnerLine,
): line is PartnerLine & { policyId: string; insuranceLine: string } =>
  line.policyId !== null;

/** The policy his share came from, and how it was reached. */
function FromCell({ line }: { line: PartnerLine }) {
  const { t, language } = useLanguage();
  const money = (amount: string) => formatMoney(amount, language);
  if (!isOfAPolicy(line)) return <>—</>;
  return (
    <>
      <PolicyCell policy={{ ...line, id: line.policyId }} />
      {line.insurer ? (
        <p style={cfQuietStyle}>
          <bdi>{insurerDisplayName(line.insurer, language)}</bdi>
        </p>
      ) : null}
      {line.sharePercent && line.commissionAmount ? (
        <p style={cfQuietStyle}>
          {t('m13sPercentOf', {
            النسبة: line.sharePercent,
            المبلغ: money(line.commissionAmount),
          })}
          {line.officeAmount
            ? ` · ${t('m13sOfficeKeeps', { المبلغ: money(line.officeAmount) })}`
            : null}
        </p>
      ) : null}
      {line.settlementNumber ? (
        <p style={cfQuietStyle}>
          {t('m13sSettlement', {
            الرقم: invoiceNumberText(line.settlementNumber, t),
          })}
        </p>
      ) : null}
    </>
  );
}

function InvoiceCell({
  line,
  onRecord,
}: {
  line: PartnerLine;
  onRecord: ((paymentId: string) => void) | null;
}) {
  const { t, language } = useLanguage();
  const { payment } = line;
  if (line.kind !== 'PARTNER_SHARE_PAID' || payment === null) return <>—</>;
  const { invoice } = payment;
  if (invoice) {
    return (
      <div data-partner-invoice={invoice.number}>
        <p>
          {t('m13sInvoiceLine', {
            الرقم: ltrIsolate(invoice.number),
            التاريخ: formatDate(invoice.issuedOn, language),
          })}
        </p>
        {invoice.taxAmount ? (
          <p style={cfQuietStyle}>
            {t('m13sInvoiceTaxLine', {
              المبلغ: formatMoney(invoice.taxAmount, language),
            })}
          </p>
        ) : null}
        {invoice.fileName ? (
          <StoredFileButton
            label={t('m13sInvoiceOpen')}
            fileName={invoice.number}
            fetchFile={() => openPartnerInvoice(payment.id)}
            testId={`partner-invoice-open-${payment.id}`}
          />
        ) : null}
      </div>
    );
  }
  if (payment.cancelled || payment.returned) return <>—</>;
  return (
    <>
      <p style={cfQuietStyle}>{t('m13sInvoiceNone')}</p>
      {onRecord ? (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onRecord(payment.id)}
          data-testid={`partner-invoice-record-${payment.id}`}
        >
          {t('m13sInvoiceRecord')}
        </Button>
      ) : null}
    </>
  );
}

/** Where the reader came from. */
function BackToPartners() {
  const { t } = useLanguage();
  return <Link href="/partner-shares">{t('m13sBack')}</Link>;
}

export function PartnerStatement({ partnerId }: { partnerId: string }) {
  return (
    <PartnerReader>
      <BackToPartners />
      <Statement partnerId={partnerId} />
    </PartnerReader>
  );
}
