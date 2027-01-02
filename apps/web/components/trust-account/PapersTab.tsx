'use client';

import { useCallback, useState } from 'react';
import {
  askToCancelVoucher,
  listVouchers,
  recordOtherMovement,
  type NumberSeries,
  type Voucher,
  type VoucherBook,
} from '../../lib/finance/money-api';
import {
  BOOK_LABEL,
  SERIES_LABEL,
  voucherPurposeLabel,
  voucherText,
} from '../../lib/finance/money-words';
import { meansText } from '../../lib/finance/payment-means';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfCardStyle,
  cfFormStyle,
  cfGridStyle,
  cfHeadingStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import {
  CheckRow,
  ChoiceField,
  NoteField,
  PanelSubmit,
} from '../employee/staff-form';
import {
  MeansFields,
  useMeansFields,
  useMeansLabels,
} from '../finance/MeansFields';
import {
  REPEATED_MOVEMENT,
  useInsurerWord,
  useMoneyAct,
} from '../finance/money-act';
import {
  MoneyList,
  MONEY_PAGE_SIZE,
  useMoneyData,
} from '../finance/money-list';
import { moneyChoicesStyle, moneyHeadStyle } from '../finance/money.styles';
import { InOtherCurrency } from '../finance/OtherCurrency';
import { PrintVoucherButton } from '../finance/MoneyPaperButtons';
import {
  Badge,
  Button,
  Field,
  Form,
  SidePanel,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
} from '../ui';
import { DateField } from '../ui/DateField';
import { EntitySearch } from '../ui/EntitySearch';
import { todayForDateInput } from '../ui/Field';
import { Ltr } from '../ui/Ltr';

/**
 * MODULE 8 item 4 — the two books: receipt papers and payment papers, each numbered without a gap per
 * type of insurance and year (art. 17/أ/٧). The books come first, because «is a number missing» is what
 * an inspector asks; the papers themselves come under them.
 */
