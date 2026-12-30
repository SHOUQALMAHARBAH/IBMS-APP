'use client';

import { useCallback, useState } from 'react';
import {
  handOverClaimMoney,
  listClaimMoney,
  openClaimMoneyProof,
  recordClaimMoneyReceived,
  recordClaimPaidDirect,
  type ClaimMoneyRow,
  type ClaimMoneyState,
} from '../../lib/finance/money-api';
import { meansText } from '../../lib/finance/payment-means';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { usePickedSinceArrival } from '../../lib/navigation/arrival';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  cfCardStyle,
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { PanelSubmit } from '../employee/staff-form';
import {
  MeansFields,
  useMeansFields,
  useMeansLabels,
} from '../finance/MeansFields';
import { useInsurerWord, useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyList,
  MONEY_PAGE_SIZE,
  OpenForRecord,
  StateButtons,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import {
  moneyFigureStyle,
  moneyHeadStyle,
  moneyNameStyle,
} from '../finance/money.styles';
import { MandateReasonField } from '../mandate/MandateReasonField';
import { StoredFileButton } from '../module12/Module12bShared';
import { PaperUpload } from '../paper/PaperUpload';
import { Badge, Button, Field, Form, SidePanel, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import { Ltr } from '../ui/Ltr';

type ClaimMoneyAct = 'direct' | 'receive' | 'handOver';
const HEADING = {
  direct: 'm8CmDirectHeading',
  receive: 'm8CmReceiveHeading',
  handOver: 'm8CmHandHeading',
} as const;

/**
 * MODULE 8 item 12 — which way the money of a decided claim went. Straight from the insurer to the
 * customer is a fact; through the office it stands in the trust account under his name until it is handed
 * over with his signed proof, inside the days art. 15/ي/٢ gives.
 */
export function ClaimMoneyBoard({
  opensOnHeld,
}: {
  /** From the bell: what stands with the office. */
  opensOnHeld: boolean;
}) {
  const { t, language } = useLanguage();
  const insurerWord = useInsurerWord();
  const [pickedState, setState] = usePickedSinceArrival<ClaimMoneyState>();
  const state = pickedState ?? (opensOnHeld ? 'held' : 'expected');
  const [search, setSearch] = useState('');
  const [page, setPage] = usePageOf(state);
  const [panel, setPanel] = useState<{
    act: ClaimMoneyAct;
    row: ClaimMoneyRow;
  } | null>(null);
  const act = useMoneyAct('m8CmFailed');
  const fetcher = useCallback(
    () => listClaimMoney({ state, search, page, pageSize: MONEY_PAGE_SIZE }),
    [state, search, page],
  );
  const { data, failed, busy, reload } = useMoneyData(fetcher, 'm8CmLoadError');
  const openPanel = (next: { act: ClaimMoneyAct; row: ClaimMoneyRow }) => {
    act.start();
    setPanel(next);
  };
  const close = () => setPanel(null);
  const done = (text: string) => {
    close();
    act.say(text);
    void reload();
  };
  const money = (amount: string) => formatMoney(amount, language);
  const day = (iso: string) => formatDate(iso, language);

  return (
    <div style={cfStackStyle}>
      {/* The bell: the proof he signed was uploaded and not saved. */}
      <OpenForRecord
        read={(address) => {
          const only = address.get('claim');
          return only === null
            ? null
            : listClaimMoney({ state: 'held', only, page: 0, pageSize: 1 });
        }}
        onFound={(row) =>
          row === null
            ? act.say(t('m8ArrivedNotWaiting'))
            : openPanel({ act: 'handOver', row })
        }
      />
      <StateButtons
        label={t('m8CmShow')}
        value={state}
        onChange={setState}
        options={[
          {
            value: 'expected',
            label: t('m8CmExpected'),
            count: data?.counts.expected,
          },
          { value: 'held', label: t('m8CmHeld'), count: data?.counts.held },
          { value: 'done', label: t('m8CmDone'), count: data?.counts.done },
        ]}
        testId="claim-money-state"
      />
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
        searchKey="m8CmSearch"
        searched={search}
        empty={{
          title: t(
            state === 'expected'
              ? 'm8CmNoneExpected'
              : state === 'held'
                ? 'm8CmNoneHeld'
                : 'm8CmNoneDone',
          ),
          next: state === 'expected' ? t('m8CmNoneNext') : undefined,
        }}
        testId="claim-money"
      >
        {(items) =>
          items.map((row) => {
            const m = row.money;
            const name = row.claimNumber ?? row.insurerClaimReference;
            const open = (what: ClaimMoneyAct) => openPanel({ act: what, row });
            return (
              <article
                key={row.claimId}
                style={cfCardStyle}
                data-claim-money={row.claimId}
              >
                <div style={moneyHeadStyle}>
                  <h2 style={moneyNameStyle}>
                    <bdi>{row.customerName}</bdi>
                  </h2>
                  <strong style={moneyFigureStyle}>
                    {money(m?.amount ?? row.decidedAmount ?? '0')}
                  </strong>
                </div>
                <MoneyFacts
                  facts={[
                    name === null
                      ? null
                      : { term: t('m8OnClaim'), value: <Ltr>{name}</Ltr> },
                    row.policyNumber === null
                      ? null
                      : {
                          term: t('m8OnPolicy'),
                          value: <Ltr>{row.policyNumber}</Ltr>,
                        },
                    {
                      term: t('m8ColInsurer'),
                      value: <bdi>{insurerWord(row)}</bdi>,
                    },
                    row.decidedOn === null
                      ? null
                      : { term: t('m8CmDecidedOn'), value: day(row.decidedOn) },
                    m && row.decidedAmount && m.amount !== row.decidedAmount
                      ? {
                          term: t('m8CmDecided'),
                          value: money(row.decidedAmount),
                        }
                      : null,
                    m?.receivedOn
                      ? { term: t('m8CmReceivedOn'), value: day(m.receivedOn) }
                      : null,
                    m?.handOverDueOn
                      ? {
                          term: t('m8CmDueOn'),
                          key: 'hand-over-due',
                          value: (
                            <>
                              {day(m.handOverDueOn)}
                              {m.daysLeft === null ? null : (
                                <>
                                  {' '}
                                  <Badge
                                    tone={
                                      m.daysLeft < 2 ? 'warning' : 'neutral'
                                    }
                                  >
                                    {m.daysLeft < 0
                                      ? t('m8CmLate', {
                                          العدد: formatNumber(
                                            -m.daysLeft,
                                            language,
                                          ),
                                        })
                                      : m.daysLeft === 0
                                        ? t('m8ChDueToday')
                                        : t('m8CmLeft', {
                                            العدد: formatNumber(
                                              m.daysLeft,
                                              language,
                                            ),
                                          })}
                                  </Badge>
                                </>
                              )}
                            </>
                          ),
                        }
                      : null,
                  ]}
                />
                {m === null ? (
                  <>
                    {row.expectedThroughOffice === null ? null : (
                      <p style={cfQuietStyle}>
                        {t(
                          row.expectedThroughOffice
                            ? 'm8CmSaidOffice'
                            : 'm8CmSaidDirect',
                        )}
                      </p>
                    )}
                    <div style={cfRowStyle}>
                      <Button
                        variant={
                          row.expectedThroughOffice ? 'secondary' : 'primary'
                        }
                        size="sm"
                        onClick={() => open('direct')}
                        data-claim-money-direct={row.claimId}
                      >
                        {t('m8CmDirectHeading')}
                      </Button>
                      <Button
                        variant={
                          row.expectedThroughOffice ? 'primary' : 'secondary'
                        }
                        size="sm"
                        onClick={() => open('receive')}
                        data-claim-money-receive={row.claimId}
                      >
                        {t('m8CmReceiveHeading')}
                      </Button>
                    </div>
                  </>
                ) : !m.throughOffice ? (
                  <p style={cfLineStyle} data-claim-money-way="direct">
                    {t('m8CmWentDirect', {
                      التاريخ: day(m.paidDirectOn ?? ''),
                    })}
                  </p>
                ) : m.handedOverOn === null ? (
                  <>
                    {m.handOverDueOn === null ? (
                      <p style={cfQuietStyle}>{t('m8CmNoDeadline')}</p>
                    ) : null}
                    <div style={cfRowStyle}>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => open('handOver')}
                        data-claim-money-hand-over={row.claimId}
                      >
                        {t('m8CmHandHeading')}
                      </Button>
                    </div>
                  </>
                ) : (
                  <div style={cfRowStyle} data-claim-money-way="office">
                    <span>
                      {t('m8CmHandedOn', { التاريخ: day(m.handedOverOn) })}
                      {m.means ? ` · ${meansText(t, m.means)}` : ''}
                      {m.handedOverVoucherNumber === null
                        ? ''
                        : ` · ${t('m8ChOnPayment', {
                            الرقم: ltrIsolate(m.handedOverVoucherNumber),
                          })}`}
                    </span>
                    {m.handedOverLate ? (
                      <Badge tone="warning">{t('m8CmHandedLate')}</Badge>
                    ) : null}
                    {m.hasProof ? (
                      <StoredFileButton
                        label={t('m8CmOpenProof')}
                        fileName="claim-money-proof"
                        fetchFile={() => openClaimMoneyProof(row.claimId)}
                        testId={`claim-money-proof-${row.claimId}`}
                      />
                    ) : null}
                  </div>
                )}
              </article>
            );
          })
        }
      </MoneyList>
      <SidePanel
        open={panel !== null}
        heading={panel === null ? '' : t(HEADING[panel.act])}
        closeLabel={t('commonClose')}
        onClose={close}
        error={act.error}
        testId="claim-money-panel"
      >
        {panel === null ? null : panel.act === 'direct' ? (
          <DirectForm
            key={panel.row.claimId}
            row={panel.row}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await recordClaimPaidDirect(panel.row.claimId, input);
                done(t('m8CmDirectDone'));
              })
            }
          />
        ) : panel.act === 'receive' ? (
          <ReceiveForm
            key={panel.row.claimId}
            row={panel.row}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await recordClaimMoneyReceived(panel.row.claimId, input);
                done(t('m8CmReceiveDone'));
                setState('held');
              })
            }
          />
        ) : (
          <HandOverForm
            key={panel.row.claimId}
            row={panel.row}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await handOverClaimMoney(panel.row.claimId, input);
                done(t('m8CmHandDone'));
              })
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </div>
  );
}

