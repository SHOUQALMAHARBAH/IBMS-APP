'use client';

import { ApprovalStages } from '../approvals/ApprovalStages';
import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import {
  askToCloseDebt,
  askToPayCarried,
  decideCarriedPayment,
  payCarriedPremium,
  type CarriedPayment,
  carryUnpaid,
  decideDebtClosure,
  listUnpaidPremiums,
  openUnpaidPaper,
  tellInsurerUnpaid,
  type CarriedWay,
  type DebtClosure,
  type UnpaidPremium,
  type UnpaidState,
} from '../../lib/finance/money-api';
import { CARRIED_LABEL, policyLineText } from '../../lib/finance/money-words';
import { invoiceOfRowText } from '../../lib/finance/invoice-number';
import { leftToPayDirect } from '../../lib/finance/instalments';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import type { TranslationKey } from '../../lib/i18n/translations';
import { useLanguage } from '../../lib/i18n/language-context';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  cfCardStyle,
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, NoteField, PanelSubmit } from '../employee/staff-form';
import { DirectPaymentPanel } from '../finance/DirectPaymentPanel';
import {
  MoneyDeclaration,
  useMoneyDeclaration,
} from '../finance/MoneyDeclaration';
import { useInsurerWord, useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyList,
  MONEY_PAGE_SIZE,
  OpenForRecord,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import {
  moneyFigureStyle,
  moneyHeadStyle,
  moneyNameStyle,
} from '../finance/money.styles';
import { StoredFileButton } from '../module12/Module12bShared';
import { PaperUpload } from '../paper/PaperUpload';
import { Badge, Button, Form, Note, SidePanel, Tile, Tiles } from '../ui';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import { Ltr } from '../ui/Ltr';
import { About } from './About';
import {
  AskToPayForm,
  CarriedPaymentLines,
  PayCarriedForm,
} from './CarriedPayments';

type Panel =
  | { act: 'askToPay' | 'pay'; row: UnpaidPremium }
  | {
      act: 'decideToPay';
      row: UnpaidPremium;
      payment: CarriedPayment;
      decision: 'APPROVED' | 'REFUSED';
    }
  | { act: 'direct' | 'tell' | 'carry' | 'ask'; row: UnpaidPremium }
  | {
      act: 'decide';
      row: UnpaidPremium;
      closure: DebtClosure;
      decision: 'APPROVED' | 'REFUSED';
    };

const paperActOf = (address: {
  get: (name: string) => string | null;
}): 'direct' | 'tell' | null => {
  const act = address.get('act');
  return act === 'direct' || act === 'tell' ? act : null;
};

export const UNPAID_STATES = ['owed', 'carried', 'waiting', 'closed'] as const;
export const UNPAID_TAB_LABEL = {
  owed: 'm8UpTabOwed',
  carried: 'c1cpTab',
  waiting: 'm8UpTabWaiting',
  closed: 'm8UpClosedName',
} as const satisfies Record<UnpaidState, TranslationKey>;

const NOTHING_THERE = {
  owed: 'm8UpNoneOwed',
  carried: 'c1cpNone',
  waiting: 'm8UpNoneWaiting',
  closed: 'm8UpNoneClosed',
} as const satisfies Record<UnpaidState, TranslationKey>;

/**
 * MODULE 8 items 2, 9, 10 and 15 — an instalment whose day passed and nobody paid the office, and the
 * four things an office does about it, each its own record: he paid the insurer himself; the insurer was
 * told (art. 15/ح); the office carried it, declared (art. 19/أ/٣); or the debt is closed uncollected, by
 * two people. ⛔ None of them counts it as collected.
 */
export function UnpaidBoard({
  state,
  onState,
}: {
  state: UnpaidState;
  onState: (next: UnpaidState) => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [page, setPage] = usePageOf(state);
  const [panel, setPanel] = useState<Panel | null>(null);
  const act = useMoneyAct('m8UpFailed');
  const fetcher = useCallback(
    () =>
      listUnpaidPremiums({ state, search, page, pageSize: MONEY_PAGE_SIZE }),
    [state, search, page],
  );
  const { data, failed, busy, reload } = useMoneyData(fetcher, 'm8UpLoadError');

  const open = (next: Panel) => {
    act.start();
    setPanel(next);
  };
  const close = () => setPanel(null);
  const done = (text: string) => {
    close();
    act.say(text);
    void reload();
  };
  if (!user) return null;
  const formAddress = (what: 'direct' | 'tell', id: string) =>
    `/unpaid-premiums?act=${what}&instalment=${id}`;

  return (
    <div style={cfStackStyle}>
      {/* The bell opens this screen for a paper left in one of its two paper forms. */}
      <OpenForRecord
        read={(address) => {
          const only = address.get('instalment');
          return only === null || paperActOf(address) === null
            ? null
            : listUnpaidPremiums({ state: 'owed', only, page: 0, pageSize: 1 });
        }}
        onFound={(row, address) => {
          const what = paperActOf(address);
          if (row === null || what === null) act.say(t('m8ArrivedNotWaiting'));
          else open({ act: what, row });
        }}
      />
      {data ? (
        <Tiles>
          <Tile
            icon="calendar-x"
            value={formatNumber(data.counts.owed, language)}
            label={t('m8UpTileOwed')}
            tone={data.counts.owed > 0 ? 'alarm' : 'plain'}
            onOpen={() => onState('owed')}
            openLabel={t('m8UpTileOwed')}
            data-unpaid-tile="owed"
          />
          <Tile
            icon="transfer-out"
            value={formatNumber(data.counts.carried, language)}
            label={t('c1cpTile')}
            tone={data.counts.carried > 0 ? 'alarm' : 'plain'}
            onOpen={() => onState('carried')}
            openLabel={t('c1cpTile')}
            data-unpaid-tile="carried"
          />
          <Tile
            icon="hourglass"
            value={formatNumber(data.counts.waiting, language)}
            label={t('m8UpTileWaiting')}
            onOpen={() => onState('waiting')}
            openLabel={t('m8UpTileWaiting')}
            data-unpaid-tile="waiting"
          />
          <Tile
            icon="archive"
            value={formatMoney(data.closedUncollectedTotal, language)}
            label={t('m8UpClosedName')}
            meta={t('m8UpClosedMeta', {
              العدد: formatNumber(data.counts.closed, language),
            })}
            onOpen={() => onState('closed')}
            openLabel={t('m8UpClosedName')}
            data-unpaid-tile="closed"
          />
        </Tiles>
      ) : null}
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
        searchKey="m8UpSearch"
        searched={search}
        empty={{
          title: t(NOTHING_THERE[state]),
          next:
            state === 'owed'
              ? t('m8UpNoneOwedNext')
              : state === 'carried'
                ? t('c1cpNoneNext')
                : undefined,
        }}
        testId="unpaid-premiums"
      >
        {(items) =>
          items.map((row) => (
            <UnpaidCard key={row.instalmentId} row={row} onOpen={open} />
          ))
        }
      </MoneyList>

      <DirectPaymentPanel
        instalment={
          panel?.act === 'direct'
            ? {
                id: panel.row.instalmentId,
                left: leftToPayDirect(panel.row.left, panel.row.chequesWaiting),
                currency: panel.row.currency,
              }
            : null
        }
        formAddress={
          panel
            ? formAddress('direct', panel.row.instalmentId)
            : '/unpaid-premiums'
        }
        onClose={close}
        onDone={() => done(t('m8DpDone'))}
      />
      <SidePanel
        open={panel !== null && panel.act !== 'direct'}
        heading={panel === null ? '' : t(HEADING[panel.act])}
        closeLabel={t('commonClose')}
        onClose={close}
        error={act.error}
        testId="unpaid-act-panel"
      >
        {panel?.act === 'tell' ? (
          <TellForm
            key={panel.row.instalmentId}
            row={panel.row}
            busy={act.busy}
            formAddress={formAddress('tell', panel.row.instalmentId)}
            onSend={(input) =>
              void act.run(async () => {
                await tellInsurerUnpaid(panel.row.instalmentId, input);
                done(t('m8TellDone'));
              })
            }
          />
        ) : panel?.act === 'carry' ? (
          <CarryForm
            key={panel.row.instalmentId}
            row={panel.row}
            busy={act.busy}
            onLeaveAsDebt={close}
            onSend={(input) =>
              void act.run(async () => {
                await carryUnpaid(panel.row.instalmentId, input);
                done(t('m8CarryDone'));
              })
            }
          />
        ) : panel?.act === 'ask' ? (
          <AskForm
            key={panel.row.instalmentId}
            row={panel.row}
            busy={act.busy}
            onSend={(reason) =>
              void act.run(async () => {
                await askToCloseDebt(panel.row.instalmentId, reason);
                done(t('m8CloseAsked'));
              })
            }
          />
        ) : panel?.act === 'decide' ? (
          <DecideForm
            key={`${panel.closure.id}-${panel.decision}`}
            row={panel.row}
            request={panel.closure}
            words={CLOSURE_WORDS}
            decision={panel.decision}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await decideDebtClosure(panel.closure.id, {
                  decision: panel.decision,
                  ...input,
                });
                done(
                  t(
                    panel.decision === 'APPROVED'
                      ? 'm8CloseApproved'
                      : 'm8CloseRefusedDone',
                  ),
                );
              })
            }
          />
        ) : panel?.act === 'askToPay' ? (
          <AskToPayForm
            key={panel.row.instalmentId}
            row={panel.row}
            busy={act.busy}
            onSend={(reason) =>
              void act.run(async () => {
                await askToPayCarried(panel.row.instalmentId, reason);
                done(t('c1cpAskDone'));
              })
            }
          />
        ) : panel?.act === 'pay' ? (
          <PayCarriedForm
            key={panel.row.instalmentId}
            row={panel.row}
            busy={act.busy}
            onSend={(id, input) =>
              void act.run(async () => {
                await payCarriedPremium(id, input);
                done(t('c1cpPayDone'));
              })
            }
          />
        ) : panel?.act === 'decideToPay' ? (
          <DecideForm
            key={`${panel.payment.id}-${panel.decision}`}
            row={panel.row}
            request={panel.payment}
            words={PAYMENT_WORDS}
            decision={panel.decision}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await decideCarriedPayment(panel.payment.id, {
                  decision: panel.decision,
                  ...input,
                });
                done(
                  t(
                    panel.decision === 'APPROVED'
                      ? 'c1cpApprovedDone'
                      : 'c1cpRefusedDone',
                  ),
                );
              })
            }
          />
        ) : null}
      </SidePanel>
      {act.toast}
    </div>
  );
}