export function PapersTab({
  canManage,
  canAskToCancel,
}: {
  canManage: boolean;
  /** Owner decision 250: asks for a voucher to be cancelled; another person answers. */
  canAskToCancel: boolean;
}) {
  const { t, language } = useLanguage();
  const insurerWord = useInsurerWord();
  const [page, setPage] = useState(0);
  const [book, setBook] = useState<VoucherBook | ''>('');
  const [series, setSeries] = useState<NumberSeries | ''>('');
  const [recording, setRecording] = useState(false);
  const act = useMoneyAct('m8OtherFailed');
  const [cancelling, setCancelling] = useState<Voucher | null>(null);
  const cancelAct = useMoneyAct('m14vFailed');
  const fetcher = useCallback(
    () =>
      listVouchers({
        book: book || undefined,
        series: series || undefined,
        page,
        pageSize: MONEY_PAGE_SIZE,
      }),
    [book, series, page],
  );
  const { data, failed, busy, reload } = useMoneyData(
    fetcher,
    'm8PapersLoadError',
  );
  const money = (amount: string) => formatMoney(amount, language);

  return (
    <div style={cfStackStyle}>
      {data && data.books.length > 0 ? (
        <div style={cfGridStyle} data-testid="voucher-books">
          {data.books.map((b) => (
            <section
              key={`${b.book}-${b.series}-${b.year}`}
              style={cfCardStyle}
              data-voucher-book={`${b.book}-${b.series}-${b.year}`}
              data-whole={String(b.whole)}
            >
              <div style={moneyHeadStyle}>
                <h2 style={cfHeadingStyle}>
                  {t('m8BookTitle', {
                    السند: t(BOOK_LABEL[b.book]),
                    النوع: t(SERIES_LABEL[b.series]),
                    السنة: String(b.year),
                  })}
                </h2>
                <Badge tone={b.whole ? 'success' : 'warning'}>
                  {t(b.whole ? 'm8BookWhole' : 'm8BookGap')}
                </Badge>
              </div>
              <p style={cfQuietStyle}>
                {t('m8BookLine', {
                  الأول: ltrIsolate(`${b.year}/${b.first}`),
                  الأخير: ltrIsolate(`${b.year}/${b.last}`),
                  العدد: formatNumber(b.papers, language),
                  المبلغ: money(b.total),
                })}
              </p>
              {b.cancelled > 0 ? (
                <p style={cfQuietStyle} data-testid="book-cancelled">
                  {t('m14sBookCancelled', {
                    العدد: formatNumber(b.cancelled, language),
                  })}
                </p>
              ) : null}
            </section>
          ))}
        </div>
      ) : null}

      <div style={moneyHeadStyle}>
        <div style={moneyChoicesStyle}>
          <ChoiceField
            label={t('m8FilterBook')}
            name="book"
            value={book}
            onChange={(next) => {
              setPage(0);
              setBook(next);
            }}
            options={(['RECEIPT', 'PAYMENT'] as const).map((value) => ({
              value,
              label: t(BOOK_LABEL[value]),
            }))}
            emptyLabel={t('m8FilterAll')}
            testId="voucher-book-filter"
          />
          <ChoiceField
            label={t('m8TaServes')}
            name="series"
            value={series}
            onChange={(next) => {
              setPage(0);
              setSeries(next);
            }}
            options={(['GENERAL', 'LIFE'] as const).map((value) => ({
              value,
              label: t(SERIES_LABEL[value]),
            }))}
            emptyLabel={t('m8FilterAll')}
            testId="voucher-series-filter"
          />
        </div>
        {canManage ? (
          <Button
            variant="secondary"
            onClick={() => {
              act.start();
              setRecording(true);
            }}
            data-testid="other-movement-open"
          >
            {t('m8OtherOpen')}
          </Button>
        ) : null}
      </div>

      <MoneyList
        page={data}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        searched={book || series}
        empty={{ title: t('m8PapersEmpty'), next: t('m8PapersEmptyNext') }}
        testId="vouchers"
      >
        {(items) => (
          <Table data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m8ColPaper')}</Th>
                <Th>{t('m8ColFor')}</Th>
                <Th>{t('m8ColParty')}</Th>
                <Th numeric>{t('m7InsColAmount')}</Th>
                <Th>{t('m8ColDay')}</Th>
                <Th>{t('m8ColBank')}</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((v) => (
                <Tr key={v.id} data-voucher={v.number}>
                  <Td data-cell-label={t('m8ColPaper')}>
                    {voucherText(t, v)}
                    {v.writtenForOldMovement ? (
                      <p style={cfQuietStyle}>{t('m8VoucherOld')}</p>
                    ) : null}
                    {v.cancelledOn ? (
                      <p style={cfQuietStyle} data-voucher-cancelled="">
                        <Badge tone="danger">{t('m14vCancelledMark')}</Badge>{' '}
                        {t('m14vCancelledLine', {
                          التاريخ: formatDate(v.cancelledOn, language),
                          السبب: v.cancelReason ?? '—',
                        })}
                      </p>
                    ) : v.cancellationWaits ? (
                      <p style={cfQuietStyle} data-voucher-cancel-waits="">
                        <Badge tone="warning">{t('m14vWaits')}</Badge>
                      </p>
                    ) : null}
                    <div style={cfRowStyle}>
                      <PrintVoucherButton voucherId={v.id} number={v.number} />
                      {canAskToCancel &&
                      !v.cancelledOn &&
                      !v.cancellationWaits &&
                      !v.returnedOn ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            cancelAct.start();
                            setCancelling(v);
                          }}
                          data-ask-cancel={v.number}
                        >
                          {t('m14vAsk')}
                        </Button>
                      ) : null}
                    </div>
                  </Td>
                  <Td data-cell-label={t('m8ColFor')}>
                    {t(voucherPurposeLabel(v))}
                    {v.otherPurposeReason ? (
                      <p style={cfQuietStyle}>
                        <bdi>{v.otherPurposeReason}</bdi>
                      </p>
                    ) : null}
                  </Td>
                  <Td data-cell-label={t('m8ColParty')}>
                    <bdi>
                      {v.customerName ??
                        v.partnerName ??
                        (v.insurerName === null ? '—' : insurerWord(v))}
                    </bdi>
                  </Td>
                  <Td numeric data-cell-label={t('m7InsColAmount')}>
                    <strong>{money(v.totalAmount)}</strong>
                    <InOtherCurrency of={v.otherCurrency} />
                  </Td>
                  <Td data-cell-label={t('m8ColDay')}>
                    {formatDate(v.occurredOn, language)}
                    <p style={cfQuietStyle}>
                      {meansText(t, v.means)}
                      {v.reference ? (
                        <>
                          {' · '}
                          <Ltr>{v.reference}</Ltr>
                        </>
                      ) : null}
                    </p>
                  </Td>
                  <Td data-cell-label={t('m8ColBank')}>
                    {v.seenByTheBankOn
                      ? t('m8BankSeen', {
                          التاريخ: formatDate(v.seenByTheBankOn, language),
                        })
                      : t('m8BankNotSeen')}
                    {v.returnedOn ? (
                      <p
                        style={cfQuietStyle}
                        data-paper-returned={v.returnedOn}
                      >
                        {t('m9mPaperBack', {
                          التاريخ: formatDate(v.returnedOn, language),
                        })}
                      </p>
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </MoneyList>

      <SidePanel
        open={recording}
        heading={t('m8OtherOpen')}
        closeLabel={t('commonClose')}
        onClose={() => setRecording(false)}
        error={act.error}
        testId="other-movement-panel"
      >
        <OtherMovementForm
          busy={act.busy}
          asksAnother={act.asked.includes(REPEATED_MOVEMENT)}
          onSend={(input) =>
            void act.run(async () => {
              const written = await recordOtherMovement(input);
              setRecording(false);
              act.say(
                t('m8OtherDone', { الرقم: ltrIsolate(written.voucherNumber) }),
              );
              await reload();
            })
          }
        />
      </SidePanel>
      {act.toast}

      <SidePanel
        open={cancelling !== null}
        heading={t('m14vAsk')}
        closeLabel={t('commonClose')}
        onClose={() => setCancelling(null)}
        error={cancelAct.error}
        testId="voucher-cancel-panel"
      >
        {cancelling === null ? null : (
          <AskToCancelForm
            key={cancelling.id}
            voucher={cancelling}
            busy={cancelAct.busy}
            onSend={(reason) =>
              void cancelAct.run(async () => {
                await askToCancelVoucher(cancelling.id, reason);
                setCancelling(null);
                cancelAct.say(t('m14vAskDone'));
                await reload();
              })
            }
          />
        )}
      </SidePanel>
      {cancelAct.toast}
    </div>
  );
}

function AskToCancelForm({
  voucher,
  busy,
  onSend,
}: {
  voucher: Voucher;
  busy: boolean;
  onSend: (reason: string) => void;
}) {
  const { t, language } = useLanguage();
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{ reason: t('m14vReason') }}
      style={cfFormStyle}
      onValidSubmit={() => onSend(reason.trim())}
    >
      <p>
        <strong>{voucherText(t, voucher)}</strong>
        {' · '}
        {formatMoney(voucher.totalAmount, language)}
      </p>
      <p style={cfQuietStyle}>
        {t('m14vAskIntro', { الرقم: ltrIsolate(voucher.number) })}
      </p>
      <NoteField
        label={t('m14vReason')}
        hint={t('c1ReasonNoNames')}
        name="reason"
        required
        minLength={10}
        value={reason}
        onChange={setReason}
        testId="voucher-cancel-reason"
      />
      <PanelSubmit
        label={t('m14vAsk')}
        busy={busy}
        testId="voucher-cancel-submit"
      />
    </Form>
  );
}

/** Art. 15/ك: the account is used for nothing else, so a movement of another purpose says why. */
function OtherMovementForm({
  busy,
  asksAnother,
  onSend,
}: {
  busy: boolean;
  /** The same movement was written today: the api asks whether this is another one. */
  asksAnother: boolean;
  onSend: (input: Parameters<typeof recordOtherMovement>[0]) => void;
}) {
  const { t } = useLanguage();
  const [way, setWay] = useState<'in' | 'out' | ''>('');
  return (
    <div style={cfFormStyle}>
      <p style={cfQuietStyle}>{t('m8OtherIntro')}</p>
      <ChoiceField
        label={t('m8OtherWay')}
        name="way"
        required
        value={way}
        onChange={setWay}
        options={[
          { value: 'in', label: t('m8OtherIn') },
          { value: 'out', label: t('m8OtherOut') },
        ]}
        emptyLabel={t('m10ChooseOne')}
        testId="other-movement-way"
      />
      {way === '' ? null : (
        <OtherMovementFields
          key={way}
          way={way}
          busy={busy}
          asksAnother={asksAnother}
          onSend={onSend}
        />
      )}
    </div>
  );
}

function OtherMovementFields({
  way,
  busy,
  asksAnother,
  onSend,
}: {
  way: 'in' | 'out';
  busy: boolean;
  asksAnother: boolean;
  onSend: (input: Parameters<typeof recordOtherMovement>[0]) => void;
}) {
  const { t } = useLanguage();
  const means = useMeansFields(way === 'in' ? 'insurer' : 'out');
  const [another, setAnother] = useState(false);
  const meansLabels = useMeansLabels(means);
  const [insurerId, setInsurerId] = useState('');
  const [series, setSeries] = useState<NumberSeries | ''>('');
  const [amount, setAmount] = useState('');
  const [occurredOn, setOccurredOn] = useState(() => todayForDateInput());
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{
        ...meansLabels,
        insurerId: t('m8OtherInsurer'),
        series: t('m8TaServes'),
        amount: t('m7InsColAmount'),
        occurredOn: t('m8ColDay'),
        reason: t('m8Reason'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          into: way === 'in',
          ...(insurerId ? { insurerId } : {}),
          series: series || 'GENERAL',
          amount: amount.trim(),
          occurredOn,
          ...means.input(),
          reason: reason.trim(),
          ...(asksAnother && another ? { anotherPayment: true } : {}),
        })
      }
    >
      <EntitySearch
        kind="insurer"
        name="insurerId"
        label={t('m8OtherInsurer')}
        value={insurerId}
        onChange={setInsurerId}
      />
      <ChoiceField
        label={t('m8TaServes')}
        name="series"
        required
        value={series}
        onChange={setSeries}
        options={(['GENERAL', 'LIFE'] as const).map((value) => ({
          value,
          label: t(SERIES_LABEL[value]),
        }))}
        emptyLabel={t('m10ChooseOne')}
        testId="other-movement-series"
      />
      <Field label={t('m7InsColAmount')} name="amount" required>
        {(props) => (
          <TextInput
            {...props}
            name="amount"
            required
            inputMode="decimal"
            dir="ltr"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            data-testid="other-movement-amount"
          />
        )}
      </Field>
      <DateField
        label={t('m8ColDay')}
        name="occurredOn"
        value={occurredOn}
        onChange={setOccurredOn}
        notFuture
        required
      />
      <MeansFields state={means} testId="other-means" />
      <NoteField
        label={t('m8Reason')}
        hint={t('m8OtherReasonHint')}
        name="reason"
        required
        minLength={10}
        value={reason}
        onChange={setReason}
        testId="other-movement-reason"
      />
      {asksAnother ? (
        <CheckRow
          name="anotherPayment"
          required
          checked={another}
          onChange={setAnother}
          testId="other-movement-another"
        >
          {t('m8OtherAnother')}
        </CheckRow>
      ) : null}
      <PanelSubmit
        label={t('m8OtherSubmit')}
        busy={busy}
        testId="other-movement-submit"
      />
    </Form>
  );
}
