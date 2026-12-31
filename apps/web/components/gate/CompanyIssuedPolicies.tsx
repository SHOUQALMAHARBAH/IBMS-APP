'use client';

import { useState, type ReactNode } from 'react';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatDateTime, formatMoney } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  companyBeginChange,
  companyRecordReceipt,
  companySendRenewalNotice,
  companyWithdrawReceipt,
  type CompanyIssuedPolicy,
  type CompanyNoticeInput,
} from '../../lib/gate/gate-policy-company-api';
import { ListPage } from '../templates';
import { Badge, Button, Field, Form, Note, TextArea, TextInput } from '../ui';
import { DateField } from '../ui/DateField';
import { Ltr } from '../ui/Ltr';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { CompanyAmountField } from './CompanyCoverFields';
import { CompanyFacts } from './CompanyFacts';
import { CompanyNoticeForm } from './CompanyNoticeForm';
import { CompanyPapers } from './CompanyPapers';
import { NoticeCard } from './NoticeFacts';
import { CompanyRenewalNoticeForm } from './CompanyRenewalNoticeForm';
import {
  cgHeadingStyle,
  cgPanelFormStyle,
  cgPlainTextStyle,
  cgQuietStyle,
  cgRowStyle,
  ciCardStyle,
  ciStackStyle,
} from './company-gate.styles';
import { GATE_REASON_MIN_LENGTH } from './use-gate-act';
import { useCompanyAct } from './use-company-act';

const PAGE_SIZE = 25;
const NOTICE_WORDS = {
  state: {
    SENT: 'm17CnStateSent',
    RECORDED: 'm17CnStateRecorded',
    DECLINED: 'm17CnStateDeclined',
  },
  adds: 'm19CiAddedLine',
  back: 'm19CiBackLine',
  reason: 'm19CoHiReason',
  sentAt: 'm19CiNoticeSentAt',
} as const;
type Stage = 'CURRENT' | 'ENDED' | '';
type Doing =
  | { act: 'look' }
  | { act: 'receipt' }
  | { act: 'withdraw'; receiptId: string }
  | { act: 'notice' }
  | { act: 'change' };

/**
 * 🔴 MODULE 19 PART 2 ITEMS 11 AND 12 — «الوثائق الصادرة»: the company's own book, nearest end first.
 *
 * Each policy says what is due to the company, what it wrote down as received and what is still open,
 * from the company's own rows alone; and whether it told the office if it wishes to renew. A policy is
 * opened beside the list, and each act in it belongs to its own code.
 *
 * ⛔ What the customer paid the office, and what the office earns, are not here and are not asked for.
 */