const HEADING = {
  direct: 'm8DpHeading',
  tell: 'm8TellHeading',
  carry: 'm8CarryHeading',
  ask: 'm8CloseHeading',
  decide: 'm8CloseDecideHeading',
  askToPay: 'c1cpAskHeading',
  pay: 'c1cpPayHeading',
  decideToPay: 'c1cpDecideHeading',
} as const;

function UnpaidCard({
  row,
  onOpen,
}: {
  row: UnpaidPremium;
  onOpen: (panel: Panel) => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const insurerWord = useInsurerWord();
  const day = (iso: string) => formatDate(iso, language);
  const money = (amount: string) => formatMoney(amount, language, row.currency);
  const waitingClosure = row.closures.find((c) => c.decision === null) ?? null;
  const settled =
    row.collected || Number(row.left) === 0 || row.closedUncollectedAt !== null;
  const mayRecord = hasPermission(user, 'receipt.record');
  const policyLine = policyLineText(row, language);
  return (
    <article style={cfCardStyle} data-unpaid={row.instalmentId}>
      <div style={moneyHeadStyle}>
        <h2 style={moneyNameStyle}>
          <bdi>{row.customerName}</bdi>
        </h2>
        <span>
          <strong style={moneyFigureStyle}>
            {money(row.closedUncollectedAt ? row.amount : row.left)}
          </strong>{' '}
          {row.closedUncollectedAt ? (
            <Badge tone="neutral">{t('m8UpClosedName')}</Badge>
          ) : row.daysLate > 0 ? (
            <Badge tone="warning">
              {t('m8UpDaysLate', {
                العدد: formatNumber(row.daysLate, language),
              })}
            </Badge>
          ) : null}
        </span>
      </div>
      <MoneyFacts
        facts={[
          {
            term: t('m8TrColInvoice'),
            value: (
              <Link href={`/invoices/${row.invoiceId}`}>
                {invoiceOfRowText(row, t)}
              </Link>
            ),
          },
          {
            term: t('m8TrColInstalment'),
            value: t('m8TrInstalmentOf', {
              الرقم: String(row.sequence),
              العدد: String(row.instalmentCount),
            }),
          },
          { term: t('m8UpDue'), value: day(row.dueDate) },
          row.policyNumber === null
            ? null
            : {
                term: t('m8OnPolicy'),
                value: (
                  <>
                    <Ltr>{row.policyNumber}</Ltr>
                    {policyLine === null ? '' : ` · ${policyLine}`}
                  </>
                ),
              },
          { term: t('m8ColInsurer'), value: <bdi>{insurerWord(row)}</bdi> },
        ]}
      />
      {row.chequesWaiting.map((c) => (
        <p key={c.id} style={cfLineStyle} data-cheque-waiting={c.chequeNumber}>
          {t('m8UpChequeWaits', {
            الرقم: ltrIsolate(c.chequeNumber),
            المبلغ: money(c.amount),
            التاريخ: day(c.dueDate),
          })}
        </p>
      ))}
      {row.directPayments.map((d) => (
        <div key={d.id} style={cfRowStyle} data-paid-direct={d.amount}>
          <span>
            {t('m9mPaidDirect', {
              المبلغ: money(d.amount),
              التاريخ: day(d.paidOn),
            })}
          </span>
          {d.paperId && mayRecord ? (
            <StoredFileButton
              label={t('m8UpOpenPaper')}
              fileName="direct-payment"
              fetchFile={() =>
                openUnpaidPaper(row.instalmentId, d.paperId ?? '')
              }
              testId={`direct-paper-${d.id}`}
            />
          ) : null}
        </div>
      ))}
      {row.notices.map((n) => (
        <div key={n.id} style={cfRowStyle} data-insurer-told={n.toldOn}>
          <span>{t('m8UpTold', { التاريخ: day(n.toldOn) })}</span>
          {n.paperId && mayRecord ? (
            <StoredFileButton
              label={t('m8UpOpenPaper')}
              fileName="insurer-notice"
              fetchFile={() =>
                openUnpaidPaper(row.instalmentId, n.paperId ?? '')
              }
              testId={`notice-paper-${n.id}`}
            />
          ) : null}
        </div>
      ))}
      {row.carried ? (
        <p style={cfLineStyle} data-carried={row.carried.way}>
          {t('m8UpCarried', {
            الطريقة: t(CARRIED_LABEL[row.carried.way]),
            التاريخ: day(row.carried.occurredOn),
          })}
        </p>
      ) : null}
      <CarriedPaymentLines
        row={row}
        onAsk={() => onOpen({ act: 'askToPay', row })}
        onPay={() => onOpen({ act: 'pay', row })}
        onDecide={(payment, decision) =>
          onOpen({ act: 'decideToPay', row, payment, decision })
        }
      />
      {row.closures.map((c) => (
        <div key={c.id} data-closure={c.decision ?? 'WAITING'}>
          <p style={cfLineStyle}>
            {t('m8UpClosureAsked', {
              الموظف: c.requestedByName ?? t('m7InvUnknownPerson'),
              التاريخ: day(c.requestedAt),
            })}{' '}
            <bdi>{c.reason}</bdi>
          </p>
          {c.decision !== null ? (
            <p style={cfQuietStyle}>
              {t(
                c.decision === 'APPROVED'
                  ? 'm8UpClosureApproved'
                  : 'm8UpClosureRefused',
                {
                  الموظف: c.decidedByName ?? t('m7InvUnknownPerson'),
                  التاريخ: c.decidedAt ? day(c.decidedAt) : '—',
                },
              )}{' '}
              <bdi>{c.decisionReason ?? ''}</bdi>
            </p>
          ) : null}
          <CombinedDutyOnRecord
            act={c.combinedDutyAct}
            testId={`closure-combined-${c.id}`}
          />
          <ApprovalStages entityId={c.id} />
        </div>
      ))}

      {waitingClosure ? (
        hasPermission(user, 'uncollected-debt.close.approve') ? (
          <div style={cfRowStyle}>
            <Button
              variant="primary"
              size="sm"
              onClick={() =>
                onOpen({
                  act: 'decide',
                  row,
                  closure: waitingClosure,
                  decision: 'APPROVED',
                })
              }
              data-closure-approve={waitingClosure.id}
            >
              {t('m8CloseApprove')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                onOpen({
                  act: 'decide',
                  row,
                  closure: waitingClosure,
                  decision: 'REFUSED',
                })
              }
              data-closure-refuse={waitingClosure.id}
            >
              {t('m8CloseRefuse')}
            </Button>
          </div>
        ) : (
          <p style={cfQuietStyle}>{t('m8UpClosureWaits')}</p>
        )
      ) : settled ? null : (
        <div style={cfRowStyle}>
          {mayRecord && row.insurerId !== null ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpen({ act: 'tell', row })}
                data-tell-insurer={row.instalmentId}
              >
                {t('m8TellHeading')}
              </Button>
              {Number(leftToPayDirect(row.left, row.chequesWaiting)) > 0 ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onOpen({ act: 'direct', row })}
                  data-direct-payment={row.instalmentId}
                >
                  {t('m8DpHeading')}
                </Button>
              ) : null}
            </>
          ) : null}
          {row.carried === null &&
          hasPermission(user, 'declared-act.unpaid-premium.declare') ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpen({ act: 'carry', row })}
              data-carry={row.instalmentId}
            >
              {t('m8CarryHeading')}
            </Button>
          ) : null}
          {hasPermission(user, 'uncollected-debt.close.request') ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpen({ act: 'ask', row })}
              data-ask-closure={row.instalmentId}
            >
              {t('m8CloseHeading')}
            </Button>
          ) : null}
        </div>
      )}
    </article>
  );
}

