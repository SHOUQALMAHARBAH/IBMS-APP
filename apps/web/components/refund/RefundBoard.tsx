'use client';

import { useCallback, useState } from 'react';
import {
  keepRefundAsBalance,
  listRefundInstalments,
  listRefunds,
  openRefundConsent,
  payRefund,
  recordInsurerCredit,
  spendRefundBalance,
  type RefundRow,
  type RefundState,
  refundIsPayable,
  type OtherCurrencyInput,
} from '../../lib/finance/money-api';
import { fromFils, toFils } from '../../lib/finance/instalments';
import { REFUND_REASON_LABEL } from '../../lib/finance/money-words';
import { invoiceOfRowText } from '../../lib/finance/invoice-number';
import { MOVEMENT_KIND_LABEL } from '../../lib/finance/instalments';
import { meansText } from '../../lib/finance/payment-means';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { lineDisplayName } from '../../lib/i18n/names';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  cfCardStyle,
  cfFormStyle,
  cfLineStyle,
  cfListRowStyle,
  cfListStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { CheckRow, ChoiceField, PanelSubmit } from '../employee/staff-form';
import {
  MeansFields,
  useMeansFields,
  useMeansLabels,
} from '../finance/MeansFields';
import {
  BARRED_PREMIUM,
  MoneyDeclaration,
  useMoneyDeclaration,
} from '../finance/MoneyDeclaration';
import {
  REPEATED_RECEIPT,
  useInsurerWord,
  useMoneyAct,
} from '../finance/money-act';
import {
  MoneyFacts,
  MoneyList,
  MoneyLoadFailed,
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
import { PrintVoucherButton } from '../finance/MoneyPaperButtons';
import { StoredFileButton } from '../module12/Module12bShared';
import { useScreeningWarningGate } from '../module15/ScreeningWarningGate';
import {
  OtherCurrencyFields,
  useOtherCurrency,
} from '../finance/OtherCurrency';
import { PaperUpload } from '../paper/PaperUpload';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Form,
  Note,
  SidePanel,
  SkeletonList,
  TextInput,
} from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import { Ltr } from '../ui/Ltr';

type RefundAct = 'credit' | 'pay' | 'keep' | 'spend';
const HEADING = {
  credit: 'm8RfCreditHeading',
  pay: 'm8RfPayHeading',
  keep: 'm8RfKeepHeading',
  spend: 'm8RfSpendHeading',
} as const;

/**
 * MODULE 8 item 11 — what goes back to a customer. The insurer's own credit names the sum; the customer
 * is paid it, or asks the office to keep it, with his signed consent. ⛔ It is never taken off his next
 * premium in one figure: a kept balance that pays an instalment is two movements.
 */
