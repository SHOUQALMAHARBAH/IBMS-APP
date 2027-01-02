'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';

import { useAuth } from '../../lib/auth/auth-context';
import { hasPermission } from '../../lib/auth/permissions';
import {
  answerBroughtInPolicies,
  askForBroughtInPolicies,
  leaveBroughtInPolicyOut,
  listBroughtInPolicies,
  type BroughtInPolicies as View,
  type BroughtInPolicy,
  type TwoWords,
} from '../../lib/customer/legacy-import-api';
import { actionErrorText } from '../../lib/i18n/action-error';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { formatDate, formatMoney, formatNumber } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import { ApprovalStages } from '../approvals/ApprovalStages';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Form,
  Note,
  SidePanel,
  SkeletonList,
} from '../ui';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Pagination } from '../ui/Pagination';
import {
  importActsStyle,
  importHeadlineStyle,
  importLineStyle,
  importQuietStyle,
  importRowCardStyle,
  importRowListStyle,
  importRowNameStyle,
  importRowTextStyle,
  importStackStyle,
} from './customer-import-report.styles';

const PAGE_SIZE = 25;
type Answer = 'APPROVED' | 'REFUSED';
type Request = NonNullable<View['request']>;

const STATE: Readonly<
  Record<
    BroughtInPolicy['state'],
    { word: TranslationKey; tone: 'neutral' | 'warning' | 'success' }
  >
> = {
  READY: { word: 'c2BiReady', tone: 'neutral' },
  WAITING: { word: 'c2BiWaiting', tone: 'warning' },
  CREATED: { word: 'c2BiCreated', tone: 'success' },
  LEFT_OUT: { word: 'c2BiLeftOut', tone: 'neutral' },
};

/**
 * Decision 213/2 — the right rows of the policies sheet: seen, asked for, then created or refused by a
 * second person. `reading` is the report's own count, so the list follows a file that is still going in.
 */
