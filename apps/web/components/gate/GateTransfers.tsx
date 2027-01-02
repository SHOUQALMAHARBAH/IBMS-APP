'use client';

import { useCallback, useState, type ReactNode } from 'react';
import {
  companyAnswerTransfer,
  companyListTransfers,
  officeListTransfers,
  type CompanyTransfer,
  type GateTransfer,
  type GateTransferState,
  type TransferPage,
} from '../../lib/gate/gate-transfer-api';
import { voucherText } from '../../lib/finance/money-words';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatDateTime, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { NoteField } from '../employee/staff-form';
import { useInsurerWord, useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyList,
  StateButtons,
  useMoneyData,
} from '../finance/money-list';
import { InOtherCurrency } from '../finance/OtherCurrency';
import {
  moneyFigureStyle,
  moneyHeadStyle,
  moneyNameStyle,
} from '../finance/money.styles';
import {
  Badge,
  Button,
  Field,
  Form,
  Note,
  SidePanel,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
  type BadgeTone,
} from '../ui';
import { DateField } from '../ui/DateField';
import { Ltr } from '../ui/Ltr';
import { AMOUNT_PATTERN } from './CompanyCoverFields';
import {
  cgPanelFormStyle,
  cgPlainTextStyle,
  cgQuietStyle,
  cgRowStyle,
  ciCardStyle,
  ciStackStyle,
} from './company-gate.styles';
import { GATE_REASON_MIN_LENGTH } from './use-gate-act';

const TONE: Record<GateTransferState, BadgeTone> = {
  SENT: 'neutral',
  DIFFERS: 'warning',
  CONFIRMED: 'success',
  RETURNED: 'danger',
};
const STATES = ['SENT', 'DIFFERS', 'CONFIRMED', 'RETURNED'] as const;
type Shown = GateTransferState | 'ALL';

/** The list both sides read: which transfers, how many wait, and one card each. */
function TransferList<T extends GateTransfer>({
  load,
  sentWord,
  noneNext,
  testId,
  card,
}: {
  load: (
    state: GateTransferState | null,
    page: number,
  ) => Promise<TransferPage<T>>;
  sentWord: TranslationKey;
  noneNext: TranslationKey;
  testId: string;
  card: (
    transfer: T,
    parts: { badge: ReactNode; reload: () => Promise<void> },
  ) => ReactNode;
}) {
  const { t } = useLanguage();
  const [state, setState] = useState<Shown>('ALL');
  const [page, setPage] = useState(0);
  const fetcher = useCallback(
    () => load(state === 'ALL' ? null : state, page),
    [load, state, page],
  );
  const { data, failed, busy, reload } = useMoneyData(
    fetcher,
    'm17TrLoadError',
  );
  const word: Record<GateTransferState, TranslationKey> = {
    SENT: sentWord,
    DIFFERS: 'm17TrDiffers',
    CONFIRMED: 'm17TrConfirmed',
    RETURNED: 'm17TrReturned',
  };
  const counts = data?.counts;
  return (
    <div style={ciStackStyle}>
      <StateButtons
        label={t('m17TrShow')}
        value={state}
        onChange={(next: Shown) => {
          setPage(0);
          setState(next);
        }}
        options={[
          {
            value: 'ALL',
            label: t('m17TrAll'),
            count: counts && STATES.reduce((sum, key) => sum + counts[key], 0),
          },
          ...STATES.map((key) => ({
            value: key,
            label: t(key === 'RETURNED' ? 'm14vTransferBackTab' : word[key]),
            count: counts?.[key],
          })),
        ]}
        testId={`${testId}-state`}
      />
      <MoneyList
        page={data}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        empty={
          state === 'ALL'
            ? { title: t('m17TrNone'), next: t(noneNext) }
            : { title: t('m17TrNoneInState') }
        }
        testId={testId}
      >
        {(items) =>
          items.map((transfer) => (
            <article
              key={transfer.id}
              style={ciCardStyle}
              data-gate-transfer={transfer.id}
              data-transfer-state={transfer.state}
            >
              {card(transfer, {
                badge: (
                  <Badge tone={TONE[transfer.state]}>
                    {t(
                      transfer.paperCancelled
                        ? 'm14vTransferCancelled'
                        : word[transfer.state],
                    )}
                  </Badge>
                ),
                reload,
              })}
            </article>
          ))
        }
      </MoneyList>
    </div>
  );
}