function TellForm({
  row,
  busy,
  formAddress,
  onSend,
}: {
  row: UnpaidPremium;
  busy: boolean;
  formAddress: string;
  onSend: (input: { toldOn: string; paperId: string }) => void;
}) {
  const { t } = useLanguage();
  const [toldOn, setToldOn] = useState(() => todayForDateInput());
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  return (
    <Form
      labels={{ toldOn: t('m8TellDay'), paper: t('m8TellPaper') }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (paper) onSend({ toldOn, paperId: paper.id });
      }}
    >
      <About row={row} />
      <p style={cfQuietStyle}>{t('m8TellIntro')}</p>
      <DateField
        label={t('m8TellDay')}
        name="toldOn"
        value={toldOn}
        onChange={setToldOn}
        notFuture
        required
      />
      <PaperUpload
        label={t('m8TellPaper')}
        name="paper"
        required
        value={paper}
        onChange={setPaper}
        formAddress={formAddress}
        testId="tell-insurer-paper"
      />
      <PanelSubmit
        label={t('m8TellSubmit')}
        busy={busy}
        testId="tell-insurer-submit"
      />
    </Form>
  );
}

function CarryForm({
  row,
  busy,
  onLeaveAsDebt,
  onSend,
}: {
  row: UnpaidPremium;
  busy: boolean;
  onLeaveAsDebt: () => void;
  onSend: (input: Parameters<typeof carryUnpaid>[1]) => void;
}) {
  const { t } = useLanguage();
  const [way, setWay] = useState<CarriedWay | ''>('');
  const [occurredOn, setOccurredOn] = useState(() => todayForDateInput());
  const declaration = useMoneyDeclaration();
  return (
    <Form
      labels={{ way: t('m8CarryWay'), occurredOn: t('m8ColDay') }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (way) onSend({ way, occurredOn, ...declaration.input() });
      }}
    >
      <About row={row} />
      <MoneyDeclaration
        name="unpaid-premium"
        state={declaration}
        lawfulWay={
          <>
            <span>{t('m8LawfulUnpaid')}</span>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={onLeaveAsDebt}
              data-testid="leave-as-debt"
            >
              {t('m8LawfulUnpaidButton')}
            </Button>
          </>
        }
      />
      <ChoiceField
        label={t('m8CarryWay')}
        name="way"
        required
        value={way}
        onChange={setWay}
        options={(['OFFICE_DEBT', 'SET_AGAINST_COMMISSION'] as const)
          // A balance from the old books names no policy, so no commission stands against it.
          .filter((value) => value === 'OFFICE_DEBT' || !row.isOpeningBalance)
          .map((value) => ({ value, label: t(CARRIED_LABEL[value]) }))}
        emptyLabel={t('m10ChooseOne')}
        testId="carry-way"
      />
      <DateField
        label={t('m8ColDay')}
        name="occurredOn"
        value={occurredOn}
        onChange={setOccurredOn}
        notFuture
        required
      />
      <PanelSubmit
        label={t('m8CarrySubmit')}
        busy={busy}
        testId="carry-submit"
      />
    </Form>
  );
}

