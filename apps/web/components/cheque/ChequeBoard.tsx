'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import {
  listCheques,
  moveCheque,
  openChequePicture,
  type Cheque,
  type ChequeDirection,
  type ChequeState,
  type ChequeStatus,
  type OtherCurrencyInput,
} from '../../lib/finance/money-api';
import {
  CHEQUE_DUE_LABEL,
  CHEQUE_STATUS_LABEL,
  CHEQUE_STEP_LABEL,
  DIRECTION_LABEL,
} from '../../lib/finance/money-words';
import { invoiceOfRowText } from '../../lib/finance/invoice-number';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, NoteField, PanelSubmit } from '../employee/staff-form';
import { useInsurerWord, useMoneyAct } from '../finance/money-act';
import {
  MoneyList,
  MONEY_PAGE_SIZE,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import {
  ExchangeDifference,
  InOtherCurrency,
  RateFields,
  useOtherCurrency,
} from '../finance/OtherCurrency';
import { ChequePaperButton } from '../finance/MoneyPaperButtons';
import { StoredFileButton } from '../module12/Module12bShared';
import {
  Badge,
  Button,
  Form,
  SidePanel,
  Table,
  Td,
  Th,
  Tile,
  Tiles,
  Tr,
} from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import { Ltr } from '../ui/Ltr';
import { ChequePanel } from './ChequeForm';

/** MODULE 8 items 5 and 6 — what is due first, then the cheques themselves and the next step of each. */
export function ChequeBoard({
  state,
  onState,
  recording,
  onRecording,
  presetCustomerId,
  presetInstalmentId,
}: {
  state: ChequeState;
  onState: (next: ChequeState) => void;
  recording: ChequeDirection | null;
  onRecording: (next: ChequeDirection | null) => void;
  presetCustomerId: string;
  presetInstalmentId: string;
}) {
  const { t, language } = useLanguage();
  const insurerWord = useInsurerWord();
  const [direction, setDirection] = useState<ChequeDirection | ''>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = usePageOf(state);
  const [moving, setMoving] = useState<{
    cheque: Cheque;
    to: ChequeStatus;
  } | null>(null);
  const act = useMoneyAct('m8ChStepFailed');
  const fetcher = useCallback(
    () =>
      listCheques({
        state,
        direction: direction || undefined,
        search,
        page,
        pageSize: MONEY_PAGE_SIZE,
      }),
    [state, direction, search, page],
  );
  const { data, failed, busy, reload } = useMoneyData(fetcher, 'm8ChLoadError');
  const money = (amount: string) => formatMoney(amount, language);
  const count = (n: number) => formatNumber(n, language);

  return (
    <div style={cfStackStyle}>
      {data ? (
        <Tiles data-testid="cheques-due">
          {data.due.map((d) => {
            const pressing = d.overdue + d.today + d.returned;
            const waiting = d.overdue + d.today + d.soon + d.later;
            return (
              <Tile
                key={d.direction}
                icon="cheque"
                value={money(d.waitingAmount)}
                label={t(
                  d.direction === 'INCOMING' ? 'm8ChTileIn' : 'm8ChTileOut',
                  { العدد: count(waiting) },
                )}
                meta={t('m8ChTileMeta', {
                  فات: count(d.overdue),
                  اليوم: count(d.today),
                  قريب: count(d.soon),
                  الأيام: count(data.soonDays),
                  عاد: count(d.returned),
                })}
                tone={pressing > 0 ? 'alarm' : 'plain'}
                onOpen={() => {
                  setPage(0);
                  setDirection(d.direction);
                  onState(
                    waiting === 0 && d.returned > 0 ? 'returned' : 'waiting',
                  );
                }}
                openLabel={t('m8ChOpenDirection', {
                  الاتجاه: t(DIRECTION_LABEL[d.direction]),
                })}
                data-cheques-due={d.direction}
              />
            );
          })}
        </Tiles>
      ) : null}
      <div style={cfRowStyle}>
        <ChoiceField
          label={t('m8ChDirection')}
          name="direction"
          value={direction}
          onChange={(next) => {
            setPage(0);
            setDirection(next);
          }}
          options={(['INCOMING', 'OUTGOING'] as const).map((value) => ({
            value,
            label: t(DIRECTION_LABEL[value]),
          }))}
          emptyLabel={t('m8FilterAll')}
          testId="cheque-direction-filter"
        />
      </div>
      <MoneyList
        page={data}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        onSearch={(term) => {
          setPage(0);
          setSearch(term);
        }}
        searchKey="m8ChSearch"
        searched={search}
        empty={{
          title: t(
            state === 'waiting'
              ? 'm8ChNoneWaiting'
              : state === 'returned'
                ? 'm8ChNoneReturned'
                : state === 'due'
                  ? 'm8ChNoneDue'
                  : 'm8ChNoneDone',
          ),
          next: state === 'waiting' ? t('m8ChNoneNext') : undefined,
        }}
        testId="cheques"
      >
        {(items) => (
          <Table data-pipeline-table="">
            <thead>
              <tr>
                <Th>{t('m8ChCheque')}</Th>
                <Th>{t('m8ChFor')}</Th>
                <Th numeric>{t('m7InsColAmount')}</Th>
                <Th>{t('m8ChDueDate')}</Th>
                <Th>{t('m8ChStatus')}</Th>
                <Th>{t('m8ColActions')}</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <Tr key={c.id} data-cheque={c.chequeNumber}>
                  <Td data-cell-label={t('m8ChCheque')}>
                    <Ltr>{c.chequeNumber}</Ltr>
                    <p style={cfQuietStyle}>
                      <bdi>{c.bankName}</bdi>
                      {' · '}
                      {t(DIRECTION_LABEL[c.direction])}
                    </p>
                  </Td>
                  <Td data-cell-label={t('m8ChFor')}>
                    <bdi>
                      {c.customerName ??
                        c.partnerName ??
                        (c.insurerName === null
                          ? c.holderName
                          : insurerWord(c))}
                    </bdi>
                    {c.invoiceId ? (
                      <p style={cfQuietStyle}>
                        <Link href={`/invoices/${c.invoiceId}`}>
                          {invoiceOfRowText(c, t)}
                        </Link>
                        {c.instalmentSequence && c.instalmentCount
                          ? ` · ${t('m8UpInstalment', {
                              الرقم: String(c.instalmentSequence),
                              العدد: String(c.instalmentCount),
                            })}`
                          : ''}
                      </p>
                    ) : null}
                  </Td>
                  <Td numeric data-cell-label={t('m7InsColAmount')}>
                    <strong>{money(c.amount)}</strong>
                    <InOtherCurrency of={c.otherCurrency} />
                  </Td>
                  <Td data-cell-label={t('m8ChDueDate')}>
                    {formatDate(c.dueDate, language)}
                    {c.due && c.due !== 'LATER' ? (
                      <>
                        {' '}
                        <Badge tone={c.due === 'SOON' ? 'info' : 'warning'}>
                          {t(CHEQUE_DUE_LABEL[c.due])}
                        </Badge>
                      </>
                    ) : null}
                  </Td>
                  <Td data-cell-label={t('m8ChStatus')}>
                    <Badge
                      tone={
                        c.status === 'RETURNED'
                          ? 'warning'
                          : c.status === 'COLLECTED' || c.status === 'CASHED'
                            ? 'success'
                            : 'neutral'
                      }
                      data-cheque-status={c.status}
                    >
                      {t(CHEQUE_STATUS_LABEL[c.status])}
                    </Badge>
                    {c.steps.length > 0 ? (
                      <p style={cfQuietStyle}>
                        {formatDate(
                          c.steps[c.steps.length - 1].occurredOn,
                          language,
                        )}
                      </p>
                    ) : null}
                    {c.returnReason ? (
                      <p style={cfQuietStyle}>
                        <bdi>{c.returnReason}</bdi>
                      </p>
                    ) : null}
                    {c.voucherNumber ? (
                      <p style={cfQuietStyle}>
                        {t(
                          c.direction === 'INCOMING'
                            ? 'm8ChOnReceipt'
                            : 'm8ChOnPayment',
                          { الرقم: ltrIsolate(c.voucherNumber) },
                        )}
                      </p>
                    ) : null}
                  </Td>
                  <Td data-cell-label={t('m8ColActions')}>
                    <div style={cfRowStyle}>
                      {c.nextSteps.map((to) => (
                        <Button
                          key={to}
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            act.setError(null);
                            setMoving({ cheque: c, to });
                          }}
                          data-cheque-step={to}
                        >
                          {t(CHEQUE_STEP_LABEL[to])}
                        </Button>
                      ))}
                      {c.direction === 'OUTGOING' &&
                      c.voucherNumber === null &&
                      c.nextSteps.length > 0 ? (
                        <p style={cfQuietStyle} data-cheque-unpaid="">
                          {t('m8ChWaitsPayment')}
                        </p>
                      ) : null}
                      <ChequePaperButton cheque={c} />
                      {c.hasPicture ? (
                        <StoredFileButton
                          label={t('m8ChOpenPicture')}
                          fileName={`cheque-${c.chequeNumber}`}
                          fetchFile={() => openChequePicture(c.id)}
                          testId={`cheque-picture-${c.id}`}
                        />
                      ) : null}
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </MoneyList>

      <SidePanel
        open={moving !== null}
        heading={moving === null ? '' : t(CHEQUE_STEP_LABEL[moving.to])}
        closeLabel={t('commonClose')}
        onClose={() => setMoving(null)}
        error={act.error}
        testId="cheque-step-panel"
      >
        {moving === null ? null : (
          <StepForm
            key={`${moving.cheque.id}-${moving.to}`}
            cheque={moving.cheque}
            to={moving.to}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await moveCheque(moving.cheque.id, { to: moving.to, ...input });
                setMoving(null);
                act.say(
                  t('m8ChMoved', {
                    الرقم: ltrIsolate(moving.cheque.chequeNumber),
                    الحالة: t(CHEQUE_STATUS_LABEL[moving.to]),
                  }),
                );
                await reload();
              })
            }
          />
        )}
      </SidePanel>
      <ChequePanel
        direction={recording}
        presetCustomerId={presetCustomerId}
        presetInstalmentId={presetInstalmentId}
        onClose={() => onRecording(null)}
        onDone={(cheque) => {
          onRecording(null);
          onState('waiting');
          act.say(t('m8ChDone', { الرقم: ltrIsolate(cheque.chequeNumber) }));
          void reload();
        }}
      />
      {act.toast}
    </div>
  );
}