export function CompanyIssuedPolicies({
  title,
  description,
  above,
  rows,
  loadError,
  canReceive,
  canNotify,
  canIssue,
  canOpenMedical,
  onRows,
  onReload,
}: {
  title: string;
  description: string;
  above: ReactNode;
  rows: CompanyIssuedPolicy[] | null;
  loadError: string | null;
  canReceive: boolean;
  canNotify: boolean;
  /** Begins a cancellation or a change, and opens its papers. */
  canIssue: boolean;
  canOpenMedical: boolean;
  onRows: (next: CompanyIssuedPolicy[]) => void;
  onReload: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const act = useCompanyAct(onRows);
  const beginning = useCompanyAct<unknown>(() => undefined);
  const [said, setSaid] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>('CURRENT');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [doing, setDoing] = useState<Doing>({ act: 'look' });
  const [amount, setAmount] = useState('');
  const [receivedOn, setReceivedOn] = useState('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');

  const money = (value: string) => formatMoney(value, language);
  const pair = (ar: string | null, en: string | null) =>
    (language === 'AR' ? ar || en : en || ar) || t('commonEmptyField');
  const office = (p: CompanyIssuedPolicy) =>
    pair(p.gateRequest.officeNameAr, p.gateRequest.officeNameEn);
  const line = (p: CompanyIssuedPolicy) =>
    pair(p.gateRequest.insuranceLineNameAr, p.gateRequest.insuranceLineNameEn);
  const notice = (p: CompanyIssuedPolicy) => p.renewalNotices?.[0] ?? null;
  const noticeWord = (p: CompanyIssuedPolicy) => {
    const last = notice(p);
    if (last === null)
      return t(p.ended ? 'm19CiNoticeNone' : 'm19CiNoticeNotYet');
    return t(last.wishesToRenew ? 'm19CiNoticeYes' : 'm19CiNoticeNo');
  };

  const all = rows ?? [];
  const count = (key: Stage) =>
    key === ''
      ? all.length
      : all.filter((p) => p.ended === (key === 'ENDED')).length;
  const wanted = search.trim().toLowerCase();
  const found = all.filter(
    (p) =>
      (stage === '' || p.ended === (stage === 'ENDED')) &&
      (wanted === '' ||
        [p.policyNumber, p.gateRequest.customerName, office(p), line(p)].some(
          (word) => word.toLowerCase().includes(wanted),
        )),
  );
  const last = Math.max(0, Math.ceil(found.length / PAGE_SIZE) - 1);
  const at = Math.min(page, last);
  const shown = found.slice(at * PAGE_SIZE, (at + 1) * PAGE_SIZE);
  const open = all.find((p) => p.id === openId) ?? null;

  function start(next: Doing) {
    act.clearError();
    beginning.clearError();
    setSaid(null);
    setAmount('');
    setReceivedOn('');
    setReference('');
    setReason('');
    setDoing(next);
  }
  async function finish(work: Promise<boolean>) {
    if (await work) setDoing({ act: 'look' });
  }

  async function begin(p: CompanyIssuedPolicy, input: CompanyNoticeInput) {
    let waits = false;
    const ok = await beginning.run('m17CnSendError', async () => {
      waits = (await companyBeginChange(p.id, input)).waitsForSecondPerson;
      await onReload();
    });
    if (!ok) return;
    setDoing({ act: 'look' });
    setSaid(t(waits ? 'm17CnWaitsSecond' : 'm17CnSent'));
  }

  function look(p: CompanyIssuedPolicy) {
    const receipts = p.receipts ?? [];
    const told = notice(p);
    return (
      <div style={ciStackStyle} data-testid="company-policy-look">
        {said ? <p role="status">{said}</p> : null}
        <CompanyFacts
          rows={[
            { term: t('m19CoFactOffice'), value: <bdi>{office(p)}</bdi> },
            {
              term: t('m19CoFactCustomer'),
              value: <bdi>{p.gateRequest.customerName}</bdi>,
            },
            { term: t('m19CoFactLine'), value: <bdi>{line(p)}</bdi> },
            {
              term: t('m19CiPeriod'),
              value: (
                <bdi>
                  {t('m19CiPeriodValue', {
                    من: formatDate(p.inceptionDate, language),
                    إلى: formatDate(p.expiryDate, language),
                  })}
                </bdi>
              ),
            },
          ]}
        />

        <h3 style={cgHeadingStyle}>{t('m19CiMoneyHeading')}</h3>
        <CompanyFacts
          rows={[
            { term: t('m19CiDue'), value: money(p.money.due) },
            { term: t('m19CiGot'), value: money(p.money.received) },
            { term: t('m19CiOpen'), value: money(p.money.open) },
          ]}
        />
        <p style={cgQuietStyle}>{t('m19CiMoneyHint')}</p>
        {receipts.length === 0 ? (
          <p style={cgQuietStyle}>{t('m19CiNoReceipts')}</p>
        ) : (
          receipts.map((receipt) => (
            <article
              key={receipt.id}
              style={ciCardStyle}
              data-company-receipt={receipt.id}
              data-company-receipt-withdrawn={
                receipt.withdrawnAt ? 'true' : 'false'
              }
            >
              <div style={cgRowStyle}>
                <strong>
                  <bdi>{money(receipt.amount)}</bdi>
                </strong>
                <span>{formatDate(receipt.receivedOn, language)}</span>
                {receipt.reference ? <Ltr>{receipt.reference}</Ltr> : null}
                {receipt.withdrawnAt ? (
                  <Badge>{t('m19CiWithdrawn')}</Badge>
                ) : receipt.withTransfer ? (
                  <Badge>{t('m17TrWithTransfer')}</Badge>
                ) : canReceive ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      start({ act: 'withdraw', receiptId: receipt.id })
                    }
                    data-testid={`company-receipt-withdraw-${receipt.id}`}
                  >
                    {t('m19CiWithdraw')}
                  </Button>
                ) : null}
              </div>
              {receipt.withdrawnReason ? (
                <p style={cgQuietStyle}>
                  <bdi>
                    {t('m19CoHiReason', { السبب: receipt.withdrawnReason })}
                  </bdi>
                </p>
              ) : null}
            </article>
          ))
        )}
        {canReceive && Number(p.money.open) > 0 ? (
          <div>
            <Button
              variant="secondary"
              onClick={() => start({ act: 'receipt' })}
              data-testid="company-receipt-new"
            >
              {t('m19CiReceiptNew')}
            </Button>
          </div>
        ) : null}

        <h3 style={cgHeadingStyle}>{t('m19CiNoticeHeading')}</h3>
        <p style={cgPlainTextStyle} data-renewal-notice="">
          {noticeWord(p)}
        </p>
        {told ? (
          <CompanyFacts
            rows={[
              {
                term: t('m19CiNoticeSentAt'),
                value: formatDateTime(told.sentAt, language),
              },
              ...(told.total
                ? [{ term: t('m19CiNoticeTotal'), value: money(told.total) }]
                : []),
            ]}
          />
        ) : null}
        {canNotify && !p.ended && p.deliveredAt ? (
          <div>
            <Button
              variant="secondary"
              onClick={() => start({ act: 'notice' })}
              data-testid="company-renewal-new"
            >
              {t(told ? 'm19CiNoticeAgain' : 'm19CiNoticeNew')}
            </Button>
          </div>
        ) : null}
        {(p.companyNotices ?? []).length > 0 ? (
          <>
            <h3 style={cgHeadingStyle}>{t('m17CnHeading')}</h3>
            {p.companyNotices.map((sent) => (
              <NoticeCard
                key={sent.id}
                notice={sent}
                words={NOTICE_WORDS}
                papers={
                  <CompanyPapers
                    documents={sent.documents}
                    canOpen={canIssue}
                    canOpenMedical={canOpenMedical}
                  />
                }
              />
            ))}
          </>
        ) : null}
        {canIssue && !p.ended && p.acceptedAt ? (
          <div>
            <Button
              variant="secondary"
              onClick={() => start({ act: 'change' })}
              data-testid="company-notice-new"
            >
              {t('m17CnBegin')}
            </Button>
          </div>
        ) : null}
        {p.deliveredAt === null ? (
          <Note tone="info">{t('m19CiOnItsWay')}</Note>
        ) : null}
      </div>
    );
  }

  function body(p: CompanyIssuedPolicy) {
    if (doing.act === 'look') return look(p);
    const form =
      doing.act === 'change' ? (
        <CompanyNoticeForm
          key={p.id}
          policy={p}
          busy={beginning.busy}
          onSend={(input) => void begin(p, input)}
        />
      ) : doing.act === 'notice' ? (
        <CompanyRenewalNoticeForm
          key={p.id}
          policy={p}
          busy={act.busy}
          onSend={(input) =>
            void finish(
              act.run('m19CiNoticeError', () =>
                companySendRenewalNotice(p.id, input),
              ),
            )
          }
        />
      ) : doing.act === 'receipt' ? (
        <Form
          key="receipt"
          labels={{
            amount: t('m19CiAmount'),
            receivedOn: t('m19CiReceivedOn'),
            reference: t('m19CiReference'),
          }}
          onValidSubmit={() =>
            void finish(
              act.run('m19CiReceiptError', () =>
                companyRecordReceipt(p.id, {
                  amount: amount.trim(),
                  receivedOn,
                  reference: reference.trim() || undefined,
                }),
              ),
            )
          }
          style={cgPanelFormStyle}
          data-testid="company-receipt-form"
        >
          <p style={cgPlainTextStyle}>
            {t('m19CiOpenLine', { المبلغ: money(p.money.open) })}
          </p>
          <CompanyAmountField
            label={t('m19CiAmount')}
            name="amount"
            required
            value={amount}
            onChange={setAmount}
          />
          <DateField
            label={t('m19CiReceivedOn')}
            name="receivedOn"
            notFuture
            required
            value={receivedOn}
            onChange={setReceivedOn}
            testId="company-receipt-day"
          />
          <Field label={t('m19CiReference')} name="reference">
            {(fp) => (
              <TextInput
                {...fp}
                name="reference"
                dir="ltr"
                maxLength={120}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            )}
          </Field>
          <div data-act-submit="">
            <Button
              type="submit"
              variant="primary"
              disabled={act.busy}
              data-testid="company-receipt-save"
            >
              {t('m19CiReceiptSave')}
            </Button>
          </div>
        </Form>
      ) : (
        <Form
          key="withdraw"
          labels={{ reason: t('m19CiWithdrawReason') }}
          onValidSubmit={() =>
            void finish(
              act.run('m19CiWithdrawError', () =>
                companyWithdrawReceipt(doing.receiptId, reason.trim()),
              ),
            )
          }
          style={cgPanelFormStyle}
          data-testid="company-withdraw-form"
        >
          <p style={cgQuietStyle}>{t('m19CiWithdrawHint')}</p>
          <Field
            label={t('m19CiWithdrawReason')}
            name="reason"
            hint={t('m19CoPrReturnHint')}
            required
          >
            {(fp) => (
              <TextArea
                {...fp}
                name="reason"
                rows={3}
                dir="auto"
                required
                minLength={GATE_REASON_MIN_LENGTH}
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            )}
          </Field>
          <div data-act-submit="">
            <Button type="submit" variant="primary" disabled={act.busy}>
              {t('m19CiWithdraw')}
            </Button>
          </div>
        </Form>
      );
    return (
      <div style={ciStackStyle}>
        <div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => start({ act: 'look' })}
            data-testid="company-policy-back"
          >
            {t('m19CiBackToPolicy')}
          </Button>
        </div>
        {form}
      </div>
    );
  }

  return (
    <>
      {/* Only once the policies are read: the address names one of them, and arrives before they do. */}
      {rows === null ? null : (
        <OpenForUnsavedPaper
          onArrive={(address) => {
            const left = all.find((p) => p.id === address.get('policy'));
            if (!left || !canIssue || left.ended) return;
            start({ act: 'change' });
            setOpenId(left.id);
          }}
        />
      )}
      <ListPage
        title={title}
        description={description}
        createAction={null}
        above={above}
        list={{
          testId: 'company-policies',
          stages:
            all.length === 0
              ? []
              : (
                  [
                    ['CURRENT', t('m19CiStageCurrent')],
                    ['ENDED', t('m19CiStageEnded')],
                    ['', t('m19CiStageAll')],
                  ] as const
                ).map(([key, label]) => ({ key, label, count: count(key) })),
          selected: stage,
          onSelectStage: (key) => {
            setStage(key as Stage);
            setPage(0);
          },
          filters: (
            <Field label={t('m19CiSearch')} name="search">
              {(fp) => (
                <TextInput
                  {...fp}
                  name="search"
                  dir="auto"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(0);
                  }}
                />
              )}
            </Field>
          ),
          columns: [
            t('m19CoColOffice'),
            t('m19CoColCustomer'),
            t('m19CoColLine'),
            t('m19CiTo'),
            t('m19CiDue'),
            t('m19CiGot'),
            t('m19CiOpen'),
            t('m19CiNoticeHeading'),
          ],
          columnKinds: [
            'name',
            'name',
            'person',
            'code',
            'code',
            'code',
            'code',
            'person',
          ],
          rows:
            rows === null
              ? null
              : shown.map((p) => ({
                  id: p.id,
                  name: p.policyNumber,
                  ltr: true,
                  onOpen: () => {
                    start({ act: 'look' });
                    setOpenId(p.id);
                  },
                  cells: [
                    office(p),
                    p.gateRequest.customerName,
                    line(p),
                    formatDate(p.expiryDate, language),
                    money(p.money.due),
                    money(p.money.received),
                    money(p.money.open),
                    noticeWord(p),
                  ],
                })),
          loadError,
          page: at,
          pageSize: PAGE_SIZE,
          total: found.length,
          onPageChange: setPage,
          labels: {
            name: t('m19CiPolicyNumber'),
            empty: t(
              all.length === 0 ? 'm19CiNoPolicies' : 'm19CiNoPolicyFound',
            ),
            stripLabel: t('m19CiStages'),
            terminalStripLabel: t('m19CiStages'),
            stageStates: {
              done: t('commonStageDone'),
              current: t('commonStageCurrent'),
              todo: t('commonStageTodo'),
            },
            busy: t('commonLoading'),
            orderLegend: t('m19CiOrder'),
          },
          panel: {
            open: open !== null,
            heading:
              open === null
                ? ''
                : t(
                    doing.act === 'receipt'
                      ? 'm19CiReceiptNew'
                      : doing.act === 'withdraw'
                        ? 'm19CiWithdraw'
                        : doing.act === 'notice'
                          ? 'm19CiNoticeNew'
                          : doing.act === 'change'
                            ? 'm17CnBegin'
                            : 'm19CiPolicyHeading',
                    { الرقم: ltrIsolate(open.policyNumber) },
                  ),
            closeLabel: t('commonClose'),
            onClose: () => setOpenId(null),
            error: act.error ?? beginning.error,
            children: open === null ? null : body(open),
          },
        }}
      />
    </>
  );
}