function AskForm({
  row,
  busy,
  onSend,
}: {
  row: UnpaidPremium;
  busy: boolean;
  onSend: (reason: string) => void;
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{ reason: t('m8Reason') }}
      style={cfFormStyle}
      onValidSubmit={() => onSend(reason.trim())}
    >
      <About row={row} />
      <p style={cfQuietStyle}>{t('m8CloseIntro')}</p>
      <NoteField
        label={t('m8Reason')}
        hint={t('m8CloseReasonHint')}
        name="reason"
        required
        minLength={10}
        value={reason}
        onChange={setReason}
        testId="close-debt-reason"
      />
      <PanelSubmit
        label={t('m8CloseSubmit')}
        busy={busy}
        testId="close-debt-submit"
      />
    </Form>
  );
}

interface DecideWords {
  reasonOf: TranslationKey;
  approve: TranslationKey;
  refuse: TranslationKey;
  approveNote: TranslationKey;
  refuseNote: TranslationKey;
  secondPerson: TranslationKey;
}
const CLOSURE_WORDS: DecideWords = {
  reasonOf: 'm8UpClosureReason',
  approve: 'm8CloseApprove',
  refuse: 'm8CloseRefuse',
  approveNote: 'm8CloseApproveNote',
  refuseNote: 'm8CloseRefuseNote',
  secondPerson: 'm8CloseSecondPerson',
};
const PAYMENT_WORDS: DecideWords = {
  reasonOf: 'm8UpClosureReason',
  approve: 'c1cpApproveLabel',
  refuse: 'm8CloseRefuse',
  approveNote: 'c1cpApproveNote',
  refuseNote: 'c1cpRefuseNote',
  secondPerson: 'c1cpSecondPerson',
};