export function RefundBoard() {
  const { t, language } = useLanguage();
  const [state, setState] = useState<RefundState>('to_pay');
  const [search, setSearch] = useState('');
  const [page, setPage] = usePageOf(state);
  const [panel, setPanel] = useState<{
    act: RefundAct;
    row: RefundRow;
  } | null>(null);
  const act = useMoneyAct('m8RfFailed');
  const gate = useScreeningWarningGate();
  const fetcher = useCallback(
    () => listRefunds({ state, search, page, pageSize: MONEY_PAGE_SIZE }),
    [state, search, page],
  );
  const { data, failed, busy, reload } = useMoneyData(fetcher, 'm8RfLoadError');
  const open = (next: { act: RefundAct; row: RefundRow }) => {
    act.start();
    setPanel(next);
  };
  const close = () => setPanel(null);
  const done = (text: string) => {
    close();
    act.say(text);
    void reload();
  };

  return (
    <div style={cfStackStyle}>
      {/* The bell: his signed consent was uploaded and not saved. */}
      <OpenForRecord
        read={(address) => {
          const only = address.get('keep');
          return only === null
            ? null
            : listRefunds({ state: 'to_pay', only, page: 0, pageSize: 1 });
        }}
        onFound={(row) =>
          row === null
            ? act.say(t('m8ArrivedNotWaiting'))
            : open({ act: 'keep', row })
        }
      />
      <StateButtons
        label={t('m8RfShow')}
        value={state}
        onChange={setState}
        options={[
          {
            value: 'to_pay',
            label: t('m8RfToPay'),
            count: data?.counts.to_pay,
          },
          { value: 'kept', label: t('m8RfKept'), count: data?.counts.kept },
          { value: 'paid', label: t('m8RfPaid'), count: data?.counts.paid },
        ]}
        testId="refund-state"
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
        searchKey="m8UpSearch"
        searched={search}
        empty={{
          title: t(
            state === 'to_pay'
              ? 'm8RfNoneToPay'
              : state === 'kept'
                ? 'm8RfNoneKept'
                : 'm8RfNonePaid',
          ),
          next: state === 'to_pay' ? t('m8RfNoneNext') : undefined,
        }}
        testId="refunds"
      >
        {(items) =>
          items.map((row) => (
            <RefundCard
              key={row.id}
              row={row}
              onOpen={(what) => open({ act: what, row })}
            />
          ))
        }
      </MoneyList>
      <SidePanel
        open={panel !== null}
        heading={panel === null ? '' : t(HEADING[panel.act])}
        closeLabel={t('commonClose')}
        onClose={close}
        error={act.error}
        testId="refund-panel"
      >
        {panel === null ? null : panel.act === 'credit' ? (
          <CreditForm
            key={panel.row.id}
            row={panel.row}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await recordInsurerCredit(panel.row.id, input);
                done(t('m8RfCreditDone'));
              })
            }
          />
        ) : panel.act === 'pay' ? (
          <PayForm
            key={panel.row.id}
            row={panel.row}
            busy={act.busy || gate.asking}
            onSend={(input) =>
              void gate.ask(
                panel.row.customerId,
                (screeningWarningReason) =>
                  void act.run(async () => {
                    const paid = await payRefund(panel.row.id, {
                      ...input,
                      ...(screeningWarningReason
                        ? { screeningWarningReason }
                        : {}),
                    });
                    done(
                      t('m8RfPayDone', {
                        المبلغ: ltrIsolate(formatMoney(paid.amount, language)),
                      }),
                    );
                  }),
              )
            }
          />
        ) : panel.act === 'keep' ? (
          <KeepForm
            key={panel.row.id}
            row={panel.row}
            busy={act.busy}
            onSend={(paperId) =>
              void act.run(async () => {
                await keepRefundAsBalance(panel.row.id, paperId);
                done(t('m8RfKeepDone'));
              })
            }
          />
        ) : (
          <SpendForm
            key={panel.row.id}
            row={panel.row}
            busy={act.busy}
            asked={act.asked}
            onSend={(input) =>
              void act.run(async () => {
                await spendRefundBalance(panel.row.id, input);
                done(t('m8RfSpendDone'));
              })
            }
          />
        )}
      </SidePanel>
      {gate.panel}
      {act.toast}
    </div>
  );
}