/** What is the same on both sides: the figures, what is covered, and what the company answered. */
function TransferBody({
  transfer,
  name,
  badge,
  paper,
}: {
  transfer: GateTransfer;
  name: string;
  badge: ReactNode;
  paper?: string | null;
}) {
  const { t, language } = useLanguage();
  const money = (amount: string) => formatMoney(amount, language);
  const lineName = (ar: string | null, en: string | null) =>
    (language === 'AR' ? ar || en : en || ar) || t('commonEmptyField');
  return (
    <>
      <div style={moneyHeadStyle}>
        <h2 style={moneyNameStyle}>
          <bdi>{name}</bdi>
        </h2>
        {badge}
      </div>
      <p style={cgPlainTextStyle}>
        <strong style={moneyFigureStyle} data-transfer-total={transfer.total}>
          {money(transfer.total)}
        </strong>
      </p>
      <MoneyFacts
        facts={[
          {
            term: t('m17TrDay'),
            value: formatDate(transfer.transferredOn, language),
          },
          {
            term: t('m17TrReference'),
            value: <Ltr>{transfer.reference}</Ltr>,
          },
          paper ? { term: t('m17TrPaper'), value: paper } : null,
        ]}
      />
      <Table data-pipeline-table="" aria-label={t('m17TrCovers')}>
        <thead>
          <tr>
            <Th>{t('m17TrColPolicy')}</Th>
            <Th>{t('m17TrColInstalment')}</Th>
            <Th numeric>{t('m8TrColPremium')}</Th>
            <Th numeric>{t('m8TrColTax')}</Th>
            <Th numeric>{t('m8TrColFees')}</Th>
            <Th numeric>{t('m17TrColTotal')}</Th>
          </tr>
        </thead>
        <tbody>
          {transfer.lines.map((line) => (
            <Tr key={line.id} data-transfer-line={line.id}>
              <Td data-cell-label={t('m17TrColPolicy')}>
                {line.policyNumber === null ? (
                  t('m17TrNoPolicyNumber')
                ) : (
                  <Ltr>{line.policyNumber}</Ltr>
                )}
                {line.insuranceLineNameAr || line.insuranceLineNameEn ? (
                  <>
                    <br />
                    <span style={cgQuietStyle}>
                      {lineName(
                        line.insuranceLineNameAr,
                        line.insuranceLineNameEn,
                      )}
                    </span>
                  </>
                ) : null}
              </Td>
              <Td data-cell-label={t('m17TrColInstalment')}>
                {t('m17TrInstalmentOf', {
                  الرقم: String(line.instalmentNumber),
                  العدد: String(line.instalmentCount),
                })}
                {line.ofEndorsement ? (
                  <>
                    <br />
                    <span style={cgQuietStyle} data-of-endorsement="">
                      {line.endorsementNumber === null
                        ? t('m14vOfEndorsement')
                        : t('m14vOfEndorsementNumber', {
                            الرقم: ltrIsolate(line.endorsementNumber),
                          })}
                    </span>
                  </>
                ) : null}
              </Td>
              <Td numeric data-cell-label={t('m8TrColPremium')}>
                {money(line.premium)}
              </Td>
              <Td numeric data-cell-label={t('m8TrColTax')}>
                {money(line.taxes)}
              </Td>
              <Td numeric data-cell-label={t('m8TrColFees')}>
                {money(line.fees)}
              </Td>
              <Td numeric data-cell-label={t('m17TrColTotal')}>
                <strong>{money(line.total)}</strong>
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
      {transfer.returnedOn === null ? null : (
        <Note tone="warning">
          {t(
            transfer.paperCancelled
              ? 'm14vTransferCancelledOn'
              : 'm17TrReturnedOn',
            { اليوم: formatDate(transfer.returnedOn, language) },
          )}
        </Note>
      )}
      {transfer.answers.map((answer) => (
        <div key={answer.id} data-transfer-answer={answer.kind}>
          <p style={cgPlainTextStyle}>
            {answer.kind === 'ARRIVED'
              ? t('m17TrAnswerArrived', {
                  اليوم: formatDate(answer.arrivedOn ?? '', language),
                })
              : t('m17TrAnswerDiffers', {
                  المبلغ: money(answer.arrivedAmount ?? '0'),
                })}{' '}
            {answer.note ? <bdi>{answer.note}</bdi> : null}
          </p>
          <p style={cgQuietStyle}>
            {t('m17TrAnsweredBy', {
              الموظف: answer.answeredByName ?? t('m7InvUnknownPerson'),
              الوقت: formatDateTime(answer.answeredAt, language),
            })}
          </p>
        </div>
      ))}
    </>
  );
}

/**
 * «التحويلات» of an insurance company: each one is confirmed with its day, or what differs is written. An answer writes or takes back the company's receipts, so `onAnswered` reads
 * what shows them again.
 */
export function CompanyTransfers({
  onAnswered,
}: {
  onAnswered: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const [doing, setDoing] = useState<{
    answer: 'ARRIVED' | 'DIFFERS';
    transfer: CompanyTransfer;
    reload: () => Promise<void>;
  } | null>(null);
  const [arrivedOn, setArrivedOn] = useState('');
  const [arrivedAmount, setArrivedAmount] = useState('');
  const [note, setNote] = useState('');
  const act = useMoneyAct('m17TrFailed');

  function start(next: NonNullable<typeof doing>) {
    act.start();
    setArrivedOn('');
    setArrivedAmount('');
    setNote('');
    setDoing(next);
  }

  return (
    <>
      <TransferList
        load={companyListTransfers}
        sentWord="m17TrSentCompany"
        noneNext="m17TrNoneCompany"
        testId="company-transfers"
        card={(transfer, { badge, reload }) => (
          <>
            <TransferBody
              transfer={transfer}
              badge={badge}
              name={
                (language === 'AR'
                  ? transfer.officeNameAr || transfer.officeNameEn
                  : transfer.officeNameEn || transfer.officeNameAr) ||
                t('commonEmptyField')
              }
            />
            {transfer.state === 'RETURNED' ? null : (
              <div style={cgRowStyle}>
                <Button
                  variant={
                    transfer.state === 'CONFIRMED' ? 'secondary' : 'primary'
                  }
                  size="sm"
                  onClick={() => start({ answer: 'ARRIVED', transfer, reload })}
                  data-confirm-transfer={transfer.id}
                >
                  {t(
                    transfer.state === 'CONFIRMED'
                      ? 'm17TrConfirmAgain'
                      : 'm17TrConfirm',
                  )}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => start({ answer: 'DIFFERS', transfer, reload })}
                  data-transfer-differs={transfer.id}
                >
                  {t('m17TrSayDiffers')}
                </Button>
              </div>
            )}
          </>
        )}
      />
      <SidePanel
        open={doing !== null}
        heading={
          doing === null
            ? ''
            : t(
                doing.answer === 'ARRIVED'
                  ? 'm17TrPanelConfirm'
                  : 'm17TrPanelDiffers',
                { المرجع: ltrIsolate(doing.transfer.reference) },
              )
        }
        closeLabel={t('commonClose')}
        onClose={() => setDoing(null)}
        error={act.error}
        testId="transfer-answer-panel"
      >
        {doing === null ? null : (
          <Form
            key={`${doing.transfer.id}-${doing.answer}`}
            labels={{
              arrivedOn: t('m17TrArrivedOn'),
              arrivedAmount: t('m17TrArrivedAmount'),
              note: t('m17TrNote'),
            }}
            style={cgPanelFormStyle}
            onValidSubmit={() =>
              void act.run(async () => {
                await companyAnswerTransfer(
                  doing.transfer.id,
                  doing.answer === 'ARRIVED'
                    ? { answer: 'ARRIVED', arrivedOn }
                    : {
                        answer: 'DIFFERS',
                        arrivedAmount: arrivedAmount.trim(),
                        note: note.trim(),
                      },
                );
                act.say(
                  t(
                    doing.answer === 'ARRIVED'
                      ? 'm17TrConfirmedToast'
                      : 'm17TrDiffersToast',
                  ),
                );
                setDoing(null);
                await Promise.all([doing.reload(), onAnswered()]);
              })
            }
          >
            <p style={cgPlainTextStyle}>
              {t(
                doing.answer === 'ARRIVED'
                  ? 'm17TrConfirmIntro'
                  : 'm17TrDiffersIntro',
                { المبلغ: formatMoney(doing.transfer.total, language) },
              )}
            </p>
            {doing.answer === 'ARRIVED' ? (
              <DateField
                label={t('m17TrArrivedOn')}
                name="arrivedOn"
                notFuture
                min={doing.transfer.transferredOn}
                required
                value={arrivedOn}
                onChange={setArrivedOn}
                testId="transfer-arrived-on"
              />
            ) : (
              <>
                {doing.transfer.state === 'CONFIRMED' ? (
                  <Note tone="warning">{t('m17TrDiffersTakesBack')}</Note>
                ) : null}
                <Field
                  label={t('m17TrArrivedAmount')}
                  name="arrivedAmount"
                  hint={t('m17TrArrivedAmountHint')}
                  required
                >
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="arrivedAmount"
                      inputMode="decimal"
                      pattern={AMOUNT_PATTERN}
                      dir="ltr"
                      required
                      maxLength={24}
                      value={arrivedAmount}
                      onChange={(e) => setArrivedAmount(e.target.value)}
                    />
                  )}
                </Field>
                <NoteField
                  label={t('m17TrNote')}
                  hint={t('m17TrNoteHint')}
                  name="note"
                  required
                  minLength={GATE_REASON_MIN_LENGTH}
                  value={note}
                  onChange={setNote}
                  testId="transfer-note"
                />
              </>
            )}
            <div data-act-submit="">
              <Button
                type="submit"
                variant="primary"
                disabled={act.busy}
                data-testid="transfer-answer-submit"
              >
                {t(doing.answer === 'ARRIVED' ? 'm17TrConfirm' : 'm17TrSend')}
              </Button>
            </div>
          </Form>
        )}
      </SidePanel>
      {act.toast}
    </>
  );
}

/** The office's side of the same list: what was sent, and what each company said about it. */
export function OfficeTransfers() {
  const { t } = useLanguage();
  const insurerWord = useInsurerWord();
  return (
    <TransferList
      load={officeListTransfers}
      sentWord="m17TrSentOffice"
      noneNext="m17TrNoneOffice"
      testId="office-transfers"
      card={(transfer, { badge }) => (
        <TransferBody
          transfer={transfer}
          badge={badge}
          name={insurerWord(transfer)}
          paper={
            transfer.voucherNumber === null
              ? null
              : voucherText(t, {
                  book: 'PAYMENT',
                  series: transfer.voucherSeries,
                  number: transfer.voucherNumber,
                })
          }
        />
      )}
    />
  );
}