function DecideForm({
  row,
  request,
  words,
  decision,
  busy,
  onSend,
}: {
  row: UnpaidPremium;
  request: Pick<
    DebtClosure,
    'id' | 'reason' | 'requestedByUserId' | 'decision'
  >;
  words: DecideWords;
  decision: 'APPROVED' | 'REFUSED';
  busy: boolean;
  onSend: (input: {
    decisionReason?: string;
    combinedDutyReason?: string;
  }) => void;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [reason, setReason] = useState('');
  const [declared, setDeclared] = useState('');
  const refused = decision === 'REFUSED';
  const mine = request.requestedByUserId === user?.id;
  const declares = needsCombinedDutyDeclaration({
    mode: user?.dutySegregationMode,
    makerUserId: request.requestedByUserId,
    currentUserId: user?.id ?? '',
    alreadyDecided: request.decision !== null,
  });
  return (
    <Form
      labels={{ decisionReason: t('m8Reason') }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          ...(reason.trim() ? { decisionReason: reason.trim() } : {}),
          ...(declares ? { combinedDutyReason: declared.trim() } : {}),
        })
      }
    >
      <About row={row} />
      <p style={cfLineStyle}>
        {t(words.reasonOf)} <bdi>{request.reason}</bdi>
      </p>
      <p style={cfQuietStyle}>
        {t(refused ? words.refuseNote : words.approveNote)}
      </p>
      {mine && !declares ? (
        <Note tone="warning" data-testid="closure-second-person">
          {t(words.secondPerson)}
        </Note>
      ) : (
        <>
          <NoteField
            label={t('m8Reason')}
            name="decisionReason"
            required={refused}
            minLength={refused ? 10 : undefined}
            value={reason}
            onChange={setReason}
            testId="closure-decision-reason"
          />
          {declares ? (
            <CombinedDutyReasonField
              id={request.id}
              value={declared}
              onChange={setDeclared}
            />
          ) : null}
          {declares && combinedDutyTooShort(declared) ? null : (
            <PanelSubmit
              label={t(refused ? words.refuse : words.approve)}
              busy={busy}
              testId="closure-decide-submit"
            />
          )}
        </>
      )}
    </Form>
  );
}