function StepForm({
  cheque,
  to,
  busy,
  onSend,
}: {
  cheque: Cheque;
  to: ChequeStatus;
  busy: boolean;
  onSend: (
    input: { occurredOn: string; reason?: string } & OtherCurrencyInput,
  ) => void;
}) {
  const { t, language } = useLanguage();
  const [occurredOn, setOccurredOn] = useState(() => todayForDateInput());
  const [reason, setReason] = useState('');
  const other = useOtherCurrency();
  const foreign = to === 'COLLECTED' ? cheque.otherCurrency : null;
  const returned = to === 'RETURNED';
  const voided = to === 'VOIDED';
  const saysWhy = returned || voided;
  const reasonLabel = t(voided ? 'm8ChVoidReason' : 'm8ChReturnReason');
  return (
    <Form
      labels={{
        ...other.labels,
        occurredOn: t('m8ColDay'),
        reason: reasonLabel,
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          occurredOn,
          ...(saysWhy ? { reason: reason.trim() } : {}),
          ...(foreign ? other.rateInput() : {}),
        })
      }
    >
      <p style={cfLineStyle}>
        {t('m8ChStepIntro', {
          الرقم: ltrIsolate(cheque.chequeNumber),
          المبلغ: formatMoney(
            cheque.otherCurrency?.amount ?? cheque.amount,
            language,
            cheque.otherCurrency?.currency,
          ),
        })}
      </p>
      {to === 'COLLECTED' ? (
        <p style={cfQuietStyle}>{t('m8ChCollectNote')}</p>
      ) : null}
      {saysWhy ? (
        <p style={cfQuietStyle}>
          {t(
            voided
              ? 'm8ChVoidNote'
              : cheque.direction === 'OUTGOING'
                ? 'm9mChequeOutBack'
                : 'm8ChReturnNote',
          )}
        </p>
      ) : null}
      <DateField
        label={t('m8ColDay')}
        name="occurredOn"
        value={occurredOn}
        onChange={setOccurredOn}
        min={cheque.steps.at(-1)?.occurredOn}
        notFuture
        required
      />
      {foreign ? (
        <>
          <p style={cfQuietStyle}>{t('c1CurChequeCollected')}</p>
          <RateFields state={other} />
          <ExchangeDifference
            state={other}
            amount={foreign.amount}
            settles={cheque.amount}
            incoming
          />
        </>
      ) : null}
      {saysWhy ? (
        <NoteField
          label={reasonLabel}
          hint={t('c1ReasonNoNames')}
          name="reason"
          required
          value={reason}
          onChange={setReason}
          testId="cheque-return-reason"
        />
      ) : null}
      <PanelSubmit
        label={t(CHEQUE_STEP_LABEL[to])}
        busy={busy}
        testId="cheque-step-submit"
      />
    </Form>
  );
}
