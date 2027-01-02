'use client';

import { ApprovalStages } from '../approvals/ApprovalStages';
import { useCallback, useState } from 'react';
import {
  decideJournalRequest,
  listJournalRequests,
  type JournalRequest,
} from '../../lib/ledger/ledger-api';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { useAuth } from '../../lib/auth/auth-context';
import type { NumberSeries } from '../../lib/finance/money-api';
import { SERIES_LABEL } from '../../lib/finance/money-words';
import {
  formatDate,
  formatMoney,
  formatPeriodLabel,
} from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { Language, TranslationKey } from '../../lib/i18n/translations';
import {
  cfCardStyle,
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { NoteField, PanelSubmit } from '../employee/staff-form';
import { useMoneyAct } from '../finance/money-act';
import {
  MoneyList,
  MONEY_PAGE_SIZE,
  StateButtons,
  useMoneyData,
  usePageOf,
} from '../finance/money-list';
import { moneyHeadStyle, moneyNameStyle } from '../finance/money.styles';
import { Badge, Button, Form, Note, SidePanel } from '../ui';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { EntryLines } from './EntryPanel';
import { ManualEntryForm } from './ManualEntryForm';
import { OpeningForm } from './OpeningForm';
import { EntryLink, EntryWhat } from './shared';

type Decision = 'APPROVED' | 'REFUSED';
type Writing = 'entry' | 'opening';
/** Reopening a month is another question than an entry, and its buttons say so. */
const ANSWER: Record<
  'entry' | 'month',
  Record<
    Decision,
    { act: TranslationKey; note: TranslationKey; done: TranslationKey }
  >
> = {
  entry: {
    APPROVED: {
      act: 'm14sApprove',
      note: 'm14sApproveNote',
      done: 'm14sApprovedDone',
    },
    REFUSED: {
      act: 'm14sRefuse',
      note: 'm14sRefuseNote',
      done: 'm14sRefusedDone',
    },
  },
  month: {
    APPROVED: {
      act: 'c1LedReopenApprove',
      note: 'c1LedReopenApproveNote',
      done: 'm14sMonthReopened',
    },
    REFUSED: {
      act: 'c1LedReopenRefuse',
      note: 'c1LedReopenRefuseNote',
      done: 'c1LedReopenRefusedDone',
    },
  },
};
const answerTo = (row: JournalRequest, decision: Decision) =>
  ANSWER[row.kind === 'REOPEN' ? 'month' : 'entry'][decision];

/** MODULE 14 item 4 — what a person wrote by hand waits for a second person, and enters the ledger only then. */
export function RequestsTab({
  canPrepare,
  canDecide,
  canReopen,
  arriving,
}: {
  canPrepare: boolean;
  /** Answers entries, and reversals, and the balances an office begins with. */
  canDecide: boolean;
  /** Answers a request to reopen a closed month: another permission. */
  canReopen: boolean;
  /** The form an address opened this tab with. */
  arriving: Writing | null;
}) {
  const { t, language } = useLanguage();
  const [state, setState] = useState<'waiting' | 'answered'>('waiting');
  const [page, setPage] = usePageOf(state);
  const [writing, setWriting] = useState<Writing | null>(
    canPrepare ? arriving : null,
  );
  const [open, setOpen] = useState<{
    row: JournalRequest;
    decision: Decision;
  } | null>(null);
  const act = useMoneyAct('m14sFailed');
  const fetcher = useCallback(
    () => listJournalRequests({ state, page, pageSize: MONEY_PAGE_SIZE }),
    [state, page],
  );
  const { data, current, failed, busy, reload } = useMoneyData(
    fetcher,
    'm14sLoadError',
  );
  const person = (name: string | null) => name ?? t('m7InvUnknownPerson');
  const start = (what: Writing) => {
    act.start();
    setWriting(what);
  };
  const titleOf = (row: JournalRequest) =>
    row.kind === 'REOPEN'
      ? t('c1LedRequestReopen', {
          الشهر: formatPeriodLabel(row.entryDate.slice(0, 7), language),
        })
      : t(
          row.kind === 'MANUAL'
            ? 'm14sRequestManual'
            : row.kind === 'OPENING'
              ? 'c1LedRequestOpening'
              : 'm14sRequestReversal',
        );
  const sent = async (said: TranslationKey) => {
    setWriting(null);
    act.say(t(said));
    if (state === 'waiting') await reload();
    else setState('waiting');
  };

  return (
    <div style={cfStackStyle}>
      {canPrepare ? (
        <div style={cfRowStyle}>
          <Button
            variant="primary"
            onClick={() => start('entry')}
            data-testid="ledger-write-entry"
          >
            {t('m14sWriteEntry')}
          </Button>
          <Button
            variant="secondary"
            onClick={() => start('opening')}
            data-testid="ledger-write-opening"
          >
            {t('c1LedOpeningButton')}
          </Button>
        </div>
      ) : null}
      <StateButtons
        label={t('m14vShow')}
        value={state}
        onChange={setState}
        options={[
          {
            value: 'waiting',
            label: t('m14vStateWaiting'),
            count: data?.counts.waiting,
          },
          {
            value: 'answered',
            label: t('m14vStateAnswered'),
            count: data?.counts.answered,
          },
        ]}
        testId="ledger-requests-state"
      />
      <MoneyList
        page={current ? data : null}
        failed={failed}
        busy={busy}
        onRetry={() => void reload()}
        onPage={setPage}
        empty={
          state === 'waiting'
            ? { title: t('m14sNoRequests'), next: t('m14sNoRequestsNext') }
            : { title: t('m14sNoRequestsAnswered') }
        }
        testId="ledger-requests"
      >
        {(items) =>
          items.map((row) => (
            <article
              key={row.id}
              style={cfCardStyle}
              data-ledger-request={row.id}
              data-request-kind={row.kind}
              data-decision={row.decision ?? 'WAITING'}
            >
              <div style={moneyHeadStyle}>
                <h2 style={moneyNameStyle}>{titleOf(row)}</h2>
                <Badge
                  tone={
                    row.decision === null
                      ? 'warning'
                      : row.decision === 'APPROVED'
                        ? 'success'
                        : 'neutral'
                  }
                >
                  {t(
                    row.decision === null
                      ? 'm14vStateWaiting'
                      : row.decision === 'APPROVED'
                        ? 'm14sApproved'
                        : 'm14vRefused',
                  )}
                </Badge>
              </div>
              <p style={cfLineStyle} data-request-description="">
                <bdi>{row.description}</bdi>
              </p>
              {row.kind === 'REOPEN' ? null : (
                <p style={cfQuietStyle}>
                  {t('m14sRequestOn', {
                    التاريخ: formatDate(row.entryDate, language),
                    النوع:
                      row.series === null
                        ? t('c1LedSharedBy', {
                            النسبة: ltrIsolate(
                              `${String(Number(row.lifePercent))}%`,
                            ),
                          })
                        : t(SERIES_LABEL[row.series]),
                  })}
                </p>
              )}
              {row.shares.length === 0 ? null : (
                <p style={cfLineStyle} data-request-shares="">
                  {t('c1LedTwoEntries', sharesText(row, language))}
                </p>
              )}
              {row.reversesEntry ? (
                <>
                  <p style={cfLineStyle}>
                    <EntryLink entry={row.reversesEntry} />{' '}
                    {formatDate(row.reversesEntry.entryDate, language)}
                  </p>
                  <div style={cfLineStyle}>
                    <EntryWhat
                      entry={{ ...row.reversesEntry, reversedBy: null }}
                    />
                  </div>
                  <EntryLines entry={row.reversesEntry} />
                </>
              ) : row.kind === 'REOPEN' ? null : (
                <EntryLines entry={row} />
              )}
              <p style={cfQuietStyle}>
                {t('m14sWrittenBy', {
                  الاسم: person(row.requestedByName),
                  التاريخ: formatDate(row.requestedAt, language),
                })}
              </p>
              {row.decidedAt === null ? null : (
                <p style={cfQuietStyle}>
                  {t('m14vAnsweredBy', {
                    الاسم: person(row.decidedByName),
                    التاريخ: formatDate(row.decidedAt, language),
                  })}{' '}
                  <bdi>{row.decisionReason}</bdi>
                </p>
              )}
              {row.entries.map((entry) => (
                <p key={entry.id} style={cfLineStyle}>
                  <EntryLink entry={entry} />
                </p>
              ))}
              <CombinedDutyOnRecord
                act={row.combinedDutyAct}
                testId={`ledger-request-combined-${row.id}`}
              />
              <ApprovalStages entityId={row.id} />
              {(row.kind === 'REOPEN' ? canReopen : canDecide) &&
              row.decision === null ? (
                <div style={cfRowStyle}>
                  {(['APPROVED', 'REFUSED'] as const).map((decision) => (
                    <Button
                      key={decision}
                      variant={
                        decision === 'APPROVED' ? 'primary' : 'secondary'
                      }
                      size="sm"
                      onClick={() => {
                        act.start();
                        setOpen({ row, decision });
                      }}
                      data-decide={decision}
                    >
                      {t(answerTo(row, decision).act)}
                    </Button>
                  ))}
                </div>
              ) : null}
            </article>
          ))
        }
      </MoneyList>
      <SidePanel
        open={open !== null || writing !== null}
        heading={t(
          writing === 'opening'
            ? 'c1LedOpening'
            : open === null
              ? 'm14sWriteEntry'
              : answerTo(open.row, open.decision).act,
        )}
        closeLabel={t('commonClose')}
        onClose={() => {
          setOpen(null);
          setWriting(null);
        }}
        error={act.error}
        testId="ledger-request-panel"
      >
        {writing === 'entry' ? (
          <ManualEntryForm
            busy={act.busy}
            onSend={(send) =>
              void act.run(async () => {
                await send();
                await sent('m14sEntrySent');
              })
            }
          />
        ) : writing === 'opening' ? (
          <OpeningForm
            busy={act.busy}
            onSend={(send) => void act.run(send)}
            onSent={() => sent('c1LedOpeningSent')}
          />
        ) : open === null ? null : (
          <DecideForm
            key={`${open.row.id}-${open.decision}`}
            row={open.row}
            decision={open.decision}
            busy={act.busy}
            onSend={(input) =>
              void act.run(async () => {
                await decideJournalRequest(open.row.id, {
                  decision: open.decision,
                  ...input,
                });
                setOpen(null);
                act.say(t(answerTo(open.row, open.decision).done));
                await reload();
              })
            }
          />
        )}
      </SidePanel>
      {act.toast}
    </div>
  );
}

const sharesText = (row: JournalRequest, language: Language) => {
  const of = (series: NumberSeries) =>
    formatMoney(
      row.shares.find((s) => s.series === series)?.total ?? '0',
      language,
    );
  return { العامة: of('GENERAL'), الحياة: of('LIFE') };
};

function DecideForm({
  row,
  decision,
  busy,
  onSend,
}: {
  row: JournalRequest;
  decision: Decision;
  busy: boolean;
  onSend: (input: {
    decisionReason?: string;
    combinedDutyReason?: string;
  }) => void;
}) {
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [reason, setReason] = useState('');
  const [declared, setDeclared] = useState('');
  const refused = decision === 'REFUSED';
  const answer = answerTo(row, decision);
  const mine = row.requestedByUserId === user?.id;
  const declares = needsCombinedDutyDeclaration({
    mode: user?.dutySegregationMode,
    makerUserId: row.requestedByUserId,
    currentUserId: user?.id ?? '',
    alreadyDecided: row.decision !== null,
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
      <p style={cfLineStyle}>
        <bdi>{row.description}</bdi>
        {row.kind === 'REOPEN' ? null : (
          <>
            {' · '}
            {formatMoney(row.reversesEntry?.total ?? row.total, language)}
          </>
        )}
      </p>
      <p style={cfQuietStyle}>
        {t(
          !refused &&
            row.kind === 'REVERSAL' &&
            row.reversesEntry?.kind === 'EVENT'
            ? 'm14sApproveReversalNote'
            : answer.note,
        )}
      </p>
      {mine && !declares ? (
        <Note tone="warning" data-testid="ledger-second-person">
          {t(row.kind === 'REOPEN' ? 'c1LedReopenSecond' : 'm14sSecondPerson')}
        </Note>
      ) : (
        <>
          <NoteField
            label={t('m8Reason')}
            name="decisionReason"
            required={refused}
            minLength={refused || reason !== '' ? 10 : undefined}
            value={reason}
            onChange={setReason}
            testId="ledger-decision-reason"
          />
          {declares ? (
            <CombinedDutyReasonField
              id={row.id}
              value={declared}
              onChange={setDeclared}
            />
          ) : null}
          {declares && combinedDutyTooShort(declared) ? null : (
            <PanelSubmit
              label={t(answer.act)}
              busy={busy}
              testId="ledger-decide-submit"
            />
          )}
        </>
      )}
    </Form>
  );
}