function AboutClaim({ row }: { row: ClaimMoneyRow }) {
  const { t, language } = useLanguage();
  return (
    <p style={cfLineStyle}>
      {t('m8RfAbout', {
        العميل: row.customerName,
        المبلغ: formatMoney(
          row.money?.amount ?? row.decidedAmount ?? '0',
          language,
        ),
      })}
    </p>
  );
}

function AmountBox({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const { t } = useLanguage();
  return (
    <Field label={t('m7InsColAmount')} name="amount" required>
      {(props) => (
        <TextInput
          {...props}
          name="amount"
          required
          inputMode="decimal"
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid="claim-money-amount"
        />
      )}
    </Field>
  );
}

function DirectForm({
  row,
  busy,
  onSend,
}: {
  row: ClaimMoneyRow;
  busy: boolean;
  onSend: (input: { amount: string; paidOn: string }) => void;
}) {
  const { t } = useLanguage();
  const [amount, setAmount] = useState(row.decidedAmount ?? '');
  const [paidOn, setPaidOn] = useState(() => todayForDateInput());
  return (
    <Form
      labels={{ amount: t('m7InsColAmount'), paidOn: t('m8CmPaidDay') }}
      style={cfFormStyle}
      onValidSubmit={() => onSend({ amount: amount.trim(), paidOn })}
    >
      <AboutClaim row={row} />
      <p style={cfQuietStyle}>{t('m8CmDirectIntro')}</p>
      <AmountBox value={amount} onChange={setAmount} />
      <DateField
        label={t('m8CmPaidDay')}
        name="paidOn"
        value={paidOn}
        onChange={setPaidOn}
        min={row.decidedOn ?? undefined}
        notFuture
        required
      />
      <PanelSubmit
        label={t('m8CmDirectSubmit')}
        busy={busy}
        testId="claim-money-submit"
      />
    </Form>
  );
}

function ReceiveForm({
  row,
  busy,
  onSend,
}: {
  row: ClaimMoneyRow;
  busy: boolean;
  onSend: (input: Parameters<typeof recordClaimMoneyReceived>[1]) => void;
}) {
  const { t } = useLanguage();
  const [amount, setAmount] = useState(row.decidedAmount ?? '');
  const [receivedOn, setReceivedOn] = useState(() => todayForDateInput());
  const [mandateReason, setMandateReason] = useState('');
  const means = useMeansFields('insurer');
  const meansLabels = useMeansLabels(means);
  return (
    <Form
      labels={{
        ...meansLabels,
        amount: t('m7InsColAmount'),
        receivedOn: t('m8CmReceivedOn'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          amount: amount.trim(),
          receivedOn,
          ...means.input(),
          ...(mandateReason.trim()
            ? { mandateReason: mandateReason.trim() }
            : {}),
        })
      }
    >
      <AboutClaim row={row} />
      <p style={cfQuietStyle}>{t('m8CmReceiveIntro')}</p>
      <AmountBox value={amount} onChange={setAmount} />
      <DateField
        label={t('m8CmReceivedOn')}
        name="receivedOn"
        value={receivedOn}
        onChange={setReceivedOn}
        min={row.decidedOn ?? undefined}
        notFuture
        required
      />
      <MeansFields state={means} testId="claim-money-means" />
      <MandateReasonField
        operation="CLAIM_APPROVED"
        subjectId={row.claimId}
        value={mandateReason}
        onChange={setMandateReason}
      />
      <PanelSubmit
        label={t('m8CmReceiveSubmit')}
        busy={busy}
        testId="claim-money-submit"
      />
    </Form>
  );
}

function HandOverForm({
  row,
  busy,
  onSend,
}: {
  row: ClaimMoneyRow;
  busy: boolean;
  onSend: (input: Parameters<typeof handOverClaimMoney>[1]) => void;
}) {
  const { t } = useLanguage();
  const [handedOverOn, setHandedOverOn] = useState(() => todayForDateInput());
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  const means = useMeansFields('out');
  const meansLabels = useMeansLabels(means);
  return (
    <Form
      labels={{
        ...meansLabels,
        handedOverOn: t('m8CmHandDay'),
        paper: t('m8CmProof'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (paper) {
          onSend({ handedOverOn, ...means.input(), paperId: paper.id });
        }
      }}
    >
      <AboutClaim row={row} />
      <DateField
        label={t('m8CmHandDay')}
        name="handedOverOn"
        value={handedOverOn}
        onChange={setHandedOverOn}
        min={row.money?.receivedOn ?? undefined}
        notFuture
        required
      />
      <MeansFields state={means} testId="hand-over-means" />
      <PaperUpload
        label={t('m8CmProof')}
        name="paper"
        required
        value={paper}
        onChange={setPaper}
        formAddress={`/refunds?tab=claims&claim=${row.claimId}`}
        testId="claim-money-proof-paper"
      />
      <PanelSubmit
        label={t('m8CmHandSubmit')}
        busy={busy}
        testId="claim-money-submit"
      />
    </Form>
  );
}
