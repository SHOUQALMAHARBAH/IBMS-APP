'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import {
  askToCloseDebt,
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
import { CARRIED_LABEL } from '../../lib/finance/money-words';
import { invoiceNameText } from '../../lib/finance/invoice-number';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { lineDisplayName } from '../../lib/i18n/names';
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

type Panel =
  | { act: 'direct' | 'tell' | 'carry' | 'ask'; row: UnpaidPremium }
  | {
      act: 'decide';
      row: UnpaidPremium;
      closure: DebtClosure;
      decision: 'APPROVED' | 'REFUSED';
    };

export const UNPAID_STATES = ['owed', 'waiting', 'closed'] as const;

/**
 * MODULE 8 items 2, 9, 10 and 15 — an instalment whose day passed and nobody paid the office, and the
 * four things an office does about it, each its own record: he paid the insurer himself; the insurer was
 * told (art. 15/ح); the office carried it, declared (art. 19/أ/٣); or the debt is closed uncollected, by
 * two people. ⛔ None of them counts it as collected.
 */
export function UnpaidBoard({
  state,
  onState,
  arrivedFor,
}: {
  state: UnpaidState;
  onState: (next: UnpaidState) => void;
  /** The bell opened this screen for a paper left in one of its two paper forms. */
  arrivedFor: { act: 'direct' | 'tell'; instalmentId: string } | null;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [page, setPage] = usePageOf(state);
  const [picked, setPicked] = useState<Panel | null>(null);
  const [answered, setAnswered] = useState(false);
  const act = useMoneyAct('m8UpFailed');
  const fetcher = useCallback(
    () =>
      listUnpaidPremiums({ state, search, page, pageSize: MONEY_PAGE_SIZE }),
    [state, search, page],
  );
  const { data, failed, busy, reload } = useMoneyData(fetcher, 'm8UpLoadError');

  const arrived =
    arrivedFor === null || answered
      ? undefined
      : data?.items.find((r) => r.instalmentId === arrivedFor.instalmentId);
  const panel: Panel | null =
    picked ??
    (arrived && arrivedFor ? { act: arrivedFor.act, row: arrived } : null);
  const open = (next: Panel) => {
    act.setError(null);
    setPicked(next);
  };
  const close = () => {
    setPicked(null);
    setAnswered(true);
  };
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
          title: t(
            state === 'owed'
              ? 'm8UpNoneOwed'
              : state === 'waiting'
                ? 'm8UpNoneWaiting'
                : 'm8UpNoneClosed',
          ),
          next: state === 'owed' ? t('m8UpNoneOwedNext') : undefined,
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
                amount: panel.row.amount,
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
            closure={panel.closure}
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
    row.directPayment !== null ||
    row.collected ||
    row.closedUncollectedAt !== null;
  const mayRecord = hasPermission(user, 'receipt.record');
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
                {invoiceNameText(
                  {
                    invoiceNumber: row.invoiceNumber,
                    openingBalance: row.isOpeningBalance
                      ? { oldReference: null }
                      : null,
                  },
                  t,
                )}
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
                    {row.insuranceLine
                      ? ` · ${lineDisplayName(
                          {
                            insuranceLine: row.insuranceLine,
                            insuranceLineAr: row.insuranceLineAr,
                          },
                          language,
                        )}`
                      : ''}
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
      {row.directPayment ? (
        <p style={cfLineStyle} data-paid-direct="">
          {t('m8UpPaidDirect', { التاريخ: day(row.directPayment.paidOn) })}
        </p>
      ) : null}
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
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpen({ act: 'direct', row })}
                data-direct-payment={row.instalmentId}
              >
                {t('m8DpHeading')}
              </Button>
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

/** Which instalment the form is about, the first line of each panel. */
function About({ row }: { row: UnpaidPremium }) {
  const { t, language } = useLanguage();
  return (
    <p style={cfLineStyle}>
      {t('m8UpAbout', {
        العميل: row.customerName,
        الرقم: String(row.sequence),
        المبلغ: formatMoney(row.left, language, row.currency),
      })}
    </p>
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
        options={(['OFFICE_DEBT', 'SET_AGAINST_COMMISSION'] as const).map(
          (value) => ({ value, label: t(CARRIED_LABEL[value]) }),
        )}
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

function DecideForm({
  row,
  closure,
  decision,
  busy,
  onSend,
}: {
  row: UnpaidPremium;
  closure: DebtClosure;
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
  const mine = closure.requestedByUserId === user?.id;
  const declares = needsCombinedDutyDeclaration({
    mode: user?.dutySegregationMode,
    makerUserId: closure.requestedByUserId,
    currentUserId: user?.id ?? '',
    alreadyDecided: closure.decision !== null,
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
        {t('m8UpClosureReason')} <bdi>{closure.reason}</bdi>
      </p>
      <p style={cfQuietStyle}>
        {t(refused ? 'm8CloseRefuseNote' : 'm8CloseApproveNote')}
      </p>
      {mine && !declares ? (
        <Note tone="warning" data-testid="closure-second-person">
          {t('m8CloseSecondPerson')}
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
              id={closure.id}
              value={declared}
              onChange={setDeclared}
            />
          ) : null}
          {declares && combinedDutyTooShort(declared) ? null : (
            <PanelSubmit
              label={t(refused ? 'm8CloseRefuse' : 'm8CloseApprove')}
              busy={busy}
              testId="closure-decide-submit"
            />
          )}
        </>
      )}
    </Form>
  );
}
