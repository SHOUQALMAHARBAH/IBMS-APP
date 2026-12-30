'use client';

import { useState } from 'react';
import {
  formatCoverTerm,
  formatDate,
  formatDateTime,
  formatMoney,
} from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  companyAnswerChange,
  type GateChange,
} from '../../lib/gate/gate-policy-company-api';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { PaperUpload } from '../paper/PaperUpload';
import {
  Badge,
  Button,
  Field,
  Form,
  Note,
  SidePanel,
  TextArea,
  TextInput,
} from '../ui';
import { DateField } from '../ui/DateField';
import { Ltr } from '../ui/Ltr';
import { CompanyAmountField } from './CompanyCoverFields';
import { CompanyFacts } from './CompanyFacts';
import { CompanyPapers } from './CompanyPapers';
import {
  cgHeadingStyle,
  cgListStyle,
  cgPairStyle,
  cgPanelFormStyle,
  cgPlainTextStyle,
  cgQuietStyle,
  cgRowStyle,
  ciCardStyle,
  ciStackStyle,
} from './company-gate.styles';
import { changeWord, coverFigures, fils } from './company-words';
import { GATE_REASON_MIN_LENGTH } from './use-gate-act';
import { useCompanyAct } from './use-company-act';

const STATE = {
  SENT: { key: 'm19CiChangeWaiting', tone: 'warning' },
  CONFIRMED: { key: 'm19CiChangeConfirmed', tone: 'success' },
  REFUSED: { key: 'm19CiChangeRefused', tone: 'neutral' },
} as const;

