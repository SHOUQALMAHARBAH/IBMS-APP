'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { hasPermission } from '../../lib/auth/permissions';
import { useAuth } from '../../lib/auth/auth-context';
import type { CompanyNotice } from '../../lib/gate/gate-policy-company-api';
import {
  officeCompanyNotices,
  officeDeclineNotice,
  officeRecordNotice,
  officeSaveNoticePaper,
} from '../../lib/gate/gate-policy-office-api';
import { Ltr } from '../ui/Ltr';
import { formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import { NoteField } from '../employee/staff-form';
import { MoneyList, StateButtons, useMoneyData } from '../finance/money-list';
import { MandateReasonField } from '../mandate/MandateReasonField';
import { Button, Form, SidePanel } from '../ui';
import {
  cgPanelFormStyle,
  cgPlainTextStyle,
  cgQuietStyle,
  cgRowStyle,
  ciStackStyle,
} from './company-gate.styles';
import { GatePapers } from './GatePapers';
import { CompanyFacts } from './CompanyFacts';
import { NoticeCard, NoticeMoney } from './NoticeFacts';
import { GATE_REASON_MIN_LENGTH } from './use-gate-act';
import { useCompanyAct } from './use-company-act';

const WORDS = {
  state: {
    SENT: 'm17OnWaiting',
    RECORDED: 'm17OnRecorded',
    DECLINED: 'm17OnDeclined',
  },
  adds: 'm17OnAdds',
  back: 'm17OnBack',
  reason: 'm17OnReason',
  sentAt: 'm17OnArrived',
} as const;

type Notice = CompanyNotice & {
  policy: { id: string; policyNumber: string | null; customerName?: string };
  insurerName?: string | null;
};

/**
 * MODULE 17 (owner decision 247/1) — one notice in the office and its two answers. Recording takes the
 * company's figures as they are, so the form asks for nothing of them again.
 */
function OfficeNotice({
  notice,
  onAnswered,
}: {
  notice: Notice;
  onAnswered: (said: string) => Promise<void>;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const act = useCompanyAct<unknown>(() => undefined);
  const [open, setOpen] = useState<'record' | 'decline' | null>(null);
  const [reason, setReason] = useState('');
  const [mandateReason, setMandateReason] = useState('');
  const mayAnswer = hasPermission(
    user,
    notice.isCancellation ? 'cancellation.create' : 'endorsement.create',
  );
  const recordWord = t(
    notice.isCancellation ? 'm17OnRecordCancel' : 'm17OnRecord',
  );

  function start(next: 'record' | 'decline') {
    act.clearError();
    setReason('');
    setMandateReason('');
    setOpen(next);
  }
  async function send() {
    const recording = open === 'record';
    const ok = await act.run(
      recording ? 'm17OnRecordError' : 'm17OnDeclineError',
      () =>
        recording
          ? officeRecordNotice(notice.id, mandateReason.trim() || undefined)
          : officeDeclineNotice(notice.id, reason.trim()),
    );
    if (!ok) return;
    setOpen(null);
    await onAnswered(t(recording ? 'm17OnRecordedDone' : 'm17OnDeclinedDone'));
  }

  return (
    <NoticeCard
      notice={notice}
      words={WORDS}
      about={
        notice.policy.customerName === undefined ? null : (
          <p style={cgPlainTextStyle}>
            <bdi>{notice.policy.customerName}</bdi>
            {' · '}
            <bdi>{notice.insurerName ?? t('commonEmptyField')}</bdi>
            {' · '}
            <Link href={`/policies/${notice.policy.id}`}>
              {notice.policy.policyNumber ? (
                <Ltr>{notice.policy.policyNumber}</Ltr>
              ) : (
                t('m17OnPolicyNoNumber')
              )}
            </Link>
          </p>
        )
      }
      papers={
        <GatePapers
          documents={notice.documents ?? []}
          save={(doc) => officeSaveNoticePaper(notice.id, doc)}
        />
      }
    >
      {notice.state !== 'SENT' ? null : mayAnswer ? (
        <div style={cgRowStyle}>
          <Button
            variant="primary"
            onClick={() => start('record')}
            data-testid={`notice-record-${notice.id}`}
          >
            {recordWord}
          </Button>
          <Button
            onClick={() => start('decline')}
            data-testid={`notice-decline-${notice.id}`}
          >
            {t('m17OnDecline')}
          </Button>
        </div>
      ) : (
        <p style={cgQuietStyle}>{t('m17OnNeedsCode')}</p>
      )}
      <SidePanel
        open={open !== null}
        heading={open === 'decline' ? t('m17OnDecline') : recordWord}
        closeLabel={t('commonClose')}
        onClose={() => setOpen(null)}
        error={act.error}
        testId="notice-panel"
      >
        {open === null ? null : (
          <Form
            key={open}
            labels={{
              declineReason: t('m17SpReturnReason'),
              mandateReason: t('m4ReasonLabel'),
            }}
            onValidSubmit={() => void send()}
            style={cgPanelFormStyle}
            data-testid="notice-form"
          >
            {open === 'record' ? (
              <>
                <NoticeMoney notice={notice} words={WORDS} />
                <CompanyFacts
                  rows={[
                    {
                      term: t('m19CiChangeFrom'),
                      value: formatDate(notice.effectiveFrom, language),
                    },
                  ]}
                />
                <p style={cgPlainTextStyle}>{t('m17OnRecordHint')}</p>
                <MandateReasonField
                  operation="REQUEST_ENDORSEMENT"
                  subjectId={notice.policy.id}
                  value={mandateReason}
                  onChange={setMandateReason}
                />
              </>
            ) : (
              <NoteField
                label={t('m17SpReturnReason')}
                hint={t('m17OnDeclineHint')}
                name="declineReason"
                required
                minLength={GATE_REASON_MIN_LENGTH}
                value={reason}
                onChange={setReason}
                testId="notice-decline-reason"
              />
            )}
            <div data-act-submit="">
              <Button
                type="submit"
                variant="primary"
                disabled={act.busy}
                data-testid="notice-send"
              >
                {open === 'record' ? recordWord : t('m17OnDeclineSend')}
              </Button>
            </div>
          </Form>
        )}
      </SidePanel>
    </NoticeCard>
  );
}

/** On the policy's own page: what its company began, with the same two answers. */
export function PolicyCompanyNotices({
  policyId,
  policyNumber,
  notices,
  onAnswered,
}: {
  policyId: string;
  policyNumber: string | null;
  notices: readonly CompanyNotice[];
  onAnswered: (said: string) => Promise<void>;
}) {
  const { t } = useLanguage();
  if (notices.length === 0) return null;
  return (
    <section style={ciStackStyle} data-testid="policy-company-notices">
      <h4>{t('m17OnHeading')}</h4>
      {notices.map((notice) => (
        <OfficeNotice
          key={notice.id}
          notice={{ ...notice, policy: { id: policyId, policyNumber } }}
          onAnswered={onAnswered}
        />
      ))}
    </section>
  );
}

type Shown = CompanyNotice['state'] | 'ALL';

/** Everything the companies began on the policies this reader follows. */
export function OfficeCompanyNotices() {
  const { t } = useLanguage();
  const [state, setState] = useState<Shown>('SENT');
  const [page, setPage] = useState(0);
  const [said, setSaid] = useState<string | null>(null);
  const fetcher = useCallback(
    () => officeCompanyNotices(state === 'ALL' ? '' : state, page),
    [state, page],
  );
  const { data, failed, busy, reload } = useMoneyData(
    fetcher,
    'm17OnLoadError',
  );
  return (
    <div style={ciStackStyle}>
      <StateButtons
        label={t('m17OnShow')}
        value={state}
        onChange={(next: Shown) => {
          setPage(0);
          setSaid(null);
          setState(next);
        }}
        options={[
          ...(['SENT', 'RECORDED', 'DECLINED'] as const).map((key) => ({
            value: key,
            label: t(WORDS.state[key]),
            count: data?.counts[key],
          })),
          { value: 'ALL', label: t('m17OnAll'), count: data?.counts.all },
        ]}
        testId="notice-states"
      />
      {said ? <p role="status">{said}</p> : null}
      <MoneyList
        page={data}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        empty={
          data !== null && data.counts.all > 0
            ? { title: t('m17OnNoneInState') }
            : { title: t('m17OnNone'), next: t('m17OnNoneNext') }
        }
        testId="company-notices"
      >
        {(items) => (
          <div style={ciStackStyle}>
            {items.map((notice) => (
              <OfficeNotice
                key={notice.id}
                notice={notice}
                onAnswered={async (done) => {
                  setSaid(done);
                  await reload();
                }}
              />
            ))}
          </div>
        )}
      </MoneyList>
    </div>
  );
}