function RefundCard({
  row,
  onOpen,
}: {
  row: RefundRow;
  onOpen: (act: RefundAct) => void;
}) {
  const { t, language } = useLanguage();
  const insurerWord = useInsurerWord();
  const money = (amount: string) => formatMoney(amount, language);
  const kept = row.keptAsBalanceAt !== null;
  const open = row.paidAt === null;
  const payable = refundIsPayable(row);
  return (
    <article style={cfCardStyle} data-refund={row.id}>
      <div style={moneyHeadStyle}>
        <h2 style={moneyNameStyle}>
          <bdi>{row.customerName}</bdi>
        </h2>
        <strong style={moneyFigureStyle}>
          {money(open ? row.left : row.amount)}
        </strong>
      </div>
      <MoneyFacts
        facts={[
          {
            term: t('m8OnPolicy'),
            value: (
              <>
                {row.policyNumber ? <Ltr>{row.policyNumber}</Ltr> : '—'}
                {` · ${lineDisplayName(row, language)}`}
              </>
            ),
          },
          { term: t('m8ColInsurer'), value: <bdi>{insurerWord(row)}</bdi> },
          open && row.left !== row.amount
            ? { term: t('m8RfWhole'), value: money(row.amount) }
            : null,
          {
            term: t('m8RfFromInsurer'),
            key: 'credit',
            value:
              row.creditedAmount === null
                ? t('m8RfNotCredited')
                : money(row.creditedAmount),
          },
          row.reason && REFUND_REASON_LABEL[row.reason]
            ? {
                term: t('m8RfReason'),
                value: t(REFUND_REASON_LABEL[row.reason]),
              }
            : null,
        ]}
      />
      {row.credit ? (
        <p style={cfQuietStyle}>
          {t('m8RfCreditParts', {
            القسط: money(row.credit.premium),
            الضريبة: money(row.credit.tax),
            الرسوم: money(row.credit.fees),
          })}
        </p>
      ) : null}
      {kept ? (
        <div style={cfRowStyle}>
          <Badge tone="info">
            {t('m8RfKeptOn', {
              التاريخ: formatDate(row.keptAsBalanceAt ?? '', language),
            })}
          </Badge>
          <StoredFileButton
            label={t('m8RfOpenConsent')}
            fileName="refund-consent"
            fetchFile={() => openRefundConsent(row.id)}
            testId={`refund-consent-${row.id}`}
          />
        </div>
      ) : null}
      {row.movements.length > 0 ? (
        <ul style={cfListStyle}>
          {row.movements.map((m) => (
            <li key={m.id} style={cfListRowStyle} data-refund-movement={m.kind}>
              <span>
                {t(
                  m.fromBalance
                    ? 'm8RfFromBalance'
                    : MOVEMENT_KIND_LABEL[m.kind],
                )}
                {' · '}
                {formatDate(m.occurredOn, language)}
                {m.means && !m.fromBalance ? ` · ${meansText(t, m.means)}` : ''}
                {m.reference ? (
                  <>
                    {' · '}
                    <Ltr>{m.reference}</Ltr>
                  </>
                ) : null}
              </span>
              <strong>{money(m.amount)}</strong>
              {m.voucherId ? (
                <PrintVoucherButton
                  voucherId={m.voucherId}
                  number={m.voucherNumber}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {!open ? null : !row.ready ? (
        <p style={cfLineStyle} data-refund-waits="endorsement">
          {t('m8RfWaitsEndorsement')}
        </p>
      ) : (
        <>
          {row.needsApproval ? (
            <p style={cfLineStyle} data-refund-waits="approval">
              {t('m8RfWaitsApproval')}
            </p>
          ) : null}
          <div style={cfRowStyle}>
            {payable ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onOpen('pay')}
                data-refund-pay={row.id}
              >
                {t('m8RfPayHeading')}
              </Button>
            ) : null}
            {row.creditedAmount === null ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpen('credit')}
                data-refund-credit={row.id}
              >
                {t('m8RfCreditHeading')}
              </Button>
            ) : payable && !kept ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpen('keep')}
                data-refund-keep={row.id}
              >
                {t('m8RfKeepHeading')}
              </Button>
            ) : null}
            {kept && payable ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onOpen('spend')}
                data-refund-spend={row.id}
              >
                {t('m8RfSpendHeading')}
              </Button>
            ) : null}
          </div>
        </>
      )}
    </article>
  );
}

function AboutRefund({ row }: { row: RefundRow }) {
  const { t, language } = useLanguage();
  return (
    <p style={cfLineStyle}>
      {t('m8RfAbout', {
        العميل: row.customerName,
        المبلغ: formatMoney(row.left, language),
      })}
    </p>
  );
}

const PARTS = ['premium', 'tax', 'fees'] as const;