/** What the office asks for, in the office's own words: names and figures, never a code. */
function Asked({ change }: { change: GateChange }) {
  const { t, language } = useLanguage();
  const asked = change.requestedCoverage;
  const figures = [
    ...coverFigures(asked?.sumsInsured),
    ...coverFigures(asked?.limits),
  ];
  const lists = [
    { term: t('m19CoPrPerils'), items: asked?.namedPerils ?? [] },
    { term: t('m19CoPrExtensions'), items: asked?.extensions ?? [] },
  ].filter((list) => list.items.length > 0);
  const people = change.newBeneficiaries ?? [];
  if (figures.length + lists.length + people.length === 0) return null;
  return (
    <div style={ciStackStyle} data-change-asked="">
      <strong>{t('m19CiChangeAsked')}</strong>
      {figures.length > 0 ? (
        <CompanyFacts
          rows={figures.map((f) => ({
            term: f.code,
            value: <bdi>{formatCoverTerm(f.amount, language)}</bdi>,
          }))}
        />
      ) : null}
      {lists.map((list) => (
        <div key={list.term}>
          <span style={cgQuietStyle}>{list.term}</span>
          <ul style={cgListStyle}>
            {list.items.map((item) => (
              <li key={item}>
                <bdi>{item}</bdi>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {people.length > 0 ? (
        <div>
          <span style={cgQuietStyle}>{t('m19CiNewBeneficiaries')}</span>
          <ul style={cgListStyle}>
            {people.map((person, i) => (
              <li key={`${person.fullName}-${String(i)}`}>
                <bdi>{person.fullName}</bdi>
                {person.sharePercent ? (
                  <>
                    {' '}
                    <Ltr>{`${person.sharePercent}%`}</Ltr>
                  </>
                ) : null}
                {person.address ? (
                  <p style={cgQuietStyle}>
                    <bdi>{person.address}</bdi>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/**
 * 🔴 MODULE 19 PART 2 ITEM 9 — WHAT AN OFFICE ASKS TO CHANGE ON AN ISSUED POLICY, AND THE ANSWER.
 *
 * The policy stands as it is until the company answers: a confirmation carries the endorsement's
 * number, its day and its amounts, a refusal carries its reason. Where money goes back to the customer
 * the amounts are named so, and they are typed without a sign.
 */
export function CompanyChanges({
  formAddress,
  changes,
  policyLine,
  canAnswer,
  canOpen,
  canOpenMedical,
  onAnswered,
}: {
  /** Where the answer to one change is written, for a paper left behind in it. */
  formAddress: (changeId: string) => string;
  changes: readonly GateChange[];
  /** Which policy a change is about, where the list holds more than one policy's. */
  policyLine?: (change: GateChange) => string | null;
  canAnswer: boolean;
  canOpen: boolean;
  canOpenMedical: boolean;
  onAnswered: () => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const act = useCompanyAct<unknown>(() => undefined);
  const [open, setOpen] = useState<{
    change: GateChange;
    answer: 'CONFIRMED' | 'REFUSED';
  } | null>(null);
  const [number, setNumber] = useState('');
  const [issuedOn, setIssuedOn] = useState('');
  const [premium, setPremium] = useState('');
  const [taxes, setTaxes] = useState('');
  const [fees, setFees] = useState('');
  const [reason, setReason] = useState('');
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  const [uploading, setUploading] = useState(false);

  function start(change: GateChange, answer: 'CONFIRMED' | 'REFUSED') {
    act.clearError();
    setNumber('');
    setIssuedOn('');
    setPremium(change.direction === 'ZERO' ? '0' : '');
    setTaxes('');
    setFees('');
    setReason('');
    setPaper(null);
    setOpen({ change, answer });
  }
  async function send() {
    if (open === null) return;
    const ok = await act.run('m19CiAnswerError', async () => {
      await companyAnswerChange(
        open.change.id,
        open.answer === 'REFUSED'
          ? { answer: 'REFUSED', reason: reason.trim() }
          : {
              answer: 'CONFIRMED',
              endorsementNumber: number.trim(),
              issuedOn,
              premium: premium.trim(),
              taxes: taxes.trim() || undefined,
              fees: fees.trim() || undefined,
              paperId: paper?.id,
            },
      );
      await onAnswered();
    });
    if (ok) setOpen(null);
  }

  const back = open?.change.direction === 'NEGATIVE';
  const premiumLabel = t(back ? 'm19CiBackPremium' : 'm19CiAddedPremium');
  const total = formatMoney(
    ((fils(premium) + fils(taxes) + fils(fees)) / 1000).toFixed(3),
    language,
  );
  const money = (change: GateChange) =>
    t(change.direction === 'NEGATIVE' ? 'm19CiBackLine' : 'm19CiAddedLine', {
      المبلغ: formatMoney(change.total, language),
    });

  return (
    <div style={ciStackStyle} data-testid="company-changes">
      <OpenForUnsavedPaper
        onArrive={(address) => {
          const asked = changes.find((c) => c.id === address.get('change'));
          if (asked && canAnswer && asked.state === 'SENT')
            start(asked, 'CONFIRMED');
        }}
      />
      {changes.map((change) => {
        const about = policyLine?.(change) ?? null;
        return (
          <article
            key={change.id}
            style={ciCardStyle}
            data-company-change={change.id}
            data-company-change-state={change.state}
          >
            <div style={cgRowStyle}>
              <h3 style={cgHeadingStyle}>{changeWord(change, t)}</h3>
              <Badge tone={STATE[change.state].tone}>
                {t(STATE[change.state].key)}
              </Badge>
            </div>
            {about ? (
              <p style={cgPlainTextStyle}>
                <bdi>{about}</bdi>
              </p>
            ) : null}
            <CompanyFacts
              rows={[
                {
                  term: t('m19CiChangeFrom'),
                  value: formatDate(change.effectiveFrom, language),
                },
                {
                  term: t('m19CiChangeSent'),
                  value: formatDateTime(change.sentAt, language),
                },
                ...(change.state === 'CONFIRMED'
                  ? [
                      {
                        term: t('m19CiEndorsementNumber'),
                        value: <Ltr>{change.endorsementNumber ?? ''}</Ltr>,
                      },
                      {
                        term: t('m19CiIssuedOn'),
                        value: change.issuedOn
                          ? formatDate(change.issuedOn, language)
                          : t('commonEmptyField'),
                      },
                      { term: t('m19CiAmount'), value: money(change) },
                    ]
                  : []),
              ]}
            />
            {change.reason ? (
              <p style={cgPlainTextStyle}>
                <bdi>{t('m19CiOfficeReason', { السبب: change.reason })}</bdi>
              </p>
            ) : null}
            <Asked change={change} />
            {change.refusalReason ? (
              <p style={cgPlainTextStyle} data-change-refusal="">
                <bdi>
                  {t('m19CiYourReason', { السبب: change.refusalReason })}
                </bdi>
              </p>
            ) : null}
            <CompanyPapers
              documents={change.documents ?? []}
              canOpen={canOpen}
              canOpenMedical={canOpenMedical}
            />
            {canAnswer && change.state === 'SENT' ? (
              <div style={cgRowStyle}>
                <Button
                  variant="primary"
                  onClick={() => start(change, 'CONFIRMED')}
                  data-testid={`company-change-confirm-${change.id}`}
                >
                  {t('m19CiConfirmChange')}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => start(change, 'REFUSED')}
                  data-testid={`company-change-refuse-${change.id}`}
                >
                  {t('m19CiRefuseChange')}
                </Button>
              </div>
            ) : null}
          </article>
        );
      })}

      <SidePanel
        open={open !== null}
        heading={t(
          open?.answer === 'REFUSED'
            ? 'm19CiRefuseChange'
            : 'm19CiConfirmChange',
        )}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(null)}
        error={act.error}
        testId="company-change-panel"
      >
        {open === null ? null : (
          <Form
            key={`${open.change.id}-${open.answer}`}
            labels={{
              endorsementNumber: t('m19CiEndorsementNumber'),
              issuedOn: t('m19CiIssuedOn'),
              premium: premiumLabel,
              taxes: t('m19CoPrTaxes'),
              fees: t('m19CoPrFees'),
              reason: t('m19CiRefusalReason'),
              changeFile: t('m19CiPaperChange'),
            }}
            onValidSubmit={() => void send()}
            style={cgPanelFormStyle}
            data-testid="company-change-form"
          >
            <p style={cgPlainTextStyle}>
              {t('m19CiChangeLine', {
                التغيير: changeWord(open.change, t),
                التاريخ: formatDate(open.change.effectiveFrom, language),
              })}
            </p>
            {open.answer === 'REFUSED' ? (
              <Field
                label={t('m19CiRefusalReason')}
                name="reason"
                hint={t('m19CoDeclineHint')}
                required
              >
                {(fp) => (
                  <TextArea
                    {...fp}
                    name="reason"
                    rows={4}
                    dir="auto"
                    required
                    minLength={GATE_REASON_MIN_LENGTH}
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                )}
              </Field>
            ) : (
              <>
                <Field
                  label={t('m19CiEndorsementNumber')}
                  name="endorsementNumber"
                  required
                >
                  {(fp) => (
                    <TextInput
                      {...fp}
                      name="endorsementNumber"
                      dir="ltr"
                      required
                      maxLength={120}
                      value={number}
                      onChange={(e) => setNumber(e.target.value)}
                    />
                  )}
                </Field>
                <DateField
                  label={t('m19CiIssuedOn')}
                  name="issuedOn"
                  notFuture
                  required
                  value={issuedOn}
                  onChange={setIssuedOn}
                  testId="company-change-issued-on"
                />
                <p style={cgQuietStyle}>
                  {t(back ? 'm19CiBackHint' : 'm19CiAddedHint')}
                </p>
                <div style={cgPairStyle}>
                  <CompanyAmountField
                    label={premiumLabel}
                    name="premium"
                    required
                    value={premium}
                    onChange={setPremium}
                  />
                  <CompanyAmountField
                    label={t('m19CoPrTaxes')}
                    name="taxes"
                    value={taxes}
                    onChange={setTaxes}
                  />
                  <CompanyAmountField
                    label={t('m19CoPrFees')}
                    name="fees"
                    value={fees}
                    onChange={setFees}
                  />
                </div>
                <p style={cgPlainTextStyle} data-testid="company-change-total">
                  {t('m19CoPrTotal')}:{' '}
                  <strong>
                    <bdi>{total}</bdi>
                  </strong>
                </p>
                <PaperUpload
                  label={t('m19CiPaperChange')}
                  name="changeFile"
                  value={paper}
                  onChange={setPaper}
                  onBusyChange={setUploading}
                  formAddress={formAddress(open.change.id)}
                  testId="company-change-file"
                />
                {uploading ? (
                  <Note tone="info">{t('m19CiFileOnItsWay')}</Note>
                ) : null}
              </>
            )}
            <div data-act-submit="">
              <Button
                type="submit"
                name="send"
                variant="primary"
                disabled={act.busy || uploading}
                data-testid="company-change-send"
              >
                {t('m19CiSendAnswer')}
              </Button>
            </div>
          </Form>
        )}
      </SidePanel>
    </div>
  );
}
