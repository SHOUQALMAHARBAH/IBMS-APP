'use client';

import { useCallback, useState, type ReactNode } from 'react';
import {
  closeCommissionSettlement,
  getCommissionSettlement,
  openTaxDocument,
  recordCommissionReceipt,
  recordTaxDocument,
  saveInsurerTaxNumber,
  withdrawCommissionSettlement,
  type Settlement,
  type TaxDocumentKind,
} from '../../lib/commission/commission-ledger-api';
import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import { invoiceNumberText } from '../../lib/finance/invoice-number';
import { meansText } from '../../lib/finance/payment-means';
import { formatDate, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { SETTLEMENT_CYCLE_LABEL_KEY } from '../../lib/insurer/insurer-agreement-api';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfLineStyle,
  cfNextStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit, TextField } from '../employee/staff-form';
import {
  MeansFields,
  useMeansFields,
  useMeansLabels,
} from '../finance/MeansFields';
import { useMoneyAct } from '../finance/money-act';
import {
  MoneyFacts,
  MoneyLoadFailed,
  useMoneyData,
} from '../finance/money-list';
import {
  moneyFigureStyle,
  moneyHeadStyle,
  moneyPartStyle,
} from '../finance/money.styles';
import type { TranslationKey } from '../../lib/i18n/translations';
import { RecordPage } from '../templates';
import { StoredFileButton } from '../module12/Module12bShared';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { PaperUpload } from '../paper/PaperUpload';
import {
  Badge,
  Button,
  Field,
  Form,
  SidePanel,
  SkeletonList,
  Table,
  Td,
  TextInput,
  Th,
  Tr,
} from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';
import { Ltr } from '../ui/Ltr';
import {
  CommissionReader,
  LinesTable,
  PolicyCell,
  SETTLEMENT_STATE,
  useInsurerName,
} from './shared';

type Tab = 'money' | 'invoice' | 'lines';
const TAB_LABEL: Record<Tab, TranslationKey> = {
  money: 'm9cMoneyTitle',
  invoice: 'm9cColInvoice',
  lines: 'm9cLinesTitle',
};
type Panel =
  'receive' | 'close' | 'withdraw' | 'tax-number' | 'invoice' | 'credit-note';
const without = (sign: string) => (sign.startsWith('-') ? sign.slice(1) : sign);

/** MODULE 9 items 5 and 14 — one settlement: what it asks for, what came, the difference and its invoice. */
export function SettlementRecord({ id }: { id: string }) {
  const { user } = useAuth();
  return (
    <CommissionReader
      back={{
        href: '/commission?tab=settlements',
        label: 'm9cBackToSettlements',
      }}
    >
      <TheSettlement
        id={id}
        canAct={hasPermission(user, 'commission.reconcile')}
      />
    </CommissionReader>
  );
}