export function BroughtInPolicies({
  batchId,
  reading,
  running,
}: {
  batchId: string;
  reading: number;
  running: boolean;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const mayAsk =
    hasPermission(user, 'customer.bulk-import') ||
    hasPermission(user, 'customer-import.correct');
  const mayAnswer = hasPermission(user, 'policy.check');
  const [view, setView] = useState<View | null>(null);
  const [page, setPage] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actError, setActError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState<BroughtInPolicy | null>(null);
  const [answering, setAnswering] = useState<Answer | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lastRead = useRef(0);

  const load = useCallback(async () => {
    const asked = ++lastRead.current;
    try {
      const answer = await listBroughtInPolicies(batchId, page, PAGE_SIZE);
      if (asked !== lastRead.current) return;
      setView(answer);
      setLoadError(null);
    } catch (err) {
      if (asked === lastRead.current)
        setLoadError(actionErrorText(err, t, 'm3ImpReportError'));
    }
  }, [batchId, page, t]);
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load, reading, running]);

  if (loadError)
    return (
      <ErrorState
        title={loadError}
        action={
          <Button size="sm" onClick={() => void load()}>
            {t('m12cRetry')}
          </Button>
        }
      />
    );
  if (view === null)
    return <SkeletonList rows={3} label={t('commonLoading')} />;

  const n = (value: number) => formatNumber(value, language);
  const words = (two: TwoWords) => (language === 'AR' ? two.ar : two.en);

  async function act(run: () => Promise<unknown>, done: string) {
    setBusy(true);
    setActError(null);
    setMessage(null);
    try {
      await run();
      setMessage(done);
    } catch (err) {
      setActError(actionErrorText(err, t, 'c2BiActError'));
    } finally {
      setAsking(false);
      setLeaving(null);
      setBusy(false);
      await load();
    }
  }

  async function answer(
    request: Request,
    input: Parameters<typeof answerBroughtInPolicies>[1],
  ) {
    setBusy(true);
    setAnswerError(null);
    try {
      await answerBroughtInPolicies(request.id, input);
      setAnswering(null);
      setActError(null);
      setMessage(
        t(
          input.decision === 'APPROVED'
            ? 'c2BiApprovedDone'
            : 'c2BiRefusedDone',
          { العدد: n(request.policies) },
        ),
      );
      await load();
    } catch (err) {
      setAnswerError(actionErrorText(err, t, 'c2BiActError'));
    } finally {
      setBusy(false);
    }
  }

  const { request } = view;
  const open = request !== null && request.decision === null;
  return (
    <section style={importStackStyle} data-testid="brought-in-policies">
      {actError ? <ErrorState title={actError} /> : null}
      {message ? (
        <Note tone="info" role="status" data-testid="brought-in-message">
          {message}
        </Note>
      ) : null}
      <p style={importLineStyle}>{t('c2BiAbout')}</p>

      {view.ready > 0 ? (
        <Note tone="info" data-testid="brought-in-ready">
          <p style={importHeadlineStyle}>
            {t('c2BiReadyLine', {
              العدد: n(view.ready),
              المجموع: formatMoney(view.readyPremium, language),
            })}
          </p>
          <p style={importLineStyle}>
            {t(open ? 'c2BiAskAfterAnswer' : 'c2BiReadyNext')}
          </p>
          {mayAsk && !open && !running ? (
            <div style={importActsStyle}>
              <Button
                variant="primary"
                onClick={() => setAsking(true)}
                disabled={busy}
                data-testid="brought-in-ask"
              >
                {t('c2BiAsk')}
              </Button>
            </div>
          ) : null}
        </Note>
      ) : null}

      {request ? (
        <Note
          tone={open ? 'warning' : 'info'}
          data-brought-in-request={request.decision ?? 'WAITING'}
        >
          <p style={importLineStyle}>
            {t('c2BiAsked', {
              الموظف: request.requestedBy ?? t('m7InvUnknownPerson'),
              العدد: n(request.policies),
              التاريخ: formatDate(request.requestedAt, language),
            })}
          </p>
          {open ? (
            <p style={importQuietStyle}>{t('c2BiWaits')}</p>
          ) : (
            <p style={importLineStyle}>
              {t(
                request.decision === 'REFUSED'
                  ? 'm8UpClosureRefused'
                  : 'm8UpClosureApproved',
                {
                  الموظف: request.decidedBy ?? t('m7InvUnknownPerson'),
                  التاريخ: formatDate(request.decidedAt ?? '', language),
                },
              )}
              {request.decisionReason ? (
                <>
                  {': '}
                  <bdi>{request.decisionReason}</bdi>
                </>
              ) : null}
            </p>
          )}
          {open && mayAnswer ? (
            <div style={importActsStyle}>
              <Button
                variant="primary"
                onClick={() => setAnswering('APPROVED')}
                disabled={busy}
                data-testid="brought-in-approve"
              >
                {t('c2BiApprove')}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setAnswering('REFUSED')}
                disabled={busy}
                data-testid="brought-in-refuse"
              >
                {t('m8CloseRefuse')}
              </Button>
            </div>
          ) : null}
          <CombinedDutyOnRecord
            act={request.combinedDutyAct}
            testId="brought-in-combined"
          />
          <ApprovalStages entityId={request.id} />
        </Note>
      ) : null}

      {view.total === 0 ? (
        <EmptyState title={t(running ? 'm3ImpRunning' : 'c2BiNone')} />
      ) : (
        <>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={view.total}
            onPageChange={setPage}
            placement="above"
          />
          <ul style={importRowListStyle}>
            {view.items.map((row) => (
              <li
                key={row.id}
                style={importRowCardStyle}
                data-brought-in={row.lineNumber}
              >
                <div style={importRowTextStyle}>
                  <h2 style={importRowNameStyle}>
                    {row.policyId && hasPermission(user, 'policy.read') ? (
                      <Link href={`/policies/${row.policyId}`}>
                        {ltrIsolate(row.policyNumber)}
                      </Link>
                    ) : (
                      ltrIsolate(row.policyNumber)
                    )}
                  </h2>
                  <p style={importLineStyle}>
                    {row.customer.mayOpen &&
                    hasPermission(user, 'customer.360-view.read') ? (
                      <Link href={`/customers/${row.customer.id}`}>
                        <bdi>{row.customer.legalName}</bdi>
                      </Link>
                    ) : (
                      <bdi>
                        {row.customer.legalName ?? t('c2BiCustomerClosed')}
                      </bdi>
                    )}
                  </p>
                  <p style={importLineStyle}>
                    {words(row.insurer)} · {words(row.line)}
                  </p>
                  <p style={importLineStyle}>
                    {t('c2BiPeriod', {
                      البداية: formatDate(row.startsOn, language),
                      النهاية: formatDate(row.endsOn, language),
                      القسط: formatMoney(row.premium, language),
                    })}
                  </p>
                  <p style={importQuietStyle}>
                    {t('c2BiLine', { الصف: n(row.lineNumber) })}
                  </p>
                </div>
                <div style={importActsStyle}>
                  <Badge tone={STATE[row.state].tone}>
                    {t(STATE[row.state].word)}
                  </Badge>
                  {row.state === 'READY' && mayAsk ? (
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setLeaving(row)}
                      data-testid="brought-in-leave-out"
                    >
                      {t('c2BiLeaveOut')}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {asking ? (
        <ConfirmDialog
          open
          heading={t('c2BiAskHeading')}
          body={t('c2BiAskBody', {
            العدد: n(view.ready),
            المجموع: formatMoney(view.readyPremium, language),
          })}
          confirmLabel={t('c2BiAsk')}
          cancelLabel={t('commonCancel')}
          tone="primary"
          busy={busy}
          onConfirm={() =>
            void act(() => askForBroughtInPolicies(batchId), t('c2BiAskedDone'))
          }
          onCancel={() => setAsking(false)}
          testId="brought-in-ask-confirm"
        />
      ) : null}
      {leaving ? (
        <ConfirmDialog
          open
          heading={t('c2BiLeaveOutHeading')}
          body={t('c2BiLeaveOutBody', {
            الرقم: ltrIsolate(leaving.policyNumber),
          })}
          confirmLabel={t('c2BiLeaveOut')}
          cancelLabel={t('commonCancel')}
          busy={busy}
          onConfirm={() =>
            void act(
              () => leaveBroughtInPolicyOut(leaving.id),
              t('c2BiLeftOutDone', { الرقم: ltrIsolate(leaving.policyNumber) }),
            )
          }
          onCancel={() => setLeaving(null)}
          testId="brought-in-leave-out-confirm"
        />
      ) : null}
      <SidePanel
        open={answering !== null && open}
        heading={t(
          answering === 'REFUSED' ? 'c2BiRefuseHeading' : 'c2BiApprove',
        )}
        closeLabel={t('commonClose')}
        onClose={() => {
          setAnswering(null);
          setAnswerError(null);
        }}
        error={answerError}
      >
        {answering && request ? (
          <AnswerForm
            key={answering}
            request={request}
            decision={answering}
            busy={busy}
            onSend={(input) => void answer(request, input)}
          />
        ) : null}
      </SidePanel>
    </section>
  );
}

function AnswerForm({
  request,
  decision,
  busy,
  onSend,
}: {
  request: Request;
  decision: Answer;
  busy: boolean;
  onSend: (input: Parameters<typeof answerBroughtInPolicies>[1]) => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [reason, setReason] = useState('');
  const [declared, setDeclared] = useState('');
  const refused = decision === 'REFUSED';
  const declares = needsCombinedDutyDeclaration({
    mode: user?.dutySegregationMode,
    makerUserId: request.requestedByUserId,
    currentUserId: user?.id ?? '',
    alreadyDecided: false,
  });
  if (request.requestedByUserId === user?.id && !declares)
    return (
      <Note tone="warning" data-testid="brought-in-second-person">
        {t('c2BiSecondPerson')}
      </Note>
    );
  return (
    <Form
      labels={{ decisionReason: t('m8Reason') }}
      style={importStackStyle}
      onValidSubmit={() =>
        onSend({
          decision,
          ...(reason.trim() ? { decisionReason: reason.trim() } : {}),
          ...(declares ? { combinedDutyReason: declared.trim() } : {}),
        })
      }
    >
      <p style={importLineStyle}>
        {t(refused ? 'c2BiRefuseNote' : 'c2BiApproveNote', {
          العدد: formatNumber(request.policies, language),
        })}
      </p>
      {refused ? (
        <NoteField
          label={t('m8Reason')}
          hint={t('c2BiWhy')}
          name="decisionReason"
          required
          minLength={10}
          value={reason}
          onChange={setReason}
          testId="brought-in-reason"
        />
      ) : null}
      {declares ? (
        <CombinedDutyReasonField
          id={request.id}
          value={declared}
          onChange={setDeclared}
        />
      ) : null}
      {declares && combinedDutyTooShort(declared) ? null : (
        <PanelSubmit
          label={t(refused ? 'm8CloseRefuse' : 'c2BiApprove')}
          busy={busy}
          testId="brought-in-answer"
        />
      )}
    </Form>
  );
}
