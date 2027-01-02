'use client';

import { ExtendedByOfficeHoliday } from '../sla/ExtendedByOfficeHoliday';
import { useCallback, useState } from 'react';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import {
  answerClaimMoneyAbove,
  handOverClaimMoney,
  listClaimMoney,
  openClaimMoneyProof,
  recordClaimMoneyReceived,
  recordClaimPaidDirect,
  type ClaimMoneyAbove,
  type ClaimMoneyPart,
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
import { PrintVoucherButton } from '../finance/MoneyPaperButtons';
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
  moneyPartStyle,
} from '../finance/money.styles';
import {
  AboveDecisionNote,
  AnswerAboveForm,
  MoneyAboveLines,
} from './ClaimMoneyAbove';
import { MandateReasonField } from '../mandate/MandateReasonField';
import { StoredFileButton } from '../module12/Module12bShared';
import { PaperUpload } from '../paper/PaperUpload';
import { Badge, Button, Field, Form, SidePanel, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import { Ltr } from '../ui/Ltr';

type ClaimPanel =
  | { act: 'direct'; row: ClaimMoneyRow }
  | { act: 'receive'; row: ClaimMoneyRow }
  | { act: 'handOver'; row: ClaimMoneyRow; part: ClaimMoneyPart }
  | {
      act: 'answer';
      row: ClaimMoneyRow;
      asked: ClaimMoneyAbove;
      decision: 'APPROVED' | 'REFUSED';
    };
const isHeld = (part: ClaimMoneyPart) =>
  part.receivedOn !== null && part.handedOverOn === null;
const NONE = {
  expected: 'm8CmNoneExpected',
  held: 'm8CmNoneHeld',
  above: 'c2AboveNone',
  done: 'm8CmNoneDone',
} as const;
const HEADING = {
  direct: 'm8CmDirectHeading',
  receive: 'm8CmReceiveHeading',
  handOver: 'm8CmHandHeading',
  answer: 'c2AboveAnswerHeading',
} as const;

/**
 * MODULE 8 item 12 — which way the money of a decided claim went. Straight from the insurer to the
 * customer is a fact; through the office it stands in the trust account under his name until it is handed
 * over with his signed proof, inside the days art. 15/ي/٢ gives. It may come in parts (owner decision
 * 244/2): each has its own papers and its own days, and what is still to come stays in sight.
 */
export function ClaimMoneyBoard({
  opensOn,
}: {
  /** From the bell: what stands with the office, or above the insurer's decision. */
  opensOn: ClaimMoneyState | null;
}) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const mayRecord = hasPermission(user, 'claim-money.record');
  const [pickedState, setState] = usePickedSinceArrival<ClaimMoneyState>();
  const state = pickedState ?? opensOn ?? (mayRecord ? 'expected' : 'above');
  const [search, setSearch] = useState('');
  const [page, setPage] = usePageOf(state);
  const [panel, setPanel] = useState<ClaimPanel | null>(null);
  const act = useMoneyAct('m8CmFailed');
  const fetcher = useCallback(
    () => listClaimMoney({ state, search, page, pageSize: MONEY_PAGE_SIZE }),
    [state, search, page],
  );
  const { data, failed, busy, reload } = useMoneyData(fetcher, 'm8CmLoadError');
  const openPanel = (next: ClaimPanel) => {
    act.start();
    setPanel(next);
  };
  const close = () => setPanel(null);
  const done = (text: string) => {
    close();
    act.say(text);
    void reload();
  };

  /** Above the insurer's decision nothing was written: he is told so, and shown where it waits. */
  const stopped = (row: ClaimMoneyRow) => {
    if (!row.above.some((r) => r.decision === null)) return false;
    done(t('c2AboveStopped'));
    setState('above');
    return true;
  };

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
        onFound={(row, address) => {
          const wanted = address.get('part');
          const part = row?.parts.find(
            (p) => isHeld(p) && (wanted === null || p.id === wanted),
          );
          if (row && part) openPanel({ act: 'handOver', row, part });
          else act.say(t('m8ArrivedNotWaiting'));
        }}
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
          {
            value: 'above',
            label: t('c2AboveTab'),
            count: data?.counts.above,
          },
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
          title: t(NONE[state]),
          next:
            state === 'expected'
              ? t('m8CmNoneNext')
              : state === 'above'
                ? t('c2AboveNoneNext')
                : undefined,
        }}
        testId="claim-money"
      >
        {(items) =>
          items.map((row) => (
            <ClaimCard key={row.claimId} row={row} onOpen={openPanel} />
          ))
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
                const now = await recordClaimPaidDirect(
                  panel.row.claimId,
                  input,
                );
                if (!stopped(now)) done(t('m8CmDirectDone'));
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
                const now = await recordClaimMoneyReceived(
                  panel.row.claimId,
                  input,
                );
                if (stopped(now)) return;
                done(t('m8CmReceiveDone'));
                setState('held');
              })
            }
          />
        ) : panel.act === 'answer' ? (
          <AnswerAboveForm
            key={panel.asked.id}
            row={panel.row}
            asked={panel.asked}
            decision={panel.decision}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await answerClaimMoneyAbove(panel.asked.id, {
                  decision: panel.decision,
                  ...input,
                });
                done(
                  t(
                    panel.decision === 'APPROVED'
                      ? 'c2AboveApprovedDone'
                      : 'c2AboveRefusedDone',
                  ),
                );
              })
            }
          />
        ) : (
          <HandOverForm
            key={panel.part.id}
            row={panel.row}
            part={panel.part}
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

function ClaimCard({
  row,
  onOpen,
}: {
  row: ClaimMoneyRow;
  onOpen: (panel: ClaimPanel) => void;
}) {
  const { t, language } = useLanguage();
  const insurerWord = useInsurerWord();
  const money = (amount: string) => formatMoney(amount, language);
  const name = row.claimNumber ?? row.insurerClaimReference;
  const came = row.parts.length > 0;
  const { user } = useAuth();
  const mayRecord = hasPermission(user, 'claim-money.record');
  const askedAbove = row.above;
  const waits = askedAbove.some((r) => r.decision === null);
  return (
    <article style={cfCardStyle} data-claim-money={row.claimId}>
      <div style={moneyHeadStyle}>
        <h2 style={moneyNameStyle}>
          <bdi>{row.customerName}</bdi>
        </h2>
        <strong style={moneyFigureStyle}>
          {money(row.decidedAmount ?? row.movedAmount)}
        </strong>
      </div>
      <MoneyFacts
        facts={[
          name === null
            ? null
            : { term: t('m8OnClaim'), value: <Ltr>{name}</Ltr> },
          row.policyNumber === null
            ? null
            : { term: t('m8OnPolicy'), value: <Ltr>{row.policyNumber}</Ltr> },
          { term: t('m8ColInsurer'), value: <bdi>{insurerWord(row)}</bdi> },
          row.decidedOn === null
            ? null
            : {
                term: t('m8CmDecidedOn'),
                value: formatDate(row.decidedOn, language),
              },
          came
            ? { term: t('m9mClaimCame'), value: money(row.movedAmount) }
            : null,
          came && Number(row.leftAmount) > 0
            ? {
                term: t('m9mClaimLeft'),
                key: 'claim-left',
                value: <strong>{money(row.leftAmount)}</strong>,
              }
            : null,
          row.overAmount === null
            ? null
            : {
                term: t('m9mClaimOver'),
                key: 'claim-over',
                value: <Badge tone="warning">{money(row.overAmount)}</Badge>,
              },
        ]}
      />
      {row.parts.map((part, i) => (
        <ClaimPart
          key={part.id}
          claimId={row.claimId}
          part={part}
          heading={
            row.parts.length > 1 || Number(row.leftAmount) > 0
              ? t('m9mClaimPart', { الرقم: formatNumber(i + 1, language) })
              : null
          }
          onHandOver={
            mayRecord ? () => onOpen({ act: 'handOver', row, part }) : null
          }
        />
      ))}
      {askedAbove.map((asked) => (
        <MoneyAboveLines
          key={asked.id}
          asked={asked}
          onAnswer={(decision) =>
            onOpen({ act: 'answer', row, asked, decision })
          }
        />
      ))}
      {Number(row.leftAmount) > 0 && mayRecord && !waits ? (
        <>
          {came || row.expectedThroughOffice === null ? null : (
            <p style={cfQuietStyle}>
              {t(
                row.expectedThroughOffice ? 'm8CmSaidOffice' : 'm8CmSaidDirect',
              )}
            </p>
          )}
          <div style={cfRowStyle}>
            <Button
              variant={
                came || row.expectedThroughOffice ? 'secondary' : 'primary'
              }
              size="sm"
              onClick={() => onOpen({ act: 'direct', row })}
              data-claim-money-direct={row.claimId}
            >
              {t('m8CmDirectHeading')}
            </Button>
            <Button
              variant={
                !came && row.expectedThroughOffice ? 'primary' : 'secondary'
              }
              size="sm"
              onClick={() => onOpen({ act: 'receive', row })}
              data-claim-money-receive={row.claimId}
            >
              {t('m8CmReceiveHeading')}
            </Button>
          </div>
        </>
      ) : null}
    </article>
  );
}

/** One part of the money, with its own days and its own papers. */
function ClaimPart({
  claimId,
  part,
  heading,
  onHandOver,
}: {
  claimId: string;
  part: ClaimMoneyPart;
  /** Null where the money came at once. */
  heading: string | null;
  /** Null for whoever may look at it and not hand it over. */
  onHandOver: (() => void) | null;
}) {
  const { t, language } = useLanguage();
  const day = (iso: string) => formatDate(iso, language);
  return (
    <section
      style={heading === null ? cfStackStyle : moneyPartStyle}
      data-claim-part={part.id}
    >
      {heading === null ? null : (
        <div style={moneyHeadStyle}>
          <h3 style={moneyNameStyle}>{heading}</h3>
          <strong>{formatMoney(part.amount, language)}</strong>
        </div>
      )}
      <MoneyFacts
        facts={[
          part.receivedOn
            ? { term: t('m8CmReceivedOn'), value: day(part.receivedOn) }
            : null,
          part.handOverDueOn
            ? {
                term: t('m8CmDueOn'),
                key: 'hand-over-due',
                value: (
                  <>
                    {day(part.handOverDueOn)}
                    {part.daysLeft === null ? null : (
                      <>
                        {' '}
                        <DaysLeft days={part.daysLeft} />
                      </>
                    )}
                    <ExtendedByOfficeHoliday extended={part.extendedByOfficeHoliday} />
                  </>
                ),
              }
            : null,
        ]}
      />
      {!part.throughOffice ? (
        <p style={cfLineStyle} data-claim-money-way="direct">
          {t('m8CmWentDirect', { التاريخ: day(part.paidDirectOn ?? '') })}
        </p>
      ) : part.handedOverOn === null ? (
        <>
          {part.handOverDueOn === null ? (
            <p style={cfQuietStyle}>{t('m8CmNoDeadline')}</p>
          ) : null}
          <div style={cfRowStyle}>
            {onHandOver === null ? null : (
              <Button
                variant="primary"
                size="sm"
                onClick={onHandOver}
                data-claim-money-hand-over={claimId}
              >
                {t('m8CmHandHeading')}
              </Button>
            )}
            {part.receivedVoucherId ? (
              <PrintVoucherButton
                voucherId={part.receivedVoucherId}
                number={part.receivedVoucherNumber}
              />
            ) : null}
          </div>
        </>
      ) : (
        <div style={cfRowStyle} data-claim-money-way="office">
          <span>
            {t('m8CmHandedOn', { التاريخ: day(part.handedOverOn) })}
            {part.means ? ` · ${meansText(t, part.means)}` : ''}
            {part.handedOverVoucherNumber === null
              ? ''
              : ` · ${t('m8ChOnPayment', {
                  الرقم: ltrIsolate(part.handedOverVoucherNumber),
                })}`}
          </span>
          {part.handedOverLate ? (
            <Badge tone="warning">{t('m8CmHandedLate')}</Badge>
          ) : null}
          {part.handedOverVoucherId ? (
            <PrintVoucherButton
              voucherId={part.handedOverVoucherId}
              number={part.handedOverVoucherNumber}
            />
          ) : null}
          {part.hasProof ? (
            <StoredFileButton
              label={t('m8CmOpenProof')}
              fileName="claim-money-proof"
              fetchFile={() => openClaimMoneyProof(claimId, part.id)}
              testId={`claim-money-proof-${part.id}`}
            />
          ) : null}
        </div>
      )}
    </section>
  );
}

function DaysLeft({ days }: { days: number }) {
  const { t, language } = useLanguage();
  return (
    <Badge tone={days < 2 ? 'warning' : 'neutral'}>
      {days < 0
        ? t('m8CmLate', { العدد: formatNumber(-days, language) })
        : days === 0
          ? t('m8ChDueToday')
          : t('m8CmLeft', { العدد: formatNumber(days, language) })}
    </Badge>
  );
}

function AboutClaim({ row, amount }: { row: ClaimMoneyRow; amount: string }) {
  const { t, language } = useLanguage();
  return (
    <p style={cfLineStyle}>
      {t('m8RfAbout', {
        العميل: row.customerName,
        المبلغ: formatMoney(amount, language),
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
  const [amount, setAmount] = useState(row.leftAmount);
  const [paidOn, setPaidOn] = useState(() => todayForDateInput());
  return (
    <Form
      labels={{ amount: t('m7InsColAmount'), paidOn: t('m8CmPaidDay') }}
      style={cfFormStyle}
      onValidSubmit={() => onSend({ amount: amount.trim(), paidOn })}
    >
      <AboutClaim row={row} amount={row.leftAmount} />
      <p style={cfQuietStyle}>{t('m8CmDirectIntro')}</p>
      <AmountBox value={amount} onChange={setAmount} />
      <AboveDecisionNote row={row} amount={amount} />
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
  const [amount, setAmount] = useState(row.leftAmount);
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
      <AboutClaim row={row} amount={row.leftAmount} />
      <p style={cfQuietStyle}>{t('m8CmReceiveIntro')}</p>
      <p style={cfQuietStyle}>{t('m9mClaimRestIntro')}</p>
      <AmountBox value={amount} onChange={setAmount} />
      <AboveDecisionNote row={row} amount={amount} />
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
  part,
  busy,
  onSend,
}: {
  row: ClaimMoneyRow;
  part: ClaimMoneyPart;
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
          onSend({
            partId: part.id,
            handedOverOn,
            ...means.input(),
            paperId: paper.id,
          });
        }
      }}
    >
      <AboutClaim row={row} amount={part.amount} />
      <DateField
        label={t('m8CmHandDay')}
        name="handedOverOn"
        value={handedOverOn}
        onChange={setHandedOverOn}
        min={part.receivedOn ?? undefined}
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
        formAddress={`/refunds?tab=claims&claim=${row.claimId}&part=${part.id}`}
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