/** The three figures of the insurer's own credit note, copied as they stand on it. */
function CreditForm({
  row,
  busy,
  onSend,
}: {
  row: RefundRow;
  busy: boolean;
  onSend: (input: Parameters<typeof recordInsurerCredit>[1]) => void;
}) {
  const { t, language } = useLanguage();
  const [parts, setParts] = useState({ premium: '', tax: '', fees: '' });
  const [occurredOn, setOccurredOn] = useState(() => todayForDateInput());
  const means = useMeansFields('insurer');
  const other = useOtherCurrency();
  const labels = {
    premium: t('m8SharePremium'),
    tax: t('m8ShareTax'),
    fees: t('m8ShareFees'),
  };
  const fils = PARTS.map((part) => toFils(parts[part]));
  const total = fils.every((n) => n !== null)
    ? fromFils(fils.reduce<number>((sum, n) => sum + (n ?? 0), 0))
    : null;
  const meansLabels = useMeansLabels(means);
  return (
    <Form
      labels={{
        ...labels,
        ...meansLabels,
        ...other.labels,
        occurredOn: t('m8ColDay'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          premium: parts.premium.trim(),
          tax: parts.tax.trim(),
          fees: parts.fees.trim(),
          occurredOn,
          ...means.input(),
          ...other.input(),
        })
      }
    >
      <AboutRefund row={row} />
      <p style={cfQuietStyle}>{t('m8RfCreditIntro')}</p>
      {PARTS.map((part) => (
        <Field key={part} label={labels[part]} name={part} required>
          {(props) => (
            <TextInput
              {...props}
              name={part}
              required
              inputMode="decimal"
              dir="ltr"
              value={parts[part]}
              onChange={(e) =>
                setParts((now) => ({ ...now, [part]: e.target.value }))
              }
              data-testid={`refund-credit-${part}`}
            />
          )}
        </Field>
      ))}
      {total !== null ? (
        <p style={cfQuietStyle} role="status">
          {t('m8RfCreditTotal', { المبلغ: formatMoney(total, language) })}
        </p>
      ) : null}
      {total !== null && total !== row.amount ? (
        <Note tone="info" data-testid="refund-credit-differs">
          {t('m8RfCreditDiffers', {
            المبلغ: formatMoney(row.amount, language),
          })}
        </Note>
      ) : null}
      <DateField
        label={t('m8ColDay')}
        name="occurredOn"
        value={occurredOn}
        onChange={setOccurredOn}
        notFuture
        required
      />
      <MeansFields state={means} testId="refund-credit-means" />
      <OtherCurrencyFields state={other} settles={total} incoming />
      <PanelSubmit
        label={t('m8RfCreditSubmit')}
        busy={busy}
        testId="refund-credit-submit"
      />
    </Form>
  );
}

function PayForm({
  row,
  busy,
  onSend,
}: {
  row: RefundRow;
  busy: boolean;
  onSend: (
    input: {
      paidOn: string;
      means: string;
      reference?: string;
    } & OtherCurrencyInput,
  ) => void;
}) {
  const { t } = useLanguage();
  const [paidOn, setPaidOn] = useState(() => todayForDateInput());
  const means = useMeansFields('out');
  const other = useOtherCurrency();
  const meansLabels = useMeansLabels(means);
  return (
    <Form
      labels={{ ...meansLabels, ...other.labels, paidOn: t('m8ColDay') }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({ paidOn, ...means.input(), ...other.input() })
      }
    >
      <AboutRefund row={row} />
      {row.creditedAmount === null ? (
        <Note tone="warning" data-testid="refund-before-credit">
          {t('m8RfBeforeCredit')}
        </Note>
      ) : null}
      <DateField
        label={t('m8ColDay')}
        name="paidOn"
        value={paidOn}
        onChange={setPaidOn}
        notFuture
        required
      />
      <MeansFields state={means} testId="refund-pay-means" />
      <OtherCurrencyFields state={other} settles={row.left} />
      <PanelSubmit
        label={t('m8RfPaySubmit')}
        busy={busy}
        testId="refund-pay-submit"
      />
    </Form>
  );
}