function TheSettlement({
  id,
  canAct,
}: {
  id: string;
  /** Money, the difference, the tax number and the invoice. */
  canAct: boolean;
}) {
  const { t, language } = useLanguage();
  const nameOf = useInsurerName();
  const fetcher = useCallback(() => getCommissionSettlement(id), [id]);
  const { data, failed, reload } = useMoneyData(fetcher, 'm9cLoadError');
  const act = useMoneyAct('m9cActFailed');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [tab, setTab] = useState<Tab>('money');
  const open = (next: Panel) => {
    act.start();
    setPanel(next);
  };
  const send = (step: () => Promise<unknown>, said: string) =>
    void act.run(async () => {
      await step();
      setPanel(null);
      act.say(said);
      await reload();
    });

  if (failed && data === null)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  if (data === null)
    return <SkeletonList rows={6} label={t('commonLoading')} />;

  const money = (amount: string) => formatMoney(amount, language);
  const day = (iso: string) => formatDate(iso, language);
  const number = invoiceNumberText(data.number, t);
  const person = (name: string | null) => name ?? t('m9cUnknownPerson');
  const withdrawn = data.withdrawn ?? null;
  const closed = data.closed !== null || withdrawn !== null;
  // Nothing was paid of it and no tax invoice is recorded: it may still be taken back.
  const mayBeWithdrawn =
    canAct &&
    !closed &&
    data.receipts.length === 0 &&
    data.taxDocuments.length === 0;
  const differs = data.state === 'SHORT' || data.state === 'OVER';
  const billable = Number(data.taxInvoiceFigures.total) > 0;
  const heading: Record<Panel, string> = {
    receive: t('m9cReceive'),
    close: t('m9cClose'),
    withdraw: t('m14cWithdraw'),
    'tax-number': t('m9cTaxNumberEdit'),
    invoice: t('m9cTaxRecord'),
    'credit-note': t('m9cTaxRecordCredit'),
  };

  return (
    <div style={cfStackStyle} data-testid="commission-settlement">
      <OpenForUnsavedPaper
        onArrive={(address) => {
          if (canAct)
            open(
              address.get('form') === 'credit-note' ? 'credit-note' : 'invoice',
            );
        }}
      />
      <RecordPage
        monogram={nameOf(data.insurer).slice(0, 2)}
        name={t('m9cSettlementName', { الرقم: number })}
        status={{
          label: t(SETTLEMENT_STATE[data.state].label),
          tone: SETTLEMENT_STATE[data.state].tone,
        }}
        facts={[
          { label: null, value: nameOf(data.insurer) },
          {
            label: null,
            value: t('m9cPeriod', {
              البداية: day(data.periodFrom),
              النهاية: day(data.periodTo),
            }),
          },
          {
            label: null,
            value: t('m9cPrepared', {
              الاسم: person(data.preparedByName),
              التاريخ: day(data.preparedAt),
            }),
          },
        ]}
        primaryAction={
          canAct && !closed ? (
            <Button
              variant="primary"
              onClick={() => open('receive')}
              data-testid="commission-receive-open"
            >
              {t('m9cReceive')}
            </Button>
          ) : null
        }
        moreActions={
          mayBeWithdrawn ? (
            <Button
              variant="secondary"
              onClick={() => open('withdraw')}
              data-testid="commission-withdraw-open"
            >
              {t('m14cWithdraw')}
            </Button>
          ) : null
        }
        journey={[]}
        journeyLabels={null}
        alerts={
          <>
            {differs ? (
              <section
                style={cfNextStyle}
                data-settlement-difference={data.difference}
              >
                <strong>
                  {t(
                    data.state === 'SHORT'
                      ? 'm9cDifferenceShort'
                      : 'm9cDifferenceOver',
                    { المبلغ: money(without(data.difference)) },
                  )}
                </strong>
                <p style={cfLineStyle}>{t('m9cDifferenceNext')}</p>
                {canAct ? (
                  <div>
                    <Button
                      variant="secondary"
                      onClick={() => open('close')}
                      data-testid="commission-close-open"
                    >
                      {t('m9cClose')}
                    </Button>
                  </div>
                ) : null}
              </section>
            ) : null}
            {withdrawn ? (
              <section style={cfCardStyle} data-settlement-withdrawn="">
                <p style={cfLineStyle}>
                  {t('m14cWithdrawnLine', {
                    الاسم: person(withdrawn.byName),
                    التاريخ: day(withdrawn.at),
                    السبب: withdrawn.reason,
                  })}
                </p>
              </section>
            ) : null}
            {data.closed ? (
              <section style={cfCardStyle} data-settlement-closed="">
                <p style={cfLineStyle}>
                  {t('m9cClosedLine', {
                    الاسم: person(data.closed.byName),
                    التاريخ: day(data.closed.at),
                    المبلغ: money(data.closed.difference),
                    السبب: data.closed.reason,
                  })}
                </p>
              </section>
            ) : null}
          </>
        }
        tabs={(['money', 'invoice', 'lines'] as const).map((key) => ({
          key,
          label: t(TAB_LABEL[key]),
          count: key === 'lines' ? data.lines.length : null,
        }))}
        activeTab={tab}
        onSelectTab={(key) => setTab(key as Tab)}
        tabStripLabel={t('m9cSettlementName', { الرقم: number })}
      >
        {tab === 'money' ? (
          <div style={cfStackStyle}>
            <section style={cfCardStyle} data-settlement-figures="">
              <span style={cfQuietStyle}>{t('m9cColExpected')}</span>
              <span style={moneyFigureStyle}>{money(data.expected)}</span>
              <MoneyFacts
                facts={[
                  {
                    term: t('m9cNet'),
                    value: money(data.netAmount),
                    key: 'net',
                  },
                  {
                    term: t('m9cTax'),
                    value: money(data.taxAmount),
                    key: 'tax',
                  },
                  Number(data.setOffAmount) === 0
                    ? null
                    : {
                        term: t('m9cSetOff'),
                        value: money(data.setOffAmount),
                        key: 'set-off',
                      },
                  {
                    term: t('m9cReceived'),
                    value: money(data.received),
                    key: 'received',
                  },
                ]}
              />
              <p style={cfQuietStyle}>
                {t('m9cDraftCycle', {
                  الدورة: t(SETTLEMENT_CYCLE_LABEL_KEY[data.cycle]),
                })}
              </p>
            </section>

            <section style={cfCardStyle} data-settlement-receipts="">
              <h2 style={cfHeadingStyle}>{t('m9cMoneyTitle')}</h2>
              {data.receipts.length === 0 ? (
                <p style={cfLineStyle}>{t('m9cMoneyNone')}</p>
              ) : (
                data.receipts.map((r) => (
                  <div key={r.id} style={moneyPartStyle} data-receipt={r.id}>
                    <strong>{money(r.amount)}</strong>
                    <p style={cfQuietStyle}>
                      {day(r.receivedOn)}
                      {' · '}
                      {meansText(t, r.means)}
                      {' · '}
                      <Ltr>{r.reference}</Ltr>
                      {' · '}
                      {t('m9cBy', { الاسم: person(r.recordedByName) })}
                    </p>
                  </div>
                ))
              )}
            </section>
          </div>
        ) : tab === 'invoice' ? (
          <TaxInvoiceCard
            data={data}
            number={number}
            billable={billable}
            canAct={canAct && withdrawn === null}
            onOpen={open}
          />
        ) : (
          <div style={cfStackStyle}>
            <section style={cfStackStyle}>
              <h2 style={cfHeadingStyle}>{t('m9cLinesTitle')}</h2>
              <LinesTable lines={data.lines} />
            </section>
            {data.setOffs.length > 0 ? (
              <section style={cfStackStyle} data-settlement-set-offs="">
                <h2 style={cfHeadingStyle}>{t('m9cSetOffTitle')}</h2>
                <Table data-pipeline-table="">
                  <thead>
                    <tr>
                      <Th>{t('m9cColPolicy')}</Th>
                      <Th>{t('m9cColWhen')}</Th>
                      <Th numeric>{t('m7InsColAmount')}</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.setOffs.map((s) => (
                      <Tr key={s.id} data-set-off={s.id}>
                        <Td data-cell-label={t('m9cColPolicy')}>
                          <PolicyCell policy={s.policy} />
                          <p style={cfQuietStyle}>
                            {t('m7InsOne', {
                              الرقم: String(s.instalmentSequence),
                            })}
                          </p>
                        </Td>
                        <Td data-cell-label={t('m9cColWhen')}>
                          {day(s.occurredOn)}
                        </Td>
                        <Td numeric data-cell-label={t('m7InsColAmount')}>
                          <strong>{money(s.amount)}</strong>
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </section>
            ) : null}
          </div>
        )}
      </RecordPage>

      <SidePanel
        open={panel !== null}
        heading={panel ? heading[panel] : ''}
        closeLabel={t('commonClose')}
        onClose={() => setPanel(null)}
        error={act.error}
        testId="commission-settlement-act"
      >
        {panel === 'receive' ? (
          <ReceiveForm
            left={money(leftOf(data))}
            busy={act.busy}
            onSend={(input) =>
              send(
                () => recordCommissionReceipt(id, input),
                t('m9cReceiveDone'),
              )
            }
          />
        ) : panel === 'withdraw' ? (
          <CloseForm
            key="withdraw"
            words={{
              intro: 'm14cWithdrawIntro',
              reason: 'm14cWithdrawReason',
              act: 'm14cWithdraw',
            }}
            busy={act.busy}
            onSend={(reason) =>
              send(
                () => withdrawCommissionSettlement(id, reason),
                t('m14cWithdrawDone'),
              )
            }
          />
        ) : panel === 'close' ? (
          <CloseForm
            key="close"
            words={{
              intro: 'm9cCloseIntro',
              reason: 'm9cCloseReason',
              act: 'm9cClose',
            }}
            busy={act.busy}
            onSend={(reason) =>
              send(
                () => closeCommissionSettlement(id, reason),
                t('m9cCloseDone'),
              )
            }
          />
        ) : panel === 'tax-number' ? (
          <TaxNumberForm
            now={data.taxInvoiceFigures.taxNumber ?? ''}
            busy={act.busy}
            onSend={(taxNumber) =>
              send(
                () => saveInsurerTaxNumber(data.insurer.id, taxNumber),
                t('m9cTaxNumberDone'),
              )
            }
          />
        ) : panel ? (
          <TaxDocumentForm
            key={panel}
            formAddress={
              panel === 'invoice'
                ? `/commission/settlements/${id}?form=invoice`
                : `/commission/settlements/${id}?form=credit-note`
            }
            busy={act.busy}
            onSend={(input) =>
              send(
                () =>
                  recordTaxDocument(id, {
                    ...input,
                    kind: panel === 'invoice' ? 'INVOICE' : 'CREDIT_NOTE',
                  }),
                t('m9cTaxDone'),
              )
            }
          />
        ) : null}
      </SidePanel>
      {act.toast}
    </div>
  );
}

/** What is still to come: the difference with its sign turned, and nothing once more than all of it came. */
const leftOf = (s: Settlement): string =>
  s.difference.startsWith('-') ? without(s.difference) : '0.000';

const KIND_LABEL = {
  INVOICE: 'm9cTaxKindInvoice',
  CREDIT_NOTE: 'm9cTaxKindCredit',
} as const satisfies Record<TaxDocumentKind, string>;

/** Item 14 — the figures the office writes on the national system by hand, and what it recorded after. */
function TaxInvoiceCard({
  data,
  number,
  billable,
  canAct,
  onOpen,
}: {
  data: Settlement;
  number: string;
  billable: boolean;
  canAct: boolean;
  onOpen: (panel: Panel) => void;
}) {
  const { t, language } = useLanguage();
  const money = (amount: string) => formatMoney(amount, language);
  const figures = data.taxInvoiceFigures;
  const facts = (f: { net: string; tax: string; total: string }): ReactNode => (
    <MoneyFacts
      facts={[
        {
          term: t('m9cTaxInsurer'),
          value: <bdi>{figures.insurerName}</bdi>,
          key: 'insurer',
        },
        {
          term: t('m9cTaxNumber'),
          value: figures.taxNumber ? (
            <Ltr>{figures.taxNumber}</Ltr>
          ) : (
            <Badge tone="warning">{t('m9cTaxNumberMissing')}</Badge>
          ),
          key: 'tax-number',
        },
        { term: t('m9cTaxSettlement'), value: number, key: 'settlement' },
        { term: t('m9cNet'), value: money(f.net), key: 'net' },
        { term: t('m9cTax'), value: money(f.tax), key: 'tax' },
        {
          term: t('m9cTotal'),
          value: <strong>{money(f.total)}</strong>,
          key: 'total',
        },
      ]}
    />
  );
  return (
    <section
      style={cfCardStyle}
      data-tax-invoice={data.taxInvoice?.number ?? ''}
    >
      <h2 style={cfHeadingStyle}>{t('m9cTaxTitle')}</h2>
      {billable ? (
        <>
          {data.taxInvoice ? null : (
            <p style={cfLineStyle}>{t('m9cTaxIntro')}</p>
          )}
          {facts(figures)}
          {canAct ? (
            <div style={cfRowStyle}>
              {data.taxInvoice ? null : (
                <Button
                  variant="primary"
                  onClick={() => onOpen('invoice')}
                  data-testid="commission-invoice-open"
                >
                  {t('m9cTaxRecord')}
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() => onOpen('tax-number')}
                data-testid="commission-tax-number-open"
              >
                {t(
                  figures.taxNumber ? 'm9cTaxNumberChange' : 'm9cTaxNumberEdit',
                )}
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <p style={cfLineStyle}>{t('m9cTaxNothing')}</p>
      )}
      {data.creditNoteOwed ? (
        <div
          style={moneyPartStyle}
          data-credit-note-owed={data.creditNoteOwed.total}
        >
          <strong>{t('m9cTaxCreditOwed')}</strong>
          {facts(data.creditNoteOwed)}
          {canAct ? (
            <div>
              <Button
                variant="primary"
                onClick={() => onOpen('credit-note')}
                data-testid="commission-credit-note-open"
              >
                {t('m9cTaxRecordCredit')}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {data.taxDocuments.map((doc) => (
        <div key={doc.id} style={moneyPartStyle} data-tax-document={doc.kind}>
          <div style={moneyHeadStyle}>
            <strong>
              {t(KIND_LABEL[doc.kind])} <Ltr>{doc.number}</Ltr>
            </strong>
            <span>{money(doc.total)}</span>
          </div>
          <p style={cfQuietStyle}>
            {formatDate(doc.issuedOn, language)}
            {' · '}
            {t('m9cBy', { الاسم: doc.recordedByName ?? t('m9cUnknownPerson') })}
          </p>
          <div>
            <StoredFileButton
              label={t('m9cTaxOpenFile')}
              fileName={doc.number}
              fetchFile={() => openTaxDocument(data.id, doc.id)}
              testId="commission-tax-file"
            />
          </div>
        </div>
      ))}
    </section>
  );
}

function ReceiveForm({
  left,
  busy,
  onSend,
}: {
  left: string;
  busy: boolean;
  onSend: (input: Parameters<typeof recordCommissionReceipt>[1]) => void;
}) {
  const { t } = useLanguage();
  const means = useMeansFields('insurer');
  const meansLabels = useMeansLabels(means);
  const [amount, setAmount] = useState('');
  const [receivedOn, setReceivedOn] = useState(() => todayForDateInput());
  return (
    <Form
      labels={{
        ...meansLabels,
        amount: t('m9cReceiveAmount'),
        receivedOn: t('m9cReceiveDay'),
        reference: t('m9cReceiveReference'),
      }}
      style={cfFormStyle}
      onValidSubmit={() =>
        onSend({
          amount: amount.trim(),
          receivedOn,
          means: means.input().means,
          reference: means.reference.trim(),
        })
      }
    >
      <p style={cfQuietStyle}>{t('m9cReceiveIntro', { المبلغ: left })}</p>
      <Field label={t('m9cReceiveAmount')} name="amount" required>
        {(props) => (
          <TextInput
            {...props}
            name="amount"
            required
            inputMode="decimal"
            dir="ltr"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            data-testid="commission-receipt-amount"
          />
        )}
      </Field>
      <DateField
        label={t('m9cReceiveDay')}
        name="receivedOn"
        value={receivedOn}
        onChange={setReceivedOn}
        notFuture
        required
      />
      <MeansFields
        state={means}
        testId="commission-receipt-means"
        ownReference={{
          label: 'm9cReceiveReference',
          hint: 'm9cReceiveReferenceHint',
        }}
      />
      <PanelSubmit
        label={t('m9cReceive')}
        busy={busy}
        testId="commission-receipt-submit"
      />
    </Form>
  );
}

/** A reason and one act: closing the difference, or taking the settlement back. */
function CloseForm({
  words,
  busy,
  onSend,
}: {
  words: Record<'intro' | 'reason' | 'act', TranslationKey>;
  busy: boolean;
  onSend: (reason: string) => void;
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  return (
    <Form
      labels={{ reason: t(words.reason) }}
      style={cfFormStyle}
      onValidSubmit={() => onSend(reason.trim())}
    >
      <p style={cfQuietStyle}>{t(words.intro)}</p>
      <NoteField
        label={t(words.reason)}
        name="reason"
        required
        minLength={10}
        value={reason}
        onChange={setReason}
        testId="commission-close-reason"
      />
      <PanelSubmit
        label={t(words.act)}
        busy={busy}
        testId="commission-close-submit"
      />
    </Form>
  );
}

function TaxNumberForm({
  now,
  busy,
  onSend,
}: {
  now: string;
  busy: boolean;
  onSend: (taxNumber: string) => void;
}) {
  const { t } = useLanguage();
  const [taxNumber, setTaxNumber] = useState(now);
  return (
    <Form
      labels={{ taxNumber: t('m9cTaxNumber') }}
      style={cfFormStyle}
      onValidSubmit={() => onSend(taxNumber.trim())}
    >
      <Field
        label={t('m9cTaxNumber')}
        name="taxNumber"
        hint={t('m9cTaxNumberHint')}
        required
      >
        {(props) => (
          <TextInput
            {...props}
            name="taxNumber"
            required
            inputMode="numeric"
            dir="ltr"
            maxLength={20}
            value={taxNumber}
            onChange={(e) => setTaxNumber(e.target.value)}
            data-testid="commission-tax-number"
          />
        )}
      </Field>
      <PanelSubmit
        label={t('commonSave')}
        busy={busy}
        testId="commission-tax-number-submit"
      />
    </Form>
  );
}

function TaxDocumentForm({
  formAddress,
  busy,
  onSend,
}: {
  formAddress: string;
  busy: boolean;
  onSend: (input: {
    number: string;
    issuedOn: string;
    paperId: string;
  }) => void;
}) {
  const { t } = useLanguage();
  const [number, setNumber] = useState('');
  const [issuedOn, setIssuedOn] = useState('');
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  return (
    <Form
      labels={{
        number: t('m9cTaxDocNumber'),
        issuedOn: t('m9cTaxDocDay'),
        paperId: t('m9cTaxDocFile'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (paper)
          onSend({ number: number.trim(), issuedOn, paperId: paper.id });
      }}
    >
      <TextField
        label={t('m9cTaxDocNumber')}
        name="number"
        required
        maxLength={120}
        value={number}
        onChange={setNumber}
        testId="commission-tax-doc-number"
      />
      <DateField
        label={t('m9cTaxDocDay')}
        name="issuedOn"
        value={issuedOn}
        onChange={setIssuedOn}
        notFuture
        required
      />
      <PaperUpload
        label={t('m9cTaxDocFile')}
        name="paperId"
        required
        value={paper}
        onChange={setPaper}
        formAddress={formAddress}
        testId="commission-tax-doc-file"
      />
      <PanelSubmit
        label={t('commonSave')}
        busy={busy}
        testId="commission-tax-doc-submit"
      />
    </Form>
  );
}