function KeepForm({
  row,
  busy,
  onSend,
}: {
  row: RefundRow;
  busy: boolean;
  onSend: (paperId: string) => void;
}) {
  const { t } = useLanguage();
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  return (
    <Form
      labels={{ paper: t('m8RfConsentPaper') }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (paper) onSend(paper.id);
      }}
    >
      <AboutRefund row={row} />
      <p style={cfQuietStyle}>{t('m8RfKeepIntro')}</p>
      <PaperUpload
        label={t('m8RfConsentPaper')}
        name="paper"
        required
        value={paper}
        onChange={setPaper}
        formAddress={`/refunds?keep=${row.id}`}
        testId="refund-consent-paper"
      />
      <PanelSubmit
        label={t('m8RfKeepSubmit')}
        busy={busy}
        testId="refund-keep-submit"
      />
    </Form>
  );
}

function SpendForm({
  row,
  busy,
  asked,
  onSend,
}: {
  row: RefundRow;
  busy: boolean;
  /** What the api asked before it writes: the same money again, or a premium a broker does not receive. */
  asked: readonly string[];
  onSend: (input: Parameters<typeof spendRefundBalance>[1]) => void;
}) {
  const { t, language } = useLanguage();
  const fetcher = useCallback(() => listRefundInstalments(row.id), [row.id]);
  const { data, failed, reload } = useMoneyData(fetcher, 'm8RfOwedFailed');
  const [instalmentId, setInstalmentId] = useState('');
  const [amount, setAmount] = useState('');
  const [another, setAnother] = useState(false);
  const declaration = useMoneyDeclaration();
  const repeated = asked.includes(REPEATED_RECEIPT);
  const barred = asked.includes(BARRED_PREMIUM);
  if (failed) {
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  }
  if (data === null) {
    return <SkeletonList rows={2} label={t('commonLoading')} />;
  }
  if (data.length === 0) {
    return (
      <EmptyState
        title={t('m8RfOwesNothing')}
        description={t('m8RfOwesNothingNext')}
      />
    );
  }
  const chosen = data.find((n) => n.instalmentId === instalmentId);
  return (
    <Form
      labels={{
        instalmentId: t('m8TrColInstalment'),
        amount: t('m7InsColAmount'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (chosen) {
          onSend({
            invoiceId: chosen.invoiceId,
            instalmentId: chosen.instalmentId,
            amount: amount.trim(),
            ...(repeated && another ? { anotherPayment: true } : {}),
            ...(barred ? declaration.input() : {}),
          });
        }
      }}
    >
      <AboutRefund row={row} />
      <p style={cfQuietStyle}>{t('m8RfSpendIntro')}</p>
      <ChoiceField
        label={t('m8TrColInstalment')}
        name="instalmentId"
        required
        value={instalmentId}
        onChange={(id) => {
          setInstalmentId(id);
          const owed = data.find((n) => n.instalmentId === id);
          // The whole of what is owed, or the whole balance where it is less.
          const most = Math.min(
            toFils(owed?.left ?? '0') ?? 0,
            toFils(row.left) ?? 0,
          );
          setAmount(owed ? fromFils(most) : '');
        }}
        options={data.map((n) => ({
          value: n.instalmentId,
          label: t('m8ChInstalmentOption', {
            الفاتورة: invoiceOfRowText(n, t),
            الوثيقة: n.policyNumber ? ltrIsolate(n.policyNumber) : '—',
            الرقم: String(n.sequence),
            العدد: String(n.instalmentCount),
            المبلغ: formatMoney(n.left, language),
            التاريخ: formatDate(n.dueDate, language),
          }),
        }))}
        emptyLabel={t('m10ChooseOne')}
        testId="refund-spend-instalment"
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
            data-testid="refund-spend-amount"
          />
        )}
      </Field>
      {repeated ? (
        <CheckRow
          name="anotherPayment"
          required
          checked={another}
          onChange={setAnother}
          testId="refund-spend-another"
        >
          {t('m8RcAnother')}
        </CheckRow>
      ) : null}
      {barred ? (
        <MoneyDeclaration
          name="barred-premium"
          state={declaration}
          lawfulWay={<span>{t('m8LawfulBalance')}</span>}
        />
      ) : null}
      <PanelSubmit
        label={t(barred ? 'm8DecSubmit' : 'm8RfSpendSubmit')}
        busy={busy}
        testId="refund-spend-submit"
      />
    </Form>
  );
}
